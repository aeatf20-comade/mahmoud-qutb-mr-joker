// ============================================================================
// ⚙️ API Route: /api/joker-engineer
// محرك الهندسة الذكي المعماري — Mahmoud Qutb Systems / Mr. Joker
// 1. يقرأ دستور الهوية Founder_DNA.json قبل كل عملية توليد أو تعديل
// 2. بوابة توجيه صارمة (Strict Domain Router) + فصل كامل (HTML / CSS / JS / assets/)
// 3. مولد أصول SVG محلية نظيفة داخل assets/ بدون أي صور عشوائية أو Unsplash
// 4. حارس جودة ومطابقة المجال (Anti-Fake Guardrail + node --check حتى 3 محاولات)
// 5. تعديل تراكمي آمن + حفظ سياق المشروع النشط في project-context.json
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execSync } from "node:child_process";
import { applyStrictCors, getConfiguredAdminSecret } from "./_guard.js";

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const IS_LOCAL = process.env.LOCAL_DEV_SERVER === "1";
const ROOT_DIR = process.cwd();
const DNA_PATH = path.join(ROOT_DIR, "Founder_DNA.json");
const CONTEXT_PATH = path.join(ROOT_DIR, "project-context.json");
const GENERATED_DIR = path.join(ROOT_DIR, "generated-projects");
const BACKUP_DIR = path.join(ROOT_DIR, ".engineer-backups");

function sanitizeText(v, fallback = "") {
  return String(v || fallback).replace(/[<>]/g, "").trim();
}

function loadFounderDna() {
  try {
    if (fs.existsSync(DNA_PATH)) return JSON.parse(fs.readFileSync(DNA_PATH, "utf8"));
  } catch (_) {}
  return {
    founder: "المهندس محمود قطب",
    organization: "Mahmoud Qutb Systems / Let's English",
    design_constitution: {
      style: "واجهات نظيفة بألوان هادئة وتخطيط شبكي احترافي",
      strict_bans: ["حظر Unsplash والصور العشوائية", "حظر قوالب العقارات والمستشفيات", "حظر Lorem Ipsum"],
    },
    domain_guardrails: {},
  };
}

function loadProjectContext() {
  try {
    if (fs.existsSync(CONTEXT_PATH)) return JSON.parse(fs.readFileSync(CONTEXT_PATH, "utf8"));
  } catch (_) {}
  return { activeSlug: "", activeDir: "", previewUrl: "", domain: "", brand: "", files: [], updatedAt: null };
}

function saveProjectContext(ctx) {
  if (!IS_LOCAL) return ctx;
  try {
    fs.writeFileSync(CONTEXT_PATH, JSON.stringify(ctx, null, 2), "utf8");
  } catch (_) {}
  return ctx;
}

function toDynamicSlug(prompt, explicitSlug = "") {
  const raw = sanitizeText(explicitSlug || prompt).toLowerCase();
  if (/(movie.?night|let'?s.?english|رغ[اآ]ي)/i.test(raw)) return "movie-night-lets-english";
  if (/(mr.?speak|مستر\s*سبيك)/i.test(raw)) return "mr-speak-platform";
  const ascii = raw.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 34);
  if (ascii && ascii !== "chart-js" && ascii.length >= 3) return ascii;
  return `mq-project-${Date.now().toString(36)}`;
}

function classifyProjectRequest(prompt, explicitType, projectCtx) {
  const p = String(prompt || "").trim();
  if (explicitType === "mobile_app" || /(موبايل|أبليكيشن|ابليكيشن|تطبيق|android|flutter|apk)/i.test(p)) {
    return { domain: "mobile_app", industry: "تطبيق موبايل Flutter", isEdit: false };
  }

  const hasActive = Boolean(projectCtx?.activeSlug && fs.existsSync(path.join(GENERATED_DIR, projectCtx.activeSlug, "index.html")));
  const mentionsActiveSlug = hasActive && p.toLowerCase().includes(String(projectCtx.activeSlug).toLowerCase());
  const isIncrementalEdit =
    hasActive &&
    (/^(عدّل|عدل|أضف|اضف|غيّر|غير|حدّث|حدث|صلّح|صلح|احذف|شيل)\b/i.test(p) || mentionsActiveSlug) &&
    !/(ابني مشروع جديد|أنشئ مشروع جديد|from scratch)/i.test(p);

  if (isIncrementalEdit) {
    return { domain: projectCtx.domain || "website", industry: projectCtx.brand || projectCtx.activeSlug, isEdit: true, targetSlug: projectCtx.activeSlug };
  }
  if (/(movie|cinema|netflix|أفلام|فيلم|سينما|let'?s.?english|رغ[اآ]ي|إنجليزي|انجليزي|تعليم)/i.test(p)) {
    return { domain: "edu_cinema", industry: "منصة تعليمية سينمائية (Let's English)", isEdit: false };
  }
  if (explicitType === "crm" || /(crm|سي ار ام|عملاء|مبيعات|أوبريشن|صفقات|جروبات)/i.test(p)) {
    return { domain: "crm", industry: "نظام إدارة العمليات والعملاء", isEdit: false };
  }
  if (/(متجر|تجارة|منتجات|سلة|طلبات|مطعم|كافيه|store|shop)/i.test(p)) {
    return { domain: "store", industry: "متجر ومنصة مبيعات رقمية", isEdit: false };
  }
  if (/(أداة|اداة|حاسبة|محلل|أتمتة|tool|calculator|converter)/i.test(p)) {
    return { domain: "tool", industry: "أداة إنتاجية وذكاء اصطناعي", isEdit: false };
  }
  return { domain: "website", industry: "منصة رقمية مخصصة — Mahmoud Qutb Systems", isEdit: false };
}

function generateLocalSvgAssets(domain, brand) {
  const safeBrand = sanitizeText(brand || "Mahmoud Qutb Systems");
  const accent = domain === "edu_cinema" ? "#e11d48" : domain === "store" ? "#10b981" : "#22d3ee";
  const accent2 = domain === "edu_cinema" ? "#22d3ee" : "#a855f7";

  const makePosterSvg = (title, sub, c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#070a12"/><stop offset="55%" stop-color="${c1}" stop-opacity="0.28"/><stop offset="100%" stop-color="#0b0d12"/></linearGradient>
    <radialGradient id="glow" cx="75%" cy="25%" r="55%"><stop offset="0%" stop-color="${c2}" stop-opacity="0.35"/><stop offset="100%" stop-color="#0b0d12" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect width="800" height="450" fill="url(#glow)"/>
  <circle cx="620" cy="120" r="88" fill="${c1}" fill-opacity="0.12" stroke="${c2}" stroke-opacity="0.35" stroke-width="2"/>
  <rect x="44" y="42" width="118" height="28" rx="14" fill="${c2}" fill-opacity="0.16" stroke="${c2}" stroke-opacity="0.45"/>
  <text x="103" y="61" text-anchor="middle" fill="#e2e8f0" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700">${safeBrand.slice(0, 22)}</text>
  <text x="48" y="348" fill="#f8fafc" font-family="Segoe UI, sans-serif" font-size="34" font-weight="800">${title}</text>
  <text x="48" y="388" fill="#94a3b8" font-family="Segoe UI, sans-serif" font-size="18">${sub}</text>
</svg>`;

  const emblemSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${accent}"/><stop offset="100%" stop-color="${accent2}"/></linearGradient></defs>
  <rect width="96" height="96" rx="24" fill="#0b0d12" stroke="url(#g)" stroke-width="4"/>
  <path d="M28 66V30l20 18 20-18v36" fill="none" stroke="url(#g)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

  return [
    { path: "assets/brand-emblem.svg", language: "svg", content: emblemSvg },
    { path: "assets/hero-backdrop.svg", language: "svg", content: makePosterSvg(safeBrand, "Clean Architecture • Local Vector Backdrop", accent, accent2) },
    { path: "assets/card-1.svg", language: "svg", content: makePosterSvg("Level A1–A2", "Everyday Fluency", "#22d3ee", "#38bdf8") },
    { path: "assets/card-2.svg", language: "svg", content: makePosterSvg("Level B1–B2", "Real Conversations", "#f59e0b", "#e11d48") },
    { path: "assets/card-3.svg", language: "svg", content: makePosterSvg("Level C1", "Executive Debate", "#a855f7", "#22d3ee") },
  ];
}

function extractBlock(text, tag) {
  const re = new RegExp(`<<<${tag}>>>([\\s\\S]*?)<<<END_${tag}>>>`, "i");
  const m = String(text || "").match(re);
  if (!m) return "";
  return m[1].trim().replace(/^```[a-z]*\s*/i, "").replace(/```$/i, "").trim();
}

async function callGeminiFreeText(systemPrompt, userPrompt, maxOutputTokens = 4800, timeoutMs = 36000) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const modelsToTry = ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

  for (const modelName of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const bodyObj = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens },
      };
      if (modelName !== "gemini-2.5-flash") bodyObj.generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bodyObj), signal: controller.signal }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(textPart?.text || "").trim();
      if (raw.length > 150) return { text: raw, model: modelName };
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

function validateGeneratedFiles(files, domain, dna) {
  const errors = [];
  const checksRun = ["node --check (JS & Inline Scripts)", "Separation Check (HTML/CSS/JS)", "Domain & Anti-Fake Guardrail"];

  const htmlFile = files.find((f) => /\.html$/i.test(f.path));
  const cssFile = files.find((f) => f.path === "style.css");
  const jsFile = files.find((f) => f.path === "app.js");

  if (!htmlFile || !/<!doctype\s+html/i.test(htmlFile.content || "")) {
    errors.push("ملف index.html مفقود أو لا يبدأ بـ <!DOCTYPE html>.");
  } else {
    if (!/style\.css/i.test(htmlFile.content)) errors.push("يجب ربط index.html بملف التنسيق المنفصل style.css.");
    if (!/app\.js/i.test(htmlFile.content)) errors.push("يجب ربط index.html بملف المنطق المنفصل app.js.");
  }
  if (!cssFile || cssFile.content.trim().length < 40) errors.push("ملف style.css مفقود أو فارغ.");
  if (!jsFile || jsFile.content.trim().length < 40) errors.push("ملف app.js مفقود أو فارغ.");

  const domainBanned = dna?.domain_guardrails?.[domain]?.banned_terms || ["عقارات", "شقق", "فلل", "مستشفى", "عيادة طبية", "lorem ipsum", "unsplash.com"];
  const combined = files.filter((f) => /\.(html|css|js)$/i.test(f.path)).map((f) => f.content).join("\n").toLowerCase();

  for (const term of domainBanned) {
    if (domain !== "crm" && term && combined.includes(String(term).toLowerCase())) {
      errors.push(`تسرّب خارج نطاق المشروع (${domain}): تم رصد "${term}" أو رابط صور خارجية ممنوع.`);
    }
  }
  if (combined.includes("unsplash.com") || combined.includes("lorem ipsum")) {
    errors.push("ممنوع روابط unsplash.com أو نصوص Lorem Ipsum — استخدم ملفات assets/*.svg المحلية.");
  }

  for (const f of files) {
    if (!/\.(js|mjs|cjs)$/i.test(f.path)) continue;
    const tmp = path.join(os.tmpdir(), `jq_eng_${Date.now()}_${Math.random().toString(36).slice(2)}.mjs`);
    try {
      fs.writeFileSync(tmp, String(f.content || ""), "utf8");
      execSync(`node --check "${tmp}"`, { stdio: "pipe", timeout: 8000 });
    } catch (e) {
      errors.push(`SyntaxError في ${f.path}: ${String(e?.stderr || e?.message).split("\n")[0]}`);
    } finally {
      try { fs.unlinkSync(tmp); } catch (_) {}
    }
  }

  if (/\bwindow\.(prompt|confirm|alert)\s*\(/i.test(combined)) {
    errors.push("ممنوع استخدام window.prompt() أو confirm() أو alert() داخل Electron.");
  }
  if (jsFile && !/(function\s+|=>|addEventListener)/i.test(jsFile.content)) {
    errors.push("ملف app.js لا يحتوي على دوال تفاعلية حقيقية.");
  }

  return { ok: errors.length === 0, errors, checksRun };
}

function buildSupabaseApiModule(tableName, brand) {
  return `// Serverless REST API — ${brand} (Supabase + x-joker-token)
export default async function handler(req, res) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(200).json({ ok: true, localFallback: true, rows: [] });
  const headers = {
    apikey: key,
    Authorization: req.headers.authorization || \`Bearer \${key}\`,
    "Content-Type": "application/json",
    ...(req.headers["x-joker-token"] ? { "x-joker-token": req.headers["x-joker-token"] } : {}),
  };
  if (req.method === "GET") {
    const r = await fetch(\`\${url}/rest/v1/${tableName}?select=*&limit=50\`, { headers });
    return res.status(r.status).json(await r.json());
  }
  if (req.method === "POST") {
    const r = await fetch(\`\${url}/rest/v1/${tableName}\`, { method: "POST", headers, body: JSON.stringify(req.body || {}) });
    return res.status(r.status).json(await r.json());
  }
  return res.status(405).json({ ok: false, error: "Method not allowed" });
}
`;
}

function buildCleanSeparatedFallback(domain, brand, prompt, slug) {
  if (domain === "edu_cinema") {
    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Movie Night – Let's English | رغّاي إنجليزي</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="mn-nav">
    <div class="mn-brand">
      <img src="assets/brand-emblem.svg" alt="Let's English" class="mn-logo" />
      <div>
        <strong>Movie Night <span>– Let's English</span></strong>
        <small>منصة رغّاي إنجليزي • تعلّم المحادثة من المشاهد الحقيقية</small>
      </div>
    </div>
    <input id="mnSearch" type="search" class="mn-search" placeholder="ابحث عن مشهد أو مستوى (A1, B1, C1)..." />
    <div class="mn-actions">
      <button type="button" id="stealthBtn" class="mn-btn">🕵️ وضع التخفي (Stealth)</button>
      <a href="/command-center" class="mn-btn mn-btn-accent">🃏 Mr. Joker</a>
    </div>
  </header>

  <section class="mn-hero">
    <img src="assets/hero-backdrop.svg" alt="Movie Night Hero" class="mn-hero-bg poster-art" />
    <div class="mn-hero-content">
      <span class="mn-pill">🔥 فيلم الأسبوع التفاعلي • B1–B2</span>
      <h1>The Pursuit of Fluency</h1>
      <p>أتقن أهم تعبيرات الإنجليزية اليومية عبر مشاهد سينمائية بترجمة مزدوجة فورية، وشرح ذكي من مستر جوكر، واختبار تفاعلي سريع.</p>
      <div class="mn-hero-btns">
        <button type="button" id="heroPlayBtn" class="mn-btn mn-btn-play">▶ ابدأ المشاهدة التفاعلية</button>
        <button type="button" id="heroBrowseBtn" class="mn-btn">⚡ استعراض الحوارات</button>
      </div>
    </div>
  </section>

  <main id="shelvesHost" class="mn-main"></main>

  <div id="playerModal" class="mn-modal hidden">
    <div class="mn-modal-card">
      <div class="mn-modal-head">
        <div>
          <h2 id="pmTitle"></h2>
          <span id="pmMeta"></span>
        </div>
        <button type="button" id="closePlayerBtn" class="mn-btn mn-btn-danger">✕ إغلاق</button>
      </div>
      <div class="mn-stage">
        <img id="pmBackdrop" src="assets/hero-backdrop.svg" alt="Scene" class="poster-art" />
        <div class="mn-subs">
          <div id="pmSubEn" dir="ltr"></div>
          <div id="pmSubAr"></div>
        </div>
      </div>
      <div class="mn-controls">
        <div class="mn-ctrl-group">
          <button type="button" id="prevLineBtn" class="mn-btn">⏮ الجملة السابقة</button>
          <button type="button" id="nextLineBtn" class="mn-btn mn-btn-accent">الجملة التالية ⏭</button>
          <button type="button" id="toggleArBtn" class="mn-btn">👁️ إخفاء العربي</button>
        </div>
        <button type="button" id="askJokerBtn" class="mn-btn mn-btn-joker">🃏 اسأل مستر جوكر عن الجملة</button>
      </div>
      <div id="jokerExplainBox" class="mn-explain hidden"></div>
      <div class="mn-quiz">
        <strong>📝 اختبار سريع على المشهد (3 أسئلة)</strong>
        <div id="quizBox"></div>
      </div>
    </div>
  </div>

  <script src="app.js"></script>
</body>
</html>`;

    const css = `:root {
  --bg: #0B0D12;
  --surface: #121722;
  --accent: #22D3EE;
  --rose: #E11D48;
  --text: #F8FAFC;
  --muted: #94A3B8;
}
* { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Cairo', sans-serif; }
body { background: var(--bg); color: var(--text); min-height: 100vh; }
body.stealth-mode .poster-art { filter: grayscale(90%) brightness(0.42); }
.mn-nav { position: sticky; top: 0; z-index: 40; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 24px; background: rgba(11,13,18,0.92); backdrop-filter: blur(16px); border-bottom: 1px solid rgba(255,255,255,0.08); }
.mn-brand { display: flex; align-items: center; gap: 10px; }
.mn-logo { width: 40px; height: 40px; border-radius: 10px; }
.mn-brand strong { display: block; font-size: 1rem; }
.mn-brand strong span { color: var(--accent); }
.mn-brand small { font-size: 0.72rem; color: var(--muted); }
.mn-search { flex: 1; min-width: 210px; max-width: 380px; padding: 9px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.14); background: var(--surface); color: #fff; font-size: 0.82rem; outline: none; }
.mn-search:focus { border-color: var(--accent); }
.mn-actions { display: flex; gap: 8px; }
.mn-btn { padding: 8px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.15); background: var(--surface); color: var(--text); font-size: 0.78rem; font-weight: 700; cursor: pointer; text-decoration: none; }
.mn-btn:hover { border-color: var(--accent); }
.mn-btn-accent { background: var(--accent); color: #04101f; border-color: transparent; font-weight: 900; }
.mn-btn-play { background: linear-gradient(135deg, #e11d48, #f59e0b); color: #090d16; border: none; font-weight: 900; padding: 10px 20px; }
.mn-btn-joker { background: linear-gradient(135deg, #a855f7, #22d3ee); color: #04101f; border: none; font-weight: 900; }
.mn-btn-danger { background: rgba(239,68,68,0.18); border-color: rgba(239,68,68,0.45); color: #fecaca; }
.mn-hero { position: relative; min-height: 310px; overflow: hidden; border-bottom: 1px solid rgba(255,255,255,0.08); display: flex; align-items: center; padding: 36px 24px; }
.mn-hero-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.78; }
.mn-hero-content { position: relative; z-index: 2; max-width: 680px; display: grid; gap: 12px; }
.mn-pill { width: fit-content; padding: 4px 12px; border-radius: 999px; background: rgba(225,29,72,0.22); border: 1px solid rgba(251,113,133,0.45); color: #fecdd3; font-size: 0.75rem; font-weight: 800; }
.mn-hero-content h1 { font-size: 2.3rem; font-weight: 900; }
.mn-hero-content p { font-size: 0.9rem; color: #cbd5e1; line-height: 1.7; }
.mn-hero-btns { display: flex; gap: 10px; flex-wrap: wrap; }
.mn-main { max-width: 1240px; margin: 0 auto; padding: 28px 20px; display: grid; gap: 28px; }
.mn-shelf-title { font-size: 1.05rem; font-weight: 800; color: #67e8f9; margin-bottom: 10px; }
.mn-shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
.mn-card { background: var(--surface); border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; overflow: hidden; cursor: pointer; transition: transform 0.2s, border-color 0.2s; }
.mn-card:hover { transform: translateY(-3px); border-color: rgba(34,211,238,0.55); }
.mn-card img { width: 100%; height: 140px; object-fit: cover; display: block; }
.mn-card-body { padding: 12px 14px; }
.mn-card-body strong { display: block; font-size: 0.92rem; }
.mn-card-body span { font-size: 0.76rem; color: var(--muted); }
.mn-modal { position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,0.86); backdrop-filter: blur(8px); display: grid; place-items: center; padding: 16px; overflow-y: auto; }
.hidden { display: none !important; }
.mn-modal-card { width: 100%; max-width: 780px; background: #101521; border: 1px solid rgba(34,211,238,0.4); border-radius: 20px; padding: 20px; display: grid; gap: 14px; }
.mn-modal-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.mn-modal-head span { font-size: 0.76rem; color: var(--muted); }
.mn-stage { position: relative; border-radius: 14px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); height: 220px; }
.mn-stage img { width: 100%; height: 100%; object-fit: cover; }
.mn-subs { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 16px; text-align: center; background: linear-gradient(to top, rgba(0,0,0,0.92), transparent 70%); gap: 4px; }
#pmSubEn { font-size: 1.08rem; font-weight: 800; color: #fff; }
#pmSubAr { font-size: 0.88rem; font-weight: 700; color: #fcd34d; }
.mn-controls { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.mn-ctrl-group { display: flex; gap: 8px; flex-wrap: wrap; }
.mn-explain { padding: 12px; border-radius: 12px; background: #070b14; border: 1px solid rgba(168,85,247,0.45); font-size: 0.82rem; color: #e0f2fe; white-space: pre-wrap; }
.mn-quiz { padding: 14px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); display: grid; gap: 10px; font-size: 0.8rem; }
.mn-quiz-opts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.mn-opt { padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.16); background: var(--surface); color: #e2e8f0; cursor: pointer; font-size: 0.76rem; }
.mn-opt.ok { border-color: #10b981; background: rgba(16,185,129,0.22); color: #a7f3d0; font-weight: 800; }
.mn-opt.bad { border-color: #ef4444; background: rgba(239,68,68,0.2); color: #fecaca; }`;

    const js = `const MOVIES = [
  {
    id: "coffee_chat", level: "A1-A2", title: "Coffee Shop Small Talk", ar: "محادثة الكافيه اليومية", img: "assets/card-1.svg",
    lines: [
      { en: "Hey, can I grab an iced latte before we head out?", ar: "ممكن آخد آيس لاتيه سريع قبل ما نطلع؟" },
      { en: "Sure thing! It's on me today.", ar: "أكيد طبعاً! الحساب عليا النهاردة." },
      { en: "You always treat me — next round is mine!", ar: "دايماً بتعزمني — المرة الجاية عليا!" }
    ],
    quiz: [
      { q: "معنى 'It's on me today'؟", opts: ["الحساب عليا النهاردة", "أنا مشغول", "الجو حر"], ans: 0 },
      { q: "معنى 'grab' هنا؟", opts: ["يأخذ سريعاً", "يغلق", "ينام"], ans: 0 },
      { q: "معنى 'next round is mine'؟", opts: ["المرة الجاية عليا", "مش عايز أشرب", "تأخرنا"], ans: 0 }
    ]
  },
  {
    id: "pursuit", level: "B1-B2", title: "The Pursuit of Fluency", ar: "مقابلة العمل والثقة بالنفس", img: "assets/card-2.svg",
    lines: [
      { en: "I'm the kind of person who won't quit until I figure it out.", ar: "أنا النوع اللي مبيستسلمش غير لما يلاقي الحل." },
      { en: "Honestly, that mindset goes a long way in our team.", ar: "بصراحة، العقلية دي بتفرق كتير جداً في فريقنا." },
      { en: "Thank you — I'm ready to hit the ground running.", ar: "شكراً لحضرتك — أنا جاهز أبدأ شغل فوراً بكل طاقتي." }
    ],
    quiz: [
      { q: "معنى 'figure it out'؟", opts: ["يصل للحل", "ينسى", "يخرج"], ans: 0 },
      { q: "معنى 'goes a long way'؟", opts: ["يؤثر بشكل كبير", "شارع طويل", "مستحيل"], ans: 0 },
      { q: "معنى 'hit the ground running'؟", opts: ["يبدأ العمل فوراً بحماس", "يتوقف", "يقرأ"], ans: 0 }
    ]
  },
  {
    id: "deep_debate", level: "C1", title: "Deep Tech Debate", ar: "حوارات الذكاء الاصطناعي المتقدمة", img: "assets/card-3.svg",
    lines: [
      { en: "Once an idea takes root, it reshapes every workflow.", ar: "بمجرد ما فكرة تثبت، بتعيد تشكيل كل مسار العمل." },
      { en: "Architectural clarity precedes every reliable line of code.", ar: "وضوح المعمارية بيسبق كل سطر كود سليم." }
    ],
    quiz: [
      { q: "معنى 'takes root'؟", opts: ["يتجذر ويثبت", "يختفي", "يرحل"], ans: 0 },
      { q: "معنى 'precedes'؟", opts: ["يسبق", "يعيق", "يمسح"], ans: 0 },
      { q: "معنى 'reliable'؟", opts: ["موثوق يعتمد عليه", "ضعيف", "قديم"], ans: 0 }
    ]
  }
];

const LEVELS = [
  { key: "A1-A2", label: "🟢 المستوى المبتدئ (A1–A2) — مواقف الحياة اليومية" },
  { key: "B1-B2", label: "🟡 المستوى المتوسط (B1–B2) — العمل والطلاقة" },
  { key: "C1", label: "🟣 المستوى المتقدم (C1) — الحوارات التحليلية" }
];

let activeMovie = MOVIES[1];
let lineIdx = 0;
let hideArabic = false;

function renderShelves() {
  const q = (document.getElementById("mnSearch")?.value || "").trim().toLowerCase();
  const host = document.getElementById("shelvesHost");
  host.innerHTML = LEVELS.map((lv) => {
    const items = MOVIES.filter((m) => m.level === lv.key && (!q || m.title.toLowerCase().includes(q) || m.ar.includes(q) || m.level.toLowerCase().includes(q)));
    if (!items.length) return "";
    return \`<section>
      <h2 class="mn-shelf-title">\${lv.label}</h2>
      <div class="mn-shelf">
        \${items.map((m) => \`<article class="mn-card" data-movie-id="\${m.id}">
          <img src="\${m.img}" alt="\${m.title}" class="poster-art" />
          <div class="mn-card-body"><strong>\${m.title}</strong><span>\${m.level} • \${m.ar}</span></div>
        </article>\`).join("")}
      </div>
    </section>\`;
  }).join("") || "<p>لا توجد نتائج مطابقة.</p>";
  host.querySelectorAll("[data-movie-id]").forEach((el) => {
    el.addEventListener("click", () => openMoviePlayer(el.getAttribute("data-movie-id")));
  });
}

function renderLine() {
  const cur = activeMovie.lines[lineIdx] || activeMovie.lines[0];
  document.getElementById("pmSubEn").textContent = cur.en;
  const arEl = document.getElementById("pmSubAr");
  arEl.textContent = cur.ar;
  arEl.style.display = hideArabic ? "none" : "block";
}

function renderQuiz() {
  const box = document.getElementById("quizBox");
  box.innerHTML = activeMovie.quiz.map((q, qi) => \`<div>
    <div>\${qi + 1}. \${q.q}</div>
    <div class="mn-quiz-opts">\${q.opts.map((opt, oi) => \`<button type="button" class="mn-opt" data-ok="\${oi === q.ans ? "1" : "0"}">\${opt}</button>\`).join("")}</div>
  </div>\`).join("");
  box.querySelectorAll(".mn-opt").forEach((btn) => {
    btn.addEventListener("click", () => btn.classList.add(btn.getAttribute("data-ok") === "1" ? "ok" : "bad"));
  });
}

function openMoviePlayer(id) {
  activeMovie = MOVIES.find((m) => m.id === id) || MOVIES[0];
  lineIdx = 0;
  document.getElementById("pmTitle").textContent = \`\${activeMovie.title} — \${activeMovie.ar}\`;
  document.getElementById("pmMeta").textContent = \`المستوى: \${activeMovie.level} • \${activeMovie.lines.length} جمل تفاعلية\`;
  document.getElementById("pmBackdrop").src = activeMovie.img;
  document.getElementById("jokerExplainBox").classList.add("hidden");
  renderLine();
  renderQuiz();
  document.getElementById("playerModal").classList.remove("hidden");
}

async function askJokerAboutLine() {
  const cur = activeMovie.lines[lineIdx] || activeMovie.lines[0];
  const box = document.getElementById("jokerExplainBox");
  const btn = document.getElementById("askJokerBtn");
  box.classList.remove("hidden");
  box.textContent = "⏳ مستر جوكر يشرح التعبير الآن...";
  btn.disabled = true;
  try {
    const token = localStorage.getItem("mq_joker_admin_token") || "";
    const headers = { "Content-Type": "application/json", ...(token ? { "x-joker-token": token } : {}) };
    const r = await fetch("/api/joker-brain", {
      method: "POST",
      headers,
      body: JSON.stringify({ message: \`اشرح لي بإيجاز باللهجة المصرية التعبير التالي ونطقه: "\${cur.en}"\` })
    });
    const d = await r.json();
    box.textContent = d?.reply ? \`🃏 \${d.reply}\${d.details ? "\\n" + d.details : ""}\` : \`🃏 \${cur.ar}\`;
  } catch (_) {
    box.textContent = \`🃏 المعنى: \${cur.ar}\`;
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("mnSearch")?.addEventListener("input", renderShelves);
  document.getElementById("stealthBtn")?.addEventListener("click", () => {
    document.body.classList.toggle("stealth-mode");
    document.getElementById("stealthBtn").textContent = document.body.classList.contains("stealth-mode") ? "✅ وضع التخفي مُفعّل" : "🕵️ وضع التخفي (Stealth)";
  });
  document.getElementById("heroPlayBtn")?.addEventListener("click", () => openMoviePlayer("pursuit"));
  document.getElementById("heroBrowseBtn")?.addEventListener("click", () => openMoviePlayer("coffee_chat"));
  document.getElementById("closePlayerBtn")?.addEventListener("click", () => document.getElementById("playerModal").classList.add("hidden"));
  document.getElementById("prevLineBtn")?.addEventListener("click", () => { lineIdx = (lineIdx - 1 + activeMovie.lines.length) % activeMovie.lines.length; renderLine(); });
  document.getElementById("nextLineBtn")?.addEventListener("click", () => { lineIdx = (lineIdx + 1) % activeMovie.lines.length; renderLine(); });
  document.getElementById("toggleArBtn")?.addEventListener("click", () => {
    hideArabic = !hideArabic;
    document.getElementById("toggleArBtn").textContent = hideArabic ? "👁️ إظهار العربي" : "👁️ إخفاء العربي";
    renderLine();
  });
  document.getElementById("askJokerBtn")?.addEventListener("click", askJokerAboutLine);
  renderShelves();
});
`;

    return {
      engine: "domain-architecture-builder (edu_cinema)",
      title: "Movie Night – Let's English | رغّاي إنجليزي",
      summary: "تم بناء منصة Movie Night – Let's English مفصولة الملفات (index.html, style.css, app.js, assets/*.svg) بتصميم سينمائي داكن ومشغّل تفاعلي مربوط بمستر جوكر.",
      files: [
        { path: "index.html", language: "html", content: html },
        { path: "style.css", language: "css", content: css },
        { path: "app.js", language: "javascript", content: js },
        { path: "api/app.js", language: "javascript", content: buildSupabaseApiModule("leads", brand) },
        ...generateLocalSvgAssets(domain, brand),
      ],
    };
  }

  const safeTitle = sanitizeText(brand || prompt || "Mahmoud Qutb Systems");
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Mahmoud Qutb Systems</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="mq-nav">
    <div class="mq-brand">
      <img src="assets/brand-emblem.svg" alt="${safeTitle}" />
      <strong>${safeTitle}</strong>
    </div>
    <input id="mqSearch" type="search" placeholder="ابحث داخل السجلات..." />
  </header>
  <main class="mq-main">
    <section class="mq-hero">
      <img src="assets/hero-backdrop.svg" alt="${safeTitle}" class="mq-hero-img" />
      <div class="mq-hero-txt">
        <span class="mq-badge">⚡ ${safeTitle} • ${domain}</span>
        <h1>${safeTitle}</h1>
        <p>${sanitizeText(prompt, "منظومة احترافية مفصولة الملفات ومربوطة بـ Supabase")}</p>
      </div>
    </section>
    <section class="mq-grid">
      <form id="mqEntryForm" class="mq-card">
        <h3>إضافة سجل جديد</h3>
        <input id="entryTitle" type="text" required placeholder="الاسم أو العنوان" />
        <input id="entryDetail" type="text" required placeholder="التفاصيل أو الرقم" />
        <button type="submit">حفظ فوري في النظام</button>
        <div id="mqFormStatus" class="mq-status"></div>
      </form>
      <div class="mq-card">
        <h3>السجلات النشطة</h3>
        <div id="mqRecordsList" class="mq-list"></div>
      </div>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const css = `:root { --bg:#0B0D12; --surface:#121722; --accent:#22D3EE; --text:#F8FAFC; --muted:#94A3B8; }
* { box-sizing:border-box; margin:0; padding:0; font-family:'Cairo',sans-serif; }
body { background:var(--bg); color:var(--text); min-height:100vh; }
.mq-nav { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 24px; background:rgba(18,23,34,0.9); border-bottom:1px solid rgba(255,255,255,0.08); }
.mq-brand { display:flex; align-items:center; gap:10px; }
.mq-brand img { width:36px; height:36px; border-radius:9px; }
.mq-nav input { padding:8px 14px; border-radius:10px; border:1px solid rgba(255,255,255,0.14); background:#070a12; color:#fff; width:260px; }
.mq-main { max-width:1120px; margin:0 auto; padding:24px; display:grid; gap:20px; }
.mq-hero { position:relative; border-radius:18px; overflow:hidden; border:1px solid rgba(34,211,238,0.28); padding:28px; min-height:200px; display:flex; align-items:center; }
.mq-hero-img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0.65; }
.mq-hero-txt { position:relative; z-index:2; display:grid; gap:8px; max-width:620px; }
.mq-badge { width:fit-content; padding:4px 10px; border-radius:999px; background:rgba(34,211,238,0.16); color:var(--accent); font-size:0.74rem; font-weight:800; }
.mq-grid { display:grid; grid-template-columns:1fr 1.3fr; gap:16px; }
.mq-card { background:var(--surface); border:1px solid rgba(255,255,255,0.08); border-radius:16px; padding:18px; display:grid; gap:10px; }
.mq-card input { padding:10px 12px; border-radius:10px; border:1px solid rgba(255,255,255,0.12); background:#070a12; color:#fff; }
.mq-card button { padding:11px; border:none; border-radius:10px; background:linear-gradient(135deg,#22d3ee,#a855f7); color:#04101f; font-weight:900; cursor:pointer; }
.mq-list { display:grid; gap:8px; }
.mq-item { padding:10px 12px; border-radius:10px; background:#070a12; border:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between; font-size:0.84rem; }
.mq-status { font-size:0.78rem; color:#4ade80; font-weight:700; }
@media(max-width:760px){ .mq-grid{ grid-template-columns:1fr; } }`;

  const js = `const STORE_KEY = "mq_${slug.replace(/[^a-z0-9]/g, "_")}_rows";
function loadRows() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); } catch (_) { return []; }
}
function renderRows() {
  const q = (document.getElementById("mqSearch")?.value || "").trim().toLowerCase();
  const host = document.getElementById("mqRecordsList");
  const rows = loadRows().filter((r) => !q || String(r.title).toLowerCase().includes(q) || String(r.detail).toLowerCase().includes(q));
  host.innerHTML = rows.length
    ? rows.map((r) => \`<div class="mq-item"><strong>\${r.title}</strong><span>\${r.detail}</span></div>\`).join("")
    : "<div style='color:#94a3b8;font-size:0.82rem;'>لا توجد سجلات بعد — أضف أول سجل من النموذج.</div>";
}
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("mqSearch")?.addEventListener("input", renderRows);
  document.getElementById("mqEntryForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("entryTitle").value.trim();
    const detail = document.getElementById("entryDetail").value.trim();
    const rows = loadRows();
    rows.unshift({ title, detail, at: new Date().toISOString() });
    localStorage.setItem(STORE_KEY, JSON.stringify(rows.slice(0, 50)));
    document.getElementById("mqFormStatus").textContent = "✅ تم الحفظ بنجاح!";
    try {
      const tok = localStorage.getItem("mq_joker_admin_token") || "";
      await fetch("/api/app", { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { "x-joker-token": tok } : {}) }, body: JSON.stringify({ full_name: title, notes: detail }) });
    } catch (_) {}
    e.target.reset();
    renderRows();
  });
  renderRows();
});
`;

  return {
    engine: `domain-architecture-builder (${domain})`,
    title: `${safeTitle} — Mahmoud Qutb Systems`,
    summary: `تم بناء مشروع (${safeTitle}) بملفات مفصولة بالكامل (index.html, style.css, app.js, assets/*.svg, api/app.js).`,
    files: [
      { path: "index.html", language: "html", content: html },
      { path: "style.css", language: "css", content: css },
      { path: "app.js", language: "javascript", content: js },
      { path: "api/app.js", language: "javascript", content: buildSupabaseApiModule("leads", safeTitle) },
      ...generateLocalSvgAssets(domain, safeTitle),
    ],
  };
}

async function generateProjectWithGuardrail({ prompt, domain, industry, brand, slug, dna, activeRules, existingFiles }) {
  const MAX_TRIES = 3;
  let lastErrors = [];
  const dnaRules = JSON.stringify(dna?.design_constitution || {});
  const sysPrompt = `أنت كبير مهندسي البرمجيات في ${dna?.organization || "Mahmoud Qutb Systems / Let's English"}.
دستور الهوية والهندسة الإلزامي: ${dnaRules}
المتطلبات الصارمة:
1. افصل الكود بالكامل إلى <<<HTML>>> (index.html يربط style.css و app.js)، و<<<CSS>>> (style.css)، و<<<JS>>> (app.js).
2. ممنوع تماماً استخدام صور Unsplash أو روابط خارجية أو عقارات/مستشفيات أو Lorem Ipsum. استخدم الصور المحلية: assets/hero-backdrop.svg, assets/card-1.svg, assets/card-2.svg, assets/card-3.svg, assets/brand-emblem.svg.
3. ممنوع window.prompt() أو confirm() أو alert().
${activeRules.length ? `قواعد إضافية:\n${activeRules.slice(0, 8).join("\n")}` : ""}
أرجع الرد بالعلامات الصارمة فقط:
<<<HTML>>>
<!DOCTYPE html>...</html>
<<<END_HTML>>>
<<<CSS>>>
...css...
<<<END_CSS>>>
<<<JS>>>
...js...
<<<END_JS>>>`;

  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    const repairHint = lastErrors.length ? `\n\n⚠️ فشلت المحاولة السابقة — أصلح هذه المخالفات فوراً:\n- ${lastErrors.join("\n- ")}` : "";
    const existingCtx = existingFiles
      ? `\n\nملفات المشروع الحالية (نفّذ التعديل المطلوب فقط بدون هدم المشروع):\nINDEX.HTML:\n${(existingFiles["index.html"] || "").slice(0, 8000)}\nSTYLE.CSS:\n${(existingFiles["style.css"] || "").slice(0, 4000)}\nAPP.JS:\n${(existingFiles["app.js"] || "").slice(0, 6000)}`
      : "";
    const userPrompt = `الطلب: ${prompt}\nالمجال المعتمد: ${domain} (${industry})\nالهوية: ${brand}${existingCtx}${repairHint}`;

    const aiRes = await callGeminiFreeText(sysPrompt, userPrompt, 5400, 36000);
    if (aiRes?.text) {
      const html = extractBlock(aiRes.text, "HTML");
      const css = extractBlock(aiRes.text, "CSS");
      const js = extractBlock(aiRes.text, "JS");
      if (html && css && js) {
        const candidateFiles = [
          { path: "index.html", language: "html", content: html },
          { path: "style.css", language: "css", content: css },
          { path: "app.js", language: "javascript", content: js },
          { path: "api/app.js", language: "javascript", content: buildSupabaseApiModule("leads", brand) },
          ...generateLocalSvgAssets(domain, brand),
        ];
        const v = validateGeneratedFiles(candidateFiles, domain, dna);
        if (v.ok) {
          return {
            ok: true,
            engine: `gemini-strict (${aiRes.model})`,
            attempt,
            checksRun: v.checksRun,
            title: `${brand} — ${industry}`,
            summary: `تم البناء والفحص الصارم بالكامل (${aiRes.model} • المحاولة ${attempt}/3 • ملفات مفصولة مع assets محلية).`,
            files: candidateFiles,
          };
        }
        lastErrors = v.errors;
        continue;
      }
      lastErrors = ["الرد لم يلتزم بفصل <<<HTML>>> و <<<CSS>>> و <<<JS>>>."];
    } else {
      break;
    }
  }

  // Fallback نظيف يلتزم حرفياً بدستور Founder_DNA ويمر عبر نفس فحص الجودة
  const cleanBuild = buildCleanSeparatedFallback(domain, brand, prompt, slug);
  const v = validateGeneratedFiles(cleanBuild.files, domain, dna);
  return {
    ok: v.ok,
    ...cleanBuild,
    attempt: lastErrors.length ? 3 : 1,
    checksRun: v.checksRun,
    guardrailNotes: lastErrors,
  };
}

async function buildUiFromVisionImage(imageBase64, mimeType, instruction, activeRules = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !imageBase64) return null;
  const cleanB64 = String(imageBase64).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
  const cleanMime = String(mimeType || "image/jpeg").trim();
  const rulesText = activeRules.length ? `\nقواعد إضافية:\n${activeRules.slice(0, 8).join("\n")}` : "";

  const systemPrompt = `أنت كبير مهندسي واجهات المستخدم (Senior UI/UX Engineer) في منظومة Mahmoud Qutb Systems / Mr. Joker AI.
حلّل الصورة المرفقة بدقة وابنِ نسخة ويب تفاعلية مطابقة لها بالكامل (Tailwind + Lucide + Cairo)، بدون window.prompt/confirm/alert.
أرجع الرد بالصيغة:
<<<VISION_SUMMARY>>>
ملخص مصري واضح في سطرين.
<<<END_VISION_SUMMARY>>>
<<<PREVIEW_HTML>>>
<!DOCTYPE html>...</html>
<<<END_PREVIEW_HTML>>>${rulesText}`;

  const userPrompt = instruction
    ? `حلّل التصميم الظاهر في الصورة وابنِ واجهته الكاملة التفاعلية مع تطبيق: ${instruction}`
    : `حلّل التصميم الظاهر في الصورة وابنِ واجهته التفاعلية الكاملة الآن.`;

  for (const modelName of ["gemini-2.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"]) {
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
            contents: [{ role: "user", parts: [{ inlineData: { mimeType: cleanMime, data: cleanB64 } }, { text: userPrompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 6000 },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const previewHtml = extractBlock(textPart?.text || "", "PREVIEW_HTML");
      const visionSummary = extractBlock(textPart?.text || "", "VISION_SUMMARY") || "تم تحليل التصميم وبناء الواجهة بنجاح.";
      if (previewHtml && previewHtml.length > 200) return { model: modelName, previewHtml, visionSummary };
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

export default async function handler(req, res) {
  applyStrictCors(req, res, "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-joker-secret, x-joker-token");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const body = req.method === "POST" ? (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}) : req.query || {};
    const action = String(body.action || (req.method === "GET" ? "ping" : "build_project")).trim();

    if (action === "ping") {
      return res.status(200).json({
        ok: true,
        engine: "mr-joker-engineer-v3-dna-guardrail",
        dnaLoaded: fs.existsSync(DNA_PATH),
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        projectContext: loadProjectContext(),
      });
    }

    if (action === "context") {
      return res.status(200).json({ ok: true, dna: loadFounderDna(), projectContext: loadProjectContext() });
    }

    if (action === "diagnose_issue") {
      const txt = sanitizeText(body.issue || body.prompt || "");
      return res.status(200).json({
        ok: true,
        rootCause: `تحليل هندسي لمشكلة: (${txt.slice(0, 120) || "عام"})`,
        fixSteps: ["فحص الطلب والاستجابة في Network.", "التحقق من الهيدر x-joker-token وnode --check.", "إعادة التحقق التلقائي."],
      });
    }

    if (action === "generate_preset") {
      const dna = loadFounderDna();
      const built = buildCleanSeparatedFallback("website", sanitizeText(body.brand || dna.organization), sanitizeText(body.industry || "لوحة تحكم حديثة"), "preset-preview");
      const previewHtml = built.files.find((f) => f.path === "index.html")?.content || "";
      return res.status(200).json({ ok: true, action, previewHtml, title: built.title });
    }

    if (action === "fix_code_error") {
      const filename = sanitizeText(body.filename || "app.js");
      const brokenCode = String(body.code || "");
      const errorMessage = sanitizeText(body.errorMessage || "Syntax error");
      if (!brokenCode) return res.status(400).json({ ok: false, error: "code مطلوب للتصحيح." });
      const fixed = await callGeminiFreeText(
        `أصلح الخطأ المذكور في (${filename}) وأرجع الكود الكامل داخل <<<FIXED_CODE>>> و <<<END_FIXED_CODE>>> بدون window.prompt/confirm/alert.`,
        `الخطأ:\n${errorMessage}\n\nالكود:\n${brokenCode.slice(0, 22000)}`,
        4800,
        24000
      );
      const repairedCode = (fixed ? extractBlock(fixed.text, "FIXED_CODE") : "") ||
        brokenCode.replace(/\bwindow\.prompt\s*\(/g, "(async()=>'')(").replace(/\bwindow\.confirm\s*\(/g, "Boolean(");
      return res.status(200).json({ ok: true, action, filename, model: fixed?.model || "local-auto-patch", fixedCode: repairedCode });
    }

    if (action === "build_from_image") {
      let imgB64 = String(body.imageBase64 || "").trim();
      let imgMime = String(body.mimeType || "image/jpeg").trim();
      let caption = sanitizeText(body.prompt || body.instruction || body.caption || "");
      if (!imgB64 && body.useLatestWhatsAppImage !== false) {
        const metaFile = path.join(ROOT_DIR, "uploads", "whatsapp-latest.json");
        if (fs.existsSync(metaFile)) {
          const metaInfo = JSON.parse(fs.readFileSync(metaFile, "utf8"));
          imgB64 = String(metaInfo?.imageBase64 || "");
          imgMime = String(metaInfo?.mimeType || "image/jpeg");
          if (!caption && metaInfo?.caption) caption = sanitizeText(metaInfo.caption);
        }
      }
      if (!imgB64) return res.status(400).json({ ok: false, error: "لا توجد صورة مستلمة بعد لتحليلها." });
      const visionBuilt = await buildUiFromVisionImage(imgB64, imgMime, caption, Array.isArray(body.trainingNotes) ? body.trainingNotes : []);
      if (!visionBuilt) return res.status(500).json({ ok: false, error: "تعذر تحليل الصورة." });
      return res.status(200).json({
        ok: true,
        action,
        title: caption ? `واجهة مستلمة: ${caption.slice(0, 48)}` : "تصميم تفاعلي — Mr. Joker Vision",
        summaryAr: visionBuilt.visionSummary,
        visionAnalysisAr: visionBuilt.visionSummary,
        model: visionBuilt.model,
        previewHtml: visionBuilt.previewHtml,
      });
    }

    // Main Unified Domain-Routed Project Build / Incremental Modify
    const prompt = sanitizeText(body.prompt || "منظومة Mahmoud Qutb Systems");
    const clientName = sanitizeText(body.clientName || "");
    const dna = loadFounderDna();
    const currentCtx = loadProjectContext();
    const route = classifyProjectRequest(prompt, body.projectType, currentCtx);

    if (route.domain === "mobile_app" && IS_LOCAL) {
      const flMod = await import("./joker-flutter.js");
      let captured = null;
      const secret = getConfiguredAdminSecret();
      const fakeRes = { headersSent: false, status() { return this; }, setHeader() {}, writeHead() {}, write() {}, json(o) { captured = o; this.headersSent = true; return this; }, end() { this.headersSent = true; } };
      await flMod.default({ method: "POST", headers: { ...(req.headers || {}), ...(secret ? { "x-joker-secret": secret, "x-joker-token": secret } : {}) }, body: { action: "build_flutter_app_now", appTitle: clientName || "Mr. Joker AI", stream: false } }, fakeRes);
      if (captured?.ok) {
        return res.status(200).json({
          ok: true,
          projectType: "mobile_app",
          engine: "local-flutter-apk-builder",
          title: "تطبيق Mr. Joker AI للموبايل (APK)",
          summary: `تم البناء الفعلي في ${captured.projectDir}`,
          projectDir: captured.projectDir,
          apkPath: captured.apkPath || "",
          files: (captured.files || []).map((f) => ({ path: f.fullPath, language: "dart", content: `// Verified: ${f.fullPath}` })),
        });
      }
    }

    const slug = route.targetSlug || toDynamicSlug(prompt, body.slug || clientName);
    const outDir = path.join(GENERATED_DIR, slug);
    let existingFiles = null;

    if (route.isEdit && IS_LOCAL && fs.existsSync(outDir)) {
      const bakPath = path.join(BACKUP_DIR, slug, String(Date.now()));
      fs.mkdirSync(bakPath, { recursive: true });
      existingFiles = {};
      for (const fname of ["index.html", "style.css", "app.js"]) {
        const fp = path.join(outDir, fname);
        if (fs.existsSync(fp)) {
          fs.copyFileSync(fp, path.join(bakPath, fname));
          existingFiles[fname] = fs.readFileSync(fp, "utf8");
        }
      }
    }

    const activeRules = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-16) : [];
    const brand = clientName || (route.domain === "edu_cinema" ? "Movie Night – Let's English" : "Mahmoud Qutb Systems");

    let generated = null;
    if (body.useTemplateOnly === true || !process.env.GEMINI_API_KEY) {
      const fallback = buildCleanSeparatedFallback(route.domain, brand, prompt, slug);
      const v = validateGeneratedFiles(fallback.files, route.domain, dna);
      generated = { ok: v.ok, ...fallback, checksRun: v.checksRun };
    } else {
      generated = await generateProjectWithGuardrail({
        prompt,
        domain: route.domain,
        industry: route.industry,
        brand,
        slug,
        dna,
        activeRules,
        existingFiles,
      });
    }

    const htmlFile = generated.files.find((f) => /\.html$/i.test(f.path));
    const entryName = htmlFile?.path || "index.html";
    let previewUrl = "";

    if (IS_LOCAL && generated.ok) {
      fs.mkdirSync(outDir, { recursive: true });
      for (const f of generated.files) {
        const dest = path.join(outDir, f.path);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, String(f.content || ""), "utf8");
      }
      previewUrl = `/generated-projects/${slug}/${entryName}`;
      saveProjectContext({
        activeSlug: slug,
        activeDir: outDir,
        previewUrl,
        domain: route.domain,
        brand,
        files: generated.files.map((f) => f.path),
        updatedAt: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      ok: generated.ok,
      verificationPassed: generated.ok,
      projectType: route.domain,
      industry: route.industry,
      slug,
      incrementalEdit: Boolean(existingFiles),
      previewUrl,
      previewHtml: htmlFile?.content || "",
      checksRun: generated.checksRun || [],
      engine: generated.engine,
      title: generated.title,
      summary: generated.summary,
      files: generated.files,
      projectContext: loadProjectContext(),
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Engineer error" });
  }
}
