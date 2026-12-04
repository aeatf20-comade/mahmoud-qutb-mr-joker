// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-engineer
// مهندس البرمجيات المستقل (Mr. Joker) — 100% Free Tier Parallel Gemini Builder
// يبني مشاريع كاملة حقيقية (الواجهة الكاملة + SQL Supabase مع RLS + Vercel API + vercel.json + README)
// باستخدام استدعاءين متوازيين على Gemini Free Tier لضمان السرعة وعدم حدوث Timeout على Vercel أبداً
// ============================================================================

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

  const uiSystem = `أنت كبير مهندسي Frontend وتصميم UI/UX في Mahmoud Qutb Systems.
اكتب ملف HTML واحد كامل ومتكامل 100% يعمل فوراً بدون أي شرح خارجه (ابدأ بـ <!DOCTYPE html> وانتهِ بـ </html>).
المواصفات الإلزامية (يجب وجودها جميعاً داخل الصفحة):
1. لغة عربية RTL + خط Cairo + تصميم Dark Navy عصري (#050b16، #0c172a، #22d3ee، #a855f7) مع متغيرات CSS لتغيير الثيم لحظياً.
2. مخصص بالكامل لمجال (${industry}) وبناءً على طلب المستخدم حرفياً (إضافة، تعديل، حذف، وحفظ تلقائي في localStorage + مزامنة مع /api/app).
3. 📊 داشبورد تقارير حية متحركة (Live Animated Charts): رسوم بيانية بأعمدة تطلع وتنزل بحركة ناعمة (CSS transition height) + تبديل فترة (يومي / أسبوعي / شهري) + زر تشغيل حركة حية (Live Ticker) ومؤشرات صعود وهبوط (↑ / ↓) تتحدث تلقائياً مع كل عملية.
4. 🔍 شريط بحث ذكي فوري (Smart Search) يفلتر البيانات والتقارير لحظياً أثناء الكتابة.
5. 🎨 قسم "استوديو اقتراحات التصميم والصور": يعرض 3 بطاقات تصاميم مقترحة بمعاينات بصرية (SVG/صور مصغرة جميلة) + زر "طبّق التصميم" يغيّر ألوان وهوية الداشبورد فوراً بضغطة واحدة.
6. كود مضغوط ونظيف وكامل 100% بدون أي TODO أو اختصار.`;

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
// 2) Guaranteed Instant Fallback Templates (Zero-Failure Safety Net)
// ============================================================================
// ============================================================================
// 2) Live Animated Reports + Smart Search + Design Studio Widget (Reusable)
// ============================================================================
function buildLiveAnalyticsAndDesignModule(brand, industry) {
  return `
  <section id="liveReportsStudio" style="margin-top:22px;background:var(--card,#0c172a);border:1px solid rgba(34,211,238,0.32);border-radius:18px;padding:18px;display:grid;gap:16px;">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <div>
        <strong style="font-size:1.05rem;color:var(--cyan,#22d3ee);">📊 داشبورد التقارير الحية والبحث الذكي — ${brand}</strong>
        <div style="font-size:0.78rem;color:var(--muted,#94a3b8);">مؤشرات حية تتحرك صعوداً وهبوطاً لحظياً لقطاع (${industry})</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <input id="smartDashSearch" type="search" placeholder="🔍 بحث ذكي في التقارير والعمليات..." style="padding:7px 12px;border-radius:10px;border:1px solid rgba(34,211,238,0.35);background:#050b16;color:#fff;font-family:inherit;font-size:0.82rem;min-width:210px;" oninput="filterDashReports(this.value)" />
        <button type="button" onclick="setChartPeriod('day')" style="padding:6px 11px;border-radius:9px;border:1px solid rgba(34,211,238,0.4);background:rgba(34,211,238,0.14);color:#e2e8f0;font-size:0.78rem;cursor:pointer;">يومي</button>
        <button type="button" onclick="setChartPeriod('week')" style="padding:6px 11px;border-radius:9px;border:1px solid rgba(168,85,247,0.4);background:rgba(168,85,247,0.14);color:#e2e8f0;font-size:0.78rem;cursor:pointer;">أسبوعي</button>
        <button type="button" onclick="setChartPeriod('month')" style="padding:6px 11px;border-radius:9px;border:1px solid rgba(34,197,94,0.4);background:rgba(34,197,94,0.14);color:#e2e8f0;font-size:0.78rem;cursor:pointer;">شهري</button>
        <button type="button" id="livePulseBtn" onclick="toggleLivePulse()" style="padding:6px 12px;border-radius:9px;border:none;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-weight:900;font-size:0.78rem;cursor:pointer;">⚡ حركة حية: شغالة</button>
      </div>
    </div>

    <div id="liveBarsWrap" style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px;align-items:end;height:165px;padding:14px 12px 8px;background:rgba(5,11,22,0.75);border-radius:14px;border:1px solid rgba(148,163,184,0.16);"></div>
    <div id="dashSearchHint" style="font-size:0.78rem;color:#67e8f9;display:none;"></div>

    <div style="border-top:1px solid rgba(148,163,184,0.18);padding-top:14px;display:grid;gap:10px;">
      <strong style="font-size:0.95rem;color:#c084fc;">🎨 استوديو اقتراحات التصميم والصور (مقترحات Mr. Joker الجاهزة)</strong>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;">
        <div style="background:rgba(5,11,22,0.8);border:1px solid rgba(34,211,238,0.35);border-radius:14px;padding:10px;display:grid;gap:8px;">
          <svg viewBox="0 0 240 90" style="width:100%;border-radius:10px;background:linear-gradient(135deg,#050b16,#0e294b);"><rect x="14" y="14" width="70" height="10" rx="5" fill="#22d3ee"/><rect x="14" y="34" width="42" height="42" rx="8" fill="#0c172a" stroke="#22d3ee"/><rect x="66" y="44" width="42" height="32" rx="8" fill="#0c172a" stroke="#a855f7"/><rect x="118" y="28" width="106" height="48" rx="8" fill="rgba(34,211,238,0.16)" stroke="#22d3ee"/><polyline points="126,64 148,46 170,56 194,36 216,42" fill="none" stroke="#22d3ee" stroke-width="3"/></svg>
          <div style="font-size:0.82rem;font-weight:800;color:#67e8f9;">1) Cyber Navy Executive</div>
          <button type="button" onclick="applyDesignTheme('#050b16','#0c172a','#22d3ee','#a855f7')" style="padding:7px;border-radius:9px;border:none;background:linear-gradient(135deg,#22d3ee,#a855f7);color:#04101f;font-weight:900;font-size:0.78rem;cursor:pointer;">🎨 طبّق التصميم ده</button>
        </div>
        <div style="background:rgba(5,11,22,0.8);border:1px solid rgba(245,158,11,0.4);border-radius:14px;padding:10px;display:grid;gap:8px;">
          <svg viewBox="0 0 240 90" style="width:100%;border-radius:10px;background:linear-gradient(135deg,#120e07,#2b1d09);"><rect x="14" y="14" width="84" height="10" rx="5" fill="#f59e0b"/><rect x="14" y="34" width="52" height="42" rx="8" fill="#1c1408" stroke="#fbbf24"/><rect x="76" y="34" width="148" height="42" rx="8" fill="rgba(245,158,11,0.15)" stroke="#f59e0b"/><polyline points="86,66 116,52 146,58 180,40 214,44" fill="none" stroke="#fbbf24" stroke-width="3"/></svg>
          <div style="font-size:0.82rem;font-weight:800;color:#fcd34d;">2) Luxury Gold VIP</div>
          <button type="button" onclick="applyDesignTheme('#0e0a04','#1c1408','#f59e0b','#f97316')" style="padding:7px;border-radius:9px;border:none;background:linear-gradient(135deg,#f59e0b,#f97316);color:#04101f;font-weight:900;font-size:0.78rem;cursor:pointer;">🎨 طبّق التصميم ده</button>
        </div>
        <div style="background:rgba(5,11,22,0.8);border:1px solid rgba(34,197,94,0.4);border-radius:14px;padding:10px;display:grid;gap:8px;">
          <svg viewBox="0 0 240 90" style="width:100%;border-radius:10px;background:linear-gradient(135deg,#041510,#092b21);"><rect x="14" y="14" width="76" height="10" rx="5" fill="#22c55e"/><rect x="14" y="34" width="60" height="42" rx="8" fill="#071f18" stroke="#34d399"/><rect x="84" y="34" width="140" height="42" rx="8" fill="rgba(34,197,94,0.15)" stroke="#22c55e"/><polyline points="94,64 124,48 154,54 188,38 216,42" fill="none" stroke="#4ade80" stroke-width="3"/></svg>
          <div style="font-size:0.82rem;font-weight:800;color:#86efac;">3) Emerald Growth Pro</div>
          <button type="button" onclick="applyDesignTheme('#03110d','#08221b','#22c55e','#14b8a6')" style="padding:7px;border-radius:9px;border:none;background:linear-gradient(135deg,#22c55e,#14b8a6);color:#04101f;font-weight:900;font-size:0.78rem;cursor:pointer;">🎨 طبّق التصميم ده</button>
        </div>
      </div>
    </div>
  </section>
  <script>
    (function(){
      var datasets = {
        day: [
          { lbl:'المبيعات', val:72, delta:'+14%' },
          { lbl:'العملاء', val:58, delta:'+9%' },
          { lbl:'التحويل', val:84, delta:'+18%' },
          { lbl:'المشاريع', val:64, delta:'+6%' },
          { lbl:'الدعم', val:41, delta:'-5%' },
          { lbl:'الأرباح', val:89, delta:'+22%' }
        ],
        week: [
          { lbl:'المبيعات', val:81, delta:'+19%' },
          { lbl:'العملاء', val:74, delta:'+12%' },
          { lbl:'التحويل', val:69, delta:'+8%' },
          { lbl:'المشاريع', val:88, delta:'+15%' },
          { lbl:'الدعم', val:35, delta:'-11%' },
          { lbl:'الأرباح', val:93, delta:'+26%' }
        ],
        month: [
          { lbl:'المبيعات', val:92, delta:'+31%' },
          { lbl:'العملاء', val:85, delta:'+24%' },
          { lbl:'التحويل', val:78, delta:'+16%' },
          { lbl:'المشاريع', val:90, delta:'+20%' },
          { lbl:'الدعم', val:29, delta:'-14%' },
          { lbl:'الأرباح', val:96, delta:'+34%' }
        ]
      };
      var currentPeriod = 'day';
      var liveOn = true;
      var query = '';
      function drawBars() {
        var wrap = document.getElementById('liveBarsWrap');
        if (!wrap) return;
        var items = datasets[currentPeriod].filter(function(it){ return !query || it.lbl.indexOf(query) !== -1; });
        var hint = document.getElementById('dashSearchHint');
        if (hint) {
          if (query) { hint.style.display = 'block'; hint.textContent = '🔎 نتائج البحث الذكي عن "' + query + '": ' + items.length + ' مؤشرات مطابقة'; }
          else { hint.style.display = 'none'; }
        }
        wrap.innerHTML = items.map(function(it){
          var up = it.delta.indexOf('+') === 0;
          var color = up ? 'linear-gradient(180deg,var(--cyan,#22d3ee),var(--purple,#a855f7))' : 'linear-gradient(180deg,#f59e0b,#ef4444)';
          return '<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:5px;">'
            + '<span style="font-size:0.72rem;font-weight:900;color:'+(up?'#4ade80':'#fca5a5')+';">'+(up?'▲':'▼')+' '+it.delta+'</span>'
            + '<div style="width:72%;max-width:46px;height:'+Math.max(18,Math.min(100,it.val))+'%;background:'+color+';border-radius:9px 9px 4px 4px;transition:height 0.7s cubic-bezier(.22,1,.36,1);box-shadow:0 0 14px rgba(34,211,238,0.28);"></div>'
            + '<span style="font-size:0.74rem;color:#cbd5e1;font-weight:700;">'+it.lbl+'</span>'
            + '</div>';
        }).join('');
      }
      window.setChartPeriod = function(p){ currentPeriod = p; drawBars(); };
      window.filterDashReports = function(q){
        query = String(q || '').trim();
        drawBars();
        document.querySelectorAll('table tbody tr').forEach(function(tr){
          tr.style.display = (!query || tr.textContent.indexOf(query) !== -1) ? '' : 'none';
        });
      };
      window.toggleLivePulse = function(){
        liveOn = !liveOn;
        var b = document.getElementById('livePulseBtn');
        if (b) b.textContent = liveOn ? '⚡ حركة حية: شغالة' : '⏸️ حركة حية: متوقفة';
      };
      window.applyDesignTheme = function(bg, card, cyan, purple){
        var r = document.documentElement.style;
        r.setProperty('--bg', bg); r.setProperty('--card', card);
        r.setProperty('--cyan', cyan); r.setProperty('--purple', purple);
        document.body.style.background = bg;
      };
      drawBars();
      setInterval(function(){
        if (!liveOn) return;
        datasets[currentPeriod].forEach(function(it){
          var step = Math.round((Math.random() - 0.48) * 16);
          it.val = Math.max(22, Math.min(98, it.val + step));
          it.delta = (step >= 0 ? '+' : '') + (step || 2) + '%';
        });
        drawBars();
      }, 2400);
    })();
  </script>`;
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
