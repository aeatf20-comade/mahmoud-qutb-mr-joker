// ============================================================================
// 🃏 Local Development Server for Mahmoud Qutb CRM & Mr. Joker AI (Windows-Safe)
// Replaces `vercel dev` when Windows symlink permissions block Vercel builders.
// Usage: npm run dev   (serves http://localhost:3000 with cleanUrls + /api/*)
// ============================================================================
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isLoopbackLocalRequest, isLoopbackSocketRequest, hasVerifiedLoopbackMarker, isOriginAllowed, isOriginAllowedForRequest, applyStrictCors, requireAdminSecret } from "./api/_guard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.env.LOCAL_DEV_SERVER = "1";
const PORT = Number(process.env.PORT || 3000);
const PROD_ORIGIN = "https://mahmoud-qutb-systems.vercel.app";

process.on("uncaughtException", (err) => {
  console.error("[dev-server] Uncaught exception kept alive:", err?.message || err);
});
process.on("unhandledRejection", (reason) => {
  console.error("[dev-server] Unhandled rejection kept alive:", reason?.message || reason);
});

// Windows injects persisted User/Machine environment variables (e.g. set once with
// `setx`) into every child process. Such inherited values must not shadow the project's
// env files; a value explicitly passed to this process (tests, one-off overrides) still wins.
function readOsPersistedEnv() {
  const persisted = new Map();
  if (process.platform !== "win32") return persisted;
  for (const root of [
    "HKCU\\Environment",
    "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment",
  ]) {
    try {
      const out = execFileSync("reg", ["query", root], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
      for (const line of out.split(/\r?\n/)) {
        const m = line.match(/^\s+(\S+)\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/);
        if (m && !persisted.has(m[1].toUpperCase())) persisted.set(m[1].toUpperCase(), m[2]);
      }
    } catch (_) {}
  }
  return persisted;
}

// JOKER_ENV_FILE (tests) replaces the default env files and overrides every inherited value.
const forcedEnvFile = String(process.env.JOKER_ENV_FILE || "").trim();
const envFiles = forcedEnvFile ? [forcedEnvFile] : [".env.local", ".env"];
const osPersistedEnv = readOsPersistedEnv();
const loadedFromFile = new Set();
// Load .env.local or .env if present (ignoring Vercel "[SENSITIVE]" placeholders)
for (const envFile of envFiles) {
  const full = path.isAbsolute(envFile) ? envFile : path.join(__dirname, envFile);
  if (fs.existsSync(full)) {
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!val || val === "[SENSITIVE]") continue;
      const cur = process.env[key];
      const inheritedFromOs = cur !== undefined && osPersistedEnv.get(key.toUpperCase()) === cur;
      if (!cur || forcedEnvFile || (inheritedFromOs && !loadedFromFile.has(key))) {
        process.env[key] = val;
        loadedFromFile.add(key);
      }
    }
  }
}
// Ensure pulled `.env.local` VERCEL="1" flags never disable local execution inside dev-server.mjs
delete process.env.VERCEL;
delete process.env.VERCEL_ENV;
process.env.LOCAL_DEV_SERVER = "1";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".sql": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB cap for external requests
const MAX_LOCAL_BODY_BYTES = 60 * 1024 * 1024; // 60 MB cap for local loopback video/media uploads
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 120;
const rateBuckets = new Map();

// Never expose secrets, VCS metadata, internal automation, server scripts, or backups through static routes.
const BLOCKED_FILE_SEGMENT_RE =
  /(^|\/)(\.[^/]+|node_modules|_archive|credentials\.json|gdrive-token\.json|client_secret[^/]*\.json|[^/]*\.pem|[^/]*\.key|id_rsa[^/]*|\.engineer-backups|\.self-upgrade-backups|\.evolve-backups)(\/|$)/i;
const BLOCKED_ROOT_INTERNAL_RE =
  /^\/(?:api|scripts|supabase|projects|generated-projects|uploads|exports|workspaces|android-app|desktop|meeting-bot|vscode-extension|opencode-vscode-sidebar|bin|_archive|\.agents|\.vscode|node_modules|\.joker)(?:\/|$)/i;
const BLOCKED_ROOT_FILE_RE =
  /(^|\/)(Founder_DNA\.json|evolution-log\.json|project-context\.json|projects-registry\.json|workspaces\.json|package\.json|package-lock\.json|vercel\.json|render\.yaml|Dockerfile|mcp-server\.mjs|dev-server\.mjs)(\/|$)/i;
const BLOCKED_INTERNAL_EXT_RE = /\.(bat|cmd|ps1|psm1|vbs|vbe|sh|bash|zsh|py|rb|pl|log|bak|mjs|cjs)$/i;

function readRawBody(req) {
  const limit = hasVerifiedLoopbackMarker(req) ? MAX_LOCAL_BODY_BYTES : MAX_BODY_BYTES;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > limit) {
        req.destroy();
        reject(Object.assign(new Error("Payload Too Large"), { statusCode: 413 }));
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function enhanceResponse(res) {
  res.status = function (code) {
    res.statusCode = code;
    return res;
  };
  res.json = function (obj) {
    if (!res.headersSent) res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
    return res;
  };
  res.send = function (payload) {
    if (Buffer.isBuffer(payload)) {
      res.end(payload);
    } else if (typeof payload === "object" && payload !== null) {
      if (!res.headersSent) res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(payload));
    } else {
      res.end(String(payload ?? ""));
    }

    return res;
  };
  return res;
}

function applySecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "no-referrer");
}

function isRateLimited(req) {
  const ip = String(req?.socket?.remoteAddress || "unknown").trim();
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

async function proxyToProduction(req, res, rawBody) {
  const targetUrl = `${PROD_ORIGIN}${req.url}`;
  const headers = { "User-Agent": "MrJokerLocalDevProxy/1.0" };
  if (req.headers["content-type"]) headers["Content-Type"] = req.headers["content-type"];
  const upstream = await fetch(targetUrl, {
    method: req.method,
    headers,
    body: req.method !== "GET" && req.method !== "HEAD" && rawBody.length ? rawBody : undefined,
  });
  res.statusCode = upstream.status;
  for (const h of ["content-type", "cache-control", "x-voice-model", "x-voice-fallback", "x-voice-tier"]) {
    const v = upstream.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  const origin = String(req.headers?.origin || "").trim();
  if (origin && isOriginAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.end(buf);
}

const server = http.createServer(async (req, res) => {
  try {
    applySecurityHeaders(res);
    // Full local autonomy: strip any spoofed marker, then stamp genuine loopback
    // requests so socket-less internal API calls (executor -> engineer) inherit it.
    delete req.headers["x-joker-local"];
    try { if (isLoopbackSocketRequest(req) && isLoopbackLocalRequest(req)) req.headers["x-joker-local"] = "1"; } catch (_) {}
    const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);

    // 1) Serverless API routes: /api/<name> (strict allowlist prevents path traversal / RCE)
    if (pathname.startsWith("/api/")) {
      if (isRateLimited(req)) {
        enhanceResponse(res).status(429).json({ ok: false, error: "Rate limit exceeded" });
        return;
      }
      const cors = applyStrictCors(req, enhanceResponse(res), "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      if (cors.handled) return;

      const apiName = pathname.replace(/^\/api\//, "").replace(/\.js$/, "");
      if (!/^[a-z0-9][a-z0-9_-]*$/i.test(apiName) || apiName.startsWith("_")) {
        enhanceResponse(res).status(400).json({ ok: false, error: "Invalid API route name" });
        return;
      }
      const apiDir = path.resolve(__dirname, "api");
      const apiPath = path.resolve(apiDir, `${apiName}.js`);
      if (!apiPath.startsWith(apiDir + path.sep) || !fs.existsSync(apiPath)) {
        enhanceResponse(res).status(404).json({ ok: false, error: `API route not found: ${pathname}` });
        return;
      }

      const rawBody = await readRawBody(req);
      // /api/joker-evolve ALWAYS runs locally so it can create .bak + git commit + node --check + write files
      // /api/joker-executor ALWAYS runs locally too: direct filesystem execution (organize/export/git)
      // (dynamic import below resolves it generically; never proxy it to production)
      const alwaysLocal =
        apiName === "joker-executor" ||
        apiName === "joker-evolve" ||
        apiName === "joker-self-evolve" ||
        apiName === "joker-self-upgrade" ||
        apiName === "joker-fullstack" ||
        apiName === "joker-skills" ||
        apiName === "joker-hub" ||
        apiName === "joker-core";
      const needsGemini = apiName === "joker-brain" || apiName === "joker-voice" || apiName === "joker-engineer" || apiName === "joker-stt";
      if (!alwaysLocal && needsGemini && !process.env.GEMINI_API_KEY && process.env.LOCAL_ONLY !== "1") {
        // Seamless proxy to live Vercel when GEMINI_API_KEY isn't stored locally
        try {
          await proxyToProduction(req, res, rawBody);
          return;
        } catch (_) {
          // Fall through to local free fallback if offline
        }
      }

      req.query = Object.fromEntries(parsedUrl.searchParams.entries());
      const contentType = String(req.headers["content-type"] || "");
      if (rawBody.length) {
        const textBody = rawBody.toString("utf8");
        if (contentType.includes("application/json")) {
          try {
            req.body = JSON.parse(textBody);
          } catch (_) {
            req.body = textBody;
          }
        } else {
          req.body = textBody;
        }
      } else {
        req.body = {};
      }

      const mod = await import(`${pathToFileURL(apiPath).href}?t=${fs.statSync(apiPath).mtimeMs}`);
      await mod.default(req, enhanceResponse(res));
      return;
    }

    // 1.5) Direct Mobile APK download route (/Mr-Joker-App.apk) — requires explicit admin/session token (401 without token)
    if (pathname === "/Mr-Joker-App.apk" || pathname === "/download/Mr-Joker-App.apk") {
      const hasTok = Boolean(req.headers["x-joker-secret"] || req.headers["x-joker-token"] || req.headers["x-joker-session"] || req.headers["authorization"]);
      if (!hasTok) {
        enhanceResponse(res).status(401).json({ ok: false, error: "Unauthorized: token required to download APK" });
        return;
      }
      if (!requireAdminSecret(req, enhanceResponse(res))) return;
      const desktopApk = path.join(os.homedir(), "OneDrive", "Desktop", "Mr-Joker-App.apk");
      const buildApk = path.join(os.homedir(), "OneDrive", "Desktop", "mr-joker-mobile", "build", "app", "outputs", "flutter-apk", "app-release.apk");
      const apkSrc = fs.existsSync(desktopApk) ? desktopApk : (fs.existsSync(buildApk) ? buildApk : "");
      if (!apkSrc) {
        res.statusCode = 404;
        res.end("Mr-Joker-App.apk not found yet");
        return;
      }
      const stat = fs.statSync(apkSrc);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Length", String(stat.size));
      res.setHeader("Content-Disposition", 'attachment; filename="Mr-Joker-App.apk"');
      if (req.method === "HEAD") { res.end(); return; }
      fs.createReadStream(apkSrc).pipe(res);
      return;
    }


    // 1.6) Project exports: /exports/<slug>.zip — requires explicit admin/session token (401 without token)
    if (pathname.startsWith("/exports/") && pathname.endsWith(".zip")) {
      const hasTok = Boolean(req.headers["x-joker-secret"] || req.headers["x-joker-token"] || req.headers["x-joker-session"] || req.headers["authorization"]);
      if (!hasTok) {
        enhanceResponse(res).status(401).json({ ok: false, error: "Unauthorized: token required to download export ZIP" });
        return;
      }
      if (!requireAdminSecret(req, enhanceResponse(res))) return;
      const slug = pathname.slice("/exports/".length, -".zip".length);
      const zipPath = path.join(__dirname, "exports", `${slug}.zip`);
      if (/^[a-z0-9][a-z0-9-_]*$/i.test(slug) && fs.existsSync(zipPath)) {
        const stat = fs.statSync(zipPath);
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Length", String(stat.size));
        res.setHeader("Content-Disposition", `attachment; filename=${slug}.zip`);
        if (req.method === "HEAD") { res.end(); return; }
        fs.createReadStream(zipPath).pipe(res);
      } else {
        res.statusCode = 404;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: false, error: `Export not found: ${slug}.zip` }));
      }
      return;
    }

    // 1.65) External workspaces: /external/<slug>/* served only from registered workspace roots
    if (pathname.startsWith("/external/")) {
      try {
        const rest = pathname.slice("/external/".length);
        const slashIdx = rest.indexOf("/");
        const wsSlug = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
        const rel = slashIdx === -1 ? "index.html" : (decodeURIComponent(rest.slice(slashIdx + 1)) || "index.html");
        const normRel = rel.replace(/\\/g, "/");
        if (BLOCKED_FILE_SEGMENT_RE.test(normRel)) {
          res.statusCode = 404; res.end("404 Not Found"); return;
        }
        if (!isLoopbackLocalRequest(req) && !requireAdminSecret(req, enhanceResponse(res))) return;
        const workspaces = JSON.parse(fs.readFileSync(path.join(__dirname, "workspaces.json"), "utf8"));
        const ws = Array.isArray(workspaces) ? workspaces.find(w => w.slug === wsSlug) : null;
        if (!ws || !ws.path) { res.statusCode = 404; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify({ ok: false, error: "Workspace not registered: " + wsSlug })); return; }
        const wsRoot = path.resolve(ws.path);
        let filePath = path.resolve(wsRoot, rel);
        if (filePath !== wsRoot && !filePath.startsWith(wsRoot + path.sep)) { res.statusCode = 403; res.end("Forbidden"); return; }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          if (fs.existsSync(`${filePath}.html`)) filePath = `${filePath}.html`;
          else if (fs.existsSync(path.join(filePath, "index.html"))) filePath = path.join(filePath, "index.html");
          else { res.statusCode = 404; res.setHeader("Content-Type", "text/plain; charset=utf-8"); res.end(`404 Not Found: ${pathname}`); return; }
        }
        res.setHeader("Content-Type", MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream");
        res.setHeader("Cache-Control", "no-cache");
        fs.createReadStream(filePath).pipe(res);
      } catch (e) {
        res.statusCode = 404; res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: false, error: "External workspace unavailable" }));
      }
      return;
    }

    // 1.68) Live Full-Stack Project Serverless APIs: /projects/<slug>/api/<name>
    const projApiMatch = pathname.match(/^\/projects\/([a-z0-9][a-z0-9-_]*)\/api\/([a-z0-9][a-z0-9-_]*)(?:\.js)?$/i);
    if (projApiMatch) {
      if (!isLoopbackLocalRequest(req) && !requireAdminSecret(req, enhanceResponse(res))) return;
      const [, pSlug, pApiName] = projApiMatch;
      const pRoot = path.resolve(__dirname, "projects", pSlug);
      const pApiPath = path.resolve(pRoot, "api", `${pApiName}.js`);
      if (pApiPath.startsWith(pRoot + path.sep) && fs.existsSync(pApiPath)) {
        const rawBody = await readRawBody(req);
        req.query = Object.fromEntries(parsedUrl.searchParams.entries());
        const ct = String(req.headers["content-type"] || "");
        if (rawBody.length) {
          const tb = rawBody.toString("utf8");
          req.body = ct.includes("application/json") ? (() => { try { return JSON.parse(tb); } catch (_) { return tb; } })() : tb;
        } else {
          req.body = {};
        }
        const mod = await import(`${pathToFileURL(pApiPath).href}?t=${fs.statSync(pApiPath).mtimeMs}`);
        await mod.default(req, enhanceResponse(res));
        return;
      }
    }

    // 1.7) Project static files: /projects/<slug>/*  (served only from projects/)
    if (pathname.startsWith("/projects/")) {
      const projectsRoot = path.join(__dirname, "projects");
      const projectRelNorm = pathname.slice("/projects/".length).replace(/\\/g, "/");
      if (BLOCKED_FILE_SEGMENT_RE.test(projectRelNorm)) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(`404 Not Found: ${pathname}`);
        return;
      }
      let filePath = path.join(projectsRoot, pathname.slice("/projects/".length));
      // Movie Night canonical copy lives at repo-root movie-night/ — serve it under
      // /projects/movie-night/* too (single source, no duplicated folder on disk)
      if (!fs.existsSync(filePath) && (pathname.startsWith("/projects/movie-night/") || pathname === "/projects/movie-night")) {
        const aliasPath = path.join(__dirname, "movie-night", pathname.slice("/projects/movie-night".length));
        if (aliasPath.startsWith(path.join(__dirname, "movie-night") + path.sep) || aliasPath === path.join(__dirname, "movie-night")) filePath = aliasPath;
      }
      if (!filePath.startsWith(projectsRoot + path.sep) && !filePath.startsWith(path.join(__dirname, "movie-night") + path.sep)) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (fs.existsSync(`${filePath}.html`)) filePath = `${filePath}.html`;
        else if (fs.existsSync(path.join(filePath, "index.html"))) filePath = path.join(filePath, "index.html");
        else {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end(`404 Not Found: ${pathname}`);
          return;
        }
      }
      res.setHeader("Content-Type", MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream");
      res.setHeader("Cache-Control", "no-cache");
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // 1.8) Never serve secrets / VCS / internal automation / server scripts / dependencies through the static handler
    const normPathname = pathname.replace(/\\/g, "/");
    const isWellKnown = normPathname.startsWith("/.well-known/");
    if (
      !isWellKnown &&
      (BLOCKED_ROOT_INTERNAL_RE.test(normPathname) ||
        BLOCKED_ROOT_FILE_RE.test(normPathname) ||
        BLOCKED_FILE_SEGMENT_RE.test(normPathname) ||
        BLOCKED_INTERNAL_EXT_RE.test(normPathname))
    ) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(`404 Not Found: ${pathname}`);
      return;
    }
    // 2) Static files + cleanUrls (/crm -> crm.html, /landing -> landing.html)
    let relPath = normPathname === "/" ? "index.html" : normPathname.replace(/^\/+/, "");
    let filePath = path.resolve(__dirname, relPath);

    // Prevent path traversal (strict separator check)
    const rootAbs = path.resolve(__dirname);
    if (filePath !== rootAbs && !filePath.startsWith(rootAbs + path.sep)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      if (fs.existsSync(`${filePath}.html`)) {
        filePath = `${filePath}.html`;
      } else if (fs.existsSync(path.join(filePath, "index.html"))) {
        filePath = path.join(filePath, "index.html");
      } else {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(`404 Not Found: ${pathname}`);
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", pathname === "/command-center.html" ? "no-store" : "no-cache");
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error("[dev-server] Error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ ok: false, error: err?.message || "Internal dev server error" }));
    }
  }
});

function getLanIp() {
  try {
    const nets = os.networkInterfaces();
    for (const list of Object.values(nets)) {
      for (const n of list || []) {
        if (n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254.")) return n.address;
      }
    }
  } catch (_) {}
  return "127.0.0.1";
}

async function publishTunnelUrlToSupabase(httpsUrl, lanUrl) {
  const sbUrl = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
  const sbKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";
  const adminToken = String(process.env.JOKER_ADMIN_TOKEN || process.env.JOKER_ADMIN_SECRET || "").trim();
  try {
    await fetch(`${sbUrl}/rest/v1/joker_live_tunnel?id=eq.primary`, {
      method: "PATCH",
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        "Content-Type": "application/json",
        ...(adminToken ? { "x-joker-token": adminToken, "x-joker-secret": adminToken } : {}),
      },
      body: JSON.stringify({ https_url: httpsUrl || "", lan_url: lanUrl || "", updated_at: new Date().toISOString() }),
    });
  } catch (_) {}
}

function startCloudflareMobileTunnel(lanUrl) {
  const cfPath = path.join(__dirname, "bin", "cloudflared.exe");
  if (!fs.existsSync(cfPath)) return;
  try {
    const cf = spawn(cfPath, ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${PORT}`], { stdio: ["ignore", "pipe", "pipe"] });
    let published = false;
    const scan = (chunk) => {
      const txt = String(chunk || "");
      const m = txt.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m && !published) {
        published = true;
        process.env.JOKER_ACTIVE_TUNNEL_ORIGIN = m[0];
        console.log(`🌍 [Mobile HTTPS Tunnel Ready] ${m[0]}/command-center`);
        publishTunnelUrlToSupabase(m[0], lanUrl);
      }
    };
    cf.stdout.on("data", scan);
    cf.stderr.on("data", scan);
  } catch (_) {}
}

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error(`[dev-server] Port ${PORT} is already in use. Exiting cleanly.`);
    process.exit(0);
  }
  console.error("[dev-server] Server error:", err?.message || err);
});

server.listen(PORT, "0.0.0.0", async () => {
  const lanIp = getLanIp();
  const lanUrl = `http://${lanIp}:${PORT}`;
  const keyMode = process.env.GEMINI_API_KEY
    ? "Local GEMINI_API_KEY (Free Tier)"
    : "Local Free Engines + Cloud Proxy for Gemini Studio";
  let orderedModels = [];
  try {
    const { getEngineerModelPlan } = await import("./api/_joker-agent-loop.js");
    const plan = getEngineerModelPlan();
    orderedModels = plan.provider === "local" ? [plan.requested] : plan.models;
  } catch (_) {}
  console.log(`\n🃏 Mr. Joker Local Server Ready!`);
  console.log(`   • Website: http://localhost:${PORT}/`);
  console.log(`   • CRM Hub: http://localhost:${PORT}/crm`);
  console.log(`   • Command: http://localhost:${PORT}/command-center`);
  console.log(`   • LAN WiFi: ${lanUrl}/command-center`);
  console.log(`   • Mode:    ${keyMode}`);
  console.log(`   • Engineer models: ${orderedModels.join(" > ")}\n`);
  if (process.env.JOKER_DISABLE_BACKGROUND === "1") return;
  const hfSpaceHost = String(process.env.SPACE_HOST || "").trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const renderExtUrl = String(process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/$/, "");
  const isCloudContainer = Boolean(process.env.HF_SPACE === "1" || process.env.SPACE_ID || process.env.RENDER === "true" || process.env.RENDER_DOCKER === "1");
  const publicHttpsUrl = renderExtUrl || (hfSpaceHost ? `https://${hfSpaceHost}` : "");
  if (isCloudContainer) {
    import("./api/_cloud-sync.js")
      .then((m) => m.restoreProjectsFromCloud())
      .catch((e) => console.warn("[Cloud Restore]", e?.message || e));
  }
  if (!isCloudContainer || publicHttpsUrl) {
    publishTunnelUrlToSupabase(publicHttpsUrl, lanUrl);
  }
  if (!isCloudContainer) startCloudflareMobileTunnel(lanUrl);
  import("./api/joker-remote.js")
    .then((mod) => { if (typeof mod.startRemoteCommandListener === "function") mod.startRemoteCommandListener(); })
    .catch((e) => console.warn("[Remote Listener]", e?.message || e));
  import("./api/joker-automation.js")
    .then((mod) => { if (typeof mod.startAutomationScheduler === "function") mod.startAutomationScheduler(); })
    .catch((e) => console.warn("[Automation Engine]", e?.message || e));
});
