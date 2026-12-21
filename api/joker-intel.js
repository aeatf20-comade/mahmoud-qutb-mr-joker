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

  const cleanText = cleanHtml
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // استخراج أي أرقام أسعار ظاهرة في الصفحة
  const priceMatches = Array.from(
    cleanText.matchAll(/(\d[\d,.]*\s*(?:ج\.م|جنيه|EGP|USD|\$|ريال|SAR|درهم|AED))/gi)
  )
    .map((m) => m[1].trim())
    .slice(0, 10);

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
    textExcerpt: cleanText.slice(0, 1800),
  };
}

import { applyStrictCors, requireAdminSecret, assertSafeExternalUrl } from "./_guard.js";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

async function safeFetchHtmlFollowingRedirects(initialUrl, timeoutMs = 9000, maxRedirects = 4) {
  let currentUrl = await assertSafeExternalUrl(initialUrl);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(currentUrl, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ar,en-US;q=0.9,en;q=0.8",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      if (!loc) break;
      const resolved = new URL(loc, currentUrl).toString();
      currentUrl = await assertSafeExternalUrl(resolved);
      continue;
    }
    const html = (await res.text()).slice(0, 512 * 1024);
    return { finalUrl: currentUrl, status: res.status, html };
  }
  throw new Error("Too many redirects");
}

export async function inspectExternalUrlLive(rawUrl) {
  let targetUrl = String(rawUrl || "").trim();
  if (!targetUrl) throw new Error("Empty URL");
  if (!/^https?:\/\//i.test(targetUrl)) targetUrl = "https://" + targetUrl;
  const { finalUrl, html } = await safeFetchHtmlFollowingRedirects(targetUrl, 9500);
  return extractMetaAndStructure(html, finalUrl);
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchExternalWebLive(query, maxResults = 5) {
  const q = String(query || "").trim();
  if (!q) return { query: "", results: [] };
  const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
  const { html } = await safeFetchHtmlFollowingRedirects(ddgUrl, 8500);

  const results = [];
  const chunks = html.split(/class="[^"]*result__body[^"]*"/i).slice(1);
  for (const rawChunk of chunks) {
    if (results.length >= maxResults) break;
    const chunk = rawChunk.slice(0, 4000);
    const aMatch = chunk.match(/<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]{1,400}?)<\/a>/i);
    if (!aMatch) continue;
    let rawHref = aMatch[1] || "";
    try {
      const u = new URL(rawHref, "https://duckduckgo.com");
      const uddg = u.searchParams.get("uddg");
      if (uddg) rawHref = decodeURIComponent(uddg);
    } catch (_) {}
    if (!/^https?:\/\//i.test(rawHref)) continue;
    const snipMatch = chunk.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]{1,600}?)<\/(?:a|div|span)>/i);
    results.push({
      title: decodeHtmlEntities(aMatch[2]),
      url: rawHref,
      snippet: snipMatch ? decodeHtmlEntities(snipMatch[1]) : "",
    });
  }

  // Inspect top 2 pages in parallel for live pricing & CTA structure
  const wantsPricingOrAudit = /(سعر|اسعار|أسعار|باقات|تكلفة|منافس|شركات|price|pricing|cost)/i.test(q);
  if (wantsPricingOrAudit && results.length > 0) {
    await Promise.all(
      results.slice(0, 2).map(async (item) => {
        try {
          const inspected = await inspectExternalUrlLive(item.url);
          item.detectedPrices = inspected.detectedPrices || [];
          item.h1s = inspected.h1s || [];
          item.hasWhatsApp = inspected.features?.hasWhatsApp || false;
        } catch (_) {}
      })
    );
  }

  return { query: q, results };
}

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

    if (action === "web_search" || action === "search") {
      const q = String(body.query || body.q || body.prompt || "").trim();
      if (!q) return res.status(400).json({ ok: false, error: "يرجى إدخال نص البحث" });
      const searchOut = await searchExternalWebLive(q, Number(body.limit) || 5);
      return res.status(200).json({ ok: true, action: "web_search", ...searchOut });
    }

    if (action === "inspect_url") {
      let targetUrl = String(body.url || "").trim();
      if (!targetUrl) {
        return res.status(400).json({ ok: false, error: "يرجى إدخال رابط الموقع أو اللاندينج بيج" });
      }
      const analysis = await inspectExternalUrlLive(targetUrl);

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
