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

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const FAIL_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 8;
const failuresByPeer = new Map(); // peer -> { count, firstAt }

function peerKey(req) {
  return String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || "unknown").trim().toLowerCase();
}

function isThrottled(peer) {
  const rec = failuresByPeer.get(peer);
  if (!rec) return false;
  if (Date.now() - rec.firstAt > FAIL_WINDOW_MS) {
    failuresByPeer.delete(peer);
    return false;
  }
  return rec.count >= MAX_FAILURES;
}

function recordFailure(peer) {
  const now = Date.now();
  const rec = failuresByPeer.get(peer);
  if (!rec || now - rec.firstAt > FAIL_WINDOW_MS) {
    failuresByPeer.set(peer, { count: 1, firstAt: now });
  } else {
    rec.count += 1;
  }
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
  if (isThrottled(peer)) {
    return res.status(429).json({ ok: false, error: "Too many failed attempts — try again later" });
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
