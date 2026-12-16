// ============================================================================
// 🃏 Vercel Serverless API Route: POST/GET /api/joker-live-token
// إصدار Ephemeral Auth Token مجاني 100% لربط مستر جوكر مباشرة مع Gemini 3.8 Live API
// محادثة صوتية بشرية فورية ثنائية الاتجاه (Sub-second latency) بدون كشف مفتاح API
// ============================================================================

import { applyStrictCors, requireAdminSecret } from "./_guard.js";

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  res.setHeader("Cache-Control", "no-store");
  if (!requireAdminSecret(req, res)) return;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: "GEMINI_API_KEY not configured" });
  }

  if (req.method === "GET") {
    if (String(req.query?.health || "") === "1") {
      return res.status(200).json({
        ok: true,
        service: "mr-joker-gemini-3.8-live-ephemeral-token",
        tier: "100% Free Tier",
        model: "models/gemini-3.8-live",
        geminiConfigured: true,
      });
    }
    return res.status(405).json({ ok: false, error: "Method Not Allowed — POST required to mint token" });
  }
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  try {
    const now = Date.now();
    const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const tokenRes = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        uses: 1,
        expireTime,
        newSessionExpireTime,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => "");
      return res.status(tokenRes.status).json({
        ok: false,
        error: `Ephemeral token error (${tokenRes.status})`,
        detail: errText.slice(0, 220),
      });
    }

    const data = await tokenRes.json();
    const tokenName = data?.name;
    if (!tokenName) {
      return res.status(502).json({ ok: false, error: "Missing ephemeral token name" });
    }

    return res.status(200).json({
      ok: true,
      tier: "free",
      model: "models/gemini-3.8-live",
      token: tokenName,
      expireTime,
      wsUrl: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(tokenName)}`,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Failed to mint Live API token" });
  }
}
