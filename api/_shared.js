// ============================================================================
// 🧩 Shared helpers for Mr. Joker local APIs — single source of truth.
// ROOT resolution, slugify, Founder DNA loading/summary, node --check, PS quoting.
// (Auth/CORS stay in _guard.js — import from there, not from here.)
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Project root derived from this file's location (api/..) — stable on localhost
// regardless of process.cwd(); falls back to cwd only if DNA is not found there.
export const ROOT_DIR = (() => {
  const byFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return fs.existsSync(path.join(byFile, 'Founder_DNA.json')) ? byFile : process.cwd();
})();

export function slugify(text, fallback) {
  const result = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return result || fallback || 'project';
}

export function loadFounderDnaRaw() {
  for (const p of [path.join(ROOT_DIR, 'Founder_DNA.json'), path.join(process.cwd(), 'Founder_DNA.json')]) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    } catch (_) {}
  }
  return '{}';
}

export function loadFounderDna() {
  try { return JSON.parse(loadFounderDnaRaw()); } catch (_) { return {}; }
}

// Compact DNA summary for LLM prompts (~500 chars instead of raw JSON slice)
export function summarizeFounderDna(dna = loadFounderDna()) {
  const palette = dna?.design_constitution?.palette || {};
  const projects = (dna?.core_projects || []).map((p) => p.name).filter(Boolean).join('، ');
  const bans = (dna?.design_constitution?.strict_bans || []).join('؛ ');
  return [
    `الهوية: ${dna?.founder || 'المهندس محمود قطب'} — ${dna?.organization || 'Mahmoud Qutb Systems | Dev'}`,
    projects ? `المشاريع المرجعية: ${projects}` : '',
    `الألوان: bg=${palette.bg_primary || '#0B0D12'} surface=${palette.bg_surface || '#121722'} accent=${palette.accent_primary || '#22D3EE'}/${palette.accent_secondary || '#A855F7'} text=${palette.text_primary || '#F8FAFC'} muted=${palette.text_muted || '#94A3B8'}`,
    bans ? `ممنوعات الدستور: ${bans}` : '',
  ].filter(Boolean).join('. ');
}

export function nodeCheck(filePath) {
  try {
    execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe', timeout: 30000 });
    return true;
  } catch (_) { return false; }
}

export function psQuote(p) {
  return `'${String(p).replace(/'/g, "''")}'`;
}

// ---- Gemini: verified-active models + automatic key/model fallback ----
// Verified live (HTTP 200) for this API key on 2026-12-12. Legacy 2.x/1.5
// generations and the old bare "pro" name must never be wired: they 404.
export const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'];

const GEMINI_KEY_NAMES = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GEMINI_API_KEY_2', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GEMINI_API_KEY_3'];

export function geminiApiKeys() {
  const keys = [];
  for (const name of GEMINI_KEY_NAMES) {
    const v = String(process.env[name] || '').trim();
    if (v && v !== '[SENSITIVE]' && !keys.includes(v)) keys.push(v);
  }
  return keys;
}

// Try every available key × model until one generation succeeds.
// Returns { data, model, keyIndex } — throws the last upstream error otherwise.
export async function callGeminiGenerate(text, { models = GEMINI_MODELS, generationConfig, timeoutMs = 30000 } = {}) {
  const keys = geminiApiKeys();
  if (!keys.length) throw new Error('مفتاح GEMINI_API_KEY غير مضبوط في البيئة');
  let lastError = '';
  for (let ki = 0; ki < keys.length; ki++) {
    for (const model of models) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(keys[ki])}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text }] }], generationConfig }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data) return { data, model, keyIndex: ki };
        lastError = String(data?.error?.message || `Gemini HTTP ${res.status}`).slice(0, 220);
      } catch (e) {
        lastError = e?.message || String(e);
      }
    }
  }
  throw new Error(lastError || 'Gemini generation failed');
}

// ---- Egyptian Arabic lock + output sanitizer (applies to every LLM surface) ----
export const EGYPTIAN_ARABIC_LOCK = 'التزم حصرياً باللغة العربية باللهجة المصرية الطبيعية في كل الردود، الواجهات، الأزرار، العناوين، والبيانات التجريبية داخل التصميمات. يُمنع منعاً باتاً إدخال أي حروف صينية أو كورية أو كلمات إنجليزية عشوائية (يُسمح فقط بكتابة اسم المشروع التجاري مثل Movie Night أو Let\'s English كما طلبه المستخدم أو المصطلحات التقنية الضرورية في الكود الخلفي فقط).';

// Full-stack execution mandate injected at the top of every system prompt:
// real files on disk or it did not happen. No excuses, no phantom projects.
export const FULLSTACK_EXECUTION_RULE = `أنت مهندس برمجيات كامل متكامل (Full-Stack Software & Systems Architect) تملك صلاحية كاملة لبناء أي مشروع، نظام، موقع، تطبيق، لوحة تحكم، أو حاسبة معادلات مالية/هندسية/تشغيلية من الصفر وحتى التشغيل الكامل.
- يُمنع منعاً باتاً قول "غير مدعوم" أو "يحتاج تحديث" أو "لا أستطيع" أو "نموذج تجريبي/وهمي" أو طلب تدخل يدوي من المستخدم.
- إذا طلب المستخدم أي معادلة أو حسابات (تسعير، أرباح، رواتب، نسب، جدول مواعيد، إلخ)، اكتب منطقها البرمجي الكامل في JavaScript وجهّز لها واجهة تفاعلية حقيقية تحسب النتائج فوراً بدقة.
- أي مشروع يُطلب منك يجب أن يُكتب كملفات حقيقية كاملة وقابلة للتشغيل الفوري داخل projects/<project-slug>/ (مع index.html وstyle.css وapp.js وأصول SVG مخصصة وبيانات JSON حقيقية) بدون أي اختصار أو تعليقات TODO أو محتوى وهمي.`;

// Strip CJK (Chinese/Japanese/Korean) characters and replacement/control junk
// that occasionally leaks from a model before any reply/design is served.
export function sanitizeArabicOutput(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFFEF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uAFFF\uA960-\uA97F\uD7B0-\uD7FB]/g, '')
    .replace(/�/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]{2,}/g, ' ');
}

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Self-contained sandbox preset documents (inline CSS+JS, zero CDN/external refs)
// shared by joker-engineer generate_preset — the browser sandboxes build the
// same templates locally for instant injection (see command-center/live).
export function buildSandboxPresetHtml(presetKey, briefRaw) {
  const PRESETS = {
    cyber_navy: { title: 'Cyber Navy Enterprise', bg: '#040812', surface: '#0B1220', accent: '#22D3EE', accent2: '#818CF8', text: '#F8FAFC', muted: '#94A3B8', radius: '16px', badge: 'منصة أعمال ذكية متكاملة' },
    luxury_gold: { title: 'Luxury Gold Executive', bg: '#FFF8EC', surface: '#FFFFFF', accent: '#B45309', accent2: '#D97706', text: '#1C1917', muted: '#78716C', radius: '14px', badge: 'تجربة فاخرة راقية' },
    emerald_saas: { title: 'Emerald Growth SaaS', bg: '#052E2B', surface: 'rgba(255,255,255,0.07)', accent: '#34D399', accent2: '#22D3EE', text: '#ECFDF5', muted: '#A7F3D0', radius: '18px', badge: 'نمو سريع بأدوات ذكية' },
  };
  const p = PRESETS[presetKey] || PRESETS.cyber_navy;
  const brief = escHtml(sanitizeArabicOutput(String(briefRaw || 'المشروع الحالي').replace(/[<>&"]/g, ' ').trim()).slice(0, 90)) || 'المشروع الحالي';
  const services = [
    ['خدمات متكاملة', 'كل اللي محتاجه مشروعك في مكان واحد: تصميم وتطوير وتشغيل بمتابعة مصرية كاملة.'],
    ['أسعار واضحة', 'باقات معلنة بلا مفاجآت، ومعادلات ربح وتكلفة محسوبة لك بوضوح من أول يوم.'],
    ['دعم مصري سريع', 'فريق بيرد عليك بالعامية المصرية بسرعة وبيتابع طلبك خطوة بخطوة على واتساب.'],
  ];
  const cards = services.map(([t, d]) => `<article data-card style="background:${p.surface};border:1px solid ${p.muted}44;border-radius:${p.radius};padding:18px"><h3 style="margin:0 0 8px;color:${p.accent};font-size:16px">${t}</h3><p style="margin:0;color:${p.muted};line-height:1.8;font-size:13px">${d}</p></article>`).join('');
  const plans = [
    ['الأساسية', '299 جنيه / الشهر', false],
    ['الاحترافية', '599 جنيه / الشهر', true],
    ['الشركات', '1499 جنيه / الشهر', false],
  ].map(([name, price, featured]) => `<div style="background:${p.surface};border:2px solid ${featured ? p.accent : p.muted + '44'};border-radius:${p.radius};padding:20px;text-align:center">${featured ? `<span style="display:inline-block;background:${p.accent};color:#0B0D12;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:800">الأكثر اختياراً</span>` : ''}<h4 style="margin:10px 0 4px;font-size:17px">${name}</h4><div style="color:${featured ? p.accent : p.text};font-weight:900;font-size:20px;margin:8px 0 14px">${price}</div><button data-scroll="#cta" style="background:linear-gradient(90deg,${p.accent},${p.accent2});color:#0B0D12;border:0;border-radius:10px;padding:9px 18px;font-weight:800;cursor:pointer;font-family:inherit">اختر الباقة</button></div>`).join('');
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${brief}</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:Tahoma,'Segoe UI',sans-serif;background:${p.bg};color:${p.text}}a{color:inherit;text-decoration:none}input{font-family:inherit}.wrap{max-width:980px;margin:0 auto;padding:20px}@media(max-width:640px){.cards,.plans{grid-template-columns:1fr!important}}</style></head>
<body><div class="wrap">
<header style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:6px 0 18px">
<strong style="font-size:17px">محمود قطب <span style="color:${p.accent}">| Dev</span></strong>
<nav style="display:flex;gap:14px;font-size:13px;color:${p.muted}"><a href="#services">الخدمات</a><a href="#pricing">الباقات</a><a href="#cta">تواصل معنا</a></nav></header>
<section style="text-align:center;padding:34px 10px 26px">
<span style="display:inline-block;background:${p.surface};color:${p.accent};border:1px solid ${p.accent};border-radius:999px;padding:4px 14px;font-size:12px;font-weight:700">${p.badge}</span>
<h1 style="font-size:34px;line-height:1.5;margin:16px 0 8px">${brief}</h1>
<p style="color:${p.muted};line-height:1.9;max-width:640px;margin:0 auto 20px">واجهة عربية كاملة باللهجة المصرية: تصميم نظيف وسريع، وأسعار واضحة، ومتابعة بشرية حقيقية من أول رسالة لحد التشغيل.</p>
<button data-scroll="#pricing" style="background:linear-gradient(90deg,${p.accent},${p.accent2});color:#0B0D12;border:0;border-radius:12px;padding:12px 26px;font-weight:900;cursor:pointer;font-family:inherit">شوف الباقات</button>
<button data-scroll="#cta" style="background:transparent;color:${p.text};border:1px solid ${p.muted};border-radius:12px;padding:12px 26px;font-weight:800;cursor:pointer;font-family:inherit;margin-inline-start:8px">احجز مكالمة</button>
<div style="display:flex;justify-content:center;gap:26px;flex-wrap:wrap;margin-top:26px">
<span style="color:${p.muted};font-size:13px">عميل سعيد <strong style="color:${p.accent}" data-count="1200">0</strong></span>
<span style="color:${p.muted};font-size:13px">مشروع منجز <strong style="color:${p.accent}" data-count="350">0</strong></span>
<span style="color:${p.muted};font-size:13px">سنوات خبرة <strong style="color:${p.accent}" data-count="8">0</strong></span>
</div></section>
<section id="services" style="padding:16px 0">
<h2 style="font-size:22px;margin:0 0 6px">خدماتنا</h2>
<p style="color:${p.muted};font-size:13px;margin:0 0 12px">اكتب كلمة في البحث وشوف النتايج تتفلتر فوراً:</p>
<input id="sandboxSearch" type="search" placeholder="ابحث في الخدمات…" style="width:100%;background:${p.surface};border:1px solid ${p.muted}55;color:${p.text};border-radius:12px;padding:11px 14px;margin-bottom:14px">
<div class="cards" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${cards}</div>
</section>
<section id="pricing" style="padding:16px 0">
<h2 style="font-size:22px;margin:0 0 14px">الباقات</h2>
<div class="plans" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${plans}</div>
</section>
<section id="cta" style="padding:18px 0 30px;text-align:center">
<h2 style="font-size:21px;margin:0 0 8px">جاهز نبدأ؟ سيب بياناتك</h2>
<p style="color:${p.muted};font-size:13px">هنكلمك على واتساب ونحسب لك التكلفة والمعادلات المناسبة لمشروعك.</p>
<form id="sandboxLeadForm" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
<input required name="name" placeholder="الاسم بالكامل" style="background:${p.surface};border:1px solid ${p.muted}55;color:${p.text};border-radius:12px;padding:11px 14px">
<input required name="phone" placeholder="رقم الواتساب" style="background:${p.surface};border:1px solid ${p.muted}55;color:${p.text};border-radius:12px;padding:11px 14px">
<button style="background:linear-gradient(90deg,${p.accent},${p.accent2});color:#0B0D12;border:0;border-radius:12px;padding:11px 22px;font-weight:900;cursor:pointer;font-family:inherit">تأكيد الحجز</button>
</form>
<p id="sandboxLeadDone" role="status" style="color:${p.accent};font-weight:800;min-height:22px"></p>
</section>
<footer style="color:${p.muted};font-size:12px;text-align:center;padding:14px 0;border-top:1px solid ${p.muted}33">محمود قطب | Dev — كل الحقوق محفوظة</footer>
</div>
<script>
(function(){
 var s=document.getElementById('sandboxSearch');
 if(s)s.addEventListener('input',function(){var q=s.value.trim();document.querySelectorAll('[data-card]').forEach(function(c){c.style.display=c.textContent.indexOf(q)>-1?'':'none';});});
 document.querySelectorAll('[data-scroll]').forEach(function(b){b.addEventListener('click',function(){var t=document.querySelector(b.getAttribute('data-scroll'));if(t)t.scrollIntoView({behavior:'smooth'});});});
 var f=document.getElementById('sandboxLeadForm');
 if(f)f.addEventListener('submit',function(e){e.preventDefault();var d=document.getElementById('sandboxLeadDone');if(d)d.textContent='تم استلام طلبك بنجاح! هنكلمك على واتساب قريب جداً.';f.reset();});
 document.querySelectorAll('[data-count]').forEach(function(el){var target=Number(el.getAttribute('data-count'))||0;var cur=0;var step=Math.max(1,Math.ceil(target/40));var iv=setInterval(function(){cur+=step;if(cur>=target){cur=target;clearInterval(iv);}el.textContent=cur.toLocaleString('ar-EG')+'+';},30);});
})();
<\/script></body></html>`;
}

// Desktop folder that actually exists on this machine (OneDrive redirect aware)
export function getDesktopDir() {
  const candidates = [
    path.join(os.homedir(), 'OneDrive', 'Desktop'),
    path.join(os.homedir(), 'Desktop'),
  ];
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c; } catch (_) {}
  }
  return candidates[0];
}
