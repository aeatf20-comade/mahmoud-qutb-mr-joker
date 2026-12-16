// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-stt
// محرك تحويل الصوت المصري لنص (Speech-to-Text) مجاني 100% عبر Gemini 3.5 Flash-Lite
// يعمل داخل تطبيق سطح المكتب (Electron .exe) وكل المتصفحات بدون الاعتماد على Web Speech API
// ============================================================================
import { geminiApiKeys } from "./_shared.js";
import { applyStrictCors, requireAdminSecret } from "./_guard.js";

const MAX_AUDIO_BASE64_CHARS = 6 * 1024 * 1024; // ~4.5 MB audio cap

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireAdminSecret(req, res)) return;

  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      service: "mr-joker-stt-egyptian-free",
      tier: "100% Free Tier",
      models: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  }
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed", text: "" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const audioBase64 = String(body.audioBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
    const rawMime = String(body.mimeType || "audio/webm").split(";")[0].trim();
    const mimeType = /^audio\/(webm|ogg|mp4|mpeg|wav|flac|aac|x-m4a)$/i.test(rawMime) ? rawMime : "audio/webm";

    if (!audioBase64 || audioBase64.length < 200) {
      return res.status(400).json({ ok: false, error: "Empty audio payload", text: "" });
    }
    if (audioBase64.length > MAX_AUDIO_BASE64_CHARS) {
      return res.status(413).json({ ok: false, error: "Audio payload too large", text: "" });
    }

    const apiKey = geminiApiKeys()[0]; // أول مفتاح متاح من .env تلقائياً
    if (!apiKey) {
      return res.status(503).json({ ok: false, error: "GEMINI_API_KEY not configured", text: "" });
    }

    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash"];
    for (const modelName of modelsToTry) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      inlineData: {
                        mimeType,
                        data: audioBase64,
                      },
                    },
                    {
                      text: "استمع جيداً لهذا التسجيل الصوتي باللهجة المصرية (وقد يحتوي مصطلحات تقنية مثل CRM أو Supabase أو PDF أو Dark Navy أو ROI). اكتب الكلام المنطوق حرفياً كنص نظيف فقط بدون أي شرح أو علامات تنصيص أو ترجمة. إذا كان الصوت صامتاً أو ضوضاء فقط بدون كلام مفهوم، أرجع نصاً فارغاً تماماً.",
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 256,
                thinkingConfig: { thinkingLevel: "minimal" },
              },
            }),
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        if (!gRes.ok) continue;

        const json = await gRes.json();
        const parts = json?.candidates?.[0]?.content?.parts || [];
        const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
        const transcript = String(textPart?.text || "")
          .replace(/^["'«»\s]+|["'«»\s]+$/g, "")
          .trim();

        return res.status(200).json({
          ok: true,
          tier: "free",
          model: modelName,
          text: transcript,
        });
      } catch (_) {
        clearTimeout(timer);
      }
    }

    return res.status(502).json({ ok: false, error: "STT transcription failed", text: "" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "STT error", text: "" });
  }
}
