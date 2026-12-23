// ============================================================================
// 🔒 Shared Security Guard: api/_guard.js (Hardened Phase 0A)
// 1) Strict CORS allowlist (exact localhost port + Vercel domains + active tunnel)
// 2) Local-only execution enforcement on Vercel (requireLocalExecutionEnv)
// 3) Fail-closed Admin Secret + Scoped Local Session HMAC tokens (never expose raw secret)
// 4) Centralized Path Containment (resolveSafePath) & Workspace Allowlist
// 5) SSRF Protection (assertSafeExternalUrl)
// 6) Server-Side Approval / Confirmation Gate (requireApprovalToken)
// ============================================================================
import crypto from "node:crypto";
import path from "node:path";
import os from "node:os";
import dns from "node:dns/promises";
import net from "node:net";
import http from "node:http";
import https from "node:https";

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://mahmoud-qutb.vercel.app",
  "https://mahmoud-qutb-systems.vercel.app",
];

// Ephemeral per-process fallback key for local HMAC signing if admin secret is unset
const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32).toString("hex");
const APPROVAL_NONCES = new Map(); // nonce -> { action, scope, expiresAt }

export function getAllowedOrigins() {
  const port = String(process.env.PORT || "3000").trim();
  const dynamicLocal = [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
  const activeTunnel = String(process.env.JOKER_ACTIVE_TUNNEL_ORIGIN || "").trim().replace(/\/$/, "");
  const spaceHost = String(process.env.SPACE_HOST || "").trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const renderUrl = String(process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/$/, "");
  const raw = String(process.env.ALLOWED_ORIGINS || "").trim();
  const parsed = raw
    ? raw.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean)
    : [];
  const all = [...DEFAULT_ALLOWED_ORIGINS, ...dynamicLocal, ...parsed];
  if (spaceHost) {
    all.push(`https://${spaceHost}`);
  }
  if (renderUrl && /^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(renderUrl)) {
    all.push(renderUrl);
  }
  if (activeTunnel && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(activeTunnel)) {
    all.push(activeTunnel);
  }
  return Array.from(new Set(all));
}

function isLoopbackIp(ip) {
  const v = String(ip || "").trim().toLowerCase();
  return v === "127.0.0.1" || v === "::1" || v === "::ffff:127.0.0.1" || v === "localhost";
}

// Private LAN / loopback IPv4-IPv6 literal (used for same-Origin LAN UI and Android session exchange).
export function isPrivateLanIp(ip) {
  const v = String(ip || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!v) return false;
  if (isLoopbackIp(v)) return true;
  if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80:")) return true;
  const v4 = v.startsWith("::ffff:") ? v.slice(7) : v;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v4);
  if (!m) return false;
  const [a, b] = m.slice(1, 5).map(Number);
  if (m.slice(1, 5).some((n) => n > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

function hostHeaderName(req) {
  const host = String(req?.headers?.host || "").trim().toLowerCase();
  if (!host) return "";
  return host.replace(/:\d+$/, "").replace(/^\[/, "").replace(/\]$/, "");
}

function sameOriginPrivateRequest(req, origin) {
  let u;
  try {
    u = new URL(String(origin || "").trim());
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const host = String(req?.headers?.host || "").trim().toLowerCase();
  if (!host || u.host.toLowerCase() !== host) return false;
  return isPrivateLanIp(u.hostname);
}

export function isOriginAllowedForRequest(req, origin) {
  if (!origin) return true;
  if (isOriginAllowed(origin)) return true;
  if (process.env.HF_SPACE === "1" || process.env.SPACE_ID || process.env.RENDER === "true" || process.env.RENDER_DOCKER === "1") {
    try {
      const u = new URL(String(origin).trim());
      const host = String(req?.headers?.host || "").trim().toLowerCase();
      if (
        u.protocol === "https:" &&
        host &&
        u.host.toLowerCase() === host &&
        (u.hostname.endsWith(".hf.space") || u.hostname.endsWith(".onrender.com"))
      ) {
        return true;
      }
    } catch (_) {}
  }
  return sameOriginPrivateRequest(req, origin);
}

// Request arrived from the actual private LAN/loopback peer, not via Cloudflare/tunnel/proxy.
export function isPrivateLanRequest(req) {
  const headers = req?.headers || {};
  if (headers["cf-connecting-ip"] || headers["true-client-ip"] || headers["x-forwarded-for"] || headers["forwarded"]) return false;
  const remote = String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || "").trim();
  if (!remote || !isPrivateLanIp(remote)) return false;
  const hostName = hostHeaderName(req);
  if (hostName && !isPrivateLanIp(hostName)) return false;
  const origin = String(headers.origin || "").trim();
  if (origin && !isOriginAllowedForRequest(req, origin)) return false;
  return true;
}

// True only when the actual TCP peer address is loopback (never derived from headers).
export function isLoopbackSocketRequest(req) {
  const remote = String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || "")
    .trim()
    .toLowerCase();
  return remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
}

// The dev-server stamps x-joker-local only after validating the real TCP peer.
// Never trust that header on its own (e.g. for 60MB uploads): require a loopback socket too.
export function hasVerifiedLoopbackMarker(req) {
  return req?.headers?.["x-joker-local"] === "1" && isLoopbackSocketRequest(req);
}

// Genuine local loopback request (not proxied through Cloudflare, LAN, or XFF).
export function isLoopbackLocalRequest(req) {
  const headers = req?.headers || {};
  if (headers["cf-connecting-ip"] || headers["true-client-ip"]) return false;
  const xff = String(headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (xff && !isLoopbackIp(xff)) return false;
  const host = String(headers["host"] || "").trim().toLowerCase();
  const hostName = host.replace(/:\d+$/, "").replace(/^\[/, "").replace(/\]$/, "");
  if (host && !isLoopbackIp(hostName)) return false;
  // Reject cross-origin browser requests claiming loopback if Origin is not allowed
  const origin = String(headers["origin"] || "").trim();
  if (origin && !isOriginAllowed(origin)) return false;
  const remote = String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || "").trim();
  if (remote) return isLoopbackSocketRequest(req);
  return headers["x-joker-local"] === "1";
}

export function isOriginAllowed(origin) {
  if (!origin) return true; // Same-origin or native non-browser client without Origin
  const clean = String(origin).trim().replace(/\/$/, "");
  return getAllowedOrigins().includes(clean);
}

export function applyStrictCors(req, res, methods = "GET, POST, OPTIONS") {
  const origin = String(req.headers?.origin || "").trim();
  const originAllowed = !origin || isOriginAllowedForRequest(req, origin);
  if (origin && originAllowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-joker-secret, x-joker-token, x-joker-session, x-joker-confirm"
  );

  if (req.method === "OPTIONS") {
    res.status(origin && !originAllowed ? 403 : 204).end();
    return { handled: true, blocked: Boolean(origin && !originAllowed) };
  }
  if (origin && !originAllowed) {
    res.status(403).json({ ok: false, error: "CORS Origin Not Allowed" });
    return { handled: true, blocked: true };
  }
  return { handled: false, blocked: false };
}

export function isCloudVercelEnv() {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) && process.env.LOCAL_DEV_SERVER !== "1";
}

export function requireLocalExecutionEnv(res) {
  if (isCloudVercelEnv()) {
    res.status(403).json({
      ok: false,
      error: "هذه النقطة تعمل محلياً على جهازك (localhost:3000) فقط ومعطّلة أمنياً على Vercel.",
    });
    return false;
  }
  return true;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getConfiguredAdminSecret() {
  return String(process.env.JOKER_ADMIN_SECRET || process.env.JOKER_ADMIN_TOKEN || "").trim();
}

function getSigningKey() {
  const sec = getConfiguredAdminSecret();
  return sec ? crypto.createHash("sha256").update(`joker-session:${sec}`).digest("hex") : EPHEMERAL_SESSION_KEY;
}

// Issue a scoped, expiring HMAC session token (NEVER exposes raw JOKER_ADMIN_SECRET)
function issueScopedSessionToken(scope, ttlMs) {
  const exp = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = `${scope}.${exp}.${nonce}`;
  const sig = crypto.createHmac("sha256", getSigningKey()).update(payload).digest("hex");
  return `jks_${payload}.${sig}`;
}

export function issueLocalSessionToken(ttlMs = 12 * 60 * 60 * 1000) {
  return issueScopedSessionToken("local_ui", ttlMs);
}

// LAN session is issued only by /api/joker-session (after validating the user-entered admin token over a private LAN peer).
export function issueLanSessionToken(ttlMs = 12 * 60 * 60 * 1000) {
  return issueScopedSessionToken("lan_ui", ttlMs);
}

export function verifySessionToken(token, allowedScopes = []) {
  const raw = String(token || "").trim();
  if (!raw.startsWith("jks_")) return false;
  const body = raw.slice(4);
  const parts = body.split(".");
  if (parts.length !== 4) return false;
  const [scope, expStr, nonce, sig] = parts;
  if (!allowedScopes.includes(scope)) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expectedSig = crypto.createHmac("sha256", getSigningKey()).update(`${scope}.${expStr}.${nonce}`).digest("hex");
  return safeEqual(sig, expectedSig);
}

export function verifyLocalSessionToken(token) {
  return verifySessionToken(token, ["local_ui"]);
}

export function verifyLanSessionToken(token) {
  return verifySessionToken(token, ["lan_ui"]);
}

export function isConfiguredAdminSecret(candidate) {
  const expected = getConfiguredAdminSecret();
  return Boolean(expected) && safeEqual(candidate, expected);
}

export function requireAdminSecret(req, res) {
  const hSecret = String(req.headers?.["x-joker-secret"] || "").trim();
  const hToken = String(req.headers?.["x-joker-token"] || "").trim();
  const hSession = String(req.headers?.["x-joker-session"] || "").trim();
  const auth = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const provided = hSecret || hToken || hSession || auth;
  const loopback = isLoopbackLocalRequest(req);

  // 1) Scoped session tokens: local_ui is loopback-only, lan_ui is private-LAN-only.
  if (provided && provided.startsWith("jks_")) {
    if (loopback && verifyLocalSessionToken(provided)) return true;
    if (!loopback && verifyLanSessionToken(provided) && isPrivateLanRequest(req)) return true;
    res.status(401).json({ ok: false, error: "Unauthorized: invalid or expired session token" });
    return false;
  }

  // 2) Genuine same-origin loopback request on local dev server
  if (loopback && !provided && process.env.LOCAL_DEV_SERVER === "1") return true;

  // 3) Remote / Production / Tunnel: FAIL CLOSED — require configured admin secret
  const expected = getConfiguredAdminSecret();
  if (!expected) {
    res.status(503).json({
      ok: false,
      error: "JOKER_ADMIN_SECRET / JOKER_ADMIN_TOKEN غير مضبوط في متغيرات البيئة",
    });
    return false;
  }

  if (!safeEqual(provided, expected)) {
    res.status(401).json({
      ok: false,
      error: "Unauthorized: missing or invalid x-joker-secret / x-joker-token",
    });
    return false;
  }
  return true;
}

// Fail-closed consolidated guard: strict CORS -> local-only -> requireAdminSecret
export function verifyJokerRequest(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return false;
  if (!requireLocalExecutionEnv(res)) return false;
  return requireAdminSecret(req, res);
}

// ============================================================================
// 🛡️ Centralized Path Containment & Secret File Denylist
// ============================================================================
const SECRET_SEGMENT_RE =
  /(^|\/)(\.env[^/]*|\.git|credentials\.json|gdrive-token\.json|client_secret[^/]*\.json|[^/]*\.pem|[^/]*\.key|id_rsa[^/]*|node_modules)(\/|$)/i;
const PROTECTED_SYSTEM_RE = /(^|\/)(api\/_guard\.js|api\/core\/.*|dev-server\.mjs|api\/joker-local-session\.js|api\/joker-session\.js)$/i;

export function isBlockedSecretPath(relOrAbsPath, { blockSystemCore = true } = {}) {
  const norm = String(relOrAbsPath || "").replace(/\\/g, "/");
  if (SECRET_SEGMENT_RE.test(norm)) return true;
  if (blockSystemCore && PROTECTED_SYSTEM_RE.test(norm)) return true;
  return false;
}

export function resolveSafePath(rootDir, relPath, { blockSecrets = true, blockSystemCore = true, allowRootSelf = false } = {}) {
  const raw = String(relPath ?? "");
  if (raw.includes("\0")) throw new Error("Invalid null byte in path");
  const rootAbs = path.resolve(rootDir);
  const cleaned = raw.replace(/^[/\\]+/, "");
  const full = path.resolve(rootAbs, cleaned);
  const inside = full === rootAbs || full.startsWith(rootAbs + path.sep);
  if (!inside || (!allowRootSelf && full === rootAbs)) {
    throw new Error(`Path traversal blocked: ${raw}`);
  }
  const relNorm = path.relative(rootAbs, full).replace(/\\/g, "/");
  if (relNorm.startsWith("..") || path.isAbsolute(relNorm)) {
    throw new Error(`Path traversal blocked: ${raw}`);
  }
  if (blockSecrets && isBlockedSecretPath(relNorm, { blockSystemCore })) {
    throw new Error(`Access to protected/secret file is blocked: ${relNorm}`);
  }
  return { full, rel: relNorm, rootAbs };
}

// Explicit allowlist of parent directories permitted for workspace registration / operations
export function getAllowedWorkspaceRoots() {
  const cwd = path.resolve(process.cwd());
  const roots = [
    path.resolve(cwd, "projects"),
    path.resolve(cwd, "generated-projects"),
  ];
  if (process.env.LOCAL_WORKSPACE_PATH) roots.push(path.resolve(process.env.LOCAL_WORKSPACE_PATH));
  if (process.env.LOCAL_MOBILE_PATH) roots.push(path.resolve(process.env.LOCAL_MOBILE_PATH));
  const extra = String(process.env.ALLOWED_WORKSPACE_ROOTS || "").trim();
  if (extra) {
    for (const entry of extra.split(",")) {
      const t = entry.trim();
      if (t) roots.push(path.resolve(t.replace(/^~(?=[\\/]|$)/, os.homedir())));
    }
  }
  return Array.from(new Set(roots));
}

export function isWorkspacePathAllowed(targetPath) {
  const raw = String(targetPath || "").trim();
  if (!raw || raw.includes("\0")) return false;
  const expanded = raw.replace(/^~(?=[\\/]|$)/, os.homedir());
  const resolved = path.resolve(expanded);
  const allowedRoots = getAllowedWorkspaceRoots();
  return allowedRoots.some((root) => {
    const r = root.toLowerCase();
    const t = resolved.toLowerCase();
    return t === r || t.startsWith(r + path.sep.toLowerCase());
  });
}

// ============================================================================
// 🌐 SSRF Guard: assertSafeExternalUrl
// ============================================================================
function isPrivateOrReservedIp(ip) {
  const v = String(ip || "").trim().toLowerCase();
  if (!v) return true;
  if (v === "::1" || v === "::") return true;
  if (net.isIPv6(v)) {
    const first = parseInt(v.split(":")[0], 16) || 0;
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10
    if (v.startsWith("2001:db8:")) return true;
  }
  const v4 = v.startsWith("::ffff:") ? v.slice(7) : v;
  if (net.isIPv4(v4)) {
    const parts = v4.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata / link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }
  return !net.isIPv6(v);
}

async function resolveSafeExternalUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || "").trim());
  } catch {
    throw new Error("Invalid URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http/https URLs are allowed");
  }
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Local/internal hostnames are blocked");
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error("Private/reserved IP is blocked");
    return { url: u.toString(), address: host, hostname: host };
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || !records.length) throw new Error("Hostname resolution failed");
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Resolved to blocked private/reserved IP (${rec.address})`);
    }
  }
  const publicRecord = records.find((rec) => !isPrivateOrReservedIp(rec.address));
  if (!publicRecord) throw new Error("No public address available");
  return { url: u.toString(), address: publicRecord.address, hostname: host };
}

export async function assertSafeExternalUrl(rawUrl) {
  return (await resolveSafeExternalUrl(rawUrl)).url;
}

export async function safePinnedFetch(rawUrl, { timeoutMs = 9000, maxBytes = 512 * 1024 } = {}) {
  const target = await resolveSafeExternalUrl(rawUrl);
  const u = new URL(target.url);
  const transport = u.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = transport.request({
      protocol: u.protocol,
      hostname: target.address,
      port: u.port || undefined,
      method: "GET",
      path: `${u.pathname}${u.search}`,
      headers: {
        Host: u.host,
        "User-Agent": "MrJokerSecureFetch/2.0",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      servername: u.protocol === "https:" ? target.hostname : undefined,
      rejectUnauthorized: true,
      agent: false,
    }, (res) => {
      const chunks = [];
      let bytes = 0;
      res.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > maxBytes) {
          res.destroy();
          reject(Object.assign(new Error("Response Too Large"), { statusCode: 413 }));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        resolve({
          status: res.statusCode || 0,
          headers: new Headers(Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v ?? "")]))),
          text: () => Promise.resolve(Buffer.concat(chunks).toString("utf8")),
        });
      });
      res.on("error", reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(Object.assign(new Error("Upstream timeout"), { statusCode: 504 })));
    req.on("error", reject);
    req.end();
  });
}

// ============================================================================
// ✅ Server-Side Confirmation / Approval Gate (Single-Use HMAC Token, 5m TTL)
// ============================================================================
function purgeExpiredApprovals() {
  const now = Date.now();
  for (const [k, v] of APPROVAL_NONCES.entries()) {
    if (v.expiresAt <= now) APPROVAL_NONCES.delete(k);
  }
}

export function issueApprovalToken({ action, scope = "default", payloadHash = "", ttlMs = 5 * 60 * 1000 }) {
  purgeExpiredApprovals();
  const nonce = crypto.randomBytes(16).toString("hex");
  const expiresAt = Date.now() + ttlMs;
  const cleanHash = String(payloadHash || "").trim();
  APPROVAL_NONCES.set(nonce, { action: String(action), scope: String(scope), payloadHash: cleanHash, expiresAt });
  const payload = `${action}|${scope}|${cleanHash}|${expiresAt}|${nonce}`;
  const sig = crypto.createHmac("sha256", getSigningKey()).update(payload).digest("hex");
  return `jka_${nonce}.${expiresAt}.${sig}`;
}

export function consumeApprovalToken(token, { action, scope = "default", payloadHash = "" }) {
  purgeExpiredApprovals();
  const raw = String(token || "").trim();
  if (!raw.startsWith("jka_")) return false;
  const parts = raw.slice(4).split(".");
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  const entry = APPROVAL_NONCES.get(nonce);
  if (!entry) return false;
  const cleanHash = String(payloadHash || "").trim();
  if (entry.action !== String(action) || entry.scope !== String(scope) || entry.payloadHash !== cleanHash) return false;
  if (Date.now() > entry.expiresAt || String(entry.expiresAt) !== expStr) {
    APPROVAL_NONCES.delete(nonce);
    return false;
  }
  const expectedSig = crypto
    .createHmac("sha256", getSigningKey())
    .update(`${action}|${scope}|${cleanHash}|${expStr}|${nonce}`)
    .digest("hex");
  if (!safeEqual(sig, expectedSig)) return false;
  APPROVAL_NONCES.delete(nonce); // Single-use
  return true;
}

export function requireApprovalToken(req, res, { action, scope = "default", payloadHash = "", preview = "" }) {
  const bodyToken = req?.body && typeof req.body === "object" ? req.body.confirmToken : "";
  const headerToken = req?.headers?.["x-joker-confirm"] || "";
  const provided = String(bodyToken || headerToken || "").trim();
  if (provided && consumeApprovalToken(provided, { action, scope, payloadHash })) {
    return true;
  }
  const approvalToken = issueApprovalToken({ action, scope, payloadHash });
  res.status(409).json({
    ok: false,
    requiresApproval: true,
    action,
    scope,
    ...(payloadHash ? { payloadHash } : {}),
    preview: preview || `العملية الحساسة (${action}) تتطلب موافقة صريحة قبل التنفيذ.`,
    approvalToken,
    expiresInSec: 300,
    error: `Approval required before executing '${action}'. Re-submit with confirmToken.`,
  });
  return false;
}
