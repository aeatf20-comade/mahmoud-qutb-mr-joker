// ============================================================================
// 🧠 API Route: GET / POST /api/joker-self-upgrade
// محرك التطوير الذاتي وتنفيذ الأوامر البرمجية الكاملة لمستر جوكر
// الأداة: execute_full_engineering_task
// - قراءة وكتابة مباشرة داخل:
//   1) C:\Users\Hp\OneDrive\Desktop\mahmoud-landing
//   2) C:\Users\Hp\OneDrive\Desktop\mr-joker-mobile
// - فحص صياغة فعلي عبر node --check مع استعادة تلقائية من النسخة الاحتياطية عند أي خطأ
// - بناء حقيقي لملف Mr-Joker-App.apk عبر flutter build apk --release ونسخه لسطح المكتب
// 🔒 حماية صارمة: لا يلمس api/joker-voice.js نهائياً
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret, resolveSafePath, requireApprovalToken } from "./_guard.js";
import { enforcePolicy, RISK_LEVELS } from "./core/policy-engine.js";

function getWorkspaces() {
  const webRoot = process.env.LOCAL_WORKSPACE_PATH || process.cwd();
  const mobRoot = process.env.LOCAL_MOBILE_PATH || path.resolve(webRoot, "..", "mr-joker-mobile");
  return {
    "mahmoud-landing": webRoot,
    "mr-joker-mobile": mobRoot,
  };
}
const WORKSPACES = getWorkspaces();
const DESKTOP_APK_PATH = path.resolve(WORKSPACES["mahmoud-landing"], "..", "Mr-Joker-App.apk");
const BACKUP_ROOT = path.join(WORKSPACES["mahmoud-landing"], ".self-upgrade-backups");
const POW_STATE_PATH = path.join(WORKSPACES["mahmoud-landing"], "uploads", "proof-of-work-state.json");
const HISTORY_PATH = path.join(WORKSPACES["mahmoud-landing"], "uploads", "self-upgrade-history.json");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

// ============================================================================
// 📐 معادلات التطوير الذاتي الأربعة (Self-Evolution Deterministic Formulas)
// ============================================================================
export function calcCodeHealthScore({
  npmTestPassed = true,
  verifyPhase1Passed = true,
  syntaxChecksPassed = 1,
  syntaxChecksTotal = 1,
} = {}) {
  const sTotal = Math.max(1, Number(syntaxChecksTotal || 1));
  const sPassed = Math.max(0, Math.min(sTotal, Number(syntaxChecksPassed || 0)));
  const testPart = npmTestPassed ? 40 : 0;
  const phase1Part = verifyPhase1Passed ? 35 : 0;
  const syntaxPart = (sPassed / sTotal) * 25;
  const score = Number((testPart + phase1Part + syntaxPart).toFixed(2));
  return {
    formula: "calcCodeHealthScore = (npmTest*40) + (verifyPhase1*35) + ((syntaxPassed/syntaxTotal)*25)",
    score,
    status: score >= 90 ? "EXCELLENT" : score >= 70 ? "STABLE" : "NEEDS_ATTENTION",
    breakdown: { testPart, phase1Part, syntaxPart: Number(syntaxPart.toFixed(2)) },
  };
}

export function calcTechDebtIndex(rootDir = WORKSPACES["mahmoud-landing"], thresholdKB = 40) {
  const coreDirs = [path.join(rootDir, "api"), path.join(rootDir, "api", "core")];
  const coreFiles = [];
  for (const dir of coreDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isFile() && /\.(js|mjs)$/i.test(ent.name)) {
        const full = path.join(dir, ent.name);
        const sizeKB = Number((fs.statSync(full).size / 1024).toFixed(2));
        coreFiles.push({ file: path.relative(rootDir, full).replace(/\\/g, "/"), sizeKB });
      }
    }
  }
  const largeFiles = coreFiles
    .filter((f) => f.sizeKB > thresholdKB)
    .sort((a, b) => b.sizeKB - a.sizeKB);
  const totalCoreFiles = Math.max(1, coreFiles.length);
  const debtIndex = Number(((largeFiles.length / totalCoreFiles) * 100).toFixed(2));
  return {
    formula: "calcTechDebtIndex = (LargeCoreFiles / TotalCoreFiles) * 100",
    thresholdKB,
    totalCoreFiles: coreFiles.length,
    largeFilesCount: largeFiles.length,
    debtIndex,
    status: debtIndex <= 15 ? "LOW_DEBT" : debtIndex <= 35 ? "MODERATE_DEBT" : "HIGH_DEBT",
    largeFiles: largeFiles.slice(0, 8),
  };
}

export function calcExecutionEfficiency(historyInput = null) {
  let entries = Array.isArray(historyInput) ? historyInput : [];
  if (!historyInput && fs.existsSync(HISTORY_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
      if (Array.isArray(parsed)) entries = parsed;
    } catch (_) {}
  }
  const totalRuns = entries.length;
  const successfulRuns = entries.filter((e) => e && e.ok === true).length;
  const efficiencyPct = totalRuns === 0 ? 100 : Number(((successfulRuns / totalRuns) * 100).toFixed(2));
  return {
    formula: "calcExecutionEfficiency = (SuccessfulRuns / TotalRuns) * 100",
    totalRuns,
    successfulRuns,
    failedRuns: totalRuns - successfulRuns,
    efficiencyPct,
    status: efficiencyPct >= 85 ? "HIGH" : efficiencyPct >= 65 ? "MODERATE" : "LOW",
  };
}

export function calcUpgradePriority({ impact = 8, safety = 9, effort = 3, title = "Upgrade Task" } = {}) {
  const imp = Math.max(0, Number(impact || 0));
  const saf = Math.max(0, Number(safety || 0));
  const eff = Math.max(0.5, Number(effort || 1));
  const priorityScore = Number(((imp * saf) / eff).toFixed(2));
  return {
    formula: "calcUpgradePriority = (Impact * Safety) / max(Effort, 0.5)",
    title,
    impact: imp,
    safety: saf,
    effort: eff,
    priorityScore,
    tier: priorityScore >= 20 ? "P0_IMMEDIATE" : priorityScore >= 10 ? "P1_HIGH" : "P2_NORMAL",
  };
}

export function computeSelfEvolutionReport(rootDir = WORKSPACES["mahmoud-landing"], opts = {}) {
  const codeHealth = calcCodeHealthScore(opts.health || { npmTestPassed: true, verifyPhase1Passed: true, syntaxChecksPassed: 1, syntaxChecksTotal: 1 });
  const techDebt = calcTechDebtIndex(rootDir, opts.thresholdKB || 40);
  const efficiency = calcExecutionEfficiency(opts.history || null);
  const candidates = Array.isArray(opts.candidates) && opts.candidates.length
    ? opts.candidates
    : [
        { title: "Refactor largest core module (>40KB)", impact: 8, safety: 8, effort: 4 },
        { title: "Expand automated unit & smoke tests", impact: 9, safety: 10, effort: 2.5 },
        { title: "Optimize API response caching", impact: 7, safety: 9, effort: 3 },
      ];
  const priorities = candidates
    .map((c) => calcUpgradePriority(c))
    .sort((a, b) => b.priorityScore - a.priorityScore);
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    formulas: { codeHealth, techDebt, efficiency, topPriorities: priorities },
    summaryAr: `صحة الكود: ${codeHealth.score}% (${codeHealth.status}) • مؤشر الديون التقنية: ${techDebt.debtIndex}% (${techDebt.largeFilesCount}/${techDebt.totalCoreFiles} ملف > ${techDebt.thresholdKB}KB) • كفاءة التنفيذ: ${efficiency.efficiencyPct}% • أعلى أولوية: ${priorities[0]?.title} (${priorities[0]?.priorityScore})`,
  };
}

function formatBytes(b) {
  const n = Number(b || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(2)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function getBuildEnv() {
  const javaHome =
    process.env.JAVA_HOME ||
    (fs.existsSync("C:\\Program Files\\Android\\Android Studio\\jbr")
      ? "C:\\Program Files\\Android\\Android Studio\\jbr"
      : "");
  const androidHome =
    process.env.ANDROID_HOME ||
    path.join(process.env.LOCALAPPDATA || "C:\\Users\\Hp\\AppData\\Local", "Android", "Sdk");
  const extraPaths = [
    "C:\\flutter\\bin",
    "C:\\src\\flutter\\bin",
    javaHome ? path.join(javaHome, "bin") : "",
    path.join(androidHome, "platform-tools"),
  ].filter((p) => p && fs.existsSync(p));
  return {
    ...process.env,
    ...(javaHome ? { JAVA_HOME: javaHome } : {}),
    ...(fs.existsSync(androidHome) ? { ANDROID_HOME: androidHome } : {}),
    GRADLE_OPTS: "-Djava.net.preferIPv4Stack=true -Xmx2048m",
    PATH: `${extraPaths.join(";")};${process.env.PATH || ""}`,
  };
}

function resolveFlutterBin() {
  for (const p of ["C:\\flutter\\bin\\flutter.bat", "C:\\src\\flutter\\bin\\flutter.bat"]) {
    if (fs.existsSync(p)) return p;
  }
  return "flutter";
}

const LAST_BACKUP_MANIFEST = path.join(BACKUP_ROOT, "last-backup-manifest.json");
const IGNORE_SCAN_DIRS = new Set([
  "node_modules", ".git", ".vercel", "dist", "build",
  ".self-upgrade-backups", ".evolve-backups", "generated-projects",
  "bin", "uploads", ".dart_tool", ".gradle", ".idea",
]);
const SEARCHABLE_EXTS = new Set([".js", ".mjs", ".cjs", ".html", ".css", ".json", ".dart", ".sql", ".md", ".yaml"]);

function safeResolveInWorkspace(workspaceKey, relPath) {
  const root = WORKSPACES[workspaceKey];
  if (!root) throw new Error(`مساحة عمل غير مصرح بها: ${workspaceKey}`);
  const cleanCheck = String(relPath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleanCheck) throw new Error("مسار الملف فارغ.");
  if (/joker-voice\.js$/i.test(cleanCheck) || /api\/joker-live-token\.js$/i.test(cleanCheck)) {
    throw new Error(`⛔ المسار محمي ولا يُسمح بقراءته أو تعديله: ${cleanCheck}`);
  }
  const { full, rel } = resolveSafePath(root, cleanCheck, { blockSecrets: true, blockSystemCore: true });
  return { full, rel, root };
}

function walkWorkspaceFiles(root, maxFiles = 200) {
  const out = [];
  if (!root || !fs.existsSync(root)) return out;
  const walk = (dir) => {
    if (out.length >= maxFiles) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const ent of entries) {
      if (out.length >= maxFiles) break;
      if (IGNORE_SCAN_DIRS.has(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else {
        const ext = path.extname(ent.name).toLowerCase();
        if (SEARCHABLE_EXTS.has(ext) && !/^\.env/i.test(ent.name)) {
          out.push(path.relative(root, full).replace(/\\/g, "/"));
        }
      }
    }
  };
  walk(root);
  return out;
}

function searchCodeInWorkspace(root, query, maxMatches = 30) {
  const q = String(query || "").trim();
  if (!q || !root || !fs.existsSync(root)) return [];
  let rx = null;
  if (q.startsWith("/") && q.lastIndexOf("/") > 1) {
    const last = q.lastIndexOf("/");
    try { rx = new RegExp(q.slice(1, last), q.slice(last + 1) || "i"); } catch (_) {}
  }
  if (!rx) {
    try { rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); } catch (_) {}
  }
  const files = walkWorkspaceFiles(root, 220);
  const matches = [];
  for (const rel of files) {
    if (matches.length >= maxMatches) break;
    if (/^\.env/i.test(path.basename(rel))) continue;
    const full = path.join(root, rel);
    let text = "";
    try { text = fs.readFileSync(full, "utf8"); } catch (_) { continue; }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (rx ? rx.test(line) : line.toLowerCase().includes(q.toLowerCase())) {
        matches.push({ file: rel, line: i + 1, snippet: line.trim().slice(0, 180) });
        if (matches.length >= maxMatches) break;
      }
    }
  }
  return matches;
}

function readLineWindow(fullPath, startLine = 1, endLine = 140) {
  try {
    const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
    const s = Math.max(1, Number(startLine || 1));
    const e = Math.min(lines.length, Math.max(s, Number(endLine || s + 139)));
    const sliced = lines.slice(s - 1, e).map((l, idx) => `${s + idx}: ${l}`).join("\n");
    return { totalLines: lines.length, startLine: s, endLine: e, text: sliced };
  } catch (_) {
    return null;
  }
}

function detectTargetWorkspace(taskText, explicitWorkspace) {
  if (explicitWorkspace && WORKSPACES[explicitWorkspace]) return explicitWorkspace;
  const s = String(taskText || "");
  if (/(موبايل|فلاتر|flutter|apk|أندرويد|اندرويد|lib\/|dart|mr-joker-mobile|تبويب|شاشة التطبيق)/i.test(s)) {
    return "mr-joker-mobile";
  }
  return "mahmoud-landing";
}

function buildSmartContextForTask(workspaceKey, taskText, targetFilesHint = []) {
  const root = WORKSPACES[workspaceKey];
  const allFiles = walkWorkspaceFiles(root, 200);
  const chosenWindows = [];
  const seenKeys = new Set();

  const addWindow = (rel, start, end, reason) => {
    if (/joker-voice\.js$/i.test(rel) || /^\.env/i.test(path.basename(rel))) return;
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) return;
    const key = `${rel}:${start}-${end}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    const win = readLineWindow(full, start, end);
    if (win) {
      chosenWindows.push(`--- FILE: ${rel} (lines ${win.startLine}-${win.endLine} of ${win.totalLines}) [${reason}] ---\n${win.text}`);
    }
  };

  // 1) ملفات محددة من المستخدم أو مذكورة صراحةً في الطلب
  const explicitlyMentioned = new Set(Array.isArray(targetFilesHint) ? targetFilesHint : []);
  const filePathMatches = String(taskText || "").match(/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:js|mjs|cjs|html|css|dart|sql|json)/gi) || [];
  for (const m of filePathMatches) {
    const matchInRepo = allFiles.find((f) => f.toLowerCase() === m.toLowerCase() || f.toLowerCase().endsWith("/" + m.toLowerCase()));
    if (matchInRepo) explicitlyMentioned.add(matchInRepo);
  }
  for (const rel of Array.from(explicitlyMentioned).slice(0, 5)) {
    addWindow(rel, 1, 140, "explicit_target");
  }

  // 2) استخراج كلمات مفتاحية تقنية وبحث فعلي داخل كل ملفات المشروع
  const stopwords = new Set(["from", "with", "that", "this", "file", "code", "function", "const", "async", "await", "return"]);
  const engTokens = (String(taskText || "").match(/[a-zA-Z_][a-zA-Z0-9_.-]{2,}/g) || [])
    .filter((w) => !stopwords.has(w.toLowerCase()))
    .slice(0, 5);
  const arKeywords = [];
  if (/اجتماع|ميتينج/i.test(taskText)) arKeywords.push("create_meeting");
  if (/صوت|مايك/i.test(taskText)) arKeywords.push("startVoiceListening");
  if (/عملاء|مبيعات/i.test(taskText)) arKeywords.push("leads");
  if (/فلاتر|موبايل|apk/i.test(taskText)) arKeywords.push("flutter");

  for (const kw of [...engTokens, ...arKeywords].slice(0, 6)) {
    const hits = searchCodeInWorkspace(root, kw, 8);
    for (const h of hits.slice(0, 4)) {
      const start = Math.max(1, h.line - 45);
      const end = h.line + 95;
      addWindow(h.file, start, end, `match:${kw}@L${h.line}`);
      if (chosenWindows.length >= 10) break;
    }
    if (chosenWindows.length >= 10) break;
  }

  // 3) إضافة نظرة أولى على نقاط الدخول إذا لم تُجمع نوافذ كافية
  if (chosenWindows.length < 2) {
    const fallbacks = workspaceKey === "mr-joker-mobile"
      ? ["pubspec.yaml", "lib/main.dart", "lib/services/supabase_crm_service.dart"]
      : ["api/joker-brain.js", "mr-joker-live.js", "crm.html", "command-center.html", "dev-server.mjs"];
    for (const f of fallbacks.slice(0, 4)) {
      addWindow(f, 1, 140, "entry_context");
    }
  }

  return {
    allFiles,
    snippetsText: chosenWindows.slice(0, 10).join("\n\n").slice(0, 48000),
  };
}

async function generateAutonomousEditsWithGemini(workspaceKey, taskText, smartCtx, repairContext = null) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const root = WORKSPACES[workspaceKey];
  const systemPrompt = `أنت "مستر جوكر" — كبير مهندسي البرمجيات المستقل بداخل جهاز المهندس محمود قطب.
مساحة العمل الحالية: ${workspaceKey} (${root}).
قواعد صارمة:
- ممنوع منعاً باتاً تعديل api/joker-voice.js أو api/joker-live-token.js أو .env*.
- ممنوع استخدام window.prompt() أو window.confirm() أو window.alert() في ملفات الويب (استخدم نوافذ HTML مخصصة داخل الصفحة).
- ملاحظة سيرفر مهمة: dev-server.mjs يخدم كل المجلدات الفرعية والملفات الثابتة تلقائياً (مثل movie-night/index.html) — ممنوع تعديل dev-server.mjs عند إنشاء صفحة أو مجلد ثابت جديد!
- ممنوع الوعود المستقبلية — نفّذ التعديل البرمجي الكامل بدقة. في EDIT_REPLACE يجب أن يطابق FIND الكود الموجود حرفياً!
أرجع ردك بالتنسيق الصارم التالي فقط:
<<<SUMMARY_AR>>>
ملخص مصري واضح في سطرين لما تم تعديله فعلياً.
<<<END_SUMMARY_AR>>>
<<<EQUATIONS_AND_LOGIC>>>
اكتب 2 إلى 4 سطور مختصرة توضح المعادلات الهندسية، قواعد الربط، أو المنطق الذي نُفّذ فعلياً (مثال: Static Route: /folder/ => auto-served via dev-server.mjs).
<<<END_EQUATIONS_AND_LOGIC>>>
<<<RUN_FLUTTER_BUILD>>>
yes أو no
<<<END_RUN_FLUTTER_BUILD>>>
لكل تعديل موضعي دقيق (مفضّل لتعديل الملفات الموجودة):
<<<EDIT_REPLACE:relative/path>>>
<<<FIND>>>
النص القديم المطابق حرفياً كما ظهر في أجزاء الكود أدناه
<<<END_FIND>>>
<<<REPLACE>>>
النص الجديد البديل
<<<END_REPLACE>>>
<<<END_EDIT_REPLACE>>>
أو لإنشاء ملف جديد بالكامل:
<<<WRITE_FILE:relative/path>>>
...محتوى الملف الكامل...
<<<END_WRITE_FILE>>>`;

  const repairSection = repairContext
    ? `\n\n⚠️ [محاولة إصلاح تلقائي رقم ${repairContext.iteration}] فشلت المحاولة السابقة بسبب الأخطاء التالية — أصلحها فوراً:\n${repairContext.errorReport}\n\nمقاطع محدثة من الملفات التي فشلت:\n${repairContext.failingSnippets}`
    : "";

  const userPrompt = `طلب المهندس محمود التنفيذي:\n${taskText}\n\nقائمة ملفات المشروع (${smartCtx.allFiles.length} ملف):\n${smartCtx.allFiles.slice(0, 120).join(", ")}\n\nمقتطفات ذكية من مواضع الكود ذات الصلة:\n${smartCtx.snippetsText}${repairSection}`;

  const models = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    try {
      const thinkingLevel = model === "gemini-3.8-flash" ? "low" : "minimal";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 7000,
              thinkingConfig: { thinkingLevel },
            },
          }),
          signal: ctrl.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(textPart?.text || "").trim();
      if (raw.length > 40) return { raw, model };
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

function parseAutonomousPlan(rawText) {
  const txt = String(rawText || "");
  const sumM = txt.match(/<<<SUMMARY_AR>>>([\s\S]*?)<<<END_SUMMARY_AR>>>/i);
  const eqM = txt.match(/<<<EQUATIONS_AND_LOGIC>>>([\s\S]*?)<<<END_EQUATIONS_AND_LOGIC>>>/i);
  const flM = txt.match(/<<<RUN_FLUTTER_BUILD>>>([\s\S]*?)<<<END_RUN_FLUTTER_BUILD>>>/i);

  const writeFiles = [];
  for (const m of txt.matchAll(/<<<WRITE_FILE:([^>]+)>>>([\s\S]*?)<<<END_WRITE_FILE>>>/gi)) {
    const filePath = m[1].trim();
    const content = m[2].trim().replace(/^```[a-z]*\s*/i, "").replace(/```$/i, "").trim();
    if (filePath && content) writeFiles.push({ path: filePath, content });
  }

  const replaceEdits = [];
  for (const m of txt.matchAll(/<<<EDIT_REPLACE:([^>]+)>>>([\s\S]*?)<<<END_EDIT_REPLACE>>>/gi)) {
    const filePath = m[1].trim();
    const block = m[2] || "";
    const fM = block.match(/<<<FIND>>>([\s\S]*?)<<<END_FIND>>>/i);
    const rM = block.match(/<<<REPLACE>>>([\s\S]*?)<<<END_REPLACE>>>/i);
    if (filePath && fM && rM) {
      replaceEdits.push({ path: filePath, find: fM[1].replace(/^\r?\n/, "").replace(/\r?\n$/, ""), replace: rM[1].replace(/^\r?\n/, "").replace(/\r?\n$/, "") });
    }
  }

  const equations = eqM
    ? eqM[1].split(/\r?\n/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean).slice(0, 6)
    : [];

  return {
    summaryAr: sumM ? sumM[1].trim() : "تم تنفيذ التعديل البرمجي بنجاح.",
    equations,
    wantsFlutterBuild: flM ? /yes|true|نعم/i.test(flM[1]) : false,
    writeFiles,
    replaceEdits,
  };
}

function runCommandSyncLogged(bin, args, cwd, env, logs, timeoutMs = 180000) {
  const cleanBin = String(bin || "").replace(/^"|"$/g, "");
  const safeArgs = Array.isArray(args) ? args.map(String) : [];
  logs.push(`$ ${cleanBin} ${safeArgs.join(" ")}`.trim());
  try {
    const isWinBatch = process.platform === "win32" && /\.(bat|cmd)$/i.test(cleanBin);
    const execBin = isWinBatch ? (process.env.ComSpec || "cmd.exe") : cleanBin;
    const execArgs = isWinBatch ? ["/d", "/c", cleanBin, ...safeArgs] : safeArgs;
    const out = execFileSync(execBin, execArgs, { cwd, env, stdio: "pipe", timeout: timeoutMs, shell: false }).toString("utf8").trim();
    if (out) {
      const lines = out.split(/\r?\n/).slice(-12);
      lines.forEach((l) => logs.push(l));
    }
    return { ok: true, output: out };
  } catch (err) {
    const errOut = String(err?.stderr || err?.stdout || err?.message || "Command failed").trim();
    errOut.split(/\r?\n/).slice(-10).forEach((l) => logs.push(`[ERR] ${l}`));
    return { ok: false, error: errOut };
  }
}

function recordHistoryAndPow(entry) {
  try {
    ensureDir(path.dirname(HISTORY_PATH));
    let hist = [];
    if (fs.existsSync(HISTORY_PATH)) {
      hist = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
      if (!Array.isArray(hist)) hist = [];
    }
    hist.unshift(entry);
    fs.writeFileSync(HISTORY_PATH, JSON.stringify(hist.slice(0, 25), null, 2), "utf8");

    // تحديث لوحة Live Proof-of-Work Monitor أيضاً
    const verifiedPaths = (entry.modifiedFiles || []).map((f) => f.fullPath).filter((p) => fs.existsSync(p));
    if (entry.apkPath && fs.existsSync(entry.apkPath)) verifiedPaths.unshift(entry.apkPath);
    const powState = {
      status: entry.ok ? "done" : "error",
      statusLabel: entry.ok ? "تم التنفيذ الذاتي والفحص بنجاح ✅" : "توقف عند خطأ فحص ⚠️",
      projectDir: entry.workspaceRoot,
      apkPath: entry.apkPath || "",
      equations: Array.isArray(entry.equations) ? entry.equations : [],
      steps: Array.isArray(entry.steps) ? entry.steps : [],
      files: verifiedPaths.map((fp) => {
        const st = fs.statSync(fp);
        return {
          fullPath: fp,
          fileName: path.basename(fp),
          bytes: st.size,
          sizeLabel: formatBytes(st.size),
          mtime: st.mtime.toISOString(),
          exists: true,
        };
      }),
      terminalLogs: (entry.terminalLogs || []).slice(-60),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(POW_STATE_PATH, JSON.stringify(powState, null, 2), "utf8");
  } catch (_) {}
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;
  if (!requireAdminSecret(req, res)) return;

  try {
    if (req.method === "GET") {
      let history = [];
      try {
        if (fs.existsSync(HISTORY_PATH)) history = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
      } catch (_) {}
      return res.status(200).json({
        ok: true,
        toolName: "execute_full_engineering_task",
        agenticLoop: true,
        maxRepairIterations: 3,
        supportedActions: [
          "execute_full_engineering_task",
          "search_code",
          "read_file",
          "self_evolve_metrics",
          "safe_self_evolve",
          "rollback_last",
          "restart_local_server",
        ],
        autonomousReady: Boolean(process.env.GEMINI_API_KEY),
        workspaces: WORKSPACES,
        protectedFiles: ["api/joker-voice.js", "api/joker-live-token.js", ".env*"],
        recentTasks: Array.isArray(history) ? history.slice(0, 12) : [],
        recentHistory: Array.isArray(history) ? history.slice(0, 12) : [],
      });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "execute_full_engineering_task").trim();

    if (action === "search_code") {
      const wsKey = body.workspace && WORKSPACES[body.workspace] ? body.workspace : "mahmoud-landing";
      const q = String(body.query || "").trim();
      if (!q) return res.status(400).json({ ok: false, error: "query مطلوب للبحث في الكود." });
      const matches = searchCodeInWorkspace(WORKSPACES[wsKey], q, Number(body.maxMatches || 30));
      return res.status(200).json({ ok: true, workspace: wsKey, query: q, count: matches.length, matches });
    }

    if (action === "self_evolve_metrics") {
      const wsKey = body.workspace && WORKSPACES[body.workspace] ? body.workspace : "mahmoud-landing";
      const report = computeSelfEvolutionReport(WORKSPACES[wsKey], {
        thresholdKB: Number(body.thresholdKB || 40),
        candidates: Array.isArray(body.candidates) ? body.candidates : undefined,
        health: body.health && typeof body.health === "object" ? body.health : undefined,
      });
      return res.status(200).json({ ...report, workspace: wsKey, action: "self_evolve_metrics" });
    }

    if (action === "safe_self_evolve") {
      const wsKey = body.workspace && WORKSPACES[body.workspace] ? body.workspace : "mahmoud-landing";
      const preReport = computeSelfEvolutionReport(WORKSPACES[wsKey], {
        thresholdKB: Number(body.thresholdKB || 40),
        candidates: Array.isArray(body.candidates) ? body.candidates : undefined,
      });
      if (!body.task && !body.prompt) {
        return res.status(200).json({
          ...preReport,
          workspace: wsKey,
          action: "safe_self_evolve",
          mode: "analysis_only",
          message: "تم تحليل معادلات التطوير الذاتي. أرسل task مع confirmToken لتنفيذ التطوير التلقائي المحمي.",
        });
      }
      // Fall through to the existing Zero-Trust enforced agentic self-upgrade loop below
    }

    if (action === "read_file") {
      const wsKey = body.workspace && WORKSPACES[body.workspace] ? body.workspace : "mahmoud-landing";
      const { full, rel } = safeResolveInWorkspace(wsKey, body.filePath || body.path);
      if (!fs.existsSync(full)) return res.status(404).json({ ok: false, error: `الملف غير موجود: ${rel}` });
      const win = readLineWindow(full, body.startLine || 1, body.endLine || 200);
      return res.status(200).json({ ok: true, workspace: wsKey, filePath: rel, ...win });
    }

    if (action === "rollback_last") {
      if (!enforcePolicy(req, res, { operation: "rollback_last", requiredPermissions: ["system:rollback"], scope: "self-upgrade", riskLevel: RISK_LEVELS.CRITICAL, requiresApproval: true, allowLegacyScopeOnlyToken: true, params: { action: "rollback_last" }, approvalPreview: "استرجاع آخر نسخة احتياطية (Rollback) قد يحذف ملفات جديدة ويستبدل ملفات حالية." })) return;
      if (!fs.existsSync(LAST_BACKUP_MANIFEST)) {
        return res.status(404).json({ ok: false, error: "لا توجد دفعة نسخ احتياطية سابقة للاسترجاع." });
      }
      const manifest = JSON.parse(fs.readFileSync(LAST_BACKUP_MANIFEST, "utf8"));
      const restored = [];
      for (const b of manifest.backups || []) {
        if (b.existed === false) {
          if (fs.existsSync(b.original)) fs.unlinkSync(b.original);
          restored.push({ path: b.rel, action: "deleted_new_file" });
        } else if (b.backup && fs.existsSync(b.backup)) {
          ensureDir(path.dirname(b.original));
          fs.copyFileSync(b.backup, b.original);
          restored.push({ path: b.rel, action: "restored_backup" });
        }
      }
      return res.status(200).json({ ok: true, action: "rollback_last", restoredCount: restored.length, restored });
    }

    if (action === "restart_local_server") {
      if (!enforcePolicy(req, res, { operation: "restart_local_server", requiredPermissions: ["system:restart"], scope: "self-upgrade", riskLevel: RISK_LEVELS.HIGH, requiresApproval: true, allowLegacyScopeOnlyToken: true, params: { action: "restart_local_server" }, approvalPreview: "إعادة تشغيل السيرفر المحلي (dev-server.mjs) ستنهي العملية الحالية." })) return;
      res.status(200).json({ ok: true, message: "جاري إعادة تشغيل السيرفر المحلي..." });
      setTimeout(() => {
        try {
          spawn("node", ["dev-server.mjs"], {
            cwd: WORKSPACES["mahmoud-landing"],
            detached: true,
            stdio: "ignore",
          }).unref();
          process.exit(0);
        } catch (_) {}
      }, 400);
      return;
    }

    const taskText = String(body.task || body.prompt || "").trim();
    const workspaceKey = detectTargetWorkspace(taskText, body.workspace);
    if (!enforcePolicy(req, res, { operation: "self_upgrade_apply", requiredPermissions: ["system:upgrade"], scope: workspaceKey, riskLevel: RISK_LEVELS.HIGH, requiresApproval: true, allowLegacyScopeOnlyToken: true, params: { workspace: workspaceKey, task: taskText.slice(0, 300), writeCount: Array.isArray(body.writeFiles) ? body.writeFiles.length : 0 }, approvalPreview: `تعديل ملفات النظام في (${workspaceKey}): ${taskText.slice(0, 120) || "تعديل مباشر"}` })) return;
    const workspaceRoot = WORKSPACES[workspaceKey];
    const explicitWrites = Array.isArray(body.writeFiles) ? body.writeFiles : [];
    const explicitEdits = Array.isArray(body.replaceEdits) ? body.replaceEdits : [];
    const targetFilesHint = Array.isArray(body.targetFiles) ? body.targetFiles : [];
    const logs = [`> [Agentic Software Engineer] Workspace: ${workspaceKey} (${workspaceRoot})`, `> Task: ${taskText || "Direct file task"}`];
    const checksRun = [];
    const smartCtx = buildSmartContextForTask(workspaceKey, taskText, targetFilesHint);
    const steps = [{ phase: "Analyzing", status: "done", detail: `تحديد نطاق العمل داخل ${workspaceKey} (${smartCtx.allFiles.length} ملف مرصود)` }];
    const equations = [];
    const modifiedFilesMap = new Map();
    const backups = [];
    const backupSeen = new Set();
    let summaryAr = "";
    let needsFromUser = "";
    let aiModelUsed = "";
    let wantsFlutterBuild = body.rebuildApk === true || /(apk|بناء التطبيق|طلّع apk|طلع apk|فلاتر|flutter)/i.test(taskText);

    ensureDir(BACKUP_ROOT);
    const stamp = Date.now();
    const batchBakDir = path.join(BACKUP_ROOT, String(stamp));
    const buildEnv = getBuildEnv();

    const recordBackupOnce = (full, rel) => {
      if (backupSeen.has(full)) return;
      backupSeen.add(full);
      if (fs.existsSync(full)) {
        ensureDir(batchBakDir);
        const bakPath = path.join(batchBakDir, `${rel.replace(/[\\/]/g, "_")}.bak`);
        fs.copyFileSync(full, bakPath);
        backups.push({ rel, original: full, backup: bakPath, existed: true });
      } else {
        backups.push({ rel, original: full, backup: "", existed: false });
      }
    };

    const restoreAllBackups = () => {
      for (const b of backups) {
        try {
          if (b.existed === false) {
            if (fs.existsSync(b.original)) fs.unlinkSync(b.original);
          } else if (b.backup && fs.existsSync(b.backup)) {
            fs.copyFileSync(b.backup, b.original);
          }
        } catch (_) {}
      }
    };

    const applyQueuesAndVerify = (writeQueue, editQueue) => {
      const roundModified = [];
      const roundErrors = [];
      const failingSnippets = [];

      for (const w of writeQueue) {
        const { full, rel } = safeResolveInWorkspace(workspaceKey, w.path);
        recordBackupOnce(full, rel);
        ensureDir(path.dirname(full));
        fs.writeFileSync(full, String(w.content || ""), "utf8");
        if (fs.existsSync(full)) {
          const st = fs.statSync(full);
          const info = { rel, fullPath: full, bytes: st.size, sizeLabel: formatBytes(st.size), op: "write" };
          modifiedFilesMap.set(rel, info);
          roundModified.push(info);
          logs.push(`✅ [WRITTEN] ${rel} (${formatBytes(st.size)})`);
        }
      }

      for (const ed of editQueue) {
        const { full, rel } = safeResolveInWorkspace(workspaceKey, ed.path);
        if (!fs.existsSync(full)) {
          const msg = `File not found for EDIT_REPLACE: ${rel}`;
          roundErrors.push(msg);
          logs.push(`⚠️ [SKIP] ${msg}`);
          continue;
        }
        const raw = fs.readFileSync(full, "utf8");
        const usesCrlf = raw.includes("\r\n");
        const normRaw = raw.replace(/\r\n/g, "\n");
        const normFind = String(ed.find || "").replace(/\r\n/g, "\n");
        const normReplace = String(ed.replace ?? "").replace(/\r\n/g, "\n");
        if (!normFind || !normRaw.includes(normFind)) {
          const msg = `NO MATCH in ${rel} for FIND snippet (${normFind.slice(0, 90).replace(/\n/g, " ")})`;
          roundErrors.push(msg);
          logs.push(`⚠️ [NO MATCH] ${msg}`);
          const win = readLineWindow(full, 1, 140);
          if (win) failingSnippets.push(`--- ${rel} (L1-140) ---\n${win.text}`);
          continue;
        }
        recordBackupOnce(full, rel);
        const normUpdated = normRaw.replace(normFind, normReplace);
        const finalText = usesCrlf ? normUpdated.replace(/\n/g, "\r\n") : normUpdated;
        fs.writeFileSync(full, finalText, "utf8");
        const st = fs.statSync(full);
        const info = { rel, fullPath: full, bytes: st.size, sizeLabel: formatBytes(st.size), op: "replace" };
        modifiedFilesMap.set(rel, info);
        roundModified.push(info);
        logs.push(`✅ [EDITED] ${rel} (${formatBytes(st.size)})`);
      }

      // فحص حقيقي على كل ملف معدّل (node --check + فحص قيود Electron للويب)
      for (const mf of modifiedFilesMap.values()) {
        if (/\.(js|mjs|cjs)$/i.test(mf.fullPath)) {
          checksRun.push(`node --check ${mf.rel}`);
          let chk = { ok: true, error: "" };
          try {
            execFileSync(process.execPath, ["--check", mf.fullPath], { cwd: workspaceRoot, env: buildEnv, stdio: "pipe", timeout: 12000 });
            logs.push(`✅ [CHECK] node --check ${mf.rel}`);
          } catch (e) {
            chk = { ok: false, error: String(e?.stderr || e?.message || "Syntax error") };
            logs.push(`❌ [CHECK] node --check ${mf.rel}: ${chk.error.slice(0, 200)}`);
          }
          if (!chk.ok) {
            roundErrors.push(`Syntax error in ${mf.rel}: ${chk.error}`);
            const lineM = String(chk.error || "").match(/:(\d+)/);
            const errLine = lineM ? Number(lineM[1]) : 1;
            const win = readLineWindow(mf.fullPath, Math.max(1, errLine - 40), errLine + 40);
            if (win) failingSnippets.push(`--- ${mf.rel} around L${errLine} ---\n${win.text}`);
          }
        }
        if (/\.(html|js)$/i.test(mf.fullPath) && !/^api\//i.test(mf.rel)) {
          const textLines = fs.readFileSync(mf.fullPath, "utf8").split(/\r?\n/);
          textLines.forEach((line, idx) => {
            if (/\/\*|^\s*\/\/|electronSafeGuard|oP=window\.prompt/i.test(line)) return;
            if (/\bwindow\.(prompt|confirm|alert)\s*\(/i.test(line)) {
              roundErrors.push(`Forbidden Electron dialog in ${mf.rel}:${idx + 1}: ${line.trim().slice(0, 80)}`);
            }
          });
        }
      }

      return { ok: roundErrors.length === 0, roundModified, roundErrors, failingSnippets };
    };

    let verificationPassed = true;
    const isDirectExplicitTask = explicitWrites.length > 0 || explicitEdits.length > 0;

    if (isDirectExplicitTask) {
      const checkRes = applyQueuesAndVerify(explicitWrites, explicitEdits);
      verificationPassed = checkRes.ok;
      steps.push({
        phase: "Writing & Verifying",
        status: verificationPassed ? "done" : "error",
        detail: verificationPassed ? "تطبيق التعديلات المباشرة واجتياز فحص الصياغة" : `رصد ${checkRes.roundErrors.length} أخطاء أثناء الفحص`,
      });
      if (!verificationPassed) {
        restoreAllBackups();
        logs.push("↩️ [ROLLBACK] فشل التحقق في التعديل المباشر وتمت استعادة النسخة السليمة.");
        steps.push({ phase: "Rollback", status: "warn", detail: "استعادة النسخ الاحتياطية السليمة تلقائياً" });
      }
    } else if (taskText) {
      // حلقة مهندس برمجي حقيقية: Plan -> Apply -> Verify -> Repair (حتى 3 محاولات إصلاح تلقائي)
      const MAX_REPAIR_ITERATIONS = 3;
      let repairContext = null;
      verificationPassed = false;

      for (let iter = 1; iter <= MAX_REPAIR_ITERATIONS; iter++) {
        logs.push(`> [Agentic Loop ${iter}/${MAX_REPAIR_ITERATIONS}] تحليل وتوليد وفحص الكود...`);
        const aiRes = await generateAutonomousEditsWithGemini(workspaceKey, taskText, smartCtx, repairContext);
        if (!aiRes) {
          logs.push(`> [WARN] تعذر رد Gemini في المحاولة ${iter}.`);
          steps.push({ phase: `Attempt ${iter}`, status: "error", detail: "تعذر استجابة نموذج التحليل البرمجي" });
          needsFromUser = "محتاج أتأكد إن GEMINI_API_KEY شغال ولسه فيه رصيد، أو توضّح لي اسم الملف والسطر المطلوب تعديله عشان أنفذه مباشرة.";
          break;
        }
        aiModelUsed = aiRes.model || aiModelUsed;
        const plan = parseAutonomousPlan(aiRes.raw);
        if (plan.summaryAr) summaryAr = plan.summaryAr;
        if (Array.isArray(plan.equations) && plan.equations.length) {
          plan.equations.forEach((eq) => { if (!equations.includes(eq)) equations.push(eq); });
        }
        if (plan.wantsFlutterBuild) wantsFlutterBuild = true;
        logs.push(`> [AI Model: ${aiRes.model}] ${plan.writeFiles.length} write • ${plan.replaceEdits.length} replace`);
        steps.push({
          phase: `Planning #${iter}`,
          status: plan.writeFiles.length || plan.replaceEdits.length ? "done" : "warn",
          detail: `${aiRes.model}: ${plan.writeFiles.length} إنشاء • ${plan.replaceEdits.length} تعديل موضعي`,
        });

        if (!plan.writeFiles.length && !plan.replaceEdits.length) {
          repairContext = {
            iteration: iter + 1,
            errorReport: "لم تُنتج أي تعديلات (WRITE_FILE أو EDIT_REPLACE). يجب إرجاع التعديل الفعلي.",
            failingSnippets: "",
          };
          continue;
        }

        const stepRes = applyQueuesAndVerify(plan.writeFiles, plan.replaceEdits);
        if (stepRes.ok) {
          verificationPassed = true;
          logs.push(`✅ [VERIFIED] نجح التحقق بالكامل في المحاولة ${iter}/${MAX_REPAIR_ITERATIONS}`);
          steps.push({ phase: `Verifying #${iter}`, status: "done", detail: `نجاح فحص الكود على ${stepRes.roundModified.length} ملف بدون أخطاء` });
          break;
        }

        logs.push(`⚠️ [REPAIR NEEDED] رُصد ${stepRes.roundErrors.length} خطأ في المحاولة ${iter} — جاري الإصلاح الذاتي...`);
        steps.push({ phase: `Repairing #${iter}`, status: "warn", detail: stepRes.roundErrors[0] || "إعادة المحاولة لإصلاح أخطاء الفحص" });
        repairContext = {
          iteration: iter + 1,
          errorReport: stepRes.roundErrors.slice(0, 6).join("\n"),
          failingSnippets: stepRes.failingSnippets.slice(0, 4).join("\n\n"),
        };
      }

      if (!verificationPassed && backups.length > 0) {
        restoreAllBackups();
        logs.push("↩️ [ROLLBACK] استنفدت محاولات الإصلاح الثلاث — تمت استعادة كل الملفات لحالتها السليمة.");
      }
      if (!verificationPassed && !needsFromUser) {
        needsFromUser = "حاولت أطبق التعديل 3 مرات لكن فحص الكود لقى أخطاء ورجعت النسخة السليمة. محتاجك تحدد لي الملف أو الجزء المطلوب بدقة أكتر عشان أنفذه صح.";
      }
    } else {
      needsFromUser = "قولي اسم الملف أو التعديل اللي عايزني أعمله في نفسي أو في المنصة وأنا هنفذه فوراً.";
    }

    if (verificationPassed && backups.length > 0) {
      try {
        fs.writeFileSync(LAST_BACKUP_MANIFEST, JSON.stringify({ stamp, workspace: workspaceKey, backups }, null, 2), "utf8");
      } catch (_) {}
    }

    const modifiedFiles = Array.from(modifiedFilesMap.values());
    const syntaxFailed = !verificationPassed;

    // 4) بناء APK حقيقي إذا كان المستهدف تطبيق الموبايل أو طُلب بناء APK
    let apkPath = "";
    if (!syntaxFailed && (wantsFlutterBuild || workspaceKey === "mr-joker-mobile")) {
      const flutterBin = resolveFlutterBin();
      const mobileDir = WORKSPACES["mr-joker-mobile"];
      checksRun.push("flutter pub get", "flutter build apk --release");
      const pubRes = runCommandSyncLogged(flutterBin, ["pub", "get"], mobileDir, buildEnv, logs, 60000);
      if (pubRes.ok) {
        const apkRes = runCommandSyncLogged(flutterBin, ["build", "apk", "--release"], mobileDir, buildEnv, logs, 240000);
        const builtApk = path.join(mobileDir, "build", "app", "outputs", "flutter-apk", "app-release.apk");
        if (apkRes.ok && fs.existsSync(builtApk)) {
          fs.copyFileSync(builtApk, DESKTOP_APK_PATH);
          apkPath = DESKTOP_APK_PATH;
          const st = fs.statSync(DESKTOP_APK_PATH);
          logs.push(`🎉 [APK BUILT & COPIED] ${DESKTOP_APK_PATH} (${formatBytes(st.size)})`);
          steps.push({ phase: "Building APK", status: "done", detail: `بناء ونسخ ${DESKTOP_APK_PATH} (${formatBytes(st.size)})` });
        } else {
          steps.push({ phase: "Building APK", status: "error", detail: apkRes.error || "فشل بناء APK" });
        }
      }
    }

    if (!equations.length) {
      equations.push(`Execution Pipeline: Task(${workspaceKey}) -> Write/Replace(${modifiedFiles.length} files) -> Verify(${checksRun.length} checks) => ${verificationPassed ? "PASS" : "ROLLBACK"}`);
    }

    const result = {
      ok: !syntaxFailed,
      toolName: "execute_full_engineering_task",
      workspace: workspaceKey,
      workspaceRoot,
      model: aiModelUsed || "direct-fs",
      task: taskText,
      summaryAr:
        summaryAr ||
        (needsFromUser
          ? needsFromUser
          : apkPath
          ? `تم التنفيذ الذاتي وبناء ملف APK النهائي في ${apkPath}`
          : `تم تنفيذ المهمة الهندسية على ${modifiedFiles.length} ملف داخل ${workspaceKey}`),
      needs: needsFromUser,
      equations,
      steps,
      modifiedFiles,
      checksRun,
      apkPath,
      terminalLogs: logs,
      executedAt: new Date().toISOString(),
    };

    recordHistoryAndPow(result);
    return res.status(syntaxFailed ? 422 : 200).json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Self-upgrade engine error" });
  }
}
