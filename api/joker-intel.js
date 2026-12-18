// ============================================================================
// 🃏 Mahmoud Qutb Systems — Mr. Joker Live Web & Landing Page Intelligence Engine
// المسار: POST/GET /api/joker-intel
// يدخل على أي لاندينج بيج أو موقع منافس، يحلل التصميم والمحتوى والأسعار، ويعمل سيرش حي
// ============================================================================

function extractMetaAndStructure(html, url) {
  const cleanHtml = String(html || "");
  const titleMatch = cleanHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : url;

  const descMatch =
    cleanHtml.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    cleanHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i) ||
    cleanHtml.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  const description = descMatch ? descMatch[1].replace(/\s+/g, " ").trim() : "غير محدد في الميتا";

  const h1s = Array.from(cleanHtml.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 4);

  const h2s = Array.from(cleanHtml.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 8);

  const buttons = Array.from(cleanHtml.matchAll(/<(?:button|a)[^>]*>([\s\S]*?)<\/(?:button|a)>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
    .filter((t) => t.length >= 3 && t.length <= 45)
    .slice(0, 10);

  const hasWhatsApp = /wa\.me|whatsapp/i.test(cleanHtml);
  const hasForm = /<form/i.test(cleanHtml);
  const hasVideo = /<video|youtube\.com|vimeo\.com/i.test(cleanHtml);
  const hasPricing = /سعر|أسعار|باقات|ج\.م|EGP|USD|\$|SAR|ريال|pricing|packages/i.test(cleanHtml);

  // استخراج أي أرقام أسعار ظاهرة في الصفحة
  const priceMatches = Array.from(
    cleanHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .matchAll(/(\d[\d,.]*\s*(?:ج\.م|جنيه|EGP|USD|\$|ريال|SAR|درهم|AED))/gi)
  )
    .map((m) => m[1].trim())
    .slice(0, 8);

  return {
    url,
    title,
    description,
    h1s,
    h2s,
    ctas: [...new Set(buttons)].slice(0, 6),
    features: {
      hasWhatsApp,
      hasForm,
      hasVideo,
      hasPricing,
    },
    detectedPrices: [...new Set(priceMatches)],
  };
}

import { applyStrictCors, requireAdminSecret, assertSafeExternalUrl } from "./_guard.js";

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireAdminSecret(req, res)) return;
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  try {
    const body =
      req.method === "POST"
        ? typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {}
        : req.query || {};

    const action = String(body.action || "inspect_url").trim();

    // Lightweight health probe for /api/joker-monitor. It must not fetch the local monitor origin,
    // because inspect_url intentionally blocks loopback/private addresses (SSRF protection).
    if (action === "health" || String(body.health || "") === "1") {
      return res.status(200).json({ ok: true, service: "mr-joker-intel", action: "health", ssrfProtected: true });
    }

    if (action === "inspect_url") {
      let targetUrl = String(body.url || "").trim();
      if (!targetUrl) {
        return res.status(400).json({ ok: false, error: "يرجى إدخال رابط الموقع أو اللاندينج بيج" });
      }
      if (!/^https?:\/\//i.test(targetUrl)) {
        targetUrl = "https://" + targetUrl;
      }

      // SSRF protection: block loopback, RFC1918, cloud metadata, non-http(s)
      try {
        targetUrl = await assertSafeExternalUrl(targetUrl);
      } catch (urlErr) {
        return res.status(400).json({ ok: false, error: `Blocked unsafe URL: ${urlErr.message}` });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      let html = "";
      try {
        const response = await fetch(targetUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
          redirect: "manual",
          signal: controller.signal,
        });
        html = (await response.text()).slice(0, 512 * 1024);
      } finally {
        clearTimeout(timer);
      }
      const analysis = extractMetaAndStructure(html, targetUrl);

      const strengths = [];
      const gaps = [];
      if (analysis.features.hasWhatsApp) strengths.push("يوجد ربط مباشر مع واتساب");
      else gaps.push("لا يوجد زر تحويل فوري لواتساب (فرصة نتفوق عليهم بربط واتساب ومستر جوكر)");

      if (analysis.features.hasForm) strengths.push("يحتوي على فورم تسجيل عملاء (Lead Capture)");
      else gaps.push("لا يحتوي على فورم تسجيل مباشر مربوط بـ CRM");

      if (analysis.features.hasVideo) strengths.push("يستخدم فيديو عرض بصري");
      else gaps.push("يفتقد لفيديو برومو تفاعلي يخطف العميل في أول 15 ثانية");

      if (analysis.features.hasPricing) strengths.push("يعرض باقات أو مؤشرات تسعير");
      else gaps.push("الأسعار غير واضحة للعميل في الصفحة");

      return res.status(200).json({
        ok: true,
        analysis,
        strengths,
        gaps,
        jokerRecommendation: `دخلت على (${analysis.title}) وفحصت اللاندينج بيج بالكامل يا هندسة. ${
          gaps.length
            ? `أهم نقطة ضعف عندهم: ${gaps.join("، ")}. نقدر نصمم لاندينج بيج أقوى منها بربط فوري مع الـ CRM والواتساب.`
            : "الصفحة منظمة، ونقدر نتفوق عليها بتصميم أسرع ونظام إدارة متكامل."
        }`,
      });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: "تعذر الدخول على الرابط أو الموقع يحجب الفحص المباشر: " + (err?.message || ""),
    });
  }
}
