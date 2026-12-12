// ============================================================================
// 🔒 Shared Security Guard: api/_guard.js
// 1) تقييد الـ CORS على ALLOWED_ORIGINS فقط (localhost + دومين Vercel الخاص بك)
// 2) تعطيل نقاط النهاية المحلية تلقائياً على بيئة Vercel السحابية (process.env.VERCEL)
// 3) فحص مفتاح المصادقة (x-joker-secret أو x-joker-token) وإرجاع 401 Unauthorized فوراً
// ============================================================================
import crypto from "node:crypto";

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://mahmoud-qutb.vercel.app",
  "https://mahmoud-qutb-systems.vercel.app",
];

export function getAllowedOrigins() {
  const raw = String(process.env.ALLOWED_ORIGINS || "").trim();
  const parsed = raw
    ? raw.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean)
    : [];
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...parsed]));
}

function isLoopbackIp(ip) {
  const v = String(ip || "").trim().toLowerCase();
  return v === "127.0.0.1" || v === "::1" || v === "::ffff:127.0.0.1" || v === "localhost";
}

// طلب محلي حقيقي من نفس الجهاز (localhost/127.0.0.1) — صلاحية كاملة فورية.
// أي مؤشر مرور خارجي (Cloudflare Tunnel / Production / X-Forwarded-For عام)
// يلغي المحلية مهما كان سوكيت الاتصال، فتبقى الحماية الصارمة للنفق والإنتاج.
export function isLoopbackLocalRequest(req) {
  const headers = req?.headers || {};
  if (headers["cf-connecting-ip"] || headers["true-client-ip"]) return false;
  const xff = String(headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (xff && !isLoopbackIp(xff)) return false;
  const host = String(headers["host"] || "").trim().toLowerCase();
  const hostName = host.replace(/:\d+$/, "").replace(/^\[/, "").replace(/\]$/, "");
  if (host && !isLoopbackIp(hostName)) return false;
  const remote = String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || "").trim();
  if (remote) return isLoopbackIp(remote);
  // بدون سوكيت (استدعاءات داخلية بين الـ APIs): نثق فقط بعلامة dev-server
  // التي يضعها بعد حذف أي نسخة واردة مزوّرة.
  return headers["x-joker-local"] === "1";
}

export function isOriginAllowed(origin) {
  if (!origin) return true; // نفس النطاق أو تطبيق موبايل أصلي بدون Origin
  const clean = String(origin).trim().replace(/\/$/, "");
  try { if (isLoopbackIp(new URL(clean).hostname)) return true; } catch (_) {}
  if (getAllowedOrigins().includes(clean)) return true;
  // السماح بنفق Cloudflare المؤقت للموبايل فقط عند التشغيل المحلي
  if (process.env.LOCAL_DEV_SERVER === "1" && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(clean)) {
    return true;
  }
  return false;
}

export function applyStrictCors(req, res, methods = "GET, POST, OPTIONS") {
  const origin = String(req.headers?.origin || "").trim();
  if (origin && isOriginAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-joker-secret, x-joker-token");

  if (req.method === "OPTIONS") {
    res.status(origin && !isOriginAllowed(origin) ? 403 : 204).end();
    return { handled: true, blocked: Boolean(origin && !isOriginAllowed(origin)) };
  }
  if (origin && !isOriginAllowed(origin)) {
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

export function requireAdminSecret(req, res) {
  // صلاحية محلية كاملة: طلبات localhost/127.0.0.1 الحقيقية تمر فوراً بدون توكن.
  // الطلبات الخارجية (Production / Tunnel / LAN) تخضع للفحص الصارم بالأسفل.
  if (isLoopbackLocalRequest(req)) return true;
  const expected = getConfiguredAdminSecret();
  if (!expected) {
    res.status(503).json({
      ok: false,
      error: "JOKER_ADMIN_SECRET / JOKER_ADMIN_TOKEN غير مضبوط في .env.local",
    });
    return false;
  }

  const hSecret = String(req.headers?.["x-joker-secret"] || "").trim();
  const hToken = String(req.headers?.["x-joker-token"] || "").trim();
  const auth = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const provided = hSecret || hToken || auth;

  if (!safeEqual(provided, expected)) {
    res.status(401).json({
      ok: false,
      error: "Unauthorized: missing or invalid x-joker-secret / x-joker-token",
    });
    return false;
  }
  return true;
}

// Consolidated guard used by joker-engineer.js / export-zip.js:
// strict CORS -> local-only execution -> admin secret (when configured).
// Local dev (dev-server.mjs sets LOCAL_DEV_SERVER=1) without a configured
// secret stays usable on localhost; production without a secret fails closed.
export function verifyJokerRequest(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return false;
  if (!requireLocalExecutionEnv(res)) return false;
  if (!getConfiguredAdminSecret() && process.env.LOCAL_DEV_SERVER === "1") return true;
  return requireAdminSecret(req, res);
}
