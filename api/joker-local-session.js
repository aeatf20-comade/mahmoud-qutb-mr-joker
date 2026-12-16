// ============================================================================
// 🔐 Local-Only Loopback Session Helper: GET /api/joker-local-session
// يصدر توكن جلسة محلي موقّع بـ HMAC ومحدود الصلاحية (12 ساعة) لـ localhost فقط
// لا يعرض أبداً JOKER_ADMIN_SECRET الخام للمتصفح، ومعطّل تماماً على Vercel وأي بروكسي/نفق
// ============================================================================
import {
  applyStrictCors,
  requireLocalExecutionEnv,
  isLoopbackLocalRequest,
  issueLocalSessionToken,
} from "./_guard.js";

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed — GET only" });
  }

  // Strict loopback check: verifies remoteAddress, Host, Origin, and rejects XFF / CF headers
  if (!isLoopbackLocalRequest(req)) {
    return res.status(403).json({ ok: false, error: "Loopback desktop session only" });
  }

  res.setHeader("Cache-Control", "no-store");
  const token = issueLocalSessionToken();
  return res.status(200).json({ ok: true, token, scope: "local_ui" });
}
