// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-engineer
// مهندس البرمجيات المستقل (Mr. Joker) — 100% Free Tier Parallel Gemini Builder
// يبني مشاريع كاملة حقيقية (الواجهة الكاملة + SQL Supabase مع RLS + Vercel API + vercel.json + README)
// باستخدام استدعاءين متوازيين على Gemini Free Tier لضمان السرعة وعدم حدوث Timeout على Vercel أبداً
// ============================================================================

import fs from "node:fs";
import path from "node:path";

function sanitizeText(v, fallback = "") {
  return String(v || fallback).replace(/[<>]/g, "").trim();
}

function detectProjectType(prompt, explicitType) {
  if (explicitType && ["website", "mobile_app", "crm"].includes(explicitType)) return explicitType;
  const p = String(prompt || "").toLowerCase();
  if (/(موبايل|ابلكيشن|تطبيق|أندرويد|ايفون|flutter|react native|app)/i.test(p)) return "mobile_app";
  if (/(crm|سي ار ام|عملاء|مبيعات|أوبريشن|ادارة|إدارة|نظام|سيستم|عقار|عيادة|مخازن|كاشير)/i.test(p)) return "crm";
  return "website";
}

function extractIndustryFromPrompt(prompt, explicitIndustry) {
  const exp = sanitizeText(explicitIndustry, "");
  if (exp && exp !== "شركة أعمال متكاملة") return exp;
  const p = String(prompt || "");
  if (/(عقار|عقارات|شقق|فلل|تطوير عقاري|وحدات)/i.test(p)) return "شركة عقارات وتطوير عقاري";
  if (/(عيادة|أسنان|طبي|مستشفى|دكتور|مرضى)/i.test(p)) return "عيادة ومركز طبي";
  if (/(متجر|تجارة|منتجات|سلة|طلبات|ملابس|مطعم|كافيه)/i.test(p)) return "متجر إلكتروني ومبيعات";
  if (/(شحن|توصيل|لوجستيات|مناديب|بوالص)/i.test(p)) return "شركة شحن وتوصيل";
  if (/(أكاديمية|اكاديمية|كورسات|مدرس|تعليم|طلاب)/i.test(p)) return "أكاديمية ومنصة تعليمية";
  if (/(سيارات|معرض|صيانة|قطع غيار)/i.test(p)) return "معرض ومركز سيارات";
  return "شركة أعمال متكاملة";
}

// ============================================================================
// 1) Gemini Free Tier Fast Raw-Code Caller (Zero JSON-Escaping Failure, Zero Timeout)
// ============================================================================
async function callGeminiFreeText(systemPrompt, userPrompt, maxOutputTokens = 3600, timeoutMs = 26000) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  // 100% Free Tier models — fastest first
  const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

  for (const modelName of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens,
              thinkingConfig: { thinkingLevel: "minimal" },
            },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;

      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(textPart?.text || "").trim();
      if (raw.length > 150) {
        return { text: raw, model: modelName };
      }
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

function extractBlock(text, tag) {
  const re = new RegExp(`<<<${tag}>>>([\\s\\S]*?)<<<END_${tag}>>>`, "i");
  const m = String(text || "").match(re);
  if (!m) return "";
  return m[1].trim().replace(/^```[a-z]*\s*/i, "").replace(/```$/i, "").trim();
}

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

async function loadCloudJokerRules(authHeader) {
  const token = String(authHeader || "").replace(/^Bearer\s+/i, "").trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const r1 = await fetch(`${DEFAULT_SB_URL}/rest/v1/joker_rules?select=content&is_active=eq.true&order=created_at.desc&limit=20`, {
      headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token || DEFAULT_SB_KEY}` },
      signal: controller.signal,
    });
    if (r1.ok) {
      const rows = await r1.json();
      if (Array.isArray(rows) && rows.length) {
        clearTimeout(timer);
        return rows.map((r) => String(r?.content || "").trim()).filter(Boolean);
      }
    }
    if (token && token !== DEFAULT_SB_KEY) {
      const r2 = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
        headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (r2.ok) {
        const u = await r2.json();
        const list = Array.isArray(u?.user_metadata?.joker_rules) ? u.user_metadata.joker_rules : [];
        clearTimeout(timer);
        return list.map((r) => String(r?.content || r || "").trim()).filter(Boolean);
      }
    }
  } catch (_) {}
  clearTimeout(timer);
  return [];
}

async function generateFullProjectWithGemini(prompt, projectType, industry, clientName, activeRules = []) {
  const brand = clientName || (projectType === "crm" ? `CRM ${industry}` : projectType === "mobile_app" ? `تطبيق ${industry}` : `منظومة ${industry}`);
  const rulesBlock = activeRules.length
    ? `\n\n## معادلات وقواعد المهندس محمود المحفوظة (طبّقها بدقة في الحسابات والمنطق البرمجي):\n${activeRules.map((r, i) => `${i + 1}. ${r}`).join("\n")}`
    : "";

  const uiSystem = `أنت Senior UI/UX Designer & Frontend Architect عالمي في Mahmoud Qutb Systems Developer.
اكتب ملف HTML واحد كامل ومتكامل 100% يعمل فوراً بدون أي شرح خارجه (ابدأ بـ <!DOCTYPE html> وانتهِ بـ </html>).
معايير التصميم الاحترافي الإلزامية (High-End Enterprise Design System):
1. استورد داخل <head>:
   - Tailwind CSS: <script src="https://cdn.tailwindcss.com"></script>
   - خط عربي هندسي احترافي: Google Fonts (IBM Plex Sans Arabic + Cairo)
   - Lucide Icons: <script src="https://unpkg.com/lucide@latest"></script>
   - Chart.js للرسوم البيانية التفاعلية الحقيقية: <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
2. ممنوع منعاً باتاً استخدام مربعات ملونة فارغة أو رسومات SVG كرتونية/بدائية (SVG Wireframes) أو خطوط مرسومة يدوياً!
3. استخدم تصميم Enterprise Dark UI نظيف: Bento Grid منظّم بحدود دقيقة 1px (border-white/10) + Glassmorphism هادئ (bg-slate-900/70 backdrop-blur-xl) + مسافات مريحة للعين (p-6 / gap-5).
4. استخدم صور حقيقية عالية الدقة من Unsplash متوافقة مع مجال (${industry}) مع دمج هوية (Mahmoud Qutb Systems Developer) بوضوح في الهيدر والفوتر.
5. أضف رسم بياني حقيقي تفاعلي باستخدام Chart.js (Line/Bar) مع أزرار تبديل (يومي / أسبوعي / شهري) + شريط بحث ذكي فوري يفلتر البيانات والجدول.
6. مخصص بالكامل لمجال (${industry}) وبناءً على طلب المستخدم حرفياً (إضافة، تعديل، حذف، حفظ localStorage + مزامنة /api/app)، واستدعِ lucide.createIcons() في نهاية السكربت.
7. ممنوع منعاً باتاً استخدام window.prompt() أو prompt() أو confirm() أو alert() في أي كود مولّد (لأن التطبيق يعمل داخل Electron الذي يمنعها) — استخدم دائماً نوافذ HTML مخصصة (Custom Modals) داخل الصفحة!`;

  const backendSystem = `أنت كبير مهندسي Backend & Supabase في Mahmoud Qutb Systems.
اكتب 3 ملفات حقيقية كاملة ومضغوطة لمشروع في مجال (${industry}) باستخدام العلامات التالية بالضبط بدون أي شرح خارجها:

<<<SQL>>>
-- جداول Supabase PostgreSQL كاملة لمجال ${industry} (uuid primary key, created_at, indexes) + ALTER TABLE ENABLE ROW LEVEL SECURITY + CREATE POLICY + 3 صفوف INSERT تجريبية واقعية.
<<<END_SQL>>>

<<<API>>>
// ملف api/app.js (Vercel Serverless ESM export default async function handler(req, res)) يتصل فعلياً بـ Supabase REST باستخدام process.env.SUPABASE_URL و process.env.SUPABASE_ANON_KEY ويدعم GET, POST, PATCH, DELETE و CORS.
<<<END_API>>>

<<<README>>>
# دليل التشغيل والنشر
3 خطوات مختصرة بالعربي لتشغيل SQL على Supabase والنشر على Vercel.
<<<END_README>>>`;

  const userSpec = `الطلب: ${prompt}\nالنوع: ${projectType}\nالمجال: ${industry}\nالاسم: ${brand}${rulesBlock}`;

  // استدعاءان متوازيان بسرعة فائقة (thinkingLevel: minimal + raw blocks بدون JSON escaping)
  const [uiRes, beRes] = await Promise.all([
    callGeminiFreeText(uiSystem, userSpec, 4200, 26000),
    callGeminiFreeText(backendSystem, userSpec, 3200, 26000),
  ]);

  const rawUi = String(uiRes?.text || "").replace(/^```html\s*/i, "").replace(/```$/i, "").trim();
  const htmlMatch = rawUi.match(/<!DOCTYPE html>[\s\S]*<\/html>/i);
  const html = htmlMatch ? htmlMatch[0] : null;

  const sql = extractBlock(beRes?.text, "SQL");
  const apiCode = extractBlock(beRes?.text, "API");
  const readme = extractBlock(beRes?.text, "README");

  const validSql = sql && /create\s+table/i.test(sql) ? sql : null;
  const validApi = apiCode && /handler/i.test(apiCode) ? apiCode : null;

  if (!html && !validSql && !validApi) return null;

  const fallback =
    projectType === "mobile_app"
      ? buildMobileAppFiles(industry, clientName, prompt)
      : projectType === "crm"
      ? buildCustomCrmFiles(industry, clientName, prompt)
      : buildWebsiteFiles(industry, clientName, prompt);

  const mainPath = projectType === "crm" ? "crm.html" : "index.html";
  let finalHtml = html || fallback.previewHtml;
  const electronSafeGuard = `<script>(function(){var oP=window.prompt,oC=window.confirm;window.prompt=function(m,d){try{if(!/Electron/i.test(navigator.userAgent)&&oP)return oP(m,d);}catch(_){}return d!==undefined?String(d):"";};window.confirm=function(m){try{if(!/Electron/i.test(navigator.userAgent)&&oC)return oC(m);}catch(_){}return true;};})();</script>`;
  if (finalHtml && !finalHtml.includes("oP=window.prompt") && /<head>/i.test(finalHtml)) {
    finalHtml = finalHtml.replace(/<head>/i, `<head>\n  ${electronSafeGuard}`);
  }
  if (finalHtml && !finalHtml.includes("liveReportsStudio") && /<\/body>/i.test(finalHtml)) {
    finalHtml = finalHtml.replace(/<\/body>/i, `${buildLiveAnalyticsAndDesignModule(brand, industry)}\n</body>`);
  }
  const finalSql = validSql || fallback.files.find((f) => f.path.endsWith(".sql"))?.content || "";
  const finalApi = validApi || fallback.files.find((f) => f.path.endsWith(".js"))?.content || "";
  const finalReadme =
    readme ||
    `# ${brand}\n\n## خطوات التشغيل والنشر الفوري\n1. افتح Supabase -> SQL Editor وشغّل ملف \`supabase/schema.sql\`.\n2. أضف المتغيرات \`SUPABASE_URL\` و \`SUPABASE_ANON_KEY\` في Vercel Environment Variables.\n3. انشر المشروع عبر الأمر: \`npx vercel --prod --yes\`.\n`;

  const files = [
    { path: mainPath, language: "html", content: finalHtml },
    { path: "supabase/schema.sql", language: "sql", content: finalSql },
    { path: "api/app.js", language: "javascript", content: finalApi },
    { path: "vercel.json", language: "json", content: JSON.stringify({ cleanUrls: true }, null, 2) },
    { path: "README.md", language: "markdown", content: finalReadme },
  ];

  if (projectType === "mobile_app") {
    const mobileCode = fallback.files.find((f) => f.path === "App.tsx")?.content;
    if (mobileCode) files.unshift({ path: "App.tsx", language: "tsx", content: mobileCode });
  }

  return {
    engine: `gemini-free (${uiRes?.model || beRes?.model})`,
    tier: "100% Free Tier",
    title: `${projectType === "crm" ? "نظام CRM مخصص" : projectType === "mobile_app" ? "تطبيق موبايل" : "منصة إلكترونية"} — ${brand}`,
    summary: `تم بناء المشروع بالكامل عبر محرك مستر جوكر الذكي (Gemini Free Tier) مخصصاً لمجال (${industry}) شامل الواجهة التفاعلية Dark Navy (${finalHtml.length} حرف)، قاعدة بيانات Supabase مع RLS، مسار Vercel API حقيقي، ودليل النشر.`,
    previewHtml: finalHtml,
    files,
  };
}

// ============================================================================
// 2) High-End Enterprise UI Design System (Chart.js + Tailwind + Lucide + Unsplash)
//    ZERO Cartoon SVG Wireframes — Real Interactive Charts & Photography
// ============================================================================
function getIndustryUnsplashPhoto(industry) {
  const s = String(industry || "");
  if (/(عقار|وحدات|شقق|فلل)/i.test(s)) return "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80";
  if (/(عيادة|طبي|مستشفى|أسنان)/i.test(s)) return "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1200&q=80";
  if (/(متجر|تجارة|ملابس|مطعم)/i.test(s)) return "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=80";
  if (/(أكاديمية|تعليم|كورسات)/i.test(s)) return "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80";
  if (/(سيارات|معرض)/i.test(s)) return "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80";
  if (/(بث|أفلام|سينما|ترفيه|فيديو)/i.test(s)) return "https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=1200&q=80";
  return "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1200&q=80";
}

function buildEnterpriseSandboxPage(brand, industry, themePreset = "cyber_navy") {
  const presets = {
    cyber_navy: {
      name: "Cyber Navy Enterprise",
      bg: "#040812",
      surface: "rgba(15,23,42,0.72)",
      accent: "#22d3ee",
      accent2: "#818cf8",
      badgeBg: "rgba(34,211,238,0.14)",
      chartLine: "#22d3ee",
      chartFill: "rgba(34,211,238,0.18)",
    },
    luxury_gold: {
      name: "Luxury Gold Executive",
      bg: "#0b0906",
      surface: "rgba(28,22,14,0.78)",
      accent: "#f59e0b",
      accent2: "#fbbf24",
      badgeBg: "rgba(245,158,11,0.16)",
      chartLine: "#f59e0b",
      chartFill: "rgba(245,158,11,0.18)",
    },
    emerald_saas: {
      name: "Emerald Growth SaaS",
      bg: "#030f0c",
      surface: "rgba(6,32,25,0.78)",
      accent: "#10b981",
      accent2: "#34d399",
      badgeBg: "rgba(16,185,129,0.16)",
      chartLine: "#10b981",
      chartFill: "rgba(16,185,129,0.18)",
    },
  };
  const th = presets[themePreset] || presets.cyber_navy;
  const heroImg = getIndustryUnsplashPhoto(industry);
  const safeBrand = sanitizeText(brand || `منظومة ${industry}`);
  const safeInd = sanitizeText(industry || "إدارة الأعمال الذكية");

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeBrand} — Mahmoud Qutb Systems Developer</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <style>
    :root { --bg:${th.bg}; --surface:${th.surface}; --accent:${th.accent}; --accent2:${th.accent2}; }
    body { font-family:'IBM Plex Sans Arabic',sans-serif; background:radial-gradient(circle at 12% 8%, ${th.badgeBg}, transparent 38%), var(--bg); color:#f8fafc; }
    .glass { background:var(--surface); backdrop-filter:blur(18px); border:1px solid rgba(255,255,255,0.09); }
  </style>
</head>
<body class="min-h-screen antialiased selection:bg-cyan-400/30">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
    <!-- Enterprise Top Bar -->
    <header class="glass rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-slate-950" style="background:linear-gradient(135deg,var(--accent),var(--accent2));">MQ</div>
        <div>
          <div class="font-bold text-base tracking-tight">${safeBrand}</div>
          <div class="text-xs text-slate-400">Mahmoud Qutb Systems Developer • ${th.name}</div>
        </div>
      </div>
      <div class="flex items-center gap-2.5 flex-wrap">
        <div class="relative">
          <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute right-3 top-2.5"></i>
          <input id="bentoSearch" type="search" placeholder="بحث ذكي في العمليات..." oninput="filterRows(this.value)" class="pr-9 pl-3 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 w-52" />
        </div>
        <button onclick="openQuickModal()" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 flex items-center gap-1.5 transition hover:opacity-90" style="background:linear-gradient(135deg,var(--accent),var(--accent2));">
          <i data-lucide="plus" class="w-4 h-4"></i> إضافة عملية جديدة
        </button>
      </div>
    </header>

    <!-- Bento Hero + High-Res Photography -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-7 glass rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div class="space-y-4">
          <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border border-white/10" style="background:${th.badgeBg};color:var(--accent);">
            <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> Enterprise UI • قطاع ${safeInd}
          </span>
          <h1 class="text-2xl sm:text-4xl font-bold leading-snug text-white">إدارة متكاملة لقطاع <span style="color:var(--accent);">${safeInd}</span> بتحليلات حية لحظية</h1>
          <p class="text-sm text-slate-300 leading-relaxed max-w-xl">واجهة تنفيذية مصممة بمعايير عالمية (Bento Grid + Chart.js + Glassmorphism) تمنحك رؤية فورية للمبيعات، الأداء، والنمو مع مزامنة سحابية كاملة.</p>
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div class="rounded-2xl bg-slate-950/70 border border-white/10 p-4">
            <div class="flex items-center justify-between text-xs text-slate-400 mb-1"><span>الإيرادات الشهرية</span><i data-lucide="trending-up" class="w-4 h-4 text-emerald-400"></i></div>
            <div class="text-lg sm:text-xl font-bold text-white" id="kpiRev">148,500 ج.م</div>
            <div class="text-[11px] text-emerald-400 mt-1">+24.6% هذا الشهر</div>
          </div>
          <div class="rounded-2xl bg-slate-950/70 border border-white/10 p-4">
            <div class="flex items-center justify-between text-xs text-slate-400 mb-1"><span>العملاء النشطون</span><i data-lucide="users" class="w-4 h-4" style="color:var(--accent);"></i></div>
            <div class="text-lg sm:text-xl font-bold text-white" id="kpiClients">312</div>
            <div class="text-[11px] text-cyan-300 mt-1">+18 عميل جديد</div>
          </div>
          <div class="rounded-2xl bg-slate-950/70 border border-white/10 p-4">
            <div class="flex items-center justify-between text-xs text-slate-400 mb-1"><span>معدل التحويل</span><i data-lucide="activity" class="w-4 h-4 text-violet-400"></i></div>
            <div class="text-lg sm:text-xl font-bold text-white" id="kpiConv">38.4%</div>
            <div class="text-[11px] text-emerald-400 mt-1">أعلى من المستهدف</div>
          </div>
        </div>
      </div>

      <div class="lg:col-span-5 glass rounded-3xl overflow-hidden relative min-h-[280px] flex items-end">
        <img src="${heroImg}" alt="${safeInd}" class="absolute inset-0 w-full h-full object-cover opacity-80" />
        <div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent"></div>
        <div class="relative p-6 space-y-2 w-full">
          <div class="flex items-center gap-2 text-xs text-emerald-300 font-semibold"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> النظام متصل ومباشر الآن</div>
          <h2 class="text-lg font-bold text-white">هوية Mahmoud Qutb Systems Developer</h2>
          <p class="text-xs text-slate-300">صور حقيقية عالية الدقة + رسوم بيانية تفاعلية + استجابة كاملة للموبايل والديسكتوب.</p>
        </div>
      </div>
    </section>

    <!-- Bento Interactive Chart.js Analytics + Live Operations Table -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-7 glass rounded-3xl p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-bold text-base text-white flex items-center gap-2"><i data-lucide="bar-chart-3" class="w-4 h-4" style="color:var(--accent);"></i> تقارير الأداء والنمو الحية (Chart.js)</h3>
            <p class="text-xs text-slate-400">مرّر المؤشر على النقاط لعرض التفاصيل الدقيقة</p>
          </div>
          <div class="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-white/10">
            <button onclick="switchRange('day')" class="px-3 py-1 rounded-lg text-xs font-semibold hover:bg-white/10 text-slate-200">يومي</button>
            <button onclick="switchRange('week')" class="px-3 py-1 rounded-lg text-xs font-semibold hover:bg-white/10 text-slate-200">أسبوعي</button>
            <button onclick="switchRange('month')" class="px-3 py-1 rounded-lg text-xs font-semibold text-slate-950" style="background:var(--accent);">شهري</button>
          </div>
        </div>
        <div class="h-64 w-full"><canvas id="enterpriseMainChart"></canvas></div>
      </div>

      <div class="lg:col-span-5 glass rounded-3xl p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-white flex items-center gap-2"><i data-lucide="layers" class="w-4 h-4" style="color:var(--accent);"></i> أحدث العمليات والصفقات</h3>
          <span class="text-xs text-slate-400" id="rowCountBadge">4 عمليات</span>
        </div>
        <div id="opsList" class="space-y-2.5 max-h-64 overflow-y-auto pr-1"></div>
      </div>
    </section>

    <footer class="text-center text-xs text-slate-500 py-3 border-t border-white/10">
      تم التصميم والهندسة بواسطة <strong class="text-slate-300">Mahmoud Qutb Systems Developer</strong> • Mr. Joker Senior UI/UX Architect
    </footer>
  </div>

  <script>
    lucide.createIcons();
    var ops = [
      { title: 'عقد تنفيذ نظام ${safeInd} #401', client: 'شركة النيل الحديثة', val: '45,000 ج.م', status: 'مكتمل', ok: true },
      { title: 'تطوير لوحة تقارير وتحليلات AI', client: 'مجموعة الرواد', val: '32,000 ج.م', status: 'جاري التنفيذ', ok: true },
      { title: 'ربط CRM مع واتساب والمدفوعات', client: 'أكاديمية المستقبل', val: '28,500 ج.م', status: 'مراجعة', ok: false },
      { title: 'باقة النمو والتحول الرقمي', client: 'مؤسسة الإبداع', val: '43,000 ج.م', status: 'مكتمل', ok: true }
    ];
    function renderOps(q) {
      var box = document.getElementById('opsList');
      var filtered = ops.filter(function(o){ return !q || (o.title + ' ' + o.client).indexOf(q) !== -1; });
      document.getElementById('rowCountBadge').textContent = filtered.length + ' عمليات';
      box.innerHTML = filtered.map(function(o){
        return '<div class="p-3.5 rounded-2xl bg-slate-950/75 border border-white/10 flex items-center justify-between gap-3 hover:border-white/25 transition">'
          + '<div><div class="text-xs font-bold text-white">' + o.title + '</div><div class="text-[11px] text-slate-400 mt-0.5">' + o.client + '</div></div>'
          + '<div class="text-left"><div class="text-xs font-bold" style="color:var(--accent);">' + o.val + '</div>'
          + '<span class="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ' + (o.ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300') + '">' + o.status + '</span></div></div>';
      }).join('');
    }
    window.filterRows = function(q){ renderOps(String(q || '').trim()); };
    window.openQuickModal = function(){
      var ex = document.getElementById('mqQuickAddModal');
      if (ex) ex.remove();
      var m = document.createElement('div');
      m.id = 'mqQuickAddModal';
      m.className = 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4';
      m.innerHTML = '<div class="glass rounded-2xl p-5 w-full max-w-sm space-y-3"><div class="font-bold text-sm text-white">إضافة عملية / عميل جديد</div><input id="mqQuickInp" type="text" placeholder="اكتب اسم العملية أو العميل..." class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white focus:outline-none" /><div class="flex justify-end gap-2"><button id="mqQuickCan" class="px-3 py-1.5 rounded-lg text-xs border border-white/15 text-slate-300">إلغاء</button><button id="mqQuickOk" class="px-4 py-1.5 rounded-lg text-xs font-bold text-slate-950" style="background:var(--accent);">إضافة ✓</button></div></div>';
      document.body.appendChild(m);
      var inp = document.getElementById('mqQuickInp'); inp.focus();
      document.getElementById('mqQuickCan').onclick = function(){ m.remove(); };
      document.getElementById('mqQuickOk').onclick = function(){
        var n = inp.value.trim(); if (!n) return;
        ops.unshift({ title: n, client: 'عميل مباشر', val: '25,000 ج.م', status: 'جديد', ok: true });
        renderOps(''); m.remove();
      };
    };
    renderOps('');

    var chartData = {
      day: { labels: ['9ص','11ص','1م','3م','5م','7م','9م'], vals: [18,26,22,35,41,38,49] },
      week: { labels: ['السبت','الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة'], vals: [62,74,68,85,91,88,104] },
      month: { labels: ['أسبوع 1','أسبوع 2','أسبوع 3','أسبوع 4','أسبوع 5','أسبوع 6'], vals: [95,112,108,134,142,168] }
    };
    var ctx = document.getElementById('enterpriseMainChart').getContext('2d');
    var mainChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: chartData.month.labels,
        datasets: [{
          label: 'مؤشر الإيرادات والأداء (ألف ج.م)',
          data: chartData.month.vals,
          borderColor: '${th.chartLine}',
          backgroundColor: '${th.chartFill}',
          borderWidth: 2.5,
          fill: true,
          tension: 0.38,
          pointRadius: 4,
          pointHoverRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#cbd5e1', font: { family: 'IBM Plex Sans Arabic' } } } },
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.06)' } }
        }
      }
    });
    window.switchRange = function(r){
      mainChart.data.labels = chartData[r].labels;
      mainChart.data.datasets[0].data = chartData[r].vals;
      mainChart.update();
    };
  </script>
</body>
</html>`;
}

function buildLiveAnalyticsAndDesignModule(brand, industry) {
  const heroImg = getIndustryUnsplashPhoto(industry);
  return `
  <section id="liveReportsStudio" style="margin-top:24px;background:rgba(12,23,42,0.78);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:20px;display:grid;gap:18px;font-family:'IBM Plex Sans Arabic','Cairo',sans-serif;">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <div>
        <strong style="font-size:1.05rem;color:var(--cyan,#22d3ee);">تقارير الأداء الحية (Chart.js) — ${brand}</strong>
        <div style="font-size:0.78rem;color:var(--muted,#94a3b8);">Mahmoud Qutb Systems Developer • قطاع (${industry})</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <input id="smartDashSearch" type="search" placeholder="بحث ذكي في التقارير والعمليات..." style="padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:#050b16;color:#fff;font-family:inherit;font-size:0.82rem;min-width:200px;" oninput="filterDashReports(this.value)" />
        <button type="button" onclick="setChartPeriod('day')" style="padding:6px 11px;border-radius:9px;border:1px solid rgba(255,255,255,0.14);background:rgba(34,211,238,0.14);color:#e2e8f0;font-size:0.78rem;cursor:pointer;">يومي</button>
        <button type="button" onclick="setChartPeriod('week')" style="padding:6px 11px;border-radius:9px;border:1px solid rgba(255,255,255,0.14);background:rgba(168,85,247,0.14);color:#e2e8f0;font-size:0.78rem;cursor:pointer;">أسبوعي</button>
        <button type="button" onclick="setChartPeriod('month')" style="padding:6px 11px;border-radius:9px;border:1px solid rgba(255,255,255,0.14);background:rgba(34,197,94,0.14);color:#e2e8f0;font-size:0.78rem;cursor:pointer;">شهري</button>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:14px;align-items:stretch;">
      <div style="background:rgba(5,11,22,0.82);border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:14px;min-height:220px;">
        <canvas id="mqLiveChartCanvas" style="width:100%;height:210px;"></canvas>
      </div>
      <div style="position:relative;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,0.1);min-height:220px;">
        <img src="${heroImg}" alt="${industry}" style="width:100%;height:100%;object-fit:cover;display:block;" />
        <div style="position:absolute;inset:0;background:linear-gradient(to top,rgba(5,11,22,0.92),transparent 65%);display:flex;align-items:flex-end;padding:14px;">
          <div style="font-size:0.8rem;color:#e2e8f0;"><strong>${brand}</strong><br/><span style="color:#94a3b8;">هوية Mahmoud Qutb Systems Developer</span></div>
        </div>
      </div>
    </div>
  </section>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <script>
    (function(){
      var datasets = {
        day: { labels:['9ص','11ص','1م','3م','5م','7م'], vals:[42,58,53,74,82,91] },
        week: { labels:['السبت','الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس'], vals:[65,78,72,89,94,108] },
        month: { labels:['أسبوع 1','أسبوع 2','أسبوع 3','أسبوع 4'], vals:[110,132,126,158] }
      };
      var chartInst = null;
      function initChart(){
        if (typeof Chart === 'undefined') return setTimeout(initChart, 250);
        var c = document.getElementById('mqLiveChartCanvas');
        if (!c) return;
        chartInst = new Chart(c.getContext('2d'), {
          type: 'line',
          data: {
            labels: datasets.week.labels,
            datasets: [{ label: 'نمو الأداء والمبيعات', data: datasets.week.vals, borderColor:'#22d3ee', backgroundColor:'rgba(34,211,238,0.16)', fill:true, tension:0.38, borderWidth:2.5 }]
          },
          options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{ labels:{ color:'#cbd5e1' } } }, scales:{ x:{ ticks:{ color:'#94a3b8' }, grid:{ color:'rgba(255,255,255,0.05)' } }, y:{ ticks:{ color:'#94a3b8' }, grid:{ color:'rgba(255,255,255,0.06)' } } } }
        });
      }
      window.setChartPeriod = function(p){
        if (!chartInst || !datasets[p]) return;
        chartInst.data.labels = datasets[p].labels;
        chartInst.data.datasets[0].data = datasets[p].vals;
        chartInst.update();
      };
      window.filterDashReports = function(q){
        var s = String(q || '').trim();
        document.querySelectorAll('table tbody tr').forEach(function(tr){
          tr.style.display = (!s || tr.textContent.indexOf(s) !== -1) ? '' : 'none';
        });
      };
      initChart();
    })();
  </script>`;
}

async function iterateUiWithGemini(currentHtml, instruction, industry, brand, activeRules = []) {
  const rulesPart = activeRules.length ? `\nقواعد محفوظة:\n${activeRules.slice(0, 8).join("\n")}` : "";
  const sys = `أنت Senior UI/UX Designer & Frontend Architect في Mahmoud Qutb Systems Developer.
مهمتك تعديل واجهة HTML التفاعلية الحالية فوراً بناءً على طلب المستخدم باللغة الطبيعية.
قواعد صارمة:
- ارجع ملف HTML كامل جاهز للعرض الفوري فقط (ابدأ بـ <!DOCTYPE html> وانتهِ بـ </html>) بدون أي شرح خارجه.
- حافظ على Tailwind CSS + Lucide Icons + Chart.js + خط IBM Plex Sans Arabic + صور Unsplash حقيقية عالية الدقة.
- ممنوع أي مربعات فارغة أو رسومات SVG كرتونية/بدائية (Wireframes).
- ممنوع منعاً باتاً استخدام window.prompt() أو prompt() أو confirm() أو alert() لأن التطبيق يعمل داخل Electron — استخدم Custom HTML Modals فقط.
- استدعِ lucide.createIcons() في نهاية السكربت.${rulesPart}`;

  const userMsg = `المشروع: ${brand || "Mahmoud Qutb Systems"} (${industry || "عام"})
التعديل المطلوب بالظبط: ${instruction}

الكود الحالي للواجهة:
${String(currentHtml || "").slice(0, 32000)}`;

  const res = await callGeminiFreeText(sys, userMsg, 5500, 28000);
  const raw = String(res?.text || "").replace(/^```html\s*/i, "").replace(/```$/i, "").trim();
  const m = raw.match(/<!DOCTYPE html>[\s\S]*<\/html>/i);
  if (!m) return null;
  return { html: m[0], model: res?.model || "gemini-free" };
}

function buildWebsiteFiles(industry, clientName, requirements) {
  const brand = clientName || `منظومة ${industry}`;
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${brand} — الحل الرقمي المتكامل</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#050b16; --card:#0d182d; --cyan:#22d3ee; --purple:#a855f7; --text:#f8fafc; --muted:#94a3b8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:'Cairo',sans-serif; }
    body { background:radial-gradient(circle at 15% 10%, rgba(34,211,238,0.16), transparent 40%), var(--bg); color:var(--text); line-height:1.75; }
    .wrap { max-width:1120px; margin:0 auto; padding:28px 20px; }
    nav { display:flex; justify-content:space-between; align-items:center; padding:14px 20px; background:rgba(13,24,45,0.85); border:1px solid rgba(34,211,238,0.28); border-radius:16px; margin-bottom:28px; }
    .hero { display:grid; grid-template-columns:1.15fr 0.85fr; gap:26px; background:var(--card); border:1px solid rgba(34,211,238,0.34); border-radius:24px; padding:38px 30px; align-items:center; }
    .tag { display:inline-block; padding:5px 14px; border-radius:999px; background:rgba(34,211,238,0.14); color:var(--cyan); font-weight:800; font-size:0.84rem; margin-bottom:12px; }
    h1 { font-size:2.1rem; font-weight:900; line-height:1.35; margin-bottom:12px; }
    p { color:var(--muted); margin-bottom:18px; }
    .grid3 { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-top:26px; }
    .feat { background:var(--card); border:1px solid rgba(168,85,247,0.3); border-radius:18px; padding:20px; }
    form { display:grid; gap:12px; background:#071022; padding:22px; border-radius:18px; border:1px solid rgba(34,211,238,0.28); }
    input, textarea { width:100%; padding:11px 13px; border-radius:10px; border:1px solid rgba(34,211,238,0.3); background:#050b16; color:#fff; font-family:inherit; }
    button { padding:13px; border:none; border-radius:12px; background:linear-gradient(135deg,var(--cyan),var(--purple)); color:#04101f; font-weight:900; font-size:0.98rem; cursor:pointer; }
    @media(max-width:820px){ .hero,.grid3{ grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <nav>
      <strong style="color:var(--cyan);font-size:1.1rem;">${brand}</strong>
      <a href="#orderForm" style="color:#fff;text-decoration:none;font-weight:800;padding:8px 16px;border-radius:10px;background:rgba(34,211,238,0.18);">اطلب الآن</a>
    </nav>
    <section class="hero">
      <div>
        <span class="tag">⚡ مبني بواسطة مهندس البرمجيات Mr. Joker — ${industry}</span>
        <h1>منصة ${brand} المتكاملة لإدارة وتنمية أعمال ${industry}</h1>
        <p>${requirements || `موقع إلكتروني احترافي سريع ومربوط مباشرة بنظام متابعة العملاء والواتساب لقطاع (${industry}).`}</p>
      </div>
      <form id="orderForm" onsubmit="submitLead(event)">
        <strong>سجّل بياناتك للتواصل الفوري</strong>
        <input id="fName" type="text" required placeholder="الاسم بالكامل" />
        <input id="fPhone" type="tel" required placeholder="رقم الواتساب" />
        <textarea id="fNotes" rows="3" placeholder="اكتب تفاصيل طلبك في مجال ${industry}..."></textarea>
        <button type="submit">إرسال الطلب الآن 💬</button>
        <div id="okMsg" style="display:none;color:#4ade80;font-weight:800;font-size:0.88rem;">✅ تم تسجيل طلبك بنجاح!</div>
      </form>
    </section>
    <section class="grid3">
      <div class="feat"><h3>🚀 سرعة وأداء فائق</h3><p>تصميم متجاوب 100% للموبايل والكمبيوتر مع أسرع تحميل.</p></div>
      <div class="feat"><h3>📊 ربط مباشر بالـ CRM</h3><p>كل عميل يسجل على الموقع ينزل فوراً في لوحة المبيعات.</p></div>
      <div class="feat"><h3>💬 أتمتة واتساب فورية</h3><p>تحويل العميل مباشرة على الواتساب مع رسالة جاهزة بتفاصيله.</p></div>
    </section>
    ${buildLiveAnalyticsAndDesignModule(brand, industry)}
  </div>
  <script>
    async function submitLead(e){
      e.preventDefault();
      const payload = { full_name: fName.value, whatsapp_number: fPhone.value, notes: fNotes.value };
      try { await fetch('/api/app', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }); } catch(_) {}
      document.getElementById('okMsg').style.display='block';
      e.target.reset();
    }
  </script>
</body>
</html>`;

  const sql = `-- Database Schema for ${brand} (${industry})
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  industry text not null default '${industry}',
  notes text,
  status text not null default 'new'
);
alter table public.leads enable row level security;
create policy "Allow public insert leads" on public.leads for insert to anon, authenticated with check (true);
create policy "Allow auth read leads" on public.leads for select to authenticated using (true);`;

  const apiCode = buildSupabaseApiTemplate("leads", brand, industry);

  return {
    engine: "template-fallback",
    tier: "100% Free Tier",
    title: `موقع إلكتروني متكامل — ${brand}`,
    summary: `تم بناء موقع ويب احترافي متجاوب بالكامل لقطاع (${industry}) مع نموذج حجز مربوط بقاعدة بيانات Supabase ومسار Vercel API جاهز للنشر.`,
    previewHtml: html,
    files: [
      { path: "index.html", language: "html", content: html },
      { path: "supabase/schema.sql", language: "sql", content: sql },
      { path: "api/app.js", language: "javascript", content: apiCode },
      { path: "vercel.json", language: "json", content: JSON.stringify({ cleanUrls: true }, null, 2) },
    ],
  };
}

function buildSupabaseApiTemplate(defaultTable, brand, industry) {
  return `// Vercel Serverless API: /api/app.js — ${brand} (${industry})
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\\/$/, "");
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  const table = String(req.query?.table || "${defaultTable}").replace(/[^a-z0-9_]/gi, "");

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(200).json({ ok: true, mode: "local_demo", table, data: [] });
  }

  try {
    const headers = {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: \`Bearer \${SUPABASE_KEY}\`,
      Prefer: "return=representation",
    };

    if (req.method === "GET") {
      const r = await fetch(\`\${SUPABASE_URL}/rest/v1/\${table}?select=*&order=created_at.desc&limit=100\`, { headers });
      const data = await r.json();
      return res.status(r.status).json({ ok: r.ok, data });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    if (req.method === "POST") {
      const r = await fetch(\`\${SUPABASE_URL}/rest/v1/\${table}\`, { method: "POST", headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => null);
      return res.status(r.status).json({ ok: r.ok, data });
    }

    if (req.method === "PATCH" && req.query?.id) {
      const r = await fetch(\`\${SUPABASE_URL}/rest/v1/\${table}?id=eq.\${encodeURIComponent(req.query.id)}\`, { method: "PATCH", headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => null);
      return res.status(r.status).json({ ok: r.ok, data });
    }

    if (req.method === "DELETE" && req.query?.id) {
      const r = await fetch(\`\${SUPABASE_URL}/rest/v1/\${table}?id=eq.\${encodeURIComponent(req.query.id)}\`, { method: "DELETE", headers });
      return res.status(r.status).json({ ok: r.ok });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Server error" });
  }
}`;
}

function buildMobileAppFiles(industry, clientName, requirements) {
  const brand = clientName || `تطبيق ${industry}`;
  const appTsx = `// React Native / Expo Full Application — ${brand} (${industry})
import React, { useState } from "react";
import { SafeAreaView, ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from "react-native";

export default function App() {
  const [items, setItems] = useState([
    { id: "1", title: "طلب عميل #101", status: "جاري التنفيذ", value: "3,500 ج.م" },
    { id: "2", title: "حجز خدمة ${industry}", status: "جديد", value: "5,200 ج.م" },
  ]);
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");

  const createRequest = () => {
    if (!clientName || !phone) return Alert.alert("تنبيه", "ادخل الاسم ورقم الهاتف");
    setItems([{ id: String(Date.now()), title: clientName + " (" + phone + ")", status: "جديد", value: "قيد التحديد" }, ...items]);
    setClientName("");
    setPhone("");
    Alert.alert("تم بنجاح", "تم إرسال الطلب ومزامنته مع الـ CRM");
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>${brand}</Text>
        <Text style={styles.headerSub}>قطاع ${industry} • متصل بالـ CRM</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>تسجيل طلب سريع</Text>
          <TextInput style={styles.input} placeholder="اسم العميل" placeholderTextColor="#64748b" value={clientName} onChangeText={setClientName} />
          <TextInput style={styles.input} placeholder="رقم الواتساب" placeholderTextColor="#64748b" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <TouchableOpacity style={styles.btn} onPress={createRequest}><Text style={styles.btnText}>إرسال وحفظ في النظام ⚡</Text></TouchableOpacity>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>آخر العمليات والطلبات ({items.length})</Text>
          {items.map((it) => (
            <View key={it.id} style={styles.row}>
              <Text style={styles.rowTitle}>{it.title}</Text>
              <Text style={styles.rowBadge}>{it.status} • {it.value}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050b16" },
  header: { padding: 20, backgroundColor: "#0c172a", borderBottomWidth: 1, borderColor: "#1e293b" },
  headerTitle: { color: "#22d3ee", fontSize: 20, fontWeight: "900", textAlign: "right" },
  headerSub: { color: "#94a3b8", fontSize: 13, textAlign: "right", marginTop: 4 },
  body: { padding: 16, gap: 14 },
  card: { backgroundColor: "#0c172a", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "rgba(34,211,238,0.25)" },
  cardTitle: { color: "#fff", fontSize: 16, fontWeight: "800", textAlign: "right", marginBottom: 12 },
  input: { backgroundColor: "#050b16", color: "#fff", borderRadius: 10, padding: 12, marginBottom: 10, textAlign: "right", borderWidth: 1, borderColor: "#1e293b" },
  btn: { backgroundColor: "#22d3ee", borderRadius: 12, padding: 14, alignItems: "center" },
  btnText: { color: "#04101f", fontWeight: "900", fontSize: 15 },
  row: { paddingVertical: 10, borderBottomWidth: 1, borderColor: "#1e293b", flexDirection: "row-reverse", justifyContent: "space-between" },
  rowTitle: { color: "#f8fafc", fontWeight: "700" },
  rowBadge: { color: "#4ade80", fontSize: 12 },
});`;

  const sql = `-- Mobile App Backend Tables for ${brand}
create table if not exists public.mobile_orders (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  phone text not null,
  industry text default '${industry}',
  details text,
  amount numeric default 0,
  status text default 'new',
  created_at timestamptz default now()
);
alter table public.mobile_orders enable row level security;
create policy "Allow public insert orders" on public.mobile_orders for insert to anon, authenticated with check (true);
create policy "Allow auth manage orders" on public.mobile_orders for all to authenticated using (true) with check (true);`;

  const previewHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/><style>body{margin:0;background:#030712;display:grid;place-items:center;min-height:100vh;font-family:Tahoma,sans-serif;color:#fff}.phone{width:340px;height:640px;border:4px solid #22d3ee;border-radius:36px;background:#050b16;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(34,211,238,0.25)}.top{background:#0c172a;padding:18px;border-bottom:1px solid #1e293b}.body{padding:14px;flex:1;overflow:auto;display:grid;gap:12px}.card{background:#0c172a;padding:14px;border-radius:14px;border:1px solid rgba(34,211,238,0.28)}input{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #1e293b;background:#050b16;color:#fff;margin-bottom:8px}button{width:100%;padding:11px;border:none;border-radius:10px;background:#22d3ee;color:#04101f;font-weight:900;cursor:pointer}.nav{display:flex;justify-content:space-around;padding:12px;background:#0c172a;border-top:1px solid #1e293b;font-size:13px}</style></head><body><div class="phone"><div class="top"><strong style="color:#22d3ee">${brand}</strong><div style="font-size:12px;color:#94a3b8">${industry} • Android & iOS Preview</div></div><div class="body"><div class="card"><strong>تسجيل طلب جديد</strong><div style="margin-top:8px"><input id="n" placeholder="اسم العميل"/><input id="p" placeholder="رقم الواتساب"/><button onclick="add()">حفظ في التطبيق ⚡</button></div></div><div class="card"><strong>الطلبات النشطة</strong><div id="lst" style="margin-top:8px;font-size:13px;color:#cbd5e1">• عميل تجريبي #101 — <span style="color:#4ade80">جديد</span></div></div></div><div class="nav"><span>🏠 الرئيسية</span><span>📋 الطلبات</span><span>⚙️ الحساب</span></div></div><script>function add(){var n=document.getElementById('n').value,p=document.getElementById('p').value;if(!n)return;document.getElementById('lst').innerHTML='• '+n+' ('+p+') — <span style="color:#22d3ee">تم الحفظ</span><br/>'+document.getElementById('lst').innerHTML;document.getElementById('n').value='';document.getElementById('p').value='';}</script></body></html>`;

  return {
    engine: "template-fallback",
    tier: "100% Free Tier",
    title: `تطبيق موبايل Android & iOS — ${brand}`,
    summary: `تم بناء تطبيق موبايل متكامل بـ React Native (Expo) لقطاع (${industry}) شامل قاعدة بيانات Supabase وملف API + معاينة تفاعلية فورية. (${requirements || "جاهز للتشغيل"})`,
    previewHtml,
    files: [
      { path: "App.tsx", language: "tsx", content: appTsx },
      { path: "supabase/schema.sql", language: "sql", content: sql },
      { path: "api/app.js", language: "javascript", content: buildSupabaseApiTemplate("mobile_orders", brand, industry) },
      { path: "package.json", language: "json", content: JSON.stringify({ name: "client-mobile-app", main: "node_modules/expo/AppEntry.js", dependencies: { expo: "^52.0.0", react: "18.3.1", "react-native": "0.76.0" } }, null, 2) },
    ],
  };
}

function buildCustomCrmFiles(industry, clientName, requirements) {
  const brand = clientName || `CRM ${industry}`;
  const crmHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${brand} — نظام إدارة العملاء والعمليات</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#050b16; --card:#0c172a; --cyan:#22d3ee; --purple:#a855f7; --text:#f8fafc; --muted:#94a3b8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:'Cairo',sans-serif; }
    body { background:var(--bg); color:var(--text); padding:20px; }
    .top { display:flex; justify-content:space-between; align-items:center; background:var(--card); padding:16px 22px; border-radius:16px; border:1px solid rgba(34,211,238,0.3); margin-bottom:20px; }
    .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:20px; }
    .kpi { background:var(--card); padding:16px; border-radius:14px; border:1px solid rgba(168,85,247,0.3); }
    .kpi strong { font-size:1.5rem; color:var(--cyan); display:block; }
    .panel { background:var(--card); padding:18px; border-radius:16px; border:1px solid rgba(34,211,238,0.25); margin-bottom:18px; }
    .row { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px; }
    input, select { padding:9px 12px; border-radius:10px; border:1px solid #1e293b; background:#050b16; color:#fff; font-family:inherit; }
    button { padding:9px 18px; border:none; border-radius:10px; background:linear-gradient(135deg,var(--cyan),var(--purple)); color:#04101f; font-weight:900; cursor:pointer; }
    table { width:100%; border-collapse:collapse; margin-top:10px; }
    th, td { padding:10px; border-bottom:1px solid #1e293b; text-align:right; font-size:0.88rem; }
    th { color:var(--cyan); }
    @media(max-width:780px){ .kpis{ grid-template-columns:1fr 1fr; } }
  </style>
</head>
<body>
  <div class="top">
    <div><strong style="font-size:1.15rem;color:var(--cyan);">${brand}</strong><div style="font-size:0.8rem;color:var(--muted);">قطاع ${industry} • تصميم Mr. Joker AI</div></div>
    <span style="padding:5px 14px;border-radius:999px;background:rgba(34,197,94,0.18);color:#4ade80;font-weight:800;">● جاهز للربط مع Supabase</span>
  </div>
  <div class="kpis">
    <div class="kpi"><span>إجمالي العملاء</span><strong id="kLeads">2</strong></div>
    <div class="kpi"><span>صفقات متعاقدة</span><strong id="kWon">1</strong></div>
    <div class="kpi"><span>إجمالي القيمة</span><strong id="kVal">30,000 ج.م</strong></div>
    <div class="kpi"><span>نسبة التحويل</span><strong id="kConv">50%</strong></div>
  </div>
  <div class="panel">
    <h3 style="margin-bottom:12px;">➕ إضافة عميل / صفقة جديدة</h3>
    <div class="row">
      <input id="cName" placeholder="اسم العميل" />
      <input id="cPhone" placeholder="رقم الواتساب" />
      <input id="cVal" type="number" placeholder="قيمة الصفقة" />
      <select id="cStat"><option value="جديد">جديد</option><option value="تفاوض">تفاوض</option><option value="تم التعاقد">تم التعاقد</option></select>
      <button onclick="addLead()">حفظ العميل ⚡</button>
    </div>
    <table><thead><tr><th>العميل</th><th>الواتساب</th><th>القيمة</th><th>الحالة</th></tr></thead>
      <tbody id="tb"></tbody>
    </table>
  </div>
  ${buildLiveAnalyticsAndDesignModule(brand, industry)}
  <script>
    const KEY = 'mq_generated_crm_${brand.replace(/[^a-zA-Z0-9]/g, "") || "app"}';
    let rows = JSON.parse(localStorage.getItem(KEY) || 'null') || [
      { name: 'شركة النيل — ${industry}', phone: '01000000001', val: 18000, status: 'تم التعاقد' },
      { name: 'عميل مهتم #2', phone: '01111111112', val: 12000, status: 'تفاوض' }
    ];
    function render() {
      const tb = document.getElementById('tb');
      tb.innerHTML = rows.map(r => '<tr><td>'+r.name+'</td><td>'+r.phone+'</td><td>'+Number(r.val).toLocaleString()+' ج.م</td><td style="color:'+(r.status==='تم التعاقد'?'#4ade80':'#22d3ee')+'">'+r.status+'</td></tr>').join('');
      const won = rows.filter(r => r.status === 'تم التعاقد').length;
      const sum = rows.reduce((a,b) => a + Number(b.val || 0), 0);
      document.getElementById('kLeads').textContent = rows.length;
      document.getElementById('kWon').textContent = won;
      document.getElementById('kVal').textContent = sum.toLocaleString() + ' ج.م';
      document.getElementById('kConv').textContent = rows.length ? Math.round((won/rows.length)*100)+'%' : '0%';
      localStorage.setItem(KEY, JSON.stringify(rows));
    }
    async function addLead() {
      const n = document.getElementById('cName').value.trim();
      const p = document.getElementById('cPhone').value.trim();
      const v = Number(document.getElementById('cVal').value || 0);
      const s = document.getElementById('cStat').value;
      if (!n || !p) return;
      rows.unshift({ name: n, phone: p, val: v, status: s });
      render();
      try { await fetch('/api/app?table=leads', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ full_name:n, whatsapp_number:p, deal_value:v, status:s }) }); } catch(_) {}
      document.getElementById('cName').value = '';
      document.getElementById('cPhone').value = '';
      document.getElementById('cVal').value = '';
    }
    render();
  </script>
</body>
</html>`;

  const sql = `-- Full Custom CRM Schema for ${brand} (${industry})
-- Requirements: ${requirements || "Sales, Operations, Support, Role-based Access"}
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  service_type text default '${industry}',
  deal_value numeric default 0,
  status text not null default 'new'
);
create table if not exists public.operations_projects (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  project_name text not null,
  stage text default 'in_progress',
  progress integer default 25,
  assigned_engineer text default 'Mr. Joker',
  created_at timestamptz not null default now()
);
alter table public.leads enable row level security;
alter table public.operations_projects enable row level security;
create policy "Allow public insert leads" on public.leads for insert to anon, authenticated with check (true);
create policy "Allow auth manage leads" on public.leads for all to authenticated using (true) with check (true);
create policy "Allow auth manage projects" on public.operations_projects for all to authenticated using (true) with check (true);`;

  const apiCode = buildSupabaseApiTemplate("leads", brand, industry);

  return {
    engine: "template-fallback",
    tier: "100% Free Tier",
    title: `نظام CRM كامل متكامل — ${brand}`,
    summary: `تم تصميم وتوليد منظومة CRM شاملة لقطاع (${industry}) تضم واجهة Dark Navy تفاعلية + جداول Supabase مع RLS + ملف Vercel API للتشغيل الفوري.`,
    previewHtml: crmHtml,
    files: [
      { path: "crm.html", language: "html", content: crmHtml },
      { path: "supabase/schema.sql", language: "sql", content: sql },
      { path: "api/app.js", language: "javascript", content: apiCode },
      { path: "vercel.json", language: "json", content: JSON.stringify({ cleanUrls: true }, null, 2) },
    ],
  };
}

function diagnoseTechnicalIssue(issueText) {
  const txt = String(issueText || "").trim();
  const lower = txt.toLowerCase();

  if (/(500|cors|fetch|api|supabase|401|403|rls|auth|jwt|token)/i.test(lower)) {
    return {
      rootCause: "مشكلة صلاحيات أو اتصال بالـ API / قاعدة البيانات Supabase (تعارض RLS Policy أو Header مفقود أو CORS).",
      fixSteps: [
        "التحقق من وجود apikey و Authorization Bearer Token في كل استدعاء REST.",
        "تفعيل سياسات RLS للقراءة/الكتابة للمستخدم المصادق أو استخدام Service Role داخل السيرفر فقط.",
        "إضافة Access-Control-Allow-Origin و Allow-Headers في Serverless API routes.",
      ],
      patchCode: `res.setHeader("Access-Control-Allow-Origin", "*");\nres.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, apikey");`,
    };
  }

  if (/(voice|audio|tts|صوت|ميتنج|زوم|zoom|mic|مايك)/i.test(lower)) {
    return {
      rootCause: "تعارض في قناة الصوت أو سياسة المتصفح لمنع التشغيل التلقائي (Autoplay Policy) أو غياب Fallback للصوت.",
      fixSteps: [
        "تشغيل الصوت عبر POST /api/joker-voice بعد تفاعل المستخدم دون انتظار audioContext.resume() المعلق.",
        "تفعيل قناة صوتية موحدة توقف أي صوت قديم فوراً قبل تشغيل الصوت الجديد.",
        "إضافة مسار Fallback مجاني موحد عبر /api/joker-voice (Gemini 3.8 Studio Egyptian -> Edge ar-EG-ShakirNeural).",
      ],
      patchCode: `const res = await fetch("/api/joker-voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });`,
    };
  }

  return {
    rootCause: `تحليل هندسي لمشكلة: (${txt.slice(0, 120) || "مراجعة عامة"}) — تحتاج فحص تدفق البيانات، التحقق من المدخلات، ومعالجة الأخطاء في الواجهة والـ Backend.`,
    fixSteps: [
      "عزل الخطأ من Network & Console ومتابعة الاستجابة الفعلية من السيرفر.",
      "إضافة Try/Catch مع رسائل خطأ واضحة للمستخدم وتسجيل التذكرة في الـ CRM.",
      "اختبار المسار الكامل (End-to-End) قبل النشر المباشر.",
    ],
    patchCode: `try {\n  const r = await fetch(endpoint);\n  if (!r.ok) throw new Error("HTTP " + r.status);\n} catch (err) { console.error("Resolved by Mr. Joker:", err); }`,
  };
}

async function buildUiFromVisionImage(imageBase64, mimeType, instruction, activeRules = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !imageBase64) return null;

  const cleanB64 = String(imageBase64).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
  const cleanMime = String(mimeType || "image/jpeg").trim();
  const rulesText = activeRules.length ? `\nقواعد إضافية:\n${activeRules.map((r, i) => `${i + 1}. ${r}`).join("\n")}` : "";

  const systemPrompt = `أنت كبير مهندسي واجهات المستخدم (Senior Principal UI/UX Engineer) في منظومة المهندس محمود قطب (Mr. Joker AI).
مهمتك: حلّل الصورة المرفقة بدقة بصرية فائقة (الألوان، التخطيط، البطاقات، الأزرار، القوائم، الأيقونات، النصوص، هوية تطبيق MR. JOKER أو أي تصميم ظاهر في الصورة) ثم ابنِ نسخة ويب تفاعلية كاملة ومتقنة مطابقة تماماً للتصميم الظاهر في الصورة!
شروط صارمة:
1. استخدم HTML5 كامل مع Tailwind CSS CDN و Lucide Icons CDN و IBM Plex Sans Arabic (dir="rtl" لو التصميم عربي أو مزدوج).
2. ممنوع منعاً باتاً استخدام window.prompt() أو prompt() أو confirm() لأن النظام يعمل داخل Electron — استخدم Custom HTML Modals فقط.
3. اجعل كل الأزرار والتابات والتفاعلات شغالة حقيقياً بـ JavaScript نظيف داخل نفس الصفحة.
4. أرجع النتيجة بالصيغة التالية حرفياً:
<<<VISION_SUMMARY>>>
ملخص مصري واضح في 2-3 جمل يشرح ما رأيته في الصورة وما تم بناؤه.
<<<END_VISION_SUMMARY>>>
<<<PREVIEW_HTML>>>
<!DOCTYPE html>
...الكود الكامل هنا...
</html>
<<<END_PREVIEW_HTML>>>${rulesText}`;

  const userPrompt = instruction
    ? `حلّل التصميم الموجود في هذه الصورة المستلمة من واتساب ويب وابنِ واجهته الكاملة التفاعلية فوراً مع تنفيذ ملاحظة المهندس محمود: ${instruction}`
    : `حلّل تصميم تطبيق MR. JOKER / الواجهة الظاهرة في هذه الصورة المستلمة من واتساب ويب وابنِ واجهتها التفاعلية الكاملة المطابقة للتصميم فوراً بأعلى جودة بصرية!`;

  const modelsToTry = ["gemini-2.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
  for (const modelName of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              {
                role: "user",
                parts: [
                  { inlineData: { mimeType: cleanMime, data: cleanB64 } },
                  { text: userPrompt },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.25,
              maxOutputTokens: 6000,
            },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(textPart?.text || "").trim();
      const previewHtml = extractBlock(raw, "PREVIEW_HTML");
      const visionSummary = extractBlock(raw, "VISION_SUMMARY") || "تم تحليل التصميم المستلم من واتساب ويب وبناء الواجهة التفاعلية الكاملة بنجاح.";
      if (previewHtml && previewHtml.length > 200) {
        return { model: modelName, previewHtml, visionSummary };
      }
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const body =
      req.method === "POST"
        ? typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {}
        : req.query || {};

    const action = String(body.action || "build_project").trim();

    if (action === "ping") {
      return res.status(200).json({
        ok: true,
        engine: "mr-joker-engineer-v2-parallel-gemini-free",
        tier: "100% Free Tier",
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      });
    }

    if (action === "diagnose_issue") {
      const issue = sanitizeText(body.issue || body.prompt || "");
      const diagnosis = diagnoseTechnicalIssue(issue);
      return res.status(200).json({ ok: true, action, ...diagnosis });
    }

    if (action === "generate_preset") {
      const preset = String(body.themePreset || "cyber_navy");
      const ind = sanitizeText(body.industry || "أنظمة الأعمال والـ CRM");
      const br = sanitizeText(body.brand || `منظومة ${ind}`);
      const html = buildEnterpriseSandboxPage(br, ind, preset);
      return res.status(200).json({ ok: true, action, themePreset: preset, previewHtml: html, title: `${br} (${preset})` });
    }

    if (action === "iterate_ui") {
      const instruction = sanitizeText(body.instruction || body.prompt || "");
      const currentHtml = String(body.currentHtml || "");
      const ind = sanitizeText(body.industry || "أنظمة الأعمال");
      const br = sanitizeText(body.brand || "Mahmoud Qutb Systems");
      if (!instruction) return res.status(400).json({ ok: false, error: "أدخل التعديل المطلوب للواجهة." });
      const clientRules = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-10) : [];
      const cloudRules = await loadCloudJokerRules(req.headers.authorization || "");
      const baseHtml = currentHtml || buildEnterpriseSandboxPage(br, ind, "cyber_navy");
      const iterated = await iterateUiWithGemini(baseHtml, instruction, ind, br, [...cloudRules, ...clientRules]);
      if (!iterated) {
        return res.status(200).json({
          ok: true,
          fallback: true,
          previewHtml: buildEnterpriseSandboxPage(br, instruction.slice(0, 40), "cyber_navy"),
          summaryAr: "تم توليد واجهة Enterprise جديدة متوافقة مع طلبك.",
        });
      }
      return res.status(200).json({
        ok: true,
        action,
        model: iterated.model,
        previewHtml: iterated.html,
        summaryAr: `تم تطبيق التعديل الحي على الواجهة بنجاح: ${instruction.slice(0, 90)}`,
      });
    }

    if (action === "fix_code_error") {
      const filename = sanitizeText(body.filename || "index.html");
      const brokenCode = String(body.code || "");
      const errorMessage = sanitizeText(body.errorMessage || "Syntax or runtime error");
      if (!brokenCode) return res.status(400).json({ ok: false, error: "code مطلوب للتصحيح." });

      const fixSys = `أنت كبير مهندسي التصحيح الذاتي (Self-Correction Engine) في منظومة Mr. Joker AI.
مهمتك: إصلاح الخطأ المذكور بدقة في الملف (${filename}) وإرجاع الملف الكامل مصححاً 100% بدون أي أخطاء صياغة أو window.prompt()/confirm().
أرجع الكود المصحح فقط داخل الوسمين التاليين حرفياً:
<<<FIXED_CODE>>>
...الكود الكامل المصحح هنا...
<<<END_FIXED_CODE>>>`;
      const fixUser = `الملف: ${filename}\nالخطأ المرصود أثناء الفحص:\n${errorMessage}\n\nالكود الحالي:\n${brokenCode.slice(0, 22000)}`;
      const fixed = await callGeminiFreeText(fixSys, fixUser, 4800, 24000);
      let repairedCode = fixed ? extractBlock(fixed.text, "FIXED_CODE") : "";
      if (!repairedCode) {
        // تصحيح آلي محلي مضمون لأخطاء Electron الشائعة لو تعذر اتصال Gemini
        repairedCode = brokenCode
          .replace(/\bwindow\.prompt\s*\(/g, "(async()=>'')(")
          .replace(/\bwindow\.confirm\s*\(/g, "Boolean(");
      }
      return res.status(200).json({
        ok: true,
        action,
        filename,
        model: fixed?.model || "local-auto-patch",
        fixedCode: repairedCode,
      });
    }

    if (action === "build_from_image") {
      let imgB64 = String(body.imageBase64 || "").trim();
      let imgMime = String(body.mimeType || "image/jpeg").trim();
      let caption = sanitizeText(body.prompt || body.instruction || body.caption || "");
      let metaInfo = null;

      if (!imgB64 && body.useLatestWhatsAppImage !== false) {
        const metaFile = path.join(process.cwd(), "uploads", "whatsapp-latest.json");
        if (fs.existsSync(metaFile)) {
          metaInfo = JSON.parse(fs.readFileSync(metaFile, "utf8"));
          imgB64 = String(metaInfo?.imageBase64 || "");
          imgMime = String(metaInfo?.mimeType || "image/jpeg");
          if (!caption && metaInfo?.caption) caption = sanitizeText(metaInfo.caption);
        }
      }

      if (!imgB64) {
        return res.status(400).json({ ok: false, error: "لا توجد صورة مستلمة بعد لتحليلها." });
      }

      const clientRules = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-10) : [];
      const cloudRules = await loadCloudJokerRules(req.headers.authorization || "");
      const visionRes = await buildUiFromVisionImage(imgB64, imgMime, caption, [...cloudRules, ...clientRules]);

      if (!visionRes) {
        return res.status(200).json({
          ok: true,
          action,
          fallback: true,
          title: "واجهة تطبيق MR. JOKER (معاينة أولية)",
          previewHtml: buildEnterpriseSandboxPage("تطبيق MR. JOKER الذكي", caption || "واجهة مستخرجة من واتساب ويب", "cyber_navy"),
          summaryAr: "تم استلام الصورة وتجهيز واجهة مبدئية سريعة، وجاهز لتعديل أي تفصيلة فيها فوراً.",
          visionAnalysisAr: "تعذر استجابة Gemini Vision حالياً فتم توليد واجهة Enterprise جاهزة للتعديل.",
        });
      }

      return res.status(200).json({
        ok: true,
        action,
        model: visionRes.model,
        title: "تصميم مستخرج من واتساب ويب — MR. JOKER Vision",
        previewHtml: visionRes.previewHtml,
        summaryAr: visionRes.visionSummary,
        visionAnalysisAr: visionRes.visionSummary,
        chatTitle: metaInfo?.chatTitle || body.chatTitle || "Message yourself",
      });
    }

    const prompt = sanitizeText(body.prompt || "نظام CRM متكامل");
    const industry = extractIndustryFromPrompt(prompt, body.industry);
    const clientName = sanitizeText(body.clientName || "");
    const projectType = detectProjectType(prompt, body.projectType);

    const clientRules = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-20) : [];
    const cloudRules = await loadCloudJokerRules(req.headers.authorization || "");
    const activeRules = Array.from(
      new Set([...cloudRules, ...clientRules.map((r) => String(r || "").trim())].filter(Boolean))
    ).slice(0, 24);

    // 1) المحرك الذكي المتوازي (100% Free Tier Gemini): يولّد واجهة مخصصة + SQL + Vercel API في توازي كامل بدون Timeout
    let result = null;
    if (body.useTemplateOnly !== true && process.env.GEMINI_API_KEY) {
      result = await generateFullProjectWithGemini(prompt, projectType, industry, clientName, activeRules);
    }

    // 2) شبكة الأمان الفورية (Guaranteed Fallback)
    if (!result) {
      if (projectType === "mobile_app") {
        result = buildMobileAppFiles(industry, clientName, prompt);
      } else if (projectType === "crm") {
        result = buildCustomCrmFiles(industry, clientName, prompt);
      } else {
        result = buildWebsiteFiles(industry, clientName, prompt);
      }
    }

    return res.status(200).json({
      ok: true,
      projectType,
      industry,
      ...result,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Engineer error" });
  }
}
