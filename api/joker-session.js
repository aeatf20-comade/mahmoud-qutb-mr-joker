// ============================================================================
// 🔐 LAN Session Exchange: POST /api/joker-session
// تطبيق الأندرويد يبعت JOKER_ADMIN_TOKEN مرة واحدة هنا (من شبكة LAN خاصة فقط)
// ويستلم توكن جلسة jks_ موقّع ومحدود الصلاحية (12 ساعة) بدل إرسال التوكن الخام
// مع كل طلب. التوكن الخام لا يُخزَّن ولا يُرجَع أبداً في الاستجابة.
// ============================================================================
import {
  applyStrictCors,
  requireLocalExecutionEnv,
  isPrivateLanRequest,
  isConfiguredAdminSecret,
  getConfiguredAdminSecret,
  issueLanSessionToken,
} from "./_guard.js";

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const MAX_FAILURES = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const failuresByPeer = new Map(); // peer -> { count, firstAt, lockedUntil }

// Peer identity is the actual TCP socket address only ? never X-Forwarded-For / X-Real-IP.
function peerKey(req) {
  return String(req?.socket?.remoteAddress || "unknown").trim().toLowerCase();
}

function lockoutDurationMs() {
  const n = Number(process.env.JOKER_SESSION_LOCKOUT_MS);
  return Number.isFinite(n) && n >= 50 && n <= 60 * 60 * 1000 ? n : LOCKOUT_MS;
}

function activeRecord(peer) {
  const rec = failuresByPeer.get(peer);
  if (!rec) return null;
  const now = Date.now();
  if (rec.lockedUntil && now >= rec.lockedUntil) {
    failuresByPeer.delete(peer);
    return null;
  }
  if (!rec.lockedUntil && now - rec.firstAt > FAIL_WINDOW_MS) {
    failuresByPeer.delete(peer);
    return null;
  }
  return rec;
}

function lockInfo(peer) {
  const rec = activeRecord(peer);
  if (!rec) return { locked: false, retryAfterSec: 0 };
  if (rec.lockedUntil) {
    return { locked: rec.lockedUntil > Date.now(), retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - Date.now()) / 1000)) };
  }
  return { locked: false, retryAfterSec: 0 };
}

function recordFailure(peer) {
  const now = Date.now();
  const rec = activeRecord(peer);
  if (!rec) {
    failuresByPeer.set(peer, { count: 1, firstAt: now, lockedUntil: 0 });
    return;
  }
  rec.count += 1;
  // 5 failed attempts -> temporary lockout of this socket peer for lockoutDurationMs().
  if (rec.count >= MAX_FAILURES && !rec.lockedUntil) rec.lockedUntil = now + lockoutDurationMs();
}

function parseBody(req) {
  if (req?.body && typeof req.body === "object") return req.body;
  if (typeof req?.body === "string") {
    try {
      return JSON.parse(req.body || "{}");
    } catch {
      return {};
    }
  }
  return {};
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "POST, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed — POST only" });
  }

  // Only genuine private LAN / loopback peers (reject public internet, tunnels, proxies).
  if (!isPrivateLanRequest(req)) {
    return res.status(403).json({ ok: false, error: "LAN/loopback clients only" });
  }

  if (!getConfiguredAdminSecret()) {
    return res.status(503).json({
      ok: false,
      error: "JOKER_ADMIN_SECRET / JOKER_ADMIN_TOKEN غير مضبوط في متغيرات البيئة",
    });
  }

  const peer = peerKey(req);
  const lock = lockInfo(peer);
  if (lock.locked) {
    res.setHeader("Retry-After", String(lock.retryAfterSec));
    return res.status(429).json({
      ok: false,
      locked: true,
      retryAfterSec: lock.retryAfterSec,
      error: "Too many failed attempts — peer temporarily locked. Try again later",
    });
  }

  const body = parseBody(req);
  const provided = String(body.token || body.adminToken || "").trim();
  if (!isConfiguredAdminSecret(provided)) {
    recordFailure(peer);
    return res.status(401).json({ ok: false, error: "Unauthorized: invalid admin token" });
  }

  failuresByPeer.delete(peer);
  const token = issueLanSessionToken(SESSION_TTL_MS);
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    ok: true,
    token,
    scope: "lan_ui",
    expiresInSec: Math.floor(SESSION_TTL_MS / 1000),
  });
}
