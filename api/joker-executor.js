// ============================================================================
// 🃏 Mr. Joker Direct Executor — /api/joker-executor (LOCAL ONLY)
// وكيل تنفيذ مباشر على النظام من شاشة command-center.html الواحدة:
//   organize_crm      فصل crm.html إلى crm-assets/crm.css + crm-assets/crm-script-N.js
//                     مع لوحة تحكم سريعة (طلاب/عملاء/جروبات) — مع نسخة احتياطية آمنة
//   organize_mrspeak  تنظيم projects/mr-speak إلى assets/ + js/ + css/ + index.html
//   export_desktop    ضغط مشروع نظيف (بدون node_modules/.git/.env/أسرار) إلى سطح المكتب
//   run_custom_task   أمر حر -> عقل joker-engineer -> كتابة ملفات حقيقية في projects/<slug>/
//   list_projects     قائمة مشاريع projects/ مع روابط المعاينة والتحميل
//   status            حالة السيرفر وهوية Founder DNA ومسار سطح المكتب
//   git_deploy        git add + commit + push (زر «حفظ ورفع GitHub» في الواجهة)
// محمي بـ verifyJokerRequest (CORS + تنفيذ محلي فقط + سر إداري) ومستثنى من Vercel.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { verifyJokerRequest, resolveSafePath, isWorkspacePathAllowed, requireApprovalToken, getAllowedWorkspaceRoots, isLoopbackLocalRequest, isConfiguredAdminSecret, verifyLocalSessionToken } from './_guard.js';
import { enforcePolicy, RISK_LEVELS } from './core/policy-engine.js';
import { ROOT_DIR as ROOT, slugify, nodeCheck, psQuote, loadFounderDna, getDesktopDir, sanitizeArabicOutput, geminiApiKeys, GEMINI_MODELS, isLocalDeepSeekReady, callLocalDeepSeekChat, DESIGN_ANTI_SLOP_RULES } from './_shared.js';
import engineerHandler from './joker-engineer.js';
import { buildEquationTraces, recalculateEquationTrace } from './_shared.js';
export { buildEquationTraces, recalculateEquationTrace };
import { loadWorkspaces, registerWorkspace } from './_workspaces.js';
import { ensureFullStackFiles, runProjectSmokeTests } from './_fullstack-scaffold.js';
import { publishLiveEvent } from './joker-hub.js';

const ZIP_EXCLUDED_SEGMENTS = new Set([
  'node_modules', '.git', '.vercel', 'exports', '_archive',
  '.engineer-backups', '.evolve-backups', '.self-upgrade-backups', 'bin', 'desktop',
]);

function isSecretFileName(name) {
  return name === 'credentials.json' || name === 'gdrive-token.json'
    || /^client_secret.*\.json$/i.test(name) || /^\.env($|\.)/i.test(name)
    || /\.pem$/i.test(name);
}

// Resolve a user-supplied target inside the project root only (no traversal).
function resolveInsideRoot(targetPath) {
  const raw = String(targetPath || '').trim();
  if (!raw) return ROOT;
  const resolved = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(ROOT, raw);
  const rootResolved = path.resolve(ROOT);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    // مساحات عمل خارجية مسجلة مسموحة صراحة (داخل جذرها فقط)
    const hit = loadWorkspaces().find(w => { const wp = path.resolve(w.path); return resolved === wp || resolved.startsWith(wp + path.sep); });
    if (!hit) return null;
  }
  return resolved;
}

// ---------------------------------------------------------------- organize_crm
function organizeCrm() {
  const steps = [];
  const crmPath = path.join(ROOT, 'crm.html');
  if (!fs.existsSync(crmPath)) throw Object.assign(new Error('ملف crm.html غير موجود في جذر المشروع'), { status: 404 });
  let html = fs.readFileSync(crmPath, 'utf8');
  const original = html;

  // نسخة احتياطية آمنة (مجلد .engineer-backups مستثنى من Git أصلاً)
  const backupDir = path.join(ROOT, '.engineer-backups', 'crm', String(Date.now()));
  fs.mkdirSync(backupDir, { recursive: true });
  fs.copyFileSync(crmPath, path.join(backupDir, 'crm.html'));
  steps.push(`Backup: ${path.join(backupDir, 'crm.html')}`);

  const assetsDir = path.join(ROOT, 'crm-assets');
  const files = [];

  // 1) فصل CSS: كل <style>...</style> إلى crm-assets/crm.css
  const cssParts = [];
  html = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (m, css) => { cssParts.push(css.trim()); return '__CRM_CSS_LINK__'; });
  if (cssParts.length) {
    fs.mkdirSync(assetsDir, { recursive: true });
    const cssPath = path.join(assetsDir, 'crm.css');
    fs.writeFileSync(cssPath, `/* Mahmoud Qutb Systems | Dev — Founder DNA palette #0B0D12 / #22D3EE / #A855F7 */\n${cssParts.join('\n\n')}\n`, 'utf8');
    html = html.replace('__CRM_CSS_LINK__', '<link rel="stylesheet" href="crm-assets/crm.css">');
    files.push('crm-assets/crm.css');
    steps.push(`Organized: CSS extracted -> crm-assets/crm.css (${cssParts.length} style block)`);
  } else if (fs.existsSync(path.join(assetsDir, 'crm.css'))) {
    steps.push('Organized: crm-assets/crm.css already separated');
  }

  // 2) فصل JS: كل <script> داخلي (بدون src وبدون type غير JS) إلى ملف مستقل في نفس الموضع
  let scriptIndex = 0;
  html = html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, code) => {
    if (/\bsrc\s*=/i.test(attrs)) return m;
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    const type = typeMatch ? typeMatch[1].trim().toLowerCase() : '';
    if (type && type !== 'text/javascript' && type !== 'module' && type !== 'application/javascript') return m;
    if (!code.trim()) return m;
    scriptIndex += 1;
    fs.mkdirSync(assetsDir, { recursive: true });
    const rel = `crm-assets/crm-script-${scriptIndex}.js`;
    const abs = path.join(ROOT, rel);
    fs.writeFileSync(abs, code, 'utf8');
    if (!nodeCheck(abs)) {
      throw Object.assign(new Error(`فشل فحص Node --check للملف المستخرج ${rel} — تم الإيقاف بدون كتابة crm.html`), { status: 500 });
    }
    files.push(rel);
    steps.push(`Organized: inline JS #${scriptIndex} -> ${rel} (node --check OK)`);
    const typeAttr = type ? ` type="${type === 'module' ? 'module' : 'text/javascript'}"` : '';
    return `<script src="${rel}"${typeAttr}></script>`;
  });
  if (scriptIndex === 0) steps.push('Organized: inline JS already separated (no inline blocks left)');

  // 3) لوحة تحكم سريعة: طلاب/عملاء (Leads) + جروبات/أوبريشن + نظرة عامة — بأزرار switchTab الحقيقية
  if (!html.includes('id="ccQuickOpsPanel"') && html.includes('id="tab-overview"')) {
    const panel = `<section id="ccQuickOpsPanel" style="background:#121722;border:1px solid rgba(34,211,238,.35);border-radius:16px;padding:14px 16px;margin:12px 0">
      <strong style="color:#22D3EE;font-size:13px">⚡ لوحة تحكم سريعة — إدارة الطلاب/العملاء والجروبات</strong>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
        <button type="button" onclick="switchTab('sales')" style="background:#22D3EE;color:#0B0D12;border:0;border-radius:10px;padding:9px 14px;font-weight:800;cursor:pointer">👥 الطلاب والعملاء (Leads)</button>
        <button type="button" onclick="switchTab('operations')" style="background:#A855F7;color:#fff;border:0;border-radius:10px;padding:9px 14px;font-weight:800;cursor:pointer">💬 الجروبات والأوبريشن</button>
        <button type="button" onclick="switchTab('overview')" style="background:transparent;color:#F8FAFC;border:1px solid rgba(248,250,252,.3);border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer">📊 نظرة عامة</button>
      </div>
    </section>
    `;
    html = html.replace('<section id="tab-overview">', panel + '<section id="tab-overview">');
    steps.push('Organized: Quick Ops dashboard panel injected before #tab-overview (switchTab wired)');
  } else {
    steps.push('Organized: Quick Ops dashboard panel already present');
  }

  if (html !== original) fs.writeFileSync(crmPath, html, 'utf8');
  steps.push('File Organized: crm.html (CSS/JS separated, Founder DNA palette preserved)');
  return { steps, filesCreated: files, previewUrl: '/crm.html' };
}

// ------------------------------------------------------------- organize_mrspeak
const MRSPEAK_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360" role="img" aria-label="Mr. Speak">
<rect width="640" height="360" rx="24" fill="#0B0D12"/>
<rect x="160" y="96" width="320" height="168" rx="20" fill="#121722" stroke="#22D3EE" stroke-width="3"/>
<text x="320" y="172" text-anchor="middle" font-family="Segoe UI, Tahoma, sans-serif" font-size="42" font-weight="800" fill="#F8FAFC">Mr. Speak</text>
<text x="320" y="216" text-anchor="middle" font-family="Segoe UI, Tahoma, sans-serif" font-size="19" fill="#94A3B8">Mahmoud Qutb Systems • Let's English</text>
</svg>
`;

function organizeMrSpeak() {
  const steps = [];
  const dir = path.join(ROOT, 'projects', 'mr-speak');
  if (!fs.existsSync(dir)) throw Object.assign(new Error('مجلد projects/mr-speak غير موجود'), { status: 404 });
  const moved = [];
  for (const d of ['assets', 'js', 'css']) fs.mkdirSync(path.join(dir, d), { recursive: true });

  const indexPath = path.join(dir, 'index.html');
  if (!fs.existsSync(indexPath)) throw Object.assign(new Error('projects/mr-speak/index.html غير موجود'), { status: 404 });
  let html = fs.readFileSync(indexPath, 'utf8');
  const original = html;

  // CSS: استخرج <style> الداخلي + style.css الجذري (إن وجد) إلى css/style.css
  const cssParts = [];
  html = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (m, css) => { cssParts.push(css.trim()); return '__MS_CSS_LINK__'; });
  const rootCss = path.join(dir, 'style.css');
  if (fs.existsSync(rootCss)) cssParts.push(fs.readFileSync(rootCss, 'utf8').trim());
  const cssDest = path.join(dir, 'css', 'style.css');
  if (fs.existsSync(cssDest) && !cssParts.length) {
    steps.push('Organized: css/style.css already in place');
  } else {
    const existing = fs.existsSync(cssDest) ? fs.readFileSync(cssDest, 'utf8').trim() : '';
    fs.writeFileSync(cssDest, [existing, ...cssParts].filter(Boolean).join('\n\n') + '\n', 'utf8');
    moved.push('css/style.css');
    steps.push(`Organized: CSS -> css/style.css (${cssParts.length} source block${cssParts.length === 1 ? '' : 's'})`);
  }
  if (fs.existsSync(rootCss)) { fs.unlinkSync(rootCss); moved.push('style.css (removed after merge)'); }
  if (html.includes('__MS_CSS_LINK__')) html = html.replace('__MS_CSS_LINK__', '<link rel="stylesheet" href="css/style.css">');
  html = html.replace(/href\s*=\s*["']style\.css["']/gi, 'href="css/style.css"');
  if (!/href\s*=\s*["']css\/style\.css["']/.test(html)) {
    html = html.replace(/<\/head>/i, '  <link rel="stylesheet" href="css/style.css">\n</head>');
  }

  // JS: انقل app.js الجذري إلى js/app.js واربطه في الصفحة
  const rootJs = path.join(dir, 'app.js');
  const jsDest = path.join(dir, 'js', 'app.js');
  if (fs.existsSync(rootJs)) {
    if (fs.existsSync(jsDest)) {
      fs.appendFileSync(jsDest, '\n' + fs.readFileSync(rootJs, 'utf8'));
    } else {
      fs.copyFileSync(rootJs, jsDest);
    }
    fs.unlinkSync(rootJs);
    moved.push('js/app.js');
    steps.push('Organized: app.js -> js/app.js');
  } else if (fs.existsSync(jsDest)) {
    steps.push('Organized: js/app.js already in place');
  }
  html = html.replace(/src\s*=\s*["']app\.js["']/gi, 'src="js/app.js"');
  if (!/src\s*=\s*["']js\/app\.js["']/.test(html)) {
    html = html.replace(/<\/body>/i, '  <script src="js/app.js" defer></script>\n</body>');
  }

  // عناصر التفاعل التي يعتمد عليها js/app.js (startBtn / status) إن غابت
  if (!html.includes('id="startBtn"')) {
    const block = `\n    <button id="startBtn" type="button">🎤 ابدأ المحادثة</button>\n    <p id="status" role="status" aria-live="polite"></p>\n    `;
    const lastCloseDiv = html.toLowerCase().lastIndexOf('</div>');
    if (lastCloseDiv !== -1) html = html.slice(0, lastCloseDiv) + block + html.slice(lastCloseDiv);
    else html = html.replace(/<\/body>/i, block + '</body>');
    steps.push('Organized: wired #startBtn + #status controls for js/app.js');
  }

  // أصل محلي واحد على الأقل في assets/ (بدون أي أصول خارجية — Founder DNA)
  const assetsDir = path.join(dir, 'assets');
  if (!fs.readdirSync(assetsDir).length) {
    fs.writeFileSync(path.join(assetsDir, 'mr-speak-logo.svg'), MRSPEAK_LOGO_SVG, 'utf8');
    moved.push('assets/mr-speak-logo.svg');
    steps.push('File Created: assets/mr-speak-logo.svg (local SVG, Founder DNA palette)');
  }

  if (html !== original) fs.writeFileSync(indexPath, html, 'utf8');

  // فحص المسارات المحلية المكسورة في index.html
  const broken = [];
  for (const m of html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
    const ref = m[1].split(/[?#]/)[0];
    if (!ref || /^(https?:)?\/\//i.test(ref) || ref.startsWith('data:')) continue;
    if (!fs.existsSync(path.join(dir, ref))) broken.push(ref);
  }
  steps.push(broken.length ? `Organized: broken local refs fixed except: ${broken.join(', ')}` : 'Organized: all local refs OK (css/style.css, js/app.js)');
  if (fs.existsSync(jsDest) && nodeCheck(jsDest)) steps.push('Organized: js/app.js node --check OK');
  steps.push('File Organized: projects/mr-speak (assets/ + js/ + css/ + index.html)');
  return { steps, filesCreated: moved, brokenRefs: broken, previewUrl: '/projects/mr-speak/index.html' };
}

// ---------------------------------------------------------------- export_desktop
function exportDesktop(body) {
  const steps = [];
  const source = resolveInsideRoot(body.targetPath || body.target || '');
  if (!source) throw Object.assign(new Error('targetPath خارج نطاق المشروع — مرفوض أمنياً'), { status: 400 });
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) {
    throw Object.assign(new Error(`مجلد المشروع غير موجود: ${body.targetPath || '(root)'}`), { status: 404 });
  }
  const slug = slugify(body.zipName || body.slug || path.basename(source), 'mr-joker-export');
  const zipName = `${slug}.zip`;
  const desktopDir = getDesktopDir();
  fs.mkdirSync(desktopDir, { recursive: true });

  // نسخ نظيف مرحلي مع استبعاد الأسرار والضخامة قبل الضغط
  const staging = path.join(os.tmpdir(), `joker-export-${slug}-${Date.now()}`);
  const excluded = [];
  fs.cpSync(source, staging, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(source, src);
      if (!rel) return true;
      const segments = rel.split(path.sep);
      const base = segments[segments.length - 1];
      if (segments.some((s) => ZIP_EXCLUDED_SEGMENTS.has(s)) || isSecretFileName(base)) { excluded.push(rel); return false; }
      return true;
    },
  });
  steps.push(`Exported: staged clean copy of ${path.relative(ROOT, source) || '(project root)'} (excluded: ${[...new Set(excluded)].slice(0, 6).join(', ') || 'none'}${excluded.length > 6 ? ' …' : ''})`);

  const desktopZip = path.join(desktopDir, zipName);
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `Compress-Archive -Path ${psQuote(path.join(staging, '*'))} -DestinationPath ${psQuote(desktopZip)} -Force`],
      { stdio: 'pipe', timeout: 180000, shell: false }
    );
  } finally {
    try { fs.rmSync(staging, { recursive: true, force: true }); } catch (_) {}
  }
  if (!fs.existsSync(desktopZip)) throw Object.assign(new Error('فشل إنشاء ملف ZIP على سطح المكتب'), { status: 500 });
  const size = fs.statSync(desktopZip).size;
  steps.push(`Exported to Desktop: ${desktopZip} (${size} bytes)`);

  // نسخة في exports/ ليعمل رابط التحميل المباشر عبر dev-server الحالي
  const exportsDir = path.join(ROOT, 'exports');
  fs.mkdirSync(exportsDir, { recursive: true });
  fs.copyFileSync(desktopZip, path.join(exportsDir, zipName));
  const downloadUrl = `/exports/${zipName}`;
  return { steps, desktopPath: desktopZip, downloadUrl, zipUrl: downloadUrl, fileName: zipName, size };
}

// ---------------------------------------------------------------- run_custom_task
async function runCustomTask(req, body) {
  const steps = [];
  const prompt = String(body.prompt || body.task || body.command || body.instruction || '').trim();
  if (!prompt) throw Object.assign(new Error('اكتب الأمر الحر المطلوب تنفيذه'), { status: 400 });

  // استدعاء عقل المهندس بنفس طلب المستخدم (العناوين تحمل التوكن) والتقاط رده
  let captured = null; let statusCode = 200;
  const fakeRes = {
    headersSent: false,
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(obj) { captured = obj; this.headersSent = true; return this; },
    end() { this.headersSent = true; return this; },
  };
  // مسار خارجي مذكور في الأمر يُقبل فقط إذا كان داخل قائمة المسارات المسموحة (Allowlist)
  if (!body.workspacePath) {
    const pm = prompt.match(/[A-Za-z]:\\[^\s"']+|~\/[^\s"']+/);
    if (pm && isWorkspacePathAllowed(pm[0])) body = { ...body, workspacePath: pm[0] };
  } else if (!isWorkspacePathAllowed(body.workspacePath)) {
    throw Object.assign(new Error('workspacePath خارج المسارات المسموحة أمنياً.'), { status: 403 });
  }
  const fakeReq = {
    method: 'POST',
    headers: { ...(req.headers || {}) },
    query: req.query || {},
    body: { prompt, slug: body.slug, projectName: body.projectName, activeSlug: body.activeSlug, workspacePath: body.workspacePath, sync: true },
  };
  await engineerHandler(fakeReq, fakeRes);
  if (!captured || captured.ok === false) {
    const err = Object.assign(new Error(captured?.error || 'فشل عقل المهندس في توليد الخطة/الملفات'), { status: statusCode >= 400 ? statusCode : 502 });
    err.steps = steps;
    throw err;
  }
  const slug = captured.slug;
  // تنفيذ حقيقي فقط: أي رد بلا ملفات مكتوبة على القرص يُرفض كمشروع وهمي
  const wsHit = loadWorkspaces().find(w => w.slug === slug);
  const indexOnDisk = slug === 'main-website'
    ? fs.existsSync(path.join(ROOT, 'index.html'))
    : (wsHit ? fs.existsSync(path.join(wsHit.path, 'index.html')) : fs.existsSync(path.join(ROOT, 'projects', slug, 'index.html')));
  if (!slug || !Array.isArray(captured.filesCreated) || !captured.filesCreated.length || !indexOnDisk) {
    const err = Object.assign(new Error('المحرك لم يكتب ملفات حقيقية على القرص — تم رفض النتيجة الوهمية وسيُعاد التنفيذ الكامل'), { status: 502 });
    err.steps = steps;
    throw err;
  }
  for (const f of captured.filesCreated || []) steps.push(`File Created: projects/${slug}/${f}`);
  steps.push(`Organized: project "${captured.projectName || slug}" ready — preview ${captured.previewUrl}`);
  const appJs = path.join(ROOT, 'projects', slug, 'app.js');
  if (fs.existsSync(appJs)) steps.push(nodeCheck(appJs) ? 'Verified: app.js node --check OK' : 'Verified: app.js node --check FAILED (راجع الكود المولّد)');
  if (captured.qa) {
    steps.push(`Self-Healing QA: ${captured.qa.ok ? 'سليم' : 'يحتاج مراجعة'}${captured.qa.healed?.length ? ' — إصلاحات: ' + captured.qa.healed.join('، ') : ''}`);
    for (const h of captured.qa.healed || []) steps.push(`File Healed: ${h}`);
  }
  if (captured.action === 'edit_project') steps.push(`Surgical Edit: تم تعديل ${slug} جراحياً بدون إعادة بناء (${(captured.filesEdited || []).join(', ')})`);
  if (captured.reasoningSummaryAr) steps.push(`🧠 التفكير: ${captured.reasoningSummaryAr}`);
  // مسجل فعلياً في المشاريع النشطة (project-context.json حدّثه الـ Engineer قبل الرد)
  steps.push(`Registered: projects/${slug} مسجل في قائمة المشاريع النشطة ومعاينته ${captured.previewUrl}`);
  // ضغط تلقائي إلى سطح المكتب — أي مشروع مولّد يخرج ZIP جاهزاً فوراً
  // (الموقع الرئيسي يُنشر من الجذر مباشرة فلا ZIP منفصل له)
  let desktopPath = null;
  if (slug === 'main-website') {
    steps.push('Exported: الموقع الرئيسي يُنشر من جذر المشروع مباشرة — ZIP كامل عند الطلب من زر تصدير Desktop');
  } else {
    try {
      const exp = exportDesktop({ slug, targetPath: wsHit ? wsHit.path : `projects/${slug}` });
      steps.push(...exp.steps);
      desktopPath = exp.desktopPath;
    } catch (e) {
      steps.push(`Exported to Desktop: تعذر الضغط التلقائي (${e?.message || e}) — استخدم زر تصدير Desktop`);
    }
  }
  return {
    steps,
    slug,
    projectName: captured.projectName || slug,
    previewUrl: captured.previewUrl,
    url: captured.previewUrl,
    downloadUrl: captured.downloadUrl,
    desktopPath,
    desktopZip: desktopPath,
    designUrls: captured.designUrls || [],
    filesCreated: captured.filesCreated || [],
    qa: captured.qa || null,
    groundingSources: captured.groundingSources || [],
    groundingQueries: captured.groundingQueries || [],
    groundingUsed: Boolean(captured.groundingUsed),
    reasoningSummaryAr: captured.reasoningSummaryAr || '',
    message: captured.message || '',
  };
}

// ---------------------------------------------------------------- project code viewer (Antigravity-style file pane)
function resolveSlugDir(slug) {
  const clean = String(slug || '').trim();
  if (!clean || !/^[a-z0-9][a-z0-9-_]*$/i.test(clean)) return null;
  if (clean === 'main-website') return ROOT;
  try {
    const ws = loadWorkspaces().find(w => w.slug === clean);
    if (ws && isWorkspacePathAllowed(ws.path)) return path.resolve(ws.path);
  } catch (_) {}
  const projectsRoot = path.resolve(ROOT, 'projects');
  const pd = path.resolve(projectsRoot, clean);
  if (pd.startsWith(projectsRoot + path.sep) && fs.existsSync(pd)) return pd;
  if (clean === 'movie-night') {
    const rd = path.join(ROOT, 'movie-night');
    if (fs.existsSync(rd)) return rd;
  }
  return null;
}
function listProjectFiles(slug) {
  const dir = resolveSlugDir(slug);
  if (!dir) throw Object.assign(new Error('المشروع غير موجود: ' + slug), { status: 404 });
  const files = [];
  const skipDirs = new Set(['node_modules', '.git', 'build', 'dist', '.next', 'backups']);
  const walk = (d, base, depth) => {
    if (depth > 3 || files.length >= 300) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (skipDirs.has(e.name)) continue;
      const rel = base ? base + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), rel, depth + 1);
      else {
        if (/(^\.env|credentials\.json|gdrive-token|client_secret|\.pem$)/i.test(e.name)) continue;
        try {
          const st = fs.statSync(path.join(d, e.name));
          files.push({ path: rel, size: st.size });
        } catch (_) {}
      }
    }
  };
  walk(dir, '', 0);
  return { steps: [`Organized: found ${files.length} file(s) in ${slug}`], slug, dir, files };
}
function readProjectFile(slug, relPath) {
  const dir = resolveSlugDir(slug);
  if (!dir) throw Object.assign(new Error('المشروع غير موجود: ' + slug), { status: 404 });
  let resolved;
  try {
    resolved = resolveSafePath(dir, relPath, { blockSecrets: true, blockSystemCore: true });
  } catch (e) {
    throw Object.assign(new Error('مسار ملف غير مسموح: ' + relPath), { status: 403 });
  }
  const { full, rel } = resolved;
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    throw Object.assign(new Error('الملف غير موجود: ' + rel), { status: 404 });
  }
  const size = fs.statSync(full).size;
  if (size > 400000) throw Object.assign(new Error('الملف كبير جداً للعرض المباشر: ' + Math.round(size / 1024) + 'KB'), { status: 413 });
  const content = fs.readFileSync(full, 'utf8');
  return { steps: [`File Read: ${rel} (${size} bytes)`], slug, path: rel, size, content };
}

function saveProjectFile(body) {
  const slug = body.slug || body.activeSlug;
  const dir = resolveSlugDir(slug);
  if (!dir) throw Object.assign(new Error('المشروع غير موجود: ' + slug), { status: 404 });
  const rawRel = String(body.path || body.filePath || '');
  const content = String(body.content ?? '');
  let resolved;
  try {
    resolved = resolveSafePath(dir, rawRel, { blockSecrets: true, blockSystemCore: true });
  } catch (e) {
    throw Object.assign(new Error('مسار ملف غير مسموح: ' + rawRel), { status: 403 });
  }
  const { full, rel } = resolved;
  if (!content.trim()) throw Object.assign(new Error('محتوى الملف فارغ'), { status: 400 });
  if (content.length > 400000) throw Object.assign(new Error('الملف أكبر من حد الحفظ المباشر'), { status: 413 });
  const backupDir = path.join(ROOT, '.engineer-backups', `${slug}-save-${Date.now()}`);
  if (fs.existsSync(full)) {
    const bd = path.join(backupDir, rel);
    fs.mkdirSync(path.dirname(bd), { recursive: true });
    fs.copyFileSync(full, bd);
  }
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  const syntaxOk = !rel.toLowerCase().endsWith('.js') || nodeCheck(full);
  return {
    steps: [`File Saved: ${rel} (${content.length} حرف)${syntaxOk ? '' : ' — تحذير: بناء JS غير سليم'}`],
    slug, path: rel, syntaxOk,
    backupDir: fs.existsSync(backupDir) ? backupDir : null,
  };
}

// ---------------------------------------------------------------- list_projects / status / git
function listProjects() {
  const steps = [];
  const projectsDir = path.join(ROOT, 'projects');
  const list = [];
  if (fs.existsSync(projectsDir)) {
    for (const name of fs.readdirSync(projectsDir).sort()) {
      const dir = path.join(projectsDir, name);
      try {
        if (!fs.statSync(dir).isDirectory()) continue;
      } catch (_) { continue; }
      const assetsDir = path.join(dir, 'assets');
      const assets = fs.existsSync(assetsDir)
        ? fs.readdirSync(assetsDir).filter(f => /\.(svg|png|webp|jpe?g)$/i.test(f)).sort().map(f => `/projects/${name}/assets/${f}`)
        : [];
      let mtimeMs = 0;
      try { mtimeMs = fs.statSync(path.join(dir, 'index.html')).mtimeMs; } catch (_) { try { mtimeMs = fs.statSync(dir).mtimeMs; } catch (_) {} }
      list.push({
        slug: name,
        name,
        dir: `projects/${name}`,
        previewUrl: `/projects/${name}/index.html`,
        downloadUrl: `/exports/${name}.zip`,
        hasIndex: fs.existsSync(path.join(dir, 'index.html')),
        assets,
        _mtimeMs: mtimeMs,
      });
    }
  }
  // Movie Night canonical copy lives at repo-root movie-night/ — expose it as a real project too
  if (!list.some(p => p.slug === 'movie-night') && fs.existsSync(path.join(ROOT, 'movie-night', 'index.html'))) {
    const rootAssetsDir = path.join(ROOT, 'movie-night', 'assets');
    const rootAssets = fs.existsSync(rootAssetsDir)
      ? fs.readdirSync(rootAssetsDir).filter(f => /\.(svg|png|webp|jpe?g)$/i.test(f)).sort().map(f => `/movie-night/assets/${f}`)
      : [];
    let rootMtimeMs = 0;
    try { rootMtimeMs = fs.statSync(path.join(ROOT, 'movie-night', 'index.html')).mtimeMs; } catch (_) {}
    list.unshift({
      slug: 'movie-night',
      name: "Movie Night — Let's English",
      dir: 'movie-night',
      previewUrl: '/movie-night/index.html',
      downloadUrl: '/exports/movie-night.zip',
      hasIndex: true,
      assets: rootAssets,
      _mtimeMs: rootMtimeMs,
    });
  }
  // الموقع الرئيسي الجذري كمشروع أساسي دائم داخل القائمة (قابل للمعاينة والتعديل الجراحي بالاسم)
  if (!list.some(p => p.slug === 'main-website') && fs.existsSync(path.join(ROOT, 'index.html'))) {
    const mainAssetsDir = path.join(ROOT, 'assets');
    const mainAssets = fs.existsSync(mainAssetsDir)
      ? fs.readdirSync(mainAssetsDir).filter(f => /\.(svg|png|webp|jpe?g)$/i.test(f)).sort().map(f => `/assets/${f}`)
      : [];
    let mainMtimeMs = 0;
    try { mainMtimeMs = fs.statSync(path.join(ROOT, 'index.html')).mtimeMs; } catch (_) {}
    list.push({
      slug: 'main-website',
      name: 'الموقع الرئيسي — Mahmoud Qutb Systems',
      dir: '.',
      previewUrl: '/index.html',
      downloadUrl: '/exports/main-website.zip',
      hasIndex: true,
      assets: mainAssets,
      _mtimeMs: mainMtimeMs,
    });
  }
  // مساحات عمل خارجية مسجلة (أي مجلد على الجهاز) تنضم لنفس القائمة
  try {
    for (const ws of loadWorkspaces()) {
      if (list.some(p => p.slug === ws.slug)) continue;
      const assetsDir = path.join(ws.path, 'assets');
      const wsAssets = fs.existsSync(assetsDir)
        ? fs.readdirSync(assetsDir).filter(f => /\.(svg|png|webp|jpe?g)$/i.test(f)).sort().map(f => `/external/${ws.slug}/assets/${f}`)
        : [];
      let mtimeMs = 0;
      try { mtimeMs = fs.statSync(path.join(ws.path, 'index.html')).mtimeMs; } catch (_) { try { mtimeMs = fs.statSync(ws.path).mtimeMs; } catch (_) {} }
      list.push({
        slug: ws.slug,
        name: ws.name,
        dir: ws.path,
        path: ws.path,
        kind: 'external',
        tech: ws.tech,
        techLabel: ws.techLabel,
        previewUrl: `/external/${ws.slug}/index.html`,
        downloadUrl: '',
        hasIndex: fs.existsSync(path.join(ws.path, 'index.html')),
        assets: wsAssets,
        _mtimeMs: mtimeMs,
      });
    }
  } catch (_) {}
  let activeSlug = null;
  try {
    const ctx = JSON.parse(fs.readFileSync(path.join(ROOT, 'project-context.json'), 'utf8'));
    if (ctx?.activeSlug && list.some(p => p.slug === ctx.activeSlug)) activeSlug = ctx.activeSlug;
  } catch (_) {}
  if (!activeSlug) activeSlug = list.some(p => p.slug === 'mr-speak') ? 'mr-speak' : (list[0]?.slug || null);
  // الأحدث أولاً: آخر مشروع اتولّد/اتعدّل يتصدر القائمة والاختيار التلقائي
  list.sort((a, b) => (b._mtimeMs || 0) - (a._mtimeMs || 0));
  for (const p of list) delete p._mtimeMs;
  steps.push(`Organized: found ${list.length} project(s) in projects/`);
  return { steps, projects: list, activeSlug };
}

function executorStatus() {
  const dna = loadFounderDna();
  const dnaExists = Boolean(dna && dna.founder);
  const dnaVersion = dna?.version || null;
  return {
    steps: [
      dnaExists ? `Founder DNA loaded (v${dnaVersion || '?'})` : 'Founder DNA missing',
      `Desktop target: ${getDesktopDir()}`,
    ],
    server: 'online',
    founderDna: dnaExists,
    founderDnaVersion: dnaVersion,
    desktopDir: getDesktopDir(),
    projectsCount: listProjects().projects.length,
    time: new Date().toISOString(),
  };
}

function testProject(body) {
  const slug = String(body.slug || body.activeSlug || 'main-website').trim();
  const dir = resolveSlugDir(slug);
  if (!dir) throw Object.assign(new Error('المشروع غير موجود: ' + slug), { status: 404 });
  const report = runProjectSmokeTests(dir, slug);
  return {
    steps: [
      `Testing (${slug}) via ${report.runner}: ${report.ok ? 'PASS' : 'FAIL'} (${report.passedCount} passed, ${report.failedCount} failed)`,
      ...report.logs.slice(0, 12),
    ],
    slug,
    testOk: report.ok,
    testReport: report,
  };
}

function emitLive(type, payload) {
  try {
    publishLiveEvent(type, payload);
  } catch (_) {}
}

function normalizeProjectSlug(raw) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 40);
  if (!clean || !/^[a-z0-9][a-z0-9-_]*$/.test(clean)) return '';
  return clean;
}

function sanitizeRelProjectPath(raw) {
  const s = String(raw || '').trim().replace(/\\/g, '/').replace(/^\.\/+/, '');
  if (!s || s.length > 120 || s.startsWith('/') || /^[a-zA-Z]:/.test(s)) return '';
  const normalized = path.posix.normalize(s);
  if (!normalized || normalized === '.' || normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) return '';
  if (/(^|\/)(node_modules|\.git|\.vercel)(\/|$)/i.test(normalized)) return '';
  if (/(^|\/)(\.env[^/]*|credentials\.json|gdrive-token\.json|client_secret[^/]*\.json)$/i.test(normalized)) return '';
  if (/\.pem$/i.test(normalized)) return '';
  if (!/\.(html?|css|js|mjs|cjs|json|md|txt|svg)$/i.test(normalized)) return '';
  return normalized;
}

function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseModelJson(text) {
  const raw = String(text || '').trim();
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(cleaned); } catch (_) {}
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (_) {}
  }
  throw new Error('رد الموديل مش JSON صالح');
}

function groqApiKeys() {
  const names = ['GROQ_API_KEY', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3'];
  const keys = [];
  for (const name of names) {
    const raw = String(process.env[name] || '').trim();
    if (!raw || raw === '[SENSITIVE]') continue;
    for (const part of raw.split(',')) {
      const key = part.trim();
      if (key && key !== '[SENSITIVE]' && !keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

function isQuotaPressureError(status, message) {
  return (
    status === 429 ||
    status === 503 ||
    /quota|rate[\s_-]*limit|too many requests|resource[\s_-]*exhausted|high demand|overloaded|service unavailable|(?:^|\D)(?:429|503)(?:\D|$)/i.test(
      String(message || '')
    )
  );
}

function buildProviderError(provider, model, status, message) {
  const code = Number(status) || 0;
  const err = new Error(
    `${provider}${model ? `:${model}` : ''}${code ? ` HTTP ${code}` : ''} — ${String(message || 'فشل غير معروف').slice(0, 180)}`
  );
  err.provider = provider;
  err.model = model || '';
  err.status = code;
  err.quota = isQuotaPressureError(code, message);
  return err;
}

function abortError() {
  return Object.assign(new Error('تم إلغاء الطلب.'), { code: 'ABORTED' });
}

async function sleepWithAbort(ms, signal) {
  if (!(ms > 0)) return;
  if (signal?.aborted) throw abortError();
  await new Promise((resolve, reject) => {
    let timer;
    const onAbort = () => { clearTimeout(timer); reject(abortError()); };
    timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function callBuildLLM({ systemPrompt, userPrompt, jsonMode = false, timeoutMs = 19000, maxOutputTokens = 4096, temperature = 0.2, signal } = {}) {
  const budgetMs = Math.max(1000, Number(timeoutMs) || 19000);
  const deadline = Date.now() + budgetMs;
  const errors = [];
  const makeSignal = (budgetMs) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(250, budgetMs));
    const onParent = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onParent, { once: true });
    }
    const cleanup = () => {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onParent);
    };
    return { signal: controller.signal, cleanup, controller };
  };
  if (signal?.aborted) throw abortError();

  const runConcurrentAttempts = async (attempts, runAttempt, capMs) => {
    const remaining = Math.max(250, deadline - Date.now());
    const perAttempt = Math.max(250, Math.min(remaining, capMs));
    const controllers = [];
    try {
      return await Promise.any(
        attempts.map(async (attempt) => {
          const { signal: attemptSignal, cleanup, controller } = makeSignal(perAttempt);
          controllers.push(controller);
          try {
            if (signal?.aborted) throw abortError();
            return await runAttempt(attempt, attemptSignal);
          } catch (e) {
            if (signal?.aborted || e?.code === 'ABORTED') throw abortError();
            throw e;
          } finally {
            cleanup();
          }
        })
      );
    } finally {
      for (const controller of controllers) {
        try { controller.abort(); } catch (_) {}
      }
    }
  };

  const geminiKeys = geminiApiKeys();
  let geminiQuotaHit = false;
  if (geminiKeys.length) {
    const geminiBaseUrl = String(process.env.GEMINI_API_BASE_URL || 'https://generativelanguage.googleapis.com').trim().replace(/\/+$/, '');
    const models = GEMINI_MODELS.slice(0, 2);
    const attempts = [];
    for (const key of geminiKeys.slice(0, 2)) for (const model of models) attempts.push({ key, model });
    const runGeminiAttempt = async ({ key, model }, attemptSignal) => {
      let res;
      try {
        res = await fetch(`${geminiBaseUrl}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
            generationConfig: { temperature, maxOutputTokens },
          }),
          signal: attemptSignal,
        });
      } catch (e) {
        if (signal?.aborted) throw abortError();
        throw buildProviderError('gemini', model, e?.status || 0, e?.name === 'AbortError' ? 'timeout' : (e?.message || String(e)));
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        const msg = String(data?.error?.message || `Gemini HTTP ${res.status}`);
        throw buildProviderError('gemini', model, res.status, msg);
      }
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || '').join('').trim();
      if (!text) throw buildProviderError('gemini', model, res.status, 'رد فارغ من الموديل');
      return { text, model, provider: 'gemini' };
    };
    try {
      return await runConcurrentAttempts(attempts, runGeminiAttempt, 7000);
    } catch (agg) {
      if (signal?.aborted) throw abortError();
      const providerErrors = agg?.errors || [agg];
      geminiQuotaHit = providerErrors.some((e) => e?.quota);
      for (const e of providerErrors) errors.push(String(e?.message || e).slice(0, 180));
    }
  }

  if (signal?.aborted) throw abortError();
  const groqKeys = groqApiKeys();
  if (groqKeys.length && deadline - Date.now() > 1200) {
    if (geminiQuotaHit) {
      const backoffMs = Math.min(400, Math.max(0, deadline - Date.now() - 1200));
      await sleepWithAbort(backoffMs, signal);
    }
    if (signal?.aborted) throw abortError();
    const groqBaseUrl = String(process.env.GROQ_API_BASE_URL || 'https://api.groq.com/openai/v1').trim().replace(/\/+$/, '');
    const groqModels = Array.from(
      new Set(
        [String(process.env.GROQ_MODEL || '').trim(), 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'].filter(Boolean)
      )
    ).slice(0, 2);
    const groqAttempts = [];
    for (const key of groqKeys.slice(0, 2)) for (const model of groqModels) groqAttempts.push({ key, model });
    const runGroqAttempt = async ({ key, model }, attemptSignal) => {
      const requestBody = {
        model,
        temperature,
        max_tokens: Math.max(256, Math.min(Number(maxOutputTokens) || 4096, 8192)),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };
      if (jsonMode) requestBody.response_format = { type: 'json_object' };
      let res;
      try {
        res = await fetch(`${groqBaseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify(requestBody),
          signal: attemptSignal,
        });
      } catch (e) {
        if (signal?.aborted) throw abortError();
        throw buildProviderError('groq', model, e?.status || 0, e?.name === 'AbortError' ? 'timeout' : (e?.message || String(e)));
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        const msg = String(data?.error?.message || data?.error || `Groq HTTP ${res.status}`);
        throw buildProviderError('groq', model, res.status, msg);
      }
      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!text) throw buildProviderError('groq', model, res.status, 'رد فارغ من الموديل');
      return { text, model, provider: 'groq' };
    };
    try {
      return await runConcurrentAttempts(groqAttempts, runGroqAttempt, 8000);
    } catch (agg) {
      if (signal?.aborted) throw abortError();
      for (const e of agg?.errors || [agg]) errors.push(String(e?.message || e).slice(0, 180));
    }
  }

  if (signal?.aborted) throw abortError();
  if (deadline - Date.now() > 1500 && await isLocalDeepSeekReady(Math.min(700, Math.max(100, deadline - Date.now() - 1200)))) {
    if (signal?.aborted) throw abortError();
    const localBudget = deadline - Date.now();
    if (localBudget > 800) {
      try {
        const localPromise = callLocalDeepSeekChat({
          systemPrompt,
          userPrompt,
          jsonMode,
          temperature,
          timeoutMs: Math.min(localBudget, 6000),
        });
        const localResult = await new Promise((resolve, reject) => {
          let settled = false;
          const onAbort = () => {
            if (settled) return;
            settled = true;
            reject(abortError());
          };
          const finish = (fn, value) => {
            if (settled) return;
            settled = true;
            if (signal) signal.removeEventListener('abort', onAbort);
            fn(value);
          };
          if (signal) {
            if (signal.aborted) return onAbort();
            signal.addEventListener('abort', onAbort, { once: true });
          }
          localPromise.then((val) => finish(resolve, val), (err) => finish(reject, err));
        });
        const { text } = localResult || {};
        if (text && text.trim()) return { text: text.trim(), model: 'local-deepseek', provider: 'local-deepseek' };
        errors.push('ollama: رد فارغ');
      } catch (e) {
        if (signal?.aborted || e?.code === 'ABORTED') throw abortError();
        errors.push('ollama:' + String(e?.message || e).slice(0, 140));
      }
    }
  }
  if (signal?.aborted) throw abortError();
  throw new Error('تعذّر توليد خطة/ملف من محركات الذكاء الاصطناعي: ' + (errors.slice(0, 4).join(' | ') || 'لا يوجد محرك متاح'));
}

function createProject(body) {
  const rawSlug = String(body.slug ?? '');
  if (rawSlug.includes('\0') || rawSlug.includes('..') || /[\\/]/.test(rawSlug)) {
    throw Object.assign(new Error('slug غير صالح — ممنوع استخدام مسارات أو .. داخل اسم المشروع'), { status: 400 });
  }
  const slug = normalizeProjectSlug(rawSlug);
  if (!slug) throw Object.assign(new Error('slug غير صالح — استخدم حروف إنجليزية وأرقام و - _ فقط'), { status: 400 });
  if (slug === 'main-website' || slug === 'movie-night') throw Object.assign(new Error('اسم المشروع محجوز: ' + slug), { status: 400 });
  const projectsRoot = path.resolve(ROOT, 'projects');
  const dir = path.resolve(projectsRoot, slug);
  if (!dir.startsWith(projectsRoot + path.sep)) throw Object.assign(new Error('مسار المشروع غير مسموح'), { status: 403 });
  const existed = fs.existsSync(dir);
  if (!existed) fs.mkdirSync(dir, { recursive: true });
  emitLive('live_step', {
    event: 'step_done',
    step: 'create_project',
    slug,
    ok: true,
    created: !existed,
    labelAr: existed ? `المشروع ${slug} موجود بالفعل` : `تم إنشاء مجلد المشروع ${slug}`,
  });
  return { steps: [`Project ${existed ? 'Ready' : 'Created'}: projects/${slug}`], slug, dir: `projects/${slug}`, created: !existed };
}

async function planProjectFiles(body, signal) {
  const idea = String(body.idea || body.prompt || '').trim();
  if (!idea) throw Object.assign(new Error('idea مطلوب لتجهيز خطة المشروع'), { status: 400 });
  if (idea.length > 6000) throw Object.assign(new Error('فكرة المشروع طويلة جداً (الحد 6000 حرف)'), { status: 413 });
  const maxFiles = clampInt(body.maxFiles, 6, 1, 8);
  let slug = normalizeProjectSlug(body.slug);
  if (!slug) slug = 'proj-' + Date.now().toString(36).slice(-6);
  const projectName = String(body.projectName || '').trim().slice(0, 80) || slug;

  emitLive('live_step', { event: 'step_start', step: 'plan', slug, labelAr: 'جاري تجهيز خطة الملفات…' });
  const traces = buildEquationTraces(idea, { slug });
  for (const tr of traces) emitLive('live_equation', { ...tr, prompt: idea.slice(0, 500), sourceTool: 'build_plan' });

  const systemPrompt = [
    'أنت مهندس برمجيات خبير. حوّل فكرة المشروع إلى خطة ملفات صغيرة قابلة للتنفيذ.',
    'أعد JSON فقط بدون أي شرح خارجي ولا markdown، بالشكل:',
    '{"summaryAr":"جملة عربية قصيرة","equations":["معادلة نصية إن وجدت"],"files":[{"path":"index.html","purpose":"..."},{"path":"style.css","purpose":"..."},{"path":"app.js","purpose":"..."},{"path":"tests/smoke.test.mjs","purpose":"..."}]}',
    `القيود: مسارات نسبية بحروف إنجليزية فقط بدون ..، عدد الملفات ≤ ${maxFiles}، يجب أن تشمل index.html و tests/smoke.test.mjs، وأنواع مسموحة: html css js mjs json md svg.`,
    'اجعل المشروع ويب بسيط يعمل فوراً: واجهة عربية RTL، منطق حقيقي في app.js، واختبار smoke فعلي في tests/smoke.test.mjs يطبع أسطر PASS | ... ويخرج بكود 0.',
    DESIGN_ANTI_SLOP_RULES,
    'اختر مدرسة فنية واضحة تناسب مجال المشروع (تحريري فاتح فخم / SaaS Bento عصري / جريء عالي التباين) ولا تفرض ألوان Navy/Cyan/Purple أو قالب 3 كروت متساوية.',
  ].join('\n');
  const userPrompt = `فكرة المشروع: ${idea}\nاسم المشروع: ${projectName}\nslug: ${slug}\nأقصى عدد ملفات: ${maxFiles}`;

  let planData = null;
  let model = '';
  try {
    const llm = await callBuildLLM({ systemPrompt, userPrompt, jsonMode: true, timeoutMs: 19000, maxOutputTokens: 1400, temperature: 0.2, signal });
    model = llm.model;
    planData = parseModelJson(llm.text);
  } catch (e) {
    const aborted = e?.code === 'ABORTED' || signal?.aborted;
    emitLive('live_step', { event: 'error', step: 'plan', slug, error: aborted ? 'تم إلغاء الطلب' : String(e?.message || e).slice(0, 180) });
    if (aborted) throw e;
    throw Object.assign(new Error(String(e?.message || e)), { status: 502 });
  }

  const files = [];
  const seen = new Set();
  const addFile = (rawPath, rawPurpose) => {
    if (files.length >= maxFiles) return;
    const rel = sanitizeRelProjectPath(rawPath);
    if (!rel || seen.has(rel)) return;
    seen.add(rel);
    files.push({ path: rel, purpose: String(rawPurpose || '').trim().slice(0, 160) });
  };
  addFile('index.html', 'واجهة المشروع الرئيسية القابلة للتشغيل');
  if (maxFiles >= 4) {
    addFile('style.css', 'تنسيقات الواجهة');
    addFile('app.js', 'منطق التطبيق الحقيقي');
  }
  const rawFiles = Array.isArray(planData?.files) ? planData.files : [];
  for (const item of rawFiles) {
    addFile(typeof item === 'string' ? item : item?.path, typeof item === 'object' ? item?.purpose : '');
  }
  if (maxFiles >= 2 && !seen.has('tests/smoke.test.mjs')) {
    if (files.length >= maxFiles) files.pop();
    addFile('tests/smoke.test.mjs', 'اختبار Smoke فعلي يطبع PASS | ويتحقق من الملفات والتشغيل');
  }
  const summaryAr = String(planData?.summaryAr || '').trim().slice(0, 500) || `خطة بناء مشروع ${projectName} (${files.length} ملف).`;
  const equations = Array.isArray(planData?.equations)
    ? planData.equations.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 8)
    : [];
  const plan = { slug, projectName, summaryAr, files, equations };
  emitLive('live_step', { event: 'step_done', step: 'plan', ok: true, slug, count: files.length, labelAr: summaryAr });
  return {
    steps: [`Plan Ready: ${files.length} ملف — ${summaryAr}`],
    slug, projectName, summaryAr, files, equations, traces, plan, model,
  };
}

async function generateProjectFile(body, signal) {
  const idea = String(body.idea || body.prompt || '').trim();
  if (!idea) throw Object.assign(new Error('idea مطلوب لتوليد الملف'), { status: 400 });
  if (idea.length > 6000) throw Object.assign(new Error('فكرة المشروع طويلة جداً (الحد 6000 حرف)'), { status: 413 });
  const slug = normalizeProjectSlug(body.slug);
  if (!slug) throw Object.assign(new Error('slug غير صالح'), { status: 400 });
  const relPath = sanitizeRelProjectPath(body.path || body.filePath);
  if (!relPath) throw Object.assign(new Error('مسار ملف غير مسموح: ' + String(body.path || body.filePath || '')), { status: 403 });
  const purpose = String(body.purpose || '').trim().slice(0, 200);
  const projectName = String(body.projectName || body.plan?.projectName || slug).trim().slice(0, 80) || slug;
  const plan = body.plan && typeof body.plan === 'object' ? body.plan : {};
  const files = (Array.isArray(plan.files) ? plan.files : [])
    .slice(0, 8)
    .map((f) => ({ path: sanitizeRelProjectPath(typeof f === 'string' ? f : f?.path), purpose: String(f?.purpose || '').slice(0, 120) }))
    .filter((f) => f.path);
  const errorContext = String(body.errorContext || '').trim().slice(0, 1200);

  emitLive('live_step', { event: 'step_start', step: 'generate_file', slug, path: relPath, labelAr: 'جاري توليد ' + relPath });

  const systemPrompt = [
    'أنت مهندس برمجيات خبير. اكتب المحتوى الكامل لملف واحد فقط داخل مشروع الويب المطلوب.',
    'أعد محتوى الملف الخام فقط بدون أي شرح قبله أو بعده وبدون markdown fences.',
    'استخدم كوداً حقيقياً يعمل فوراً بدون مكتبات JS خارجية أو CDN؛ يُسمح فقط برابط Google Fonts عربية واحد عبر <link>، وواجهة عربية RTL إن كان الملف HTML.',
    relPath === 'tests/smoke.test.mjs' ? '' : DESIGN_ANTI_SLOP_RULES,
    relPath === 'tests/smoke.test.mjs'
      ? 'هذا الملف اختبار Node مستقل ومتين: استخدم node:fs و node:path و node:assert/strict (و child_process عند الحاجة)، بدون DOM أو متصفح. اختبر فقط: وجود كل ملفات الخطة، ووجود dir="rtl" في index.html، وسلامة صياغة ملفات .js/.mjs عبر node --check. لا تفحص وجود كلمة TODO، ولا تفترض أسماء مفاتيح أو نصوصاً داخل ملف محدد، ولا تفحص ملف الاختبار نفسه. اطبع "PASS | ..." لكل فحص ناجح واخرج بكود 0.'
      : '',
  ].filter(Boolean).join('\n');
  const userPrompt = [
    `فكرة المشروع: ${idea}`,
    `اسم المشروع: ${projectName}`,
    `slug: ${slug}`,
    `الملف المطلوب: ${relPath}`,
    `وظيفته: ${purpose || 'جزء من المشروع'}`,
    `ملفات الخطة: ${JSON.stringify(files)}`,
    errorContext ? `أخطاء سابقة يجب إصلاحها:\n${errorContext}` : '',
    `اكتب المحتوى الكامل للملف ${relPath} فقط.`,
  ].filter(Boolean).join('\n');

  try {
    const llm = await callBuildLLM({ systemPrompt, userPrompt, jsonMode: false, timeoutMs: 19000, maxOutputTokens: 4096, temperature: 0.2, signal });
    let content = String(llm.text || '').trim();
    content = content.replace(/^```(?:html|css|javascript|js|json|markdown|md|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
    if (!content) throw new Error('رد فارغ من الموديل');
    if (content.length > 120000) content = content.slice(0, 120000);
    const bytes = Buffer.byteLength(content, 'utf8');
    emitLive('live_step', { event: 'step_done', step: 'generate_file', ok: true, slug, path: relPath, bytes, labelAr: 'تم توليد ' + relPath });
    return { steps: [`File Generated: ${relPath} (${content.length} حرف)`], slug, path: relPath, content, bytes, model: llm.model };
  } catch (e) {
    const aborted = e?.code === 'ABORTED' || signal?.aborted;
    emitLive('live_step', { event: 'error', step: 'generate_file', slug, path: relPath, error: aborted ? 'تم إلغاء الطلب' : String(e?.message || e).slice(0, 180) });
    if (aborted) throw e;
    throw Object.assign(new Error(String(e?.message || e)), { status: 502 });
  }
}

function scaffoldFullStackProject(body) {
  const slug = String(body.slug || body.activeSlug || '').trim();
  if (!slug || slug === 'main-website') {
    throw Object.assign(new Error('اختر مشروعاً فرعياً من القائمة لاستكمال طبقات الـ Full-Stack له'), { status: 400 });
  }
  const dir = resolveSlugDir(slug);
  if (!dir) throw Object.assign(new Error('المشروع غير موجود: ' + slug), { status: 404 });
  const existingMap = {};
  for (const rel of ['docs/PRD.md', 'docs/ARCHITECTURE.md', 'docs/TASKS.md', 'supabase/schema.sql', 'api/handler.js', 'tests/smoke.test.mjs', 'package.json', 'index.html']) {
    const full = path.join(dir, rel);
    if (fs.existsSync(full)) existingMap[rel] = fs.readFileSync(full, 'utf8');
  }
  const added = ensureFullStackFiles(existingMap, {
    slug,
    projectName: body.projectName || slug,
    brief: body.brief || `مشروع ويب متكامل Full-Stack (${slug})`,
  });
  for (const rel of added) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, String(existingMap[rel]), 'utf8');
  }
  const report = runProjectSmokeTests(dir, slug);
  return {
    steps: [
      added.length ? `Full-Stack Scaffold: تم إنشاء ${added.length} ملف (${added.join(', ')})` : 'Full-Stack Scaffold: جميع طبقات المشروع موجودة مسبقاً',
      `Smoke Tests (${report.runner}): ${report.ok ? 'PASS ✅' : 'FAIL ⚠️'}`,
    ],
    slug,
    addedFiles: added,
    testOk: report.ok,
    testReport: report,
  };
}

function gitCommitCheckpoint(body) {
  const steps = [];
  const slug = String(body.slug || body.activeSlug || '').trim();
  const rawMsg = String(body.message || (slug && slug !== 'main-website' ? `feat(${slug}): verified full-stack checkpoint` : 'chore: verified project checkpoint')).trim();
  const message = rawMsg.slice(0, 120);
  const run = (args, timeout = 30000) =>
    execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', timeout, maxBuffer: 10 * 1024 * 1024 });

  if (slug && slug !== 'main-website' && fs.existsSync(path.join(ROOT, 'projects', slug))) {
    run(['add', `projects/${slug}`]);
  } else {
    run(['add', '-A']);
  }

  const staged = run(['diff', '--cached', '--name-only']).trim();
  let committed = false;
  if (staged) {
    run(['commit', '-m', message]);
    committed = true;
    steps.push(`Git Commit: تم حفظ ${staged.split('\n').length} ملف — "${message}"`);
  } else {
    steps.push('Git Commit: لا توجد تغييرات جديدة للحفظ (Working tree clean)');
  }

  let pushed = false;
  if (body.push === true) {
    run(['push', 'origin', 'main'], 180000);
    pushed = true;
    steps.push('Git Push: تم الرفع إلى origin/main');
  }

  const head = run(['rev-parse', '--short', 'HEAD']).trim();
  const recentLog = run(['log', '-n', '5', '--oneline']).trim().split('\n').filter(Boolean);
  return { steps, committed, pushed, head, message, recentLog };
}

function gitDeploy(body) {
  const steps = [];
  const message = String(body.message || 'Upgrade Mr. Joker to unified autonomous command center').slice(0, 120);
  const run = (args, timeout = 180000) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', timeout, maxBuffer: 10 * 1024 * 1024 });
  run(['add', '.']);
  const porcelain = run(['status', '--porcelain']).trim();
  if (porcelain) {
    run(['commit', '-m', message]);
    steps.push(`Git: committed (${porcelain.split('\n').length} changed path) — "${message}"`);
  } else {
    steps.push('Git: no local changes to commit');
  }
  const pushOut = run(['push', 'origin', 'main'], 300000);
  steps.push('Git: pushed to origin/main');
  const head = run(['rev-parse', 'HEAD']).trim();
  return { steps, head, pushOutput: String(pushOut).split('\n').filter(Boolean).slice(-3).join(' | ') };
}

// ---------------------------------------------------------------- safe local desktop actions
// Allowlisted, loopback-only, verified-admin actions. Never uses shell:true and
// never accepts raw paths/commands from the client — only validated project slugs.
function isVerifiedLocalAdmin(req) {
  try {
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
    if (!isLoopbackLocalRequest(req)) return false;
    const headers = req?.headers || {};
    const provided = String(
      headers['x-joker-secret'] || headers['x-joker-token'] || headers['x-joker-session']
      || String(headers.authorization || '').replace(/^Bearer\s+/i, '')
      || ''
    ).trim();
    if (!provided) return Boolean(process.env.LOCAL_DEV_SERVER === '1');
    if (provided.startsWith('jks_')) return verifyLocalSessionToken(provided);
    return isConfiguredAdminSecret(provided);
  } catch (_) { return false; }
}

function safeRealPath(p) {
  try { return fs.realpathSync(p); } catch (_) { return null; }
}

function getAllowedRealRoots() {
  const roots = [path.resolve(ROOT)];
  try { for (const r of getAllowedWorkspaceRoots()) roots.push(path.resolve(r)); } catch (_) {}
  const out = [];
  for (const r of roots) {
    const real = safeRealPath(r) || r;
    const low = real.toLowerCase();
    if (!out.some((x) => x.toLowerCase() === low)) out.push(real);
  }
  return out;
}

function isInsideAllowedRealRoots(realDir) {
  if (!realDir) return false;
  const low = realDir.toLowerCase();
  return getAllowedRealRoots().some((root) => {
    const rl = root.toLowerCase();
    return low === rl || low.startsWith(rl + path.sep);
  });
}

function resolveLocalProjectTarget(body = {}) {
  const raw = String(body.slug || body.activeSlug || body.projectSlug || '').trim();
  if (!raw) throw Object.assign(new Error('اختر مشروعاً أولاً (slug مطلوب)'), { status: 400 });
  if (raw.length > 120 || raw.includes('..') || /[\\/\0]/.test(raw) || !/^[a-z0-9][a-z0-9-_]*$/i.test(raw)) {
    throw Object.assign(new Error('اسم مشروع غير صالح أو محاولة Path Traversal مرفوضة'), { status: 403 });
  }
  const dir = resolveSlugDir(raw);
  if (!dir) throw Object.assign(new Error('المشروع غير موجود داخل المسارات المعتمدة: ' + raw), { status: 404 });
  const real = safeRealPath(dir);
  if (!real) throw Object.assign(new Error('مجلد المشروع غير متاح: ' + raw), { status: 404 });
  let st = null;
  try { st = fs.statSync(real); } catch (_) {}
  if (!st || !st.isDirectory()) throw Object.assign(new Error('مجلد المشروع غير صالح: ' + raw), { status: 404 });
  if (!isInsideAllowedRealRoots(real)) throw Object.assign(new Error('مسار المشروع خارج مسارات Workspaces المعتمدة'), { status: 403 });
  let previewUrl = `/projects/${raw}/index.html`;
  if (raw === 'main-website') previewUrl = '/index.html';
  else if (raw === 'movie-night') previewUrl = '/movie-night/index.html';
  else {
    try {
      const ws = loadWorkspaces().find((w) => w.slug === raw && isWorkspacePathAllowed(w.path));
      if (ws) previewUrl = `/external/${raw}/index.html`;
    } catch (_) {}
  }
  return { slug: raw, dir: real, previewUrl, hasIndex: fs.existsSync(path.join(real, 'index.html')) };
}

function findVSCodeExecutable() {
  const env = process.env;
  const candidates = [
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe') : '',
    env.ProgramFiles ? path.join(env.ProgramFiles, 'Microsoft VS Code', 'Code.exe') : '',
    env['ProgramFiles(x86)'] ? path.join(env['ProgramFiles(x86)'], 'Microsoft VS Code', 'Code.exe') : '',
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs', 'Microsoft VS Code Insiders', 'Code - Insiders.exe') : '',
    env.ProgramFiles ? path.join(env.ProgramFiles, 'Microsoft VS Code Insiders', 'Code - Insiders.exe') : '',
  ].filter(Boolean);
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isFile()) return c; } catch (_) {}
  }
  return '';
}

function spawnDetached(command, args, opts = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, { detached: true, stdio: 'ignore', shell: false, windowsHide: false, ...opts });
    } catch (e) { return reject(e); }
    let settled = false;
    child.once('error', (e) => { if (!settled) { settled = true; reject(e); } });
    child.once('spawn', () => { if (!settled) { settled = true; try { child.unref(); } catch (_) {} resolve(); } });
  });
}

function localActionError(message, status = 500) {
  return Object.assign(new Error(message), { status });
}

async function openInVSCode(target) {
  const exe = findVSCodeExecutable();
  if (!exe) throw localActionError('لم يتم العثور على VS Code مثبتاً على هذا الجهاز', 404);
  await spawnDetached(exe, [target.dir], { windowsHide: false });
  return { ok: true, action: 'open_in_vscode', slug: target.slug, path: target.dir, executable: path.basename(exe), steps: [`VS Code: تم فتح مجلد ${target.slug} في ${path.basename(exe)}`], message: `تم فتح مشروع ${target.slug} في VS Code.` };
}

async function openInExplorer(target) {
  if (process.platform === 'win32') {
    await spawnDetached('explorer.exe', [target.dir], { windowsHide: false });
  } else if (process.platform === 'darwin') {
    await spawnDetached('open', [target.dir]);
  } else {
    await spawnDetached('xdg-open', [target.dir]);
  }
  return { ok: true, action: 'open_in_explorer', slug: target.slug, path: target.dir, steps: [`Explorer: تم فتح مجلد ${target.slug}`], message: `تم فتح مجلد مشروع ${target.slug} في مستكشف الملفات.` };
}

async function openInBrowser(target, req) {
  if (!fs.existsSync(path.join(target.dir, 'index.html'))) {
    throw localActionError('لا يوجد ملف index.html في هذا المشروع لفتح معاينته', 404);
  }
  if (!/^\/[a-z0-9-_./]*$/i.test(target.previewUrl) || target.previewUrl.includes('..')) {
    throw localActionError('رابط معاينة غير صالح', 400);
  }
  let port = Number(process.env.PORT || 0);
  if (!Number.isFinite(port) || port <= 0) {
    const addr = req?.socket?.localPort;
    port = Number(addr) || 3000;
  }
  const url = `http://127.0.0.1:${port}${target.previewUrl}`;
  if (process.platform === 'win32') {
    await spawnDetached('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true });
  } else if (process.platform === 'darwin') {
    await spawnDetached('open', [url]);
  } else {
    await spawnDetached('xdg-open', [url]);
  }
  return { ok: true, action: 'open_in_browser', slug: target.slug, url, previewUrl: target.previewUrl, steps: [`Browser: تم فتح ${url}`], message: `تم فتح معاينة ${target.slug} في المتصفح الافتراضي.` };
}

const LOCAL_DESKTOP_SKIP = new Set(['node_modules', '.git', '.vercel', 'exports', '_archive', '.engineer-backups', '.evolve-backups', '.self-upgrade-backups', '.joker', 'bin', 'dist', 'build', '.next', '.vscode', 'android-app', 'supabase']);

function listDesktopProjects(req) {
  const roots = getAllowedRealRoots();
  const projects = [];
  const seen = new Set();
  const addProject = (slug, name, dir, root, previewUrl) => {
    const real = safeRealPath(dir);
    if (!real || seen.has(real.toLowerCase())) return;
    let st = null;
    try { st = fs.statSync(real); } catch (_) {}
    if (!st || !st.isDirectory()) return;
    if (!isInsideAllowedRealRoots(real)) return;
    seen.add(real.toLowerCase());
    projects.push({
      slug: String(slug || path.basename(real)),
      name: String(name || slug || path.basename(real)),
      path: real,
      root,
      hasIndex: fs.existsSync(path.join(real, 'index.html')),
      previewUrl: previewUrl || `/projects/${encodeURIComponent(path.basename(real))}/index.html`,
      source: 'workspace',
    });
  };
  // Registered workspaces (only those inside approved workspace roots)
  try {
    for (const w of loadWorkspaces()) {
      const abs = path.resolve(String(w.path || ''));
      if (!isWorkspacePathAllowed(abs)) continue;
      addProject(w.slug, w.name, abs, path.dirname(abs), `/external/${encodeURIComponent(w.slug)}/index.html`);
    }
  } catch (_) {}
  // Direct project folders inside each approved workspace root
  for (const root of roots) {
    if (root.toLowerCase() === path.resolve(ROOT).toLowerCase()) continue; // don't list repo internals as projects
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch (_) { continue; }
    const rootLabel = path.basename(root);
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (e.name.startsWith('.') || LOCAL_DESKTOP_SKIP.has(e.name.toLowerCase())) continue;
      const full = path.join(root, e.name);
      const isProjectsRoot = root.toLowerCase() === path.resolve(ROOT, 'projects').toLowerCase();
      addProject(e.name, e.name, full, rootLabel, isProjectsRoot ? `/projects/${encodeURIComponent(e.name)}/index.html` : `/generated-projects/${encodeURIComponent(e.name)}/index.html`);
      if (projects.length >= 120) break;
    }
    if (projects.length >= 120) break;
  }
  projects.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  return {
    ok: true,
    action: 'list_desktop_projects',
    count: projects.length,
    allowedRoots: roots,
    projects: projects.slice(0, 80),
    steps: [`Desktop Projects: ${projects.length} مشروع متاح داخل ${roots.length} مسار معتمد`],
    message: projects.length
      ? `لقيت ${projects.length} مشروع متاح داخل مسارات Workspaces المعتمدة.`
      : 'مفيش مشاريع متاحة حالياً داخل مسارات Workspaces المعتمدة.',
  };
}

// ---------------------------------------------------------------- handler
export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method Not Allowed — POST only' });

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch (_) {
    return res.status(400).json({ ok: false, error: 'جسم الطلب JSON غير صالح' });
  }
  const action = String(body.action || 'status').trim();

  const clientAbort = new AbortController();
  if (req && typeof req.on === 'function') {
    req.on('aborted', () => clientAbort.abort());
  }
  if (res && typeof res.on === 'function') {
    res.on('close', () => {
      if (!res.writableEnded) clientAbort.abort();
    });
  }

  try {
    // Live SSE streaming mode for step_start + equation_trace events
    if (action === 'equation_trace') {
      const traces = buildEquationTraces(body.prompt || body.message || '', body.context || {});
      if (body.stream === true) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`data: ${JSON.stringify({ event: 'step_start', step: body.step || 'جاري التنفيذ وتحليل المعادلات', at: new Date().toISOString() })}\n\n`);
        for (const tr of traces) {
          res.write(`data: ${JSON.stringify(tr)}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ event: 'step_done', ok: true, count: traces.length, at: new Date().toISOString() })}\n\n`);
        return res.end();
      }
      if (traces.length) {
        const promptText = String(body.prompt || body.message || '').slice(0, 500);
        const sourceTool = String(body.sourceTool || body.tool || 'joker_equations');
        emitLive('live_step', { event: 'step_start', step: 'equation_trace', labelAr: 'جاري حساب المعادلات…', prompt: promptText, sourceTool });
        for (const tr of traces) emitLive('live_equation', { ...tr, prompt: promptText, sourceTool });
        emitLive('live_step', { event: 'step_done', step: 'equation_trace', ok: true, count: traces.length, labelAr: `تم حساب ${traces.length} معادلة`, prompt: promptText, sourceTool });
      }
      return res.status(200).json({ ok: true, success: true, action, event: 'equation_trace', traces, equation_traces: traces });
    }

    if (action === 'recalc_equation') {
      const trace = recalculateEquationTrace(body.spec || body);
      emitLive('live_equation', { ...trace, sourceTool: 'recalc_equation' });
      return res.status(200).json({ ok: true, success: true, action, event: 'equation_trace', trace });
    }

    let data;
    switch (action) {
      case 'organize_crm': data = organizeCrm(); break;
      case 'organize_mrspeak': data = organizeMrSpeak(); break;
      case 'export_desktop': data = exportDesktop(body); break;
      case 'run_custom_task': {
        if (!enforcePolicy(req, res, { operation: 'executor.run_custom_task', requiredPermissions: ['workspace:write', 'code:write'], scope: String(body.slug || body.activeSlug || 'default'), riskLevel: RISK_LEVELS.MEDIUM, params: { slug: body.slug || body.activeSlug || '', prompt: String(body.prompt || body.task || '').slice(0, 120) } })) return;
        data = await runCustomTask(req, body);
        break;
      }
      case 'list_projects': data = listProjects(); break;
      case 'list_project_files': data = listProjectFiles(body.slug || body.activeSlug); break;
      case 'read_project_file': data = readProjectFile(body.slug || body.activeSlug, body.path || body.filePath); break;
      case 'create_project': {
        if (!enforcePolicy(req, res, { operation: 'executor.create_project', requiredPermissions: ['workspace:write', 'code:write'], scope: String(body.slug || 'default'), riskLevel: RISK_LEVELS.MEDIUM, params: { slug: String(body.slug || '') } })) return;
        data = createProject(body);
        break;
      }
      case 'plan_project_files': data = await planProjectFiles(body, clientAbort.signal); break;
      case 'generate_project_file': data = await generateProjectFile(body, clientAbort.signal); break;
      case 'save_project_file': {
        if (!enforcePolicy(req, res, { operation: 'executor.save_project_file', requiredPermissions: ['workspace:write', 'code:write'], targetFile: String(body.path || body.filePath || ''), scope: String(body.slug || body.activeSlug || 'default'), riskLevel: RISK_LEVELS.MEDIUM, params: { slug: body.slug || body.activeSlug || '', path: body.path || body.filePath || '' } })) return;
        data = saveProjectFile(body);
        emitLive('live_step', {
          event: 'file_written',
          slug: String(body.slug || body.activeSlug || data.slug || ''),
          path: data.path,
          bytes: Buffer.byteLength(String(body.content ?? ''), 'utf8'),
          syntaxOk: data.syntaxOk !== false,
          backupDir: data.backupDir || null,
          sourceTool: 'save_project_file',
        });
        if (data?.ok !== false && (body.slug || body.activeSlug)) {
          import('./_cloud-sync.js').then((m) => m.syncProjectToCloud(body.slug || body.activeSlug)).catch(() => {});
        }
        break;
      }
      case 'register_workspace': {
        const entry = registerWorkspace({ name: body.name, path: body.path || body.workspacePath || body.targetPath });
        const merged = listProjects();
        data = { steps: [`Registered Workspace: ${entry.path} (${entry.techLabel}) — slug: ${entry.slug}`], workspace: entry, projects: merged.projects, activeSlug: merged.activeSlug };
        break;
      }
      case 'status': data = executorStatus(); break;
      case 'test_project': {
        data = testProject(body);
        emitLive('live_step', {
          event: 'test_result',
          slug: data.slug,
          ok: data.testOk !== false,
          runner: data.testReport?.runner || '',
          passedCount: data.testReport?.passedCount ?? 0,
          failedCount: data.testReport?.failedCount ?? 0,
          logs: Array.isArray(data.testReport?.logs) ? data.testReport.logs.slice(0, 8) : [],
          sourceTool: 'test_project',
        });
        break;
      }
      case 'scaffold_fullstack': {
        data = scaffoldFullStackProject(body);
        if (data?.ok !== false && (body.slug || body.activeSlug)) {
          import('./_cloud-sync.js').then((m) => m.syncProjectToCloud(body.slug || body.activeSlug)).catch(() => {});
        }
        break;
      }
      case 'git_commit': {
        if (!enforcePolicy(req, res, { operation: 'executor.git_commit', requiredPermissions: ['git:write'], scope: String(body.slug || 'main'), riskLevel: RISK_LEVELS.MEDIUM, params: { slug: body.slug || 'main', message: String(body.message || '').slice(0, 120) } })) return;
        data = gitCommitCheckpoint(body);
        break;
      }
      case 'git_deploy': {
        if (!enforcePolicy(req, res, { operation: 'git_deploy', requiredPermissions: ['git:deploy'], scope: 'main', riskLevel: RISK_LEVELS.CRITICAL, requiresApproval: true, allowLegacyScopeOnlyToken: true, params: { branch: 'main', slug: body.slug || 'main' }, approvalPreview: 'تنفيذ git add -A + commit + push إلى GitHub (origin main).' })) return;
        data = gitDeploy(body);
        break;
      }
      case 'open_in_vscode': {
        if (!isVerifiedLocalAdmin(req)) return res.status(403).json({ ok: false, error: 'هذا الإجراء متاح للمدير الموثق من داخل الجهاز (loopback) فقط.' });
        data = await openInVSCode(resolveLocalProjectTarget(body));
        break;
      }
      case 'open_in_explorer': {
        if (!isVerifiedLocalAdmin(req)) return res.status(403).json({ ok: false, error: 'هذا الإجراء متاح للمدير الموثق من داخل الجهاز (loopback) فقط.' });
        data = await openInExplorer(resolveLocalProjectTarget(body));
        break;
      }
      case 'open_in_browser': {
        if (!isVerifiedLocalAdmin(req)) return res.status(403).json({ ok: false, error: 'هذا الإجراء متاح للمدير الموثق من داخل الجهاز (loopback) فقط.' });
        data = await openInBrowser(resolveLocalProjectTarget(body), req);
        break;
      }
      case 'list_desktop_projects': {
        if (!isVerifiedLocalAdmin(req)) return res.status(403).json({ ok: false, error: 'هذا الإجراء متاح للمدير الموثق من داخل الجهاز (loopback) فقط.' });
        data = listDesktopProjects(req);
        break;
      }
      default:
        return res.status(400).json({ ok: false, error: `Unknown action: ${action}`, supported: ['organize_crm', 'organize_mrspeak', 'export_desktop', 'run_custom_task', 'list_projects', 'list_project_files', 'read_project_file', 'create_project', 'plan_project_files', 'generate_project_file', 'save_project_file', 'test_project', 'scaffold_fullstack', 'git_commit', 'status', 'git_deploy', 'equation_trace', 'recalc_equation', 'open_in_vscode', 'open_in_explorer', 'open_in_browser', 'list_desktop_projects'] });
    }
    const equation_traces = (action === 'run_custom_task' || action === 'scaffold_fullstack' || action === 'test_project')
      ? buildEquationTraces(body.prompt || action, { slug: body.slug })
      : undefined;
    return res.status(200).json({ ok: true, success: true, action, ...(equation_traces ? { equation_traces } : {}), ...data });
  } catch (err) {
    if (clientAbort.signal.aborted || err?.code === 'ABORTED') {
      try { if (res && !res.writableEnded) res.end(); } catch (_) {}
      return;
    }
    const payload = { ok: false, success: false, action, error: err?.message || String(err) };
    if (Array.isArray(err?.steps) && err.steps.length) payload.steps = err.steps;
    return res.status(Number(err?.status) || 500).json(payload);
  }
}
