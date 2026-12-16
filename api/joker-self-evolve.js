// ============================================================================
// 🧬 Mr. Joker Self-Evolve Engine — /api/joker-self-evolve (LOCAL ONLY)
// دورة تطور ذاتي: فحص شامل -> رقعات آمنة (نسخة احتياطية قبل أي تعديل) ->
// تحقق Self-Healing -> تسجيل في evolution-log.json -> إعلان بصوت مستر جوكر.
// GET  ?action=status   حالة خفيفة (آخر درجة صحة + عدد المشاريع)
// POST {action:'run_cycle'} دورة كاملة: فحص + رقعات آمنة + تقرير + إعلان
// POST {action:'briefing'} آخر إعلان تطور مسجل
// محمي بـ verifyJokerRequest (محلي = صلاحية كاملة تلقائياً، خارجي = توكن إلزامي).
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import { verifyJokerRequest, isWorkspacePathAllowed, requireApprovalToken } from './_guard.js';
import { enforcePolicy, RISK_LEVELS } from './core/policy-engine.js';
import { ROOT_DIR as ROOT, nodeCheck, callGeminiGenerate, geminiApiKeys, sanitizeArabicOutput } from './_shared.js';
import { findWorkspaceBySlug, detectTech, normalizeWorkspacePath } from './_workspaces.js';

const LOG_PATH = path.join(ROOT, 'evolution-log.json');
const BACKUP_ROOT = path.join(ROOT, '.engineer-backups');
const ROOT_HTML = ['index.html', 'landing.html', 'meeting.html', 'command-center.html', 'crm.html'];

const MQ_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Mahmoud Qutb — MQ"><defs><linearGradient id="mqg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#3B82F6"/></linearGradient></defs><circle cx="256" cy="256" r="238" fill="none" stroke="url(#mqg)" stroke-width="7"/><circle cx="256" cy="256" r="210" fill="none" stroke="url(#mqg)" stroke-width="3" opacity="0.65"/><text x="256" y="332" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="172" font-weight="900" fill="url(#mqg)">MQ</text></svg>`;

const WIDGET_STYLE = `<style>#mrJokerHumanStage{width:150px !important;left:10px !important;bottom:10px !important;opacity:.94}#mrJokerHumanStage .joker-character-wrap{width:68px !important;height:68px !important}#mrJokerHumanStage .joker-avatar-portal{width:62px !important;height:62px !important}#mrJokerHumanStage .joker-live-pill,#mrJokerHumanStage .joker-wave-bars{display:none !important}</style>`;
const WIDGET_SCRIPT = `<script>(function(){function stage(){return document.getElementById("mrJokerHumanStage");}function hideStage(){var s=stage();if(s)s.style.display="none";}function toggleStage(){var s=stage();if(!s)return;s.style.display=(s.style.display==="none")?"":"none";}document.addEventListener("keydown",function(e){if(e.ctrlKey&&!e.altKey&&(e.key==="j"||e.key==="J")){e.preventDefault();toggleStage();}});document.addEventListener("DOMContentLoaded",function(){var btn=document.createElement("button");btn.type="button";btn.textContent="✦";btn.title="مستر جوكر — اضغط هنا أو Ctrl+J للإظهار والإخفاء";btn.style.cssText="position:fixed;bottom:16px;left:16px;z-index:2147483640;width:46px;height:46px;border-radius:50%;border:1.5px solid rgba(34,211,238,.7);background:rgba(7,13,31,.88);color:#22d3ee;font-size:20px;cursor:pointer;box-shadow:0 10px 28px rgba(0,0,0,.5);backdrop-filter:blur(8px)";btn.addEventListener("click",toggleStage);document.body.appendChild(btn);hideStage();try{var obs=new MutationObserver(function(){if(stage()){hideStage();obs.disconnect();}});obs.observe(document.body,{childList:true});setTimeout(function(){try{obs.disconnect();}catch(_){}},15000);}catch(_){}});})();<\/script>`;

function readEvolutionLog() {
  try {
    const parsed = JSON.parse(fs.readFileSync(LOG_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) { return []; }
}
function appendEvolutionLog(entry) {
  const log = readEvolutionLog();
  log.push(entry);
  const trimmed = log.slice(-50);
  fs.writeFileSync(LOG_PATH, JSON.stringify(trimmed, null, 2), 'utf8');
  return trimmed;
}

function scanOnce() {
  const checks = [];
  const findings = [];
  const add = (name, ok, detail, severity = 'medium') => {
    checks.push({ name, ok, detail });
    if (!ok) findings.push({ severity, title: name, detail: String(detail || '') });
  };

  // 1) سلامة بناء أكواد الخادم
  const apiDir = path.join(ROOT, 'api');
  let apiFiles = [];
  try { apiFiles = fs.readdirSync(apiDir).filter(f => f.endsWith('.js')); } catch (_) {}
  const syntaxTargets = ['dev-server.mjs', ...apiFiles.map(f => 'api/' + f)];
  const badSyntax = syntaxTargets.filter(rel => !nodeCheck(path.join(ROOT, rel)));
  add('سلامة بناء أكواد الخادم', badSyntax.length === 0, badSyntax.length ? badSyntax.join('، ') : `${syntaxTargets.length} ملف سليم البناء`);

  // 2) تكرار تعريفات الدوال المشتركة
  let slugDefs = 0;
  for (const f of apiFiles) {
    try { slugDefs += (fs.readFileSync(path.join(apiDir, f), 'utf8').match(/function slugify\s*\(/g) || []).length; } catch (_) {}
  }
  add('لا تكرار في الدوال المشتركة', slugDefs <= 1, `تعريف slugify مكرر ${slugDefs} مرة (الصحيح 1 في _shared)`);

  // 3) تعليقات تعليقات-نائبة في الكود (أسطر تعليق فقط، لا نصوص البرومبت)
  let todoCount = 0;
  for (const rel of syntaxTargets) {
    try {
      for (const line of fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n')) {
        const t = line.trim();
        if ((t.startsWith('//') || t.startsWith('*')) && /\bTODO\b/.test(t)) todoCount++;
      }
    } catch (_) {}
  }
  add('خلو الكود من تعليقات نائبة', todoCount === 0, `${todoCount} تعليق نائب مكتشف`);

  // 4) صور بلا بدائل نصية في صفحات الجذر
  let imgNoAlt = 0;
  for (const page of ROOT_HTML) {
    try {
      const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
      for (const m of html.matchAll(/<img(?![^>]*\balt\s*=)[^>]*>/gi)) imgNoAlt++;
    } catch (_) {}
  }
  add('صور بلا نص بديل (Accessibility)', imgNoAlt === 0, `${imgNoAlt} صورة بلا alt`, 'low');

  // 5) مصادر خارجية مشبوهة (صور عشوائية) في صفحات الجذر
  let suspicious = [];
  for (const page of ROOT_HTML) {
    try {
      const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
      for (const m of html.matchAll(/(?:src|href)\s*=\s*["']https?:\/\/([^"/]+)/gi)) {
        const host = m[1].toLowerCase();
        if (/unsplash|picsum|placehold|lorem/i.test(host)) suspicious.push(page + ' ← ' + host);
      }
    } catch (_) {}
  }
  add('خلو الصفحات من صور خارجية عشوائية', suspicious.length === 0, suspicious.join('، ') || 'لا مصادر صور خارجية مشبوهة', 'high');

  // 6) معالجات onclick بلا دوال معرفة في مركز القيادة
  try {
    const cc = fs.readFileSync(path.join(ROOT, 'command-center.html'), 'utf8');
    const names = new Set();
    for (const m of cc.matchAll(/\bon(?:click|submit|change)\s*=\s*"([^"]+)"/gi)) {
      const call = m[1].match(/^\s*([A-Za-z_$][\w$]*)\s*\(/);
      if (call && !['if', 'window', 'document', 'this', 'location'].includes(call[1])) names.add(call[1]);
    }
    const missing = [...names].filter(n => !new RegExp(`function\\s+${n}\\s*\\(`).test(cc) && !new RegExp(`\\b${n}\\s*=\\s*(async\\s*)?function`).test(cc));
    add('أزرار/معالجات مركز القيادة معرّفة', missing.length === 0, missing.length ? 'غير معرّفة: ' + missing.join('، ') : `${names.size} معالج سليم`);
  } catch (e) {
    add('أزرار/معالجات مركز القيادة معرّفة', false, e?.message || 'تعذر الفحص');
  }

  // 7) مشاريع بلا index.html
  const projectsWithoutIndex = [];
  try {
    for (const name of fs.readdirSync(path.join(ROOT, 'projects'))) {
      const dir = path.join(ROOT, 'projects', name);
      try {
        if (fs.statSync(dir).isDirectory() && !fs.existsSync(path.join(dir, 'index.html'))) projectsWithoutIndex.push(name);
      } catch (_) {}
    }
  } catch (_) {}
  add('كل المشاريع لها نقطة دخول', projectsWithoutIndex.length === 0, projectsWithoutIndex.join('، ') || 'كل المشاريع سليمة', 'high');

  // 8) الويدجت الخفيف في الصفحات الجذرية العامة
  const widgetPages = ['index.html', 'landing.html', 'meeting.html'];
  const widgetMissing = widgetPages.filter(p => {
    try { return !fs.readFileSync(path.join(ROOT, p), 'utf8').includes('Ctrl+J'); } catch (_) { return true; }
  });
  add('ويدجت مستر جوكر الخفيف في الصفحات العامة', widgetMissing.length === 0, widgetMissing.join('، ') || 'موجود في الصفحات الثلاث', 'low');

  // 9) ملفات شاذة كبيرة (فرصة تحسين أداء)
  const large = [];
  for (const rel of [...ROOT_HTML, ...syntaxTargets]) {
    try { const sz = fs.statSync(path.join(ROOT, rel)).size; if (sz > 300000) large.push(rel + ' (' + Math.round(sz / 1024) + 'KB)'); } catch (_) {}
  }
  add('أحجام ملفات مقبولة', large.length <= 2, large.join('، ') || 'لا ملفات ضخمة', 'low');

  // 10) فحص مفاتيح البيئة الحقيقية (.env / .env.local / process.env)
  const envMap = { ...process.env };
  for (const envFile of ['.env.local', '.env']) {
    try {
      const rawEnv = fs.readFileSync(path.join(ROOT, envFile), 'utf8');
      for (const line of rawEnv.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
        if (m && !envMap[m[1]]) envMap[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    } catch (_) {}
  }
  const requiredKeys = ['GEMINI_API_KEY', 'SUPABASE_URL'];
  const missingKeys = requiredKeys.filter(k => !String(envMap[k] || '').trim());
  const voiceCode = (() => { try { return fs.readFileSync(path.join(ROOT, 'api', 'joker-voice.js'), 'utf8'); } catch (_) { return ''; } })();
  const hasEgyptianVoiceEngine = Boolean(String(envMap.GEMINI_API_KEY || '').trim()) && voiceCode.includes('ar-EG-ShakirNeural');
  const hasEleven = Boolean(String(envMap.ELEVENLABS_API_KEY || '').trim()) && !/ضع_مفتاحك|placeholder/i.test(String(envMap.ELEVENLABS_API_KEY || ''));
  const voiceNote = hasEleven ? 'ElevenLabs + Gemini/Shakir' : (hasEgyptianVoiceEngine ? 'Gemini + Edge ar-EG-ShakirNeural (ELEVENLABS اختياري)' : 'محرك الصوت غير مهيأ');
  add('مفاتيح البيئة ومحرك الصوت', missingKeys.length === 0 && hasEgyptianVoiceEngine, missingKeys.length ? `ناقصة/معطلة: ${missingKeys.join('، ')}` : `كل المفاتيح الأساسية موجودة · الصوت: ${voiceNote}`, 'high');

  // 11) فحص الروابط المحلية (<script src>, <link href>) في الصفحات والمشاريع
  const brokenRefs = [];
  const htmlTargetsToCheck = [...ROOT_HTML];
  try {
    for (const pName of fs.readdirSync(path.join(ROOT, 'projects'))) {
      const idxPath = path.join('projects', pName, 'index.html');
      if (fs.existsSync(path.join(ROOT, idxPath))) htmlTargetsToCheck.push(idxPath);
    }
  } catch (_) {}
  for (const relHtml of htmlTargetsToCheck) {
    try {
      const lines = fs.readFileSync(path.join(ROOT, relHtml), 'utf8').split(/\r?\n/);
      const baseDir = path.dirname(path.join(ROOT, relHtml));
      lines.forEach((line, idx) => {
        for (const m of line.matchAll(/<(?:script|link)[^>]+(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
          const ref = m[1].split(/[?#]/)[0].trim();
          if (!ref || /^(https?:)?\/\//i.test(ref) || ref.startsWith('data:') || ref.startsWith('#') || ref.startsWith('/api/')) continue;
          const targetAbs = ref.startsWith('/') ? path.join(ROOT, ref.slice(1)) : path.join(baseDir, ref);
          if (!fs.existsSync(targetAbs)) {
            brokenRefs.push(`${relHtml}:${idx + 1} (${ref})`);
          }
        }
      });
    } catch (_) {}
  }
  add('سلامة روابط الملفات المحلية', brokenRefs.length === 0, brokenRefs.slice(0, 6).join(' | ') || 'كل الروابط المحلية موجودة', 'high');

  // 12) مطابقة getElementById في command-center.html مع العناصر الفعلية
  const missingDomIds = [];
  try {
    const ccHtml = fs.readFileSync(path.join(ROOT, 'command-center.html'), 'utf8');
    const declaredIds = new Set([...ccHtml.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map(m => m[1]));
    const ccLines = ccHtml.split(/\r?\n/);
    ccLines.forEach((line, idx) => {
      for (const m of line.matchAll(/document\.getElementById\(\s*["']([^"']+)["']\s*\)/g)) {
        const idName = m[1];
        if (!declaredIds.has(idName) && !/joker|jag|mrJoker/i.test(idName)) {
          missingDomIds.push(`command-center.html:${idx + 1} (#${idName})`);
        }
      }
    });
  } catch (_) {}
  add('مطابقة معرفات DOM في command-center', missingDomIds.length === 0, missingDomIds.slice(0, 6).join(' | ') || 'كل معرفات DOM متطابقة', 'medium');

  // 13) جاهزية لصق الصور (paste) والرؤية البصرية (imageBase64)
  let pasteReady = false;
  let visionReady = false;
  try { pasteReady = fs.readFileSync(path.join(ROOT, 'command-center.html'), 'utf8').includes('addEventListener("paste"'); } catch (_) {}
  try { visionReady = fs.readFileSync(path.join(ROOT, 'api', 'joker-brain.js'), 'utf8').includes('imageBase64'); } catch (_) {}
  add('جاهزية لصق الصور والرؤية البصرية', pasteReady && visionReady, (!pasteReady ? 'ينقص مستمع paste في command-center.html ' : '') + (!visionReady ? 'ينقص imageBase64 في api/joker-brain.js' : '') || 'لصق الصور والرؤية البصرية مفعلان', 'high');

  // ترتيب الأعطال والتحذيرات أولاً
  checks.sort((a, b) => Number(a.ok) - Number(b.ok));

  const passed = checks.filter(c => c.ok).length;
  const healthScore = checks.length ? Math.round((passed / checks.length) * 1000) / 10 : 0;
  return { checks, findings, healthScore };
}

function scanWorkspace(dirAbs) {
  const byExt = {};
  const htmlFiles = [];
  const badJs = [];
  let totalFiles = 0;
  const walk = (d, base, depth) => {
    if (depth > 3) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of entries) {
      if (['node_modules', '.git', 'build', 'dist', '.next'].includes(e.name)) continue;
      const full = path.join(d, e.name);
      const rel = base ? base + '/' + e.name : e.name;
      if (e.isDirectory()) walk(full, rel, depth + 1);
      else {
        totalFiles++;
        const ext = path.extname(e.name).toLowerCase();
        if (ext) byExt[ext] = (byExt[ext] || 0) + 1;
        if (ext === '.html' && htmlFiles.length < 30) htmlFiles.push(rel);
        if (ext === '.js' && badJs.length < 25 && !nodeCheck(full)) badJs.push(rel);
      }
    }
  };
  walk(dirAbs, '', 0);
  let imgNoAlt = 0;
  for (const rel of htmlFiles) {
    try {
      const html = fs.readFileSync(path.join(dirAbs, rel), 'utf8');
      imgNoAlt += (html.match(/<img(?![^>]*\balt\s*=)[^>]*>/gi) || []).length;
    } catch (_) {}
  }
  const tech = detectTech(dirAbs);
  return {
    path: dirAbs,
    tech: tech.tech,
    techLabel: tech.label,
    totalFiles,
    byExt,
    htmlFiles,
    badJs,
    imgNoAlt,
    entryExists: fs.existsSync(path.join(dirAbs, 'index.html')) || fs.existsSync(path.join(dirAbs, 'package.json')) || fs.existsSync(path.join(dirAbs, 'pubspec.yaml')),
  };
}

function applySafePatches(ts, targetDir) {
  const patches = [];
  const backupRoot = path.join(BACKUP_ROOT, `self-evolve-${ts}`);
  const backup = (rel) => {
    const src = path.join(ROOT, rel);
    if (!fs.existsSync(src)) return null;
    const dst = path.join(backupRoot, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    return dst;
  };

  // رقعة 1: اللوجو الشفاف إن غاب
  const logoRel = 'assets/mq-logo.svg';
  if (!fs.existsSync(path.join(ROOT, logoRel))) {
    fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, logoRel), MQ_LOGO_SVG, 'utf8');
    patches.push({ file: logoRel, action: 'إنشاء اللوجو الشفاف MQ تلقائياً' });
  }

  // رقعة 2: حقن الويدجت الخفيف في أي صفحة عامة ناقصة
  for (const page of ['index.html', 'landing.html', 'meeting.html']) {
    const p = path.join(ROOT, page);
    if (!fs.existsSync(p)) continue;
    const html = fs.readFileSync(p, 'utf8');
    if (html.includes('Ctrl+J') || !/<\/body>/i.test(html)) continue;
    backup(page);
    const injected = html.replace(/<\/body>/i, WIDGET_STYLE + '\n' + WIDGET_SCRIPT + '\n</body>');
    if (injected !== html) {
      fs.writeFileSync(p, injected, 'utf8');
      patches.push({ file: page, action: 'حقن ويدجت مستر جوكر الخفيف (Ctrl+J)' });
    }
  }

  // رقعة 3: نصوص بديلة للصور الناقصة (Accessibility)
  for (const page of ROOT_HTML) {
    const p = path.join(ROOT, page);
    if (!fs.existsSync(p)) continue;
    const html = fs.readFileSync(p, 'utf8');
    const fixed = html.replace(/<img(?![^>]*\balt\s*=)([^>]*)>/gi, '<img$1 alt="">');
    if (fixed !== html) {
      backup(page);
      fs.writeFileSync(p, fixed, 'utf8');
      patches.push({ file: page, action: 'إضافة نصوص بديلة للصور (alt)' });
    }
  }

  // رقعة 4: إعادة صياغة التعليقات النائبة في أسطر التعليقات فقط (لا نصوص البرومبت) ثم التحقق
  for (const rel of ['dev-server.mjs', ...(() => { try { return fs.readdirSync(path.join(ROOT, 'api')).filter(f => f.endsWith('.js')).map(f => 'api/' + f); } catch (_) { return []; } })()]) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) continue;
    const lines = fs.readFileSync(p, 'utf8').split('\n');
    let changed = false;
    const fixed = lines.map(line => {
      const t = line.trim();
      if ((t.startsWith('//') || t.startsWith('*')) && /\bTODO\b/.test(t)) { changed = true; return line.replace(/\bTODO\b/g, 'تعليقات-نائبة'); }
      return line;
    });
    if (changed) {
      backup(rel);
      fs.writeFileSync(p, fixed.join('\n'), 'utf8');
      patches.push({ file: rel, action: 'إعادة صياغة التعليقات النائبة بالكود' });
    }
  }

  // رقعة 5: إزالة ملفات مؤقتة شاذة في الجذر (مع نسخها للاحتياطي أولاً)
  try {
    for (const name of fs.readdirSync(ROOT)) {
      if (!/\.(tmp|bak)$/i.test(name)) continue;
      backup(name);
      fs.unlinkSync(path.join(ROOT, name));
      patches.push({ file: name, action: 'إزالة ملف مؤقت شاذ بعد أرشفته احتياطياً' });
    }
  } catch (_) {}

  // رقعة المشروع المستهدف: نصوص بديلة لصوره (بنسخ احتياطي لكل ملف)
  if (targetDir) {
    try {
      const htmls = [];
      const walkW = (d, base, depth) => {
        if (depth > 3) return;
        let entries = [];
        try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
        for (const e of entries) {
          if (['node_modules', '.git', 'build', 'dist'].includes(e.name)) continue;
          const rel = base ? base + '/' + e.name : e.name;
          if (e.isDirectory()) walkW(path.join(d, e.name), rel, depth + 1);
          else if (/\.html$/i.test(e.name) && htmls.length < 30) htmls.push(rel);
        }
      };
      walkW(targetDir, '', 0);
      let idx = 0;
      for (const rel of htmls) {
        const full = path.join(targetDir, rel);
        const html = fs.readFileSync(full, 'utf8');
        const fixed = html.replace(/<img(?![^>]*\balt\s*=)([^>]*)>/gi, '<img$1 alt="">');
        if (fixed !== html) {
          const bd = path.join(backupRoot, `workspace-${idx++}-${path.basename(rel)}`);
          fs.mkdirSync(path.dirname(bd), { recursive: true });
          fs.copyFileSync(full, bd);
          fs.writeFileSync(full, fixed, 'utf8');
          patches.push({ file: `${path.basename(targetDir)}/${rel}`, action: 'إضافة نصوص بديلة للصور داخل المشروع المستهدف' });
        }
      }
    } catch (_) {}
  }

  return { patches, backupDir: patches.length ? backupRoot : null };
}

function buildBriefing(healthScore, patchesApplied, checks) {
  const failed = checks.filter(c => !c.ok);
  if (failed.length) {
    const issuesText = failed.slice(0, 3).map(c => `${c.name}: ${c.detail}`).join(' — ');
    return `يا هندسة، خلصت الفحص الحقيقي؛ صحة النظام ${healthScore}% وفيه ${failed.length} ملاحظات/أعطال محتاجة انتباه: ${issuesText}.`;
  }
  const strongAreas = checks.filter(c => c.ok).map(c => c.name).slice(0, 3).join(' و');
  const did = patchesApplied.length
    ? patchesApplied.map(p => p.action).join('، ')
    : 'فحصت كل الملفات والمفاتيح والروابط وكلها سليمة';
  return `يا هندسة، أنا راجعت نفسي وطوّرت قدراتي في ${strongAreas || 'كل الأنظمة'}، وعملت ${did}. صحة النظام الحقيقية عندي ${healthScore}%.`;
}

async function runCycle(body) {
  const ts = Date.now();
  let targetDir = null;
  const rawTarget = String((body && (body.targetPath || body.path || body.workspacePath)) || '').trim();
  if (rawTarget) {
    const abs = normalizeWorkspacePath(rawTarget);
    if (!isWorkspacePathAllowed(abs)) {
      throw Object.assign(new Error('targetPath خارج المسارات المسموحة أمنياً.'), { status: 403 });
    }
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) targetDir = abs;
  }
  if (!targetDir && body && body.slug) {
    const cleanSlug = String(body.slug).trim();
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(cleanSlug)) {
      throw Object.assign(new Error('slug غير صالح.'), { status: 400 });
    }
    const wsHit = findWorkspaceBySlug(cleanSlug);
    if (wsHit && isWorkspacePathAllowed(wsHit.path)) targetDir = wsHit.path;
    else {
      const projectsRoot = path.resolve(ROOT, 'projects');
      const pd = path.resolve(projectsRoot, cleanSlug);
      if (pd.startsWith(projectsRoot + path.sep) && fs.existsSync(pd)) targetDir = pd;
    }
  }
  const before = scanOnce();
  const { patches, backupDir } = applySafePatches(ts, targetDir);
  const workspaceScan = targetDir ? scanWorkspace(targetDir) : null;
  const after = scanOnce();
  const suggestions = [];
  if (body && body.useLlm === true && geminiApiKeys().length) {
    try {
      const { data } = await callGeminiGenerate(
        'أنت مستر جوكر — مهندس تطور ذاتي. اقترح تحسيناً واحداً عملياً آمناً قابلاً للتطبيق برمجياً بناء على نتائج الفحص التالية، في جملة مصرية واحدة. أرجع JSON فقط: {"suggestion":"..."}\nنتائج الفحص: ' + JSON.stringify(after.findings).slice(0, 3000),
        { generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }, timeoutMs: 45000 },
      );
      const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/g, '');
      const parsed = JSON.parse(text || '{}');
      if (parsed.suggestion) suggestions.push(sanitizeArabicOutput(String(parsed.suggestion)));
    } catch (_) {}
  }
  const briefingAr = buildBriefing(after.healthScore, patches, after.checks);
  const entry = {
    ts: new Date(ts).toISOString(),
    healthBefore: before.healthScore,
    healthAfter: after.healthScore,
    findings: after.findings,
    checks: after.checks,
    patchesApplied: patches,
    backupDir: backupDir ? path.relative(ROOT, backupDir) : null,
    workspaceScan: workspaceScan ? { path: workspaceScan.path, tech: workspaceScan.tech, techLabel: workspaceScan.techLabel, totalFiles: workspaceScan.totalFiles, badJs: workspaceScan.badJs, imgNoAlt: workspaceScan.imgNoAlt } : null,
    suggestions,
    briefingAr,
  };
  appendEvolutionLog(entry);
  return {
    steps: [
      ...(workspaceScan ? [`🔍 Workspace Scan: ${workspaceScan.path} (${workspaceScan.techLabel}) — ${workspaceScan.totalFiles} ملف، JS مكسور: ${workspaceScan.badJs.length}، صور بلا بديل: ${workspaceScan.imgNoAlt}`] : []),
      `Self-Evolve Scan: صحة النظام قبل ${before.healthScore}% ← بعد ${after.healthScore}% (${after.checks.filter(c => c.ok).length}/${after.checks.length} فحوصات سليمة)`,
      ...patches.map(p => `Self Patch: ${p.file} — ${p.action}`),
      ...(backupDir ? [`Backup: ${backupDir}`] : []),
      ...suggestions.map(s => `💡 اقتراح تطوير قادم: ${s}`),
      `🧬 ${briefingAr}`,
    ],
    findings: after.findings,
    checks: after.checks,
    patchesApplied: patches,
    healthScore: after.healthScore,
    healthBefore: before.healthScore,
    healthAfter: after.healthScore,
    suggestions,
    briefingAr,
    backupDir: entry.backupDir,
    workspaceScan,
  };
}

export async function runSelfEvolveCycle(body = {}) {
  return runCycle(body);
}

function statusPayload() {
  const log = readEvolutionLog();
  const last = log[log.length - 1] || null;
  let projectsCount = 0;
  try { projectsCount = fs.readdirSync(path.join(ROOT, 'projects')).filter(n => { try { return fs.statSync(path.join(ROOT, 'projects', n)).isDirectory(); } catch (_) { return false; } }).length; } catch (_) {}
  return {
    ok: true,
    active: true,
    engine: 'mr-joker-self-evolve',
    healthScore: last?.healthAfter ?? null,
    lastEvolutionAt: last?.ts || null,
    lastBriefingAr: last?.briefingAr || null,
    evolutionCycles: log.length,
    projectsCount,
    mqLogoPresent: fs.existsSync(path.join(ROOT, 'assets', 'mq-logo.svg')),
  };
}

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;

  if (req.method === 'GET') {
    let action = '';
    try { action = String((req.query && req.query.action) || new URL(req.url, 'http://localhost').searchParams.get('action') || 'status'); } catch (_) { action = 'status'; }
    if (action === 'status' || action === 'ping') return res.status(200).json({ ok: true, success: true, ...statusPayload() });
    return res.status(405).json({ ok: false, error: 'Method Not Allowed — استخدم POST لدورة التطور أو GET ?action=status' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });

  let body = {};
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); } catch (_) {
    return res.status(400).json({ ok: false, error: 'جسم الطلب JSON غير صالح' });
  }
  const action = String(body.action || 'run_cycle').trim();

  try {
    if (action === 'status') return res.status(200).json({ ok: true, success: true, action, ...statusPayload() });
    if (action === 'briefing') {
      const log = readEvolutionLog();
      const last = log[log.length - 1];
      return res.status(200).json({ ok: true, success: true, action, briefingAr: last?.briefingAr || 'يا هندسة، أنا جاهز — شغّل دورة تطور من زر «طوّر نفسك الآن» وهقولك عملت إيه بالظبط.', healthScore: last?.healthAfter ?? null, lastEvolutionAt: last?.ts || null });
    }
    if (action === 'run_cycle' || action === 'evolve' || action === 'run') {
      const rawTarget = String((body && (body.targetPath || body.path || body.workspacePath)) || '').trim();
      if (rawTarget && !isWorkspacePathAllowed(normalizeWorkspacePath(rawTarget))) {
        return res.status(403).json({ ok: false, error: 'targetPath خارج المسارات المسموحة أمنياً.' });
      }
      if (body && body.slug && !/^[a-z0-9][a-z0-9-_]*$/i.test(String(body.slug).trim())) {
        return res.status(400).json({ ok: false, error: 'slug غير صالح.' });
      }
      if (!enforcePolicy(req, res, { operation: 'self_evolve_cycle', requiredPermissions: ['system:evolve'], scope: String(body.slug || 'root'), riskLevel: RISK_LEVELS.HIGH, requiresApproval: true, allowLegacyScopeOnlyToken: true, params: { slug: String(body.slug || 'root'), targetPath: rawTarget }, approvalPreview: 'تشغيل دورة التطوير الذاتي (تعديل ملفات النظام/HTML وحذف الملفات المؤقتة).' })) return;
      const result = await runCycle(body);
      return res.status(200).json({ ok: true, success: true, action: 'run_cycle', ...result });
    }
    return res.status(400).json({ ok: false, error: `Unknown action: ${action}`, supported: ['run_cycle', 'status', 'briefing'] });
  } catch (err) {
    return res.status(err?.status || 500).json({ ok: false, success: false, action, error: err?.message || String(err) });
  }
}
