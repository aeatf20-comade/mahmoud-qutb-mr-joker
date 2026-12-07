// ============================================================================
// 🔐 Local-Only Loopback Session Helper: GET /api/joker-local-session
// يعطي واجهة سطح المكتب المحلية على localhost:3000 فقط رمز المصادقة لعدم كتابة أي سر في الكود العام
// معطّل تماماً على Vercel ومرفوض لأي اتصال خارجي غير 127.0.0.1 / ::1
// ============================================================================
import { applyStrictCors, requireLocalExecutionEnv, getConfiguredAdminSecret } from "./_guard.js";

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;

  const remote = String(req.socket?.remoteAddress || "").trim();
  const isLoopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  const host = String(req.headers?.host || "").toLowerCase();
  const isLocalHost = host.startsWith("localhost:") || host.startsWith("127.0.0.1:");

  if (!isLoopback || !isLocalHost) {
    return res.status(403).json({ ok: false, error: "Loopback desktop session only" });
  }
  const token = getConfiguredAdminSecret();
  return res.status(200).json({ ok: Boolean(token), token });
}
