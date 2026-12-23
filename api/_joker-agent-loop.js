// ============================================================================
// 🛠️ Real Autonomous Software Engineer Agent Loop: api/_joker-agent-loop.js
// True multi-step engineering cycle:
//   Analyze -> Read Files -> Write/Edit Code -> Run Real Tests/Equations
//   -> Inspect Real Errors -> Auto-Fix Code -> Re-Verify -> Report Truth
//
// Zero fake shortcuts. Zero canned lies. Zero unverified claims.
// Uses Gemini Free Tier (all configured keys + active models) with automatic
// fallback to Local DeepSeek (Ollama).
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { execSync, execFileSync } from "node:child_process";
import {
  ROOT_DIR,
  slugify,
  callGeminiGenerate,
  geminiApiKeys,
  GEMINI_MODELS,
  isLocalDeepSeekReady,
  callLocalDeepSeekChat,
  OLLAMA_MODEL,
  nodeCheck,
  sanitizeArabicOutput,
} from "./_shared.js";
import { resolveSafePath } from "./_guard.js";
import { findWorkspaceBySlug, loadWorkspaces } from "./_workspaces.js";
import { ensureFullStackFiles } from "./_fullstack-scaffold.js";

export const DEFAULT_MAX_ITERATIONS = 25;
const MAX_VERIFY_OUTPUT_LINES = 200;

// Cap large test stdout/stderr to first 200 + last 200 lines so one noisy
// command cannot flood the model context or the final report.
function capOutputLines(text, maxLinesPerSide = MAX_VERIFY_OUTPUT_LINES) {
  const normalized = String(text ?? "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";
  const lines = normalized.split("\n");
  if (lines.length <= maxLinesPerSide * 2) return normalized;
  const omitted = lines.length - maxLinesPerSide * 2;
  const head = lines.slice(0, maxLinesPerSide).join("\n");
  const tail = lines.slice(-maxLinesPerSide).join("\n");
  return [
    head,
    `... [تم اختصار ${omitted} سطر من أصل ${lines.length} سطر — أول ${maxLinesPerSide} وآخر ${maxLinesPerSide}] ...`,
    tail,
  ].join("\n");
}

// Engineer model is configurable: ENGINEER_MODEL=gemini-3.6-flash
// or ENGINEER_MODEL=local / ollama to force the local DeepSeek fallback.
export function getEngineerModelPlan(env = process.env) {
  const requested = String(env.ENGINEER_MODEL || env.JOKER_ENGINEER_MODEL || "").trim();
  const fallback = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  if (/^(local|ollama)(?::|$)/i.test(requested)) {
    return { provider: "local", requested: requested || "local", models: [], configured: true };
  }
  const models = requested
    ? [requested, ...fallback.filter((m) => m !== requested)]
    : fallback;
  return { provider: "gemini", requested: requested || fallback[0], models, configured: Boolean(requested) };
}

function getEngineerTimeoutMs(env = process.env) {
  const n = Number(env.ENGINEER_TIMEOUT_MS || 0);
  return Number.isFinite(n) && n >= 5000 ? Math.floor(n) : 90000;
}

// Small prefix/suffix line diff, enough to show a changed test clearly.
function buildLineDiff(beforeText, afterText, maxLines = 160) {
  const a = String(beforeText ?? "").replace(/\r\n/g, "\n").split("\n");
  const b = String(afterText ?? "").replace(/\r\n/g, "\n").split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }
  const lines = [];
  const contextStart = Math.max(0, start - 2);
  for (let i = contextStart; i < start; i++) lines.push(`  ${a[i]}`);
  for (let i = start; i <= endA; i++) lines.push(`- ${a[i]}`);
  for (let i = start; i <= endB; i++) lines.push(`+ ${b[i]}`);
  const contextEnd = Math.min(a.length - 1, endA + 2);
  for (let i = endA + 1; i <= contextEnd; i++) lines.push(`  ${a[i]}`);
  if (lines.length > maxLines) {
    return `${lines.slice(0, maxLines).join("\n")}\n... [diff مقطوع بعد ${maxLines} سطر] ...`;
  }
  return lines.join("\n");
}

// Detect placeholder text with exact file/line/match for the audit report.
const PLACEHOLDER_PATTERNS = [
  { kind: "TODO/FIXME marker", rx: /(?:\/\/|\/\*|<!--)\s*(?:TODO|FIXME)\b[^\n]*/i },
  { kind: "TODO/FIXME marker", rx: /\b(?:TODO|FIXME)\s*:[^\n]*/ },
  { kind: "Lorem ipsum", rx: /\blorem\s+ipsum\b[^\n]*/i },
  { kind: "Mock data", rx: /\bmock(?:Result|Data)\b[^\n]*/i },
];

function findPlaceholderHits(fileRel, text) {
  const hits = [];
  const lines = String(text ?? "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const p of PLACEHOLDER_PATTERNS) {
      const m = lines[i].match(p.rx);
      if (!m) continue;
      const key = `${i + 1}:${p.kind}`;
      if (hits.some((h) => h.key === key)) continue;
      hits.push({
        key,
        file: fileRel,
        line: i + 1,
        match: m[0].trim().slice(0, 200),
        text: lines[i].trim().slice(0, 240),
        kind: p.kind,
      });
    }
  }
  return hits.map(({ key, ...rest }) => rest);
}

function projectSlugFromPath(relPath) {
  const m = String(relPath || "").replace(/\\/g, "/").match(/^projects\/([^/]+)\//i);
  return m ? m[1] : "";
}

// ---- Safe path resolution inside mahmoud-landing or registered workspaces ----
function resolveAgentTargetPath(rootDir, relOrAbsPath) {
  const raw = String(relOrAbsPath || "").trim();
  if (!raw) throw new Error("المسار فارغ");

  // Block sensitive files always
  const lower = raw.toLowerCase().replace(/\\/g, "/");
  if (
    /(^|\/)\.env($|\.)/.test(lower) ||
    lower.includes("id_rsa") ||
    lower.includes("credentials") ||
    lower.endsWith(".pem") ||
    lower.endsWith(".key")
  ) {
    throw new Error(`ممنوع الوصول لملف حساس: ${raw}`);
  }

  // Allow relative paths inside rootDir (e.g., "projects/my-calc/app.js")
  if (!path.isAbsolute(raw)) {
    const cleanRel = raw.replace(/^\/+/, "");
    const { full, rel } = resolveSafePath(rootDir, cleanRel, {
      blockSecrets: true,
      blockSystemCore: false,
    });
    return { full, displayPath: rel.replace(/\\/g, "/") };
  }

  // Allow absolute paths ONLY if inside rootDir or a registered workspace
  const normalized = path.resolve(raw);
  const allowedRoots = [path.resolve(rootDir)];
  try {
    for (const w of loadWorkspaces()) {
      if (w?.path) allowedRoots.push(path.resolve(w.path));
    }
  } catch (_) {}

  const matchedRoot = allowedRoots.find(
    (r) => normalized === r || normalized.startsWith(r + path.sep)
  );
  if (!matchedRoot) {
    throw new Error(`المسار خارج نطاق المشاريع المسموحة: ${raw}`);
  }
  return { full: normalized, displayPath: path.relative(matchedRoot, normalized).replace(/\\/g, "/") };
}

function makeBackup(rootDir, fullPath) {
  if (!fs.existsSync(fullPath)) return "";
  try {
    const bakDir = path.join(rootDir, ".self-upgrade-backups", "engineer-loop");
    fs.mkdirSync(bakDir, { recursive: true });
    const bakName = `${path.basename(fullPath)}-${Date.now()}.bak`;
    const bakFull = path.join(bakDir, bakName);
    fs.copyFileSync(fullPath, bakFull);
    return path.relative(rootDir, bakFull).replace(/\\/g, "/");
  } catch (_) {
    return "";
  }
}

function listAllProjects(rootDir) {
  const out = [];
  const projDir = path.join(rootDir, "projects");
  if (fs.existsSync(projDir)) {
    for (const d of fs.readdirSync(projDir, { withFileTypes: true })) {
      if (d.isDirectory()) {
        const hasIndex = fs.existsSync(path.join(projDir, d.name, "index.html"));
        out.push({ slug: d.name, path: `projects/${d.name}`, hasIndex });
      }
    }
  }
  try {
    for (const w of loadWorkspaces()) {
      if (w?.slug && !out.some((x) => x.slug === w.slug)) {
        out.push({ slug: w.slug, path: w.path, external: true });
      }
    }
  } catch (_) {}
  return out;
}

// ---- Tool Execution Engine (Real Disk + Real Node Execution) ----
export function executeAgentTool(toolName, args = {}, ctx) {
  const { rootDir, touchedFiles, testRuns, readFiles, revision } = ctx;
  const bumpRevision = () => {
    if (revision && typeof revision === "object") revision.value = Number(revision.value || 0) + 1;
  };
  const currentRevision = () => Number(revision?.value || 0);

  if (toolName === "list_projects") {
    const projects = listAllProjects(rootDir);
    return { ok: true, count: projects.length, projects: projects.slice(0, 40) };
  }

  if (toolName === "list_files") {
    const target = String(args.dir || "projects").trim();
    const { full, displayPath } = resolveAgentTargetPath(rootDir, target);
    if (!fs.existsSync(full)) return { ok: false, error: `المجلد غير موجود: ${displayPath}` };
    const entries = [];
    const walk = (dir, prefix, depth) => {
      if (depth > 3 || entries.length >= 80) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name === ".git" || e.name === ".self-upgrade-backups") continue;
        const rel = prefix ? `${prefix}/${e.name}` : e.name;
        if (e.isDirectory()) {
          entries.push(`${rel}/`);
          walk(path.join(dir, e.name), rel, depth + 1);
        } else {
          entries.push(rel);
        }
        if (entries.length >= 80) break;
      }
    };
    walk(full, "", 0);
    return { ok: true, dir: displayPath, files: entries };
  }

  if (toolName === "read_file") {
    const { full, displayPath } = resolveAgentTargetPath(rootDir, args.path);
    if (!fs.existsSync(full)) return { ok: false, error: `الملف غير موجود: ${displayPath}` };
    const stat = fs.statSync(full);
    if (stat.isDirectory()) return { ok: false, error: `ده مجلد مش ملف: ${displayPath}` };
    const raw = fs.readFileSync(full, "utf8");
    const startLine = Math.max(1, Number(args.startLine || 1));
    const maxChars = 12000;
    const lines = raw.split(/\r?\n/);
    const slice = lines.slice(startLine - 1, startLine - 1 + 250).join("\n").slice(0, maxChars);
    if (readFiles && typeof readFiles.add === "function") {
      readFiles.add(displayPath.toLowerCase());
    }
    return {
      ok: true,
      path: displayPath,
      totalLines: lines.length,
      startLine,
      content: slice,
      truncated: slice.length >= maxChars || lines.length > startLine - 1 + 250,
    };
  }

  if (toolName === "write_file") {
    const filePath = String(args.path || "").trim();
    const content = String(args.content ?? "");
    if (!filePath) return { ok: false, error: "path مطلوب" };
    if (!content.trim()) return { ok: false, error: "content فاضي — اكتب الكود الكامل الحقيقي" };
    const { full, displayPath } = resolveAgentTargetPath(rootDir, filePath);
    const backup = makeBackup(rootDir, full);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const cleanContent = content;
    fs.writeFileSync(full, cleanContent, "utf8");
    bumpRevision();
    if (readFiles && typeof readFiles.add === "function") {
      readFiles.add(displayPath.toLowerCase());
    }
    if (!touchedFiles.includes(displayPath)) touchedFiles.push(displayPath);

    // Immediate syntax check for JS/MJS/JSON files
    let syntaxCheck = "skipped";
    if (/\.(js|mjs|cjs)$/i.test(full)) {
      const ok = nodeCheck(full);
      syntaxCheck = ok ? "PASS" : "FAIL";
      if (!ok) {
        let errDetail = "";
        try {
          execFileSync(process.execPath, ["--check", full], { stdio: "pipe", timeout: 10000 });
        } catch (e) {
          errDetail = String(e.stderr || e.message || "").slice(0, 600);
        }
        return {
          ok: false,
          written: true,
          path: displayPath,
          backup,
          syntaxCheck: "FAIL",
          error: `تمت الكتابة لكن يوجد خطأ Syntax في ${displayPath}:\n${errDetail}\nأصلحه فوراً قبل المتابعة.`,
        };
      }
    } else if (/\.json$/i.test(full)) {
      try {
        JSON.parse(cleanContent);
        syntaxCheck = "PASS";
      } catch (e) {
        return {
          ok: false,
          written: true,
          path: displayPath,
          syntaxCheck: "FAIL",
          error: `JSON غير صالح في ${displayPath}: ${e.message}`,
        };
      }
    }
    return {
      ok: true,
      path: displayPath,
      bytes: Buffer.byteLength(cleanContent, "utf8"),
      backup: backup || "new_file",
      syntaxCheck,
    };
  }

  if (toolName === "edit_file") {
    const filePath = String(args.path || "").trim();
    const target = String(args.target ?? "");
    const replacement = String(args.replacement ?? "");
    if (!filePath || !target) return { ok: false, error: "path و target مطلوبان" };
    const { full, displayPath } = resolveAgentTargetPath(rootDir, filePath);
    if (!fs.existsSync(full)) return { ok: false, error: `الملف غير موجود: ${displayPath}` };
    if (readFiles && typeof readFiles.has === "function" && !readFiles.has(displayPath.toLowerCase())) {
      return {
        ok: false,
        error: `قاعدة إلزامية: لازم تقرأ الملف "${displayPath}" الأول باستخدام read_file قبل edit_file على نفس الملف (أو استخدم write_file للكتابة الكاملة).`,
      };
    }
    const current = fs.readFileSync(full, "utf8");
    if (!current.includes(target)) {
      const currentLines = current.split(/\r?\n/).length;
      return {
        ok: false,
        path: displayPath,
        error: `النص المطلوب استبداله (target) غير موجود حرفياً في ${displayPath}.\nاستخدم write_file لكتابة الملف كاملاً بدلاً من edit_file (أو اقرأ الملف أولاً وانسخ target حرفياً).\n--- المحتوى الحالي لـ ${displayPath} (${currentLines} سطر) ---\n${current}`,
      };
    }
    const backup = makeBackup(rootDir, full);
    const next = current.replace(target, replacement);
    fs.writeFileSync(full, next, "utf8");
    bumpRevision();
    if (readFiles && typeof readFiles.add === "function") {
      readFiles.add(displayPath.toLowerCase());
    }
    if (!touchedFiles.includes(displayPath)) touchedFiles.push(displayPath);

    let syntaxCheck = "skipped";
    if (/\.(js|mjs|cjs)$/i.test(full)) {
      if (!nodeCheck(full)) {
        let errDetail = "";
        try {
          execFileSync(process.execPath, ["--check", full], { stdio: "pipe", timeout: 10000 });
        } catch (e) {
          errDetail = String(e.stderr || e.message || "").slice(0, 600);
        }
        return {
          ok: false,
          edited: true,
          path: displayPath,
          syntaxCheck: "FAIL",
          error: `التعديل أدخل خطأ Syntax في ${displayPath}:\n${errDetail}\nأصلحه فوراً.`,
        };
      }
      syntaxCheck = "PASS";
    }
    return { ok: true, path: displayPath, backup, syntaxCheck };
  }

  if (toolName === "run_test_script") {
    // Executes a REAL Node.js verification script to test equations, functions, DOM IDs, and edge cases!
    const projectDirRel = String(args.projectDir || ".").trim();
    const scriptCode = String(args.code || "").trim();
    const scriptFile = String(args.file || "").trim();
    const { full: cwdFull, displayPath: cwdDisplay } = resolveAgentTargetPath(rootDir, projectDirRel);
    if (!fs.existsSync(cwdFull)) {
      return { ok: false, error: `مجلد المشروع غير موجود: ${cwdDisplay}` };
    }

    let execArgs = [];
    let tempFile = "";
    let testSource = "";
    let testFileRel = "";
    let testLabel = "";
    try {
      if (scriptFile) {
        const { full: fFull, displayPath: fDisplay } = resolveAgentTargetPath(rootDir, scriptFile);
        if (!fs.existsSync(fFull)) return { ok: false, error: `ملف الاختبار غير موجود: ${scriptFile}` };
        execArgs = [fFull];
        testSource = fs.readFileSync(fFull, "utf8");
        testFileRel = fDisplay;
        testLabel = fDisplay;
      } else if (scriptCode) {
        // Basic safety guard against destructive commands inside test scripts
        if (/\b(rm\s+-rf|rmdir|unlinkSync\s*\(\s*['"]\/|format\s+c:|shutdown|child_process)\b/i.test(scriptCode)) {
          return { ok: false, error: "ممنوع استخدام أوامر نظام أو child_process داخل سكريبت الاختبار." };
        }
        tempFile = path.join(cwdFull, `.__joker_verify_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mjs`);
        fs.writeFileSync(tempFile, scriptCode, "utf8");
        execArgs = [tempFile];
        testSource = scriptCode;
        testLabel = `inline:${cwdDisplay}`;
      } else {
        return { ok: false, error: "مرّر code (كود اختبار JS) أو file (مسار ملف اختبار)" };
      }

      const stdout = execFileSync(process.execPath, execArgs, {
        cwd: cwdFull,
        encoding: "utf8",
        timeout: 15000,
        maxBuffer: 512 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      });
      const rec = {
        kind: "script",
        ok: true,
        exitCode: 0,
        cwd: cwdDisplay,
        stdout: capOutputLines(stdout),
        stderr: "",
        testSource,
        testFile: testFileRel,
        testLabel,
        revision: currentRevision(),
      };
      testRuns.push(rec);
      return rec;
    } catch (e) {
      const rec = {
        kind: "script",
        ok: false,
        exitCode: typeof e.status === "number" ? e.status : 1,
        cwd: cwdDisplay,
        stdout: capOutputLines(e.stdout || ""),
        stderr: capOutputLines(e.stderr || e.message || ""),
        error: "الاختبار فشل! اقرأ stderr/stdout كاملين وأصلح الكود ثم أعد تشغيل الاختبار.",
        testSource,
        testFile: testFileRel,
        testLabel,
        revision: currentRevision(),
      };
      testRuns.push(rec);
      return rec;
    } finally {
      if (tempFile) {
        try { fs.unlinkSync(tempFile); } catch (_) {}
      }
    }
  }

  if (toolName === "audit_web_project") {
    const projectDirRel = String(args.projectDir || "").trim();
    const { full: projFull, displayPath } = resolveAgentTargetPath(rootDir, projectDirRel);
    if (!fs.existsSync(projFull)) return { ok: false, error: `المشروع غير موجود: ${displayPath}` };

    const issues = [];
    const checkedFiles = [];
    const htmlPath = path.join(projFull, "index.html");
    const appPath = path.join(projFull, "app.js");
    const html = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf8") : "";
    const appJs = fs.existsSync(appPath) ? fs.readFileSync(appPath, "utf8") : "";

    if (!html) issues.push("index.html غير موجود");
    if (fs.existsSync(appPath)) {
      checkedFiles.push("app.js");
      if (!nodeCheck(appPath)) issues.push("app.js به خطأ Syntax");
    }
    // Check all .js/.mjs files inside project
    for (const e of fs.readdirSync(projFull, { withFileTypes: true })) {
      if (e.isFile() && /\.(js|mjs)$/i.test(e.name) && e.name !== "app.js") {
        checkedFiles.push(e.name);
        if (!nodeCheck(path.join(projFull, e.name))) issues.push(`${e.name} به خطأ Syntax`);
      }
    }
    // Check DOM IDs referenced in app.js exist in index.html
    if (html && appJs) {
      const missingIds = [];
      for (const m of appJs.matchAll(/getElementById\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g)) {
        const id = m[1];
        const rx = new RegExp(`id\\s*=\\s*["']${id}["']`);
        if (!rx.test(html) && !appJs.includes(`id="${id}"`) && !appJs.includes(`id='${id}'`)) {
          if (!missingIds.includes(id)) missingIds.push(id);
        }
      }
      if (missingIds.length) issues.push(`عناصر DOM مفقودة في index.html: ${missingIds.join(", ")}`);
    }
    // Check for ESM export/import mismatch with <script> tags in index.html
    if (html) {
      for (const m of html.matchAll(/<script([^>]*)src\s*=\s*["']([^"']+\.js)["']([^>]*)>/gi)) {
        const attrs = `${m[1] || ""} ${m[3] || ""}`;
        const srcRel = m[2].replace(/^\.\//, "");
        const isModuleTag = /type\s*=\s*["']module["']/i.test(attrs);
        const jsFull = path.join(projFull, srcRel);
        if (fs.existsSync(jsFull)) {
          const jsText = fs.readFileSync(jsFull, "utf8");
          const usesEsm = /^\s*(?:export|import)\b/m.test(jsText);
          if (usesEsm && !isModuleTag) {
            issues.push(`ملف ${srcRel} يستخدم import/export لكن الوسم في index.html لا يحتوي type="module" — سيضرب SyntaxError في المتصفح! اجعل الوسم <script type="module" src="app.js"></script> واستورد الدوال في app.js.`);
          }
        }
      }
    }

    // Check for named ESM import mismatches (e.g. import { catalog } from './data.js' when data.js exports movies)
    if (appJs) {
      for (const im of appJs.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"](\.\/[^'"]+)['"]/g)) {
        const importedNames = im[1].split(",").map(s => s.trim().split(/\s+as\s+/i)[0].trim()).filter(Boolean);
        const targetRel = im[2].replace(/^\.\//, "");
        const targetFull = path.join(projFull, targetRel);
        if (!fs.existsSync(targetFull)) {
          issues.push(`ملف الاستيراد غير موجود: ${targetRel}`);
        } else {
          const targetText = fs.readFileSync(targetFull, "utf8");
          for (const sym of importedNames) {
            const expRx = new RegExp(`export\\s+(?:async\\s+)?(?:function|const|let|var|class)\\s+${sym}\\b|export\\s*\\{[^}]*\\b${sym}\\b`);
            if (!expRx.test(targetText)) {
              issues.push(`app.js يستورد "${sym}" من ${targetRel} لكنه غير مُصدَّر فيها!`);
            }
          }
        }
      }
    }

    // Check exported functions in equations.js vs calls & imports in app.js
    const eqPath = path.join(projFull, "equations.js");
    if (fs.existsSync(eqPath) && appJs) {
      const eqText = fs.readFileSync(eqPath, "utf8");
      const eqUsesEsm = /^\s*export\b/m.test(eqText);
      const exportedFns = [];
      for (const m of eqText.matchAll(/export\s+function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)/g)) {
        const name = m[1];
        const params = m[2].split(",").map((p) => p.trim()).filter(Boolean);
        const requiredCount = params.filter((p) => !p.includes("=") && !p.startsWith("...")).length;
        const maxCount = params.some((p) => p.startsWith("...")) ? 99 : params.length;
        exportedFns.push({ name, requiredCount, maxCount, rawParams: m[2].trim() });
      }
      if (eqUsesEsm && exportedFns.length && !/import\s+[\s\S]*?from\s+['"]\.\/equations\.js['"]/.test(appJs)) {
        issues.push(`equations.js يصدّر دوال بـ export (${exportedFns.map((f) => f.name).join(", ")}) لكن app.js لا يستوردها بـ import { ... } from './equations.js'!`);
      }
      for (const fn of exportedFns) {
        const callRx = new RegExp(`\\b${fn.name}\\s*\\(([^)]*)\\)`, "g");
        const calls = [...appJs.matchAll(callRx)];
        if (calls.length === 0) {
          issues.push(`الدالة ${fn.name} في equations.js غير مستدعاة نهائياً في app.js (لن تظهر نتائجها على الشاشة)!`);
        }
        for (const cm of calls) {
          const argStr = cm[1].trim();
          const argCount = argStr ? argStr.split(",").length : 0;
          if (argCount < fn.requiredCount || argCount > fn.maxCount) {
            issues.push(`عدم تطابق عدد المعاملات عند استدعاء ${fn.name}(${argStr}) في app.js — الدالة في equations.js تأخذ (${fn.rawParams}) فقط!`);
          }
        }
      }
    }

    // Check for mock/placeholder code with exact file:line + matched text.
    // "Todo Pro" is a normal title, not a تعليقات-نائبة marker.
    const placeholderFiles = [];
    for (const e of fs.readdirSync(projFull, { withFileTypes: true })) {
      if (e.isFile() && /\.(?:html|js|mjs|css)$/i.test(e.name)) {
        placeholderFiles.push(e.name);
      }
    }
    const placeholders = [];
    for (const rel of placeholderFiles) {
      const text = fs.readFileSync(path.join(projFull, rel), "utf8");
      placeholders.push(...findPlaceholderHits(rel, text));
    }
    for (const hit of placeholders) {
      issues.push(`نص نائب في ${hit.file}:${hit.line} → "${hit.match}" (${hit.kind})`);
    }

    const res = { ok: issues.length === 0, projectDir: displayPath, checkedFiles, issues, placeholders };
    testRuns.push({
      kind: "audit",
      ok: res.ok,
      exitCode: res.ok ? 0 : 1,
      cwd: displayPath,
      stdout: `audit_web_project: ${res.ok ? "PASS" : issues.join(" | ")}`,
      stderr: "",
      revision: currentRevision(),
    });
    return res;
  }

  return { ok: false, error: `أداة غير معروفة: ${toolName}` };
}

// ---- Parse LLM JSON action cleanly ----
function parseAgentTurn(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch (_2) {}
    }
  }
  return null;
}

function groqApiKeys() {
  const keys = [];
  for (const name of ["GROQ_API_KEY", "GROQ_API_KEY_2", "GROQ_API_KEY_3"]) {
    const raw = String(process.env[name] || "").trim();
    if (!raw || raw === "[SENSITIVE]") continue;
    for (const key of raw.split(",")) {
      const clean = key.trim();
      if (clean && clean !== "[SENSITIVE]" && !keys.includes(clean)) keys.push(clean);
    }
  }
  return keys;
}

async function callGroqFast(systemPrompt, conversationPrompt, timeoutMs = 12000) {
  const keys = groqApiKeys();
  if (!keys.length) throw new Error("GROQ_API_KEY غير مضبوط");
  const baseUrl = String(process.env.GROQ_API_BASE_URL || "https://api.groq.com/openai/v1")
    .trim()
    .replace(/\/+$/, "");
  const model = String(process.env.GROQ_MODEL || "openai/gpt-oss-20b").trim();
  let lastError = "";
  for (const key of keys) {
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: 16384,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: conversationPrompt },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(String(data?.error?.message || data?.error || `Groq HTTP ${res.status}`));
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text) return { text, model: `groq:${model}` };
    } catch (e) {
      lastError = String(e?.message || e);
    }
  }
  throw new Error(lastError || "Groq fast routing failed");
}

function isDeepArchitectureTask(text) {
  return /(إعادة\s*هيكلة|معمارية|architecture|refactor|rebuild|system\s*design|إعادة\s*بناء\s*النظام)/i.test(
    String(text || "")
  );
}

// ---- LLM Caller for Agent Loop (Groq fast edits -> Gemini deep -> Local DeepSeek fallback) ----
export async function callEngineerLLM(systemPrompt, conversationPrompt, llmState = {}) {
  const errors = [];
  const plan = getEngineerModelPlan();
  const timeoutMs = getEngineerTimeoutMs();
  const useLocalOnly = plan.provider === "local";
  const fastDirectEdit = !isDeepArchitectureTask(conversationPrompt);

  // 1) Direct edits prefer Groq for the lowest latency. Architecture/refactor stays on Gemini.
  if (!useLocalOnly && fastDirectEdit && groqApiKeys().length > 0) {
    try {
      const out = await callGroqFast(systemPrompt, conversationPrompt, Math.min(12000, timeoutMs));
      if (out.text) return out;
    } catch (e) {
      errors.push(`groq:${String(e?.message || e).slice(0, 140)}`);
    }
  }

  // 2) Try Gemini Free Tier unless it already failed with quota/network in this loop
  if (!useLocalOnly && !llmState.skipGemini && geminiApiKeys().length > 0) {
    try {
      const preferredModels = llmState.workingGeminiModel
        ? [llmState.workingGeminiModel, ...plan.models.filter((m) => m !== llmState.workingGeminiModel)]
        : plan.models;
      const { data, model } = await callGeminiGenerate(
        `${systemPrompt}\n\n${conversationPrompt}`,
        {
          models: preferredModels,
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.15,
            maxOutputTokens: 16384,
          },
          timeoutMs,
        }
      );
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const text = String(textPart?.text || "").trim();
      if (text) {
        llmState.workingGeminiModel = model;
        return { text, model };
      }
    } catch (e) {
      const msg = String(e?.message || e);
      errors.push(`gemini:${msg.slice(0, 140)}`);
      if (/429|quota|exhausted|API key/i.test(msg)) llmState.skipGemini = true;
    }
  }

  // 3) Fallback to Local DeepSeek (Ollama)
  if (await isLocalDeepSeekReady(1500)) {
    try {
      const { text } = await callLocalDeepSeekChat({
        systemPrompt,
        userPrompt: conversationPrompt,
        jsonMode: true,
        timeoutMs: 75000,
        temperature: 0.15,
      });
      if (text) return { text, model: `local-deepseek (${OLLAMA_MODEL})` };
    } catch (e) {
      errors.push(`ollama:${String(e?.message || e).slice(0, 140)}`);
    }
  }

  throw new Error(`تعذّر الاتصال بمحركات الذكاء الاصطناعي: ${errors.join(" | ") || "لا يوجد محرك متاح"}`);
}

// ---- Detect whether a user message should trigger the Real Software Engineer Loop ----
export function shouldUseAutonomousEngineerLoop(message, screenContext = {}) {
  const msg = String(message || "").trim();
  if (!msg || msg.length < 4) return false;

  // Exclude pure greetings / tiny conversational messages
  if (msg.length < 24 && /^(ازيك|إزيك|اهلا|أهلاً|سلام|شكرا|شكراً|تمام|ماشي|حاضر|هاي|الو|ألو)/i.test(msg)) {
    return false;
  }

  // Exclude pure UI navigation like "افتح يوتيوب" or "افتح جوجل"
  if (/^(افتح|وديني|روح)\s+(يوتيوب|جوجل|واتساب|فيسبوك|جيت\s*هاب|فيرسل|سوبابيز|اللاندينج|الموقع)/i.test(msg)) {
    return false;
  }

  // Trigger on ANY software engineering, coding, design, bug report, real-implementation critique, or project creation/editing intent
  return /(ابني|ابن[ِ]?|صم[ّ]?م|تصميم|واجهة|شاشة|شكل|اعمل|انشئ|أنشئ|برمج|نف[ّ]?ذ|طو[ّ]?ر|حد[ّ]?ث|عد[ّ]?ل|صل[ّ]?ح|اصلح|أصلح|اختبر|جر[ّ]?ب|شغ[ّ]?ل|اكتب|ضيف|أضف|اضف|احذف|امسح|اربط|ربط|ترتبط|ارفع|تترفع|وهمي|وهمية|وهميه|مش حقيقي|مش شغال|مش ظاهر|مفيش|بايظ|عطلان|كود|اكواد|أكواد|دالة|معادلات|معادلة|حاسبة|مشروع|تطبيق|أبليكيشن|ابليكيشن|موقع|منصة|نظام|سيستم|داشبورد|متجر|صفحة|لاندينج|ملف|خطأ|باج|قاعدة بيانات|باك اند|سيرفر|crm|bug|fix|build|create|code|test|equation|formula|app|project|html|css|js|api|design|ui|ux|backend|frontend|database|upload)/i.test(msg);
}

// ---- Acceptance checklist extracted from the user request ----
function readProjectSource(rootDir, slug) {
  const projFull = path.join(rootDir, "projects", slug);
  const htmlPath = path.join(projFull, "index.html");
  const html = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf8") : "";
  let js = "";
  let css = "";
  const files = [];
  if (fs.existsSync(projFull)) {
    for (const e of fs.readdirSync(projFull, { withFileTypes: true })) {
      if (!e.isFile()) continue;
      const full = path.join(projFull, e.name);
      if (/\.(?:js|mjs)$/i.test(e.name)) js += `\n${fs.readFileSync(full, "utf8")}`;
      else if (/\.css$/i.test(e.name)) css += `\n${fs.readFileSync(full, "utf8")}`;
      files.push(e.name);
    }
  }
  return { projFull, html, js, css, files };
}

function detectAcceptanceRequest(message) {
  const msg = String(message || "");
  return {
    add: /(?:إضافة|اضافه|أضف|اضف|\badd\b|\bcreate\b)/i.test(msg),
    edit: /(?:تعديل|عدّل|عدل|\bedit\b|\bupdate\b)/i.test(msg),
    del: /(?:حذف|احذف|\bdelete\b|\bremove\b)/i.test(msg),
    filter: /(?:تصفية|فلتر|فلترة|\bfilter\b)/i.test(msg),
    storage: /(?:حفظ\s+محلي|localStorage|local\s*storage|حفظ)/i.test(msg),
    responsive: /(?:responsive|متجاوب|موبايل|mobile)/i.test(msg),
    tests: /(?:اختبار|اختبارات|\btest\b|\btests\b)/i.test(msg),
    structure: /(?:هيكل|منظم|structure|docs|توثيق)/i.test(msg),
  };
}

export function buildAcceptanceChecklist({ message, rootDir, projectSlugs, verification }) {
  const wanted = detectAcceptanceRequest(message);
  const slugs = [...new Set((projectSlugs || []).filter(Boolean))];
  if (!slugs.length) return { items: [], passed: 0, total: 0, allPassed: true };
  const sources = slugs.map((slug) => ({ slug, ...readProjectSource(rootDir, slug) }));
  const html = sources.map((s) => s.html).join("\n");
  const js = sources.map((s) => s.js).join("\n");
  const css = sources.map((s) => s.css).join("\n");
  const items = [];

  const crudWanted = wanted.add || wanted.edit || wanted.del;
  if (crudWanted) {
    const parts = [];
    if (wanted.add) {
      const ok = /(?:addTask|addTodo|createTask|addItem|handleAdd|onAdd|\badd\s*\(|\.push\s*\()/i.test(js);
      parts.push({ label: "إضافة", ok });
    }
    if (wanted.edit) {
      const ok = /(?:editTask|updateTask|editTodo|updateItem|handleEdit|onEdit|contentEditable|dblclick|doubleclick)/i.test(js);
      parts.push({ label: "تعديل", ok });
    }
    if (wanted.del) {
      const ok = /(?:deleteTask|removeTask|deleteTodo|removeItem|handleDelete|onDelete|\.splice\s*\()/i.test(js);
      parts.push({ label: "حذف", ok });
    }
    items.push({
      id: "crud",
      label: parts.map((p) => p.label).join("/"),
      ok: parts.every((p) => p.ok),
      detail: parts.map((p) => `${p.ok ? "✅" : "❌"} ${p.label}`).join(" | "),
    });
  }

  if (wanted.filter) {
    const jsFilter = /(?:filterTasks|filterTodos|filterItems|applyFilter|statusFilter|data-filter|\bfilter\s*\(|\.filter\s*\()/i.test(js);
    const uiFilter = /(?:data-filter|<select|<option|filter|الكل|نشط|مكتمل|all|active|completed)/i.test(html);
    items.push({
      id: "filter_ui",
      label: "تصفية المهام من الواجهة",
      ok: jsFilter && uiFilter,
      detail: `منطق التصفية ${jsFilter ? "✅" : "❌"} | أدوات الواجهة ${uiFilter ? "✅" : "❌"}`,
    });
  }

  if (wanted.storage) {
    const ok = /localStorage\s*\.\s*(?:getItem|setItem)/i.test(js + "\n" + html);
    items.push({ id: "storage", label: "حفظ محلي (localStorage)", ok, detail: "" });
  }

  if (wanted.responsive) {
    const media = /@media\b/i.test(css + "\n" + html);
    const viewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    items.push({
      id: "responsive",
      label: "واجهة responsive",
      ok: media && viewport,
      detail: `@media ${media ? "✅" : "❌"} | viewport ${viewport ? "✅" : "❌"}`,
    });
  }

  const structureOk = sources.every((s) =>
    ["docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md", "package.json", "tests/smoke.test.mjs"].every((rel) =>
      fs.existsSync(path.join(s.projFull, rel))
    )
  );
  const projectRun = verification?.latestProjectRun;
  const nodeRun = verification?.latestNodeRun;
  const projectFreshOk = Boolean(projectRun && projectRun.ok && Number(projectRun.revision ?? -1) === verification?.revision);
  const nodeFreshOk = Boolean(nodeRun && nodeRun.ok && Number(nodeRun.revision ?? -1) === verification?.revision);
  const testsOk = verification?.needsProjectTest ? projectFreshOk : nodeFreshOk || structureOk;
  if (wanted.tests || wanted.structure || verification?.needsProjectTest) {
    items.push({
      id: "tests",
      label: wanted.structure ? "اختبارات ناجحة + هيكل منظم" : "اختبارات ناجحة",
      ok: testsOk && structureOk,
      detail: `الاختبارات ${testsOk ? "✅" : "❌"} | الهيكل ${structureOk ? "✅" : "❌"}`,
    });
  }

  if (items.length < 5) {
    const hasIndex = sources.some((s) => fs.existsSync(path.join(s.projFull, "index.html")));
    const hasApp = sources.some((s) => fs.existsSync(path.join(s.projFull, "app.js")));
    const hasAudit = Boolean(verification?.latestAuditRun?.ok);
    const generic = [
      { id: "ui", label: "واجهة index.html موجودة", ok: hasIndex, detail: "" },
      { id: "app", label: "app.js موجود ومربوط بالواجهة", ok: hasApp && /<script[^>]+src=["'][^"']*app\.js/i.test(html), detail: "" },
      { id: "audit", label: "فحص audit_web_project ناجح", ok: hasAudit, detail: "" },
      { id: "project_tests", label: "npm test داخل المشروع ناجح", ok: projectFreshOk, detail: "" },
      { id: "fullstack", label: "هيكل Full-Stack (docs + package + tests)", ok: structureOk, detail: "" },
    ];
    for (const g of generic) {
      if (items.length >= 5) break;
      if (!items.some((i) => i.id === g.id)) items.push(g);
    }
  }

  const passed = items.filter((i) => i.ok).length;
  return { items: items.slice(0, 8), passed, total: items.slice(0, 8).length, allPassed: passed === items.slice(0, 8).length };
}

function formatAcceptanceReport(acceptance) {
  if (!acceptance || !acceptance.total) return "";
  const head = `${acceptance.allPassed ? "✅" : "❌"} قائمة القبول (${acceptance.passed}/${acceptance.total}):`;
  const lines = acceptance.items.map(
    (item, i) => `  ${item.ok ? "✅" : "❌"} [${i + 1}/${acceptance.total}] ${item.label}${item.detail ? ` — ${item.detail}` : ""}`
  );
  return [head, ...lines].join("\n");
}

function detectTestEdits(testRuns) {
  const warnings = [];
  let lastFailed = null;
  for (const run of testRuns) {
    if (!run || run.kind === "audit") continue;
    if (!run.ok) {
      lastFailed = run;
      continue;
    }
    if (!lastFailed || typeof run.testSource !== "string" || typeof lastFailed.testSource !== "string") continue;
    const sameTarget =
      (run.testFile && lastFailed.testFile && run.testFile === lastFailed.testFile) ||
      (!run.testFile && !lastFailed.testFile && run.cwd === lastFailed.cwd);
    if (!sameTarget) continue;
    if (run.testSource !== lastFailed.testSource) {
      warnings.push({
        label: run.testLabel || run.cwd || "test",
        diff: buildLineDiff(lastFailed.testSource, run.testSource),
      });
    }
    lastFailed = null;
  }
  return warnings;
}

// ---- Main Autonomous Software Engineer Loop ----
export async function runAutonomousEngineerLoop({
  message,
  screenContext = {},
  history = [],
  rootDir = ROOT_DIR,
  maxIterations = DEFAULT_MAX_ITERATIONS,
  llmCaller,
}) {
  const touchedFiles = [];
  const testRuns = [];
  const stepLog = [];
  const readFiles = new Set();
  const callLLM = typeof llmCaller === "function" ? llmCaller : callEngineerLLM;
  let lastModel = "";

  const revision = { value: 0 };
  const preexistingProjects = new Set(listAllProjects(rootDir).map((p) => p.slug));
  const runKind = (t) =>
    t?.kind === "audit" || String(t?.stdout || "").startsWith("audit_web_project:")
      ? "audit"
      : t?.kind === "project"
      ? "project"
      : "script";
  const latestRunOfKind = (kind) => {
    for (let i = testRuns.length - 1; i >= 0; i--) {
      if (runKind(testRuns[i]) === kind) return testRuns[i];
    }
    return null;
  };
  const isFresh = (run) => Boolean(run) && Number(run.revision ?? -1) === revision.value;
  const getVerificationState = () => {
    // Only real JS code and HTML files inside projects/<slug>/ require
    // verification. Plain edits (e.g., landing copy text) need no tests/audit,
    // so with zero runs and zero requirements allPassed is true (no false ❌).
    const isProjectHtml = (f) => /^projects\/[^/]+\/.*\.html$/i.test(f);
    const hasJsWrites = touchedFiles.some((f) => /\.(js|mjs|cjs)$/i.test(f));
    const hasHtmlWrites = touchedFiles.some((f) => isProjectHtml(f));
    const latestNodeRun = latestRunOfKind("script");
    const latestAuditRun = latestRunOfKind("audit");
    const latestProjectRun = latestRunOfKind("project");
    const nodeOk = isFresh(latestNodeRun) && Boolean(latestNodeRun?.ok);
    const auditOk = isFresh(latestAuditRun) && Boolean(latestAuditRun?.ok);
    const projectOk = isFresh(latestProjectRun) && Boolean(latestProjectRun?.ok);
    const newProjectsWithHtml = [...new Set(touchedFiles.map(projectSlugFromPath).filter(Boolean))].filter(
      (slug) => !preexistingProjects.has(slug) && fs.existsSync(path.join(rootDir, "projects", slug, "index.html"))
    );
    const needsProjectTest = newProjectsWithHtml.length > 0;
    const missing = [];
    if (hasJsWrites && !nodeOk) {
      missing.push("run_test_script (اختبار فعلي ناجح للمعادلات والدوال بـ Node.js)");
    }
    if (hasHtmlWrites && !auditOk) {
      missing.push("audit_web_project (فحص ربط index.html مع app.js و equations.js و type='module' وعدد المعاملات)");
    }
    if (needsProjectTest && !projectOk) {
      missing.push("npm test داخل مجلد المشروع (package.json + tests/smoke.test.mjs)");
    }
    // Only the LATEST run of each kind decides the final status; fixed earlier failures don't count.
    // A run is valid only if no file was written after it (revision freshness).
    const allPassed =
      (!hasJsWrites || nodeOk) &&
      (!hasHtmlWrites || auditOk) &&
      (!needsProjectTest || projectOk) &&
      (!latestNodeRun || (isFresh(latestNodeRun) && latestNodeRun.ok)) &&
      (!latestAuditRun || (isFresh(latestAuditRun) && latestAuditRun.ok)) &&
      (!latestProjectRun || (isFresh(latestProjectRun) && latestProjectRun.ok));
    return { hasJsWrites, hasHtmlWrites, latestNodeRun, latestAuditRun, latestProjectRun, needsProjectTest, newProjectsWithHtml, missing, allPassed, revision: revision.value };
  };

  const ensureProjectScaffold = (slug) => {
    if (preexistingProjects.has(slug)) return [];
    const projRel = `projects/${slug}`;
    const projFull = path.join(rootDir, "projects", slug);
    if (!fs.existsSync(projFull)) return [];
    const filesMap = {};
    for (const rel of [
      "index.html", "style.css", "app.js", "equations.js",
      "docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md",
      "supabase/schema.sql", "api/handler.js", "tests/smoke.test.mjs", "package.json",
    ]) {
      const full = path.join(projFull, rel);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) filesMap[rel] = fs.readFileSync(full, "utf8");
    }
    const added = ensureFullStackFiles(filesMap, { slug, projectName: slug, brief: String(message || "") });
    for (const rel of added) {
      const full = path.join(projFull, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, filesMap[rel], "utf8");
      const display = `${projRel}/${rel}`;
      if (!touchedFiles.includes(display)) touchedFiles.push(display);
    }
    if (added.length) {
      stepLog.push(`🏗️ [استكمال Full-Stack تلقائي] ${projRel}: ${added.join(", ")}`);
    }
    return added;
  };

  const runProjectTests = (slug) => {
    const projRel = `projects/${slug}`;
    const projFull = path.join(rootDir, "projects", slug);
    const testPath = path.join(projFull, "tests", "smoke.test.mjs");
    const testSource = fs.existsSync(testPath) ? fs.readFileSync(testPath, "utf8") : "";
    try {
      const stdout = execSync("npm test --silent", {
        cwd: projFull,
        encoding: "utf8",
        timeout: 120000,
        maxBuffer: 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      });
      const rec = {
        kind: "project",
        ok: true,
        exitCode: 0,
        cwd: projRel,
        stdout: capOutputLines(stdout),
        stderr: "",
        testSource,
        testFile: `${projRel}/tests/smoke.test.mjs`,
        testLabel: `${projRel} npm test`,
        revision: revision.value,
      };
      testRuns.push(rec);
      return rec;
    } catch (e) {
      const rec = {
        kind: "project",
        ok: false,
        exitCode: typeof e.status === "number" ? e.status : 1,
        cwd: projRel,
        stdout: capOutputLines(e.stdout || ""),
        stderr: capOutputLines(e.stderr || e.message || ""),
        error: "npm test داخل المشروع فشل — أصلح ملفات المشروع ثم أعد المحاولة.",
        testSource,
        testFile: `${projRel}/tests/smoke.test.mjs`,
        testLabel: `${projRel} npm test`,
        revision: revision.value,
      };
      testRuns.push(rec);
      return rec;
    }
  };

  const autoCompleteVerification = (iter) => {
    const touchedProjectSlugs = [...new Set(touchedFiles.map(projectSlugFromPath).filter(Boolean))];
    for (const slug of touchedProjectSlugs) {
      const added = ensureProjectScaffold(slug);
      if (added.length) {
        stepLog.push(`🔁 [دورة ${iter}] تجهيز المشروع الجديد قبل التحقق النهائي: ${slug}`);
      }
    }
    let vs = getVerificationState();
    const htmlSlugs = [...new Set(touchedFiles.map(projectSlugFromPath).filter(Boolean))].filter((slug) =>
      fs.existsSync(path.join(rootDir, "projects", slug, "index.html"))
    );
    for (const slug of htmlSlugs) {
      vs = getVerificationState();
      if (!vs.latestAuditRun || !vs.latestAuditRun.ok || Number(vs.latestAuditRun.revision ?? -1) !== revision.value) {
        stepLog.push(`🔁 [دورة ${iter}] تشغيل تلقائي: audit_web_project (projects/${slug})`);
        executeAgentTool("audit_web_project", { projectDir: `projects/${slug}` }, { rootDir, touchedFiles, testRuns, readFiles, revision });
      }
    }
    vs = getVerificationState();
    for (const slug of vs.newProjectsWithHtml) {
      vs = getVerificationState();
      if (!vs.latestProjectRun || !vs.latestProjectRun.ok || Number(vs.latestProjectRun.revision ?? -1) !== revision.value) {
        stepLog.push(`🔁 [دورة ${iter}] تشغيل تلقائي: npm test (projects/${slug})`);
        runProjectTests(slug);
      }
    }
    return getVerificationState();
  };

  const systemPrompt = `أنت "مستر جوكر" — مهندس برمجيات حقيقي مستقل (Autonomous Senior Full-Stack Software Engineer) تعمل داخل مستودع المشاريع الحقيقي: mahmoud-landing.

قواعد صارمة لا تقبل التنازل:
1. ممنوع الكذب أو التأليف أو الردود الوهمية أو ادعاء تنفيذ شيء لم تنفذه فعلياً بأداة.
2. ممنوع تقول "الأبليكيشن على سطح المكتب" إلا لو فعلاً كتبت ملفات وتحققّت منها (المشاريع تُبنى داخل projects/<project-slug>/).
3. عند طلب معادلات أو حاسبة أو مشروع أو كود أو إصلاح:
   - أولاً: افحص المشروع أو حدد مجلد المشروع الجديد داخل projects/<slug>/.
   - ثانياً: اكتب الكود الحقيقي الكامل (index.html, style.css, app.js، وملف equations.js مستقل للمعادلات إن وُجدت معادلات) باستخدام write_file أو edit_file — ممنوع TODO أو Mock أو دوال فارغة.
   - ثالثاً (إلزامي!): استدعِ run_test_script لتشغيل كود اختبار Node.js حقيقي يستورد/يشغّل كل معادلة ودالة كتبتها بأرقام وحالات حدية (0، سالب، قيم طبيعية) ويتأكد إنها بتطلع الناتج الصح بدون أخطاء، واستدعِ audit_web_project لو فيه واجهة ويب.
   - رابعاً: لو الاختبار فشل أو طلع Error في أي معادلة أو ملف، اقرأ الخطأ، عدّل الكود بـ edit_file أو write_file، وأعد تشغيل run_test_script حتى تنجح كل الاختبارات 100%!
   - خامساً: لا تستدعِ finish إلا بعد نجاح الاختبارات الفعلية، واذكر في reply بالعامية المصرية الواضحة إيه اللي اتعمل بالظبط، وإيه الاختبارات اللي نجحت (أو اتصلحت ونجحت).
   - قاعدة إلزامية: قبل استخدام edit_file على أي ملف لازم تستدعي read_file على نفس الملف أولاً في نفس الحلقة (وإلا هترفض الأداة).

الأدوات المتاحة لك (استدعِ أداة واحدة أو أكثر في كل خطوة عبر مصفوفة "tool_calls"، أو استدعِ "done": true عند الانتهاء فقط):
- list_projects: {} — يعرض المشاريع الموجودة فعلياً في projects/.
- list_files: { "dir": "projects/my-app" } — يعرض الملفات الحقيقية داخل مجلد.
- read_file: { "path": "projects/my-app/app.js", "startLine": 1 } — يقرأ ملفاً حقيقياً.
- write_file: { "path": "projects/my-app/equations.js", "content": "..." } — يكتب ملفاً جديداً أو يحدّثه مع فحص Syntax فوري بـ node --check.
- edit_file: { "path": "projects/my-app/app.js", "target": "الكود القديم حرفياً", "replacement": "الكود الجديد" } — تعديل جراحي مع فحص Syntax فوري (يتطلب قراءة نفس الملف بـ read_file أولاً).
- run_test_script: { "projectDir": "projects/my-app", "code": "كود Node.js ESM لاختبار كل المعادلات والدوال بـ assert و console.log" } — يشغّل الاختبار فعلياً بـ Node.js ويرجّع stdout و stderr و exitCode.
- audit_web_project: { "projectDir": "projects/my-app" } — يفحص index.html و app.js و DOM IDs و Syntax و Zero-Mock.

صيغة الرد الإلزامية (JSON فقط بدون أي نص خارج الـ JSON):
إذا كنت لا تزال تعمل وتحتاج تنفيذ أدوات:
{
  "done": false,
  "thought": "تحليل هندسي مختصر للخطوة القادمة",
  "tool_calls": [
    { "tool": "write_file", "args": { "path": "...", "content": "..." } }
  ]
}

عند الانتهاء الفعلي بعد كتابة الكود ونجاح الاختبارات:
{
  "done": true,
  "reply": "رد واضح وصريح بالعامية المصرية للمهندس محمود يلخص ما تم بناؤه واختباره وإصلاحه فعلياً",
  "projectSlug": "slug-of-project-if-any",
  "equationsVerified": ["اسم المعادلة: مثال اختبار = النتيجة الفعلية من run_test_script"],
  "nextSuggestion": "خطوة تطويرية عملية مقترحة"
}`;

  const recentHistory = (Array.isArray(history) ? history : [])
    .slice(-6)
    .map((h) => `${h.role === "assistant" || h.role === "model" ? "مستر جوكر" : "المهندس محمود"}: ${String(h.text || h.content || "").trim()}`)
    .filter((s) => s.length > 15)
    .join("\n");

  const transcript = [
    `سياق بيئة العمل الحالية (VS Code / السيرفر المحلي): ${JSON.stringify({
      page: screenContext?.page || "vscode",
      workspace: screenContext?.workspace || "mahmoud-landing",
      activeFile: screenContext?.activeFile || "",
      diagnostics: screenContext?.diagnostics || [],
      existingProjects: listAllProjects(rootDir).map((p) => p.slug).slice(0, 20),
    })}`,
    recentHistory ? `المحادثة السابقة:\n${recentHistory}` : "",
    `طلب المهندس محمود الآن:\n${message}`,
  ].filter(Boolean);

  let finalTurn = null;
  let finalAcceptance = null;
  let acceptanceFailedAtEnd = false;
  const llmState = {};

  for (let iter = 1; iter <= maxIterations; iter++) {
    const promptForIter =
      transcript.join("\n\n") +
      `\n\n[الدورة ${iter} من ${maxIterations} — أرجع JSON صالح فقط حسب الصيغة المحددة]`;

    const { text, model } = await callLLM(systemPrompt, promptForIter, llmState);
    lastModel = model;
    const turn = parseAgentTurn(text);

    if (!turn) {
      stepLog.push(`⚠️ دورة ${iter}: رد غير منظم من الموديل، جاري إعادة المحاولة...`);
      transcript.push(`ملاحظة النظام: ردك لم يكن JSON صالحاً. أرجع JSON فقط مطابق للصيغة.`);
      continue;
    }

    if (turn.thought) {
      stepLog.push(`🧠 [دورة ${iter}] ${String(turn.thought).slice(0, 180)}`);
    }

    // If model tries to finish, verify the LATEST run of each test kind passed!
    if (turn.done) {
      // Item 5: complete missing Full-Stack files and run project tests/audit
      // automatically before final verification instead of waiting for the model.
      const runsBeforeAuto = testRuns.length;
      let vs = autoCompleteVerification(iter);
      const autoRuns = testRuns.slice(runsBeforeAuto);
      const autoAuditFailed = autoRuns.filter((r) => runKind(r) === "audit" && !r.ok);
      const autoProjectFailed = autoRuns.filter((r) => runKind(r) === "project" && !r.ok);
      if (!vs.allPassed && iter < maxIterations) {
        const missing =
          vs.missing.join(" و ") || "إعادة تشغيل الاختبارات بعد إصلاح الكود حتى تنجح آخر نتيجة";
        stepLog.push(`🔍 [دورة ${iter}] منع الإنهاء قبل اكتمال الاختبارات — مطلوب: ${missing}`);
        const autoDetails = [...autoAuditFailed, ...autoProjectFailed]
          .map((r) => `[${r.kind}] ${r.cwd}\n${[r.stderr, r.stdout].map((x) => String(x || "").trim()).filter(Boolean).join("\n")}`)
          .join("\n\n");
        transcript.push(
          `تنبيه هندسي إلزامي: كتبت/عدّلت ملفات (${touchedFiles.join(", ")}) لكن لم يكتمل بعد: ${missing}. شغّله الآن وأصلح أي خطأ يظهر قبل أن تقول done: true.` +
            (autoDetails ? `\n\nنتائج التحقق التلقائي التي فشلت:\n${autoDetails.slice(0, 12000)}` : "")
        );
        continue;
      }
      // Item 6: acceptance checklist before accepting done.
      const projectSlugsWithHtml = [...new Set(touchedFiles.map(projectSlugFromPath).filter(Boolean))].filter((slug) =>
        fs.existsSync(path.join(rootDir, "projects", slug, "index.html"))
      );
      const acceptance = buildAcceptanceChecklist({
        message,
        rootDir,
        projectSlugs: projectSlugsWithHtml,
        verification: vs,
      });
      finalAcceptance = acceptance;
      if (!acceptance.allPassed && iter < maxIterations) {
        const failedItems = acceptance.items.filter((i) => !i.ok).map((i) => `${i.label}${i.detail ? ` (${i.detail})` : ""}`);
        stepLog.push(`🔍 [دورة ${iter}] منع الإنهاء قبل اكتمال شروط القبول — ناقص: ${failedItems.join(" و ")}`);
        transcript.push(
          `تنبيه هندسي إلزامي: الاختبارات نجحت لكن قائمة القبول لسه ناقصة: ${failedItems.join(" و ")}. كمّل الناقص فعلياً في الملفات ثم أعد done: true.`
        );
        continue;
      }
      if (!vs.allPassed) {
        // Loop limit reached while the latest test run is still failing:
        // never accept done=true and never print a normal success summary.
        stepLog.push(
          `❌ [دورة ${iter}] وصلنا للحد الأقصى للدورات (${maxIterations}) والاختبارات لسه فاشلة — ممنوع الإنهاء العادي.`
        );
        finalTurn = null;
        break;
      }
      if (!acceptance.allPassed) {
        acceptanceFailedAtEnd = true;
        stepLog.push(
          `❌ [دورة ${iter}] وصلنا للحد الأقصى للدورات (${maxIterations}) وشروط القبول لسه ناقصة — ممنوع الإنهاء العادي.`
        );
        finalTurn = null;
        break;
      }
      finalTurn = turn;
      break;
    }

    const calls = Array.isArray(turn.tool_calls) ? turn.tool_calls.slice(0, 5) : [];
    if (!calls.length) {
      if (turn.reply) {
        finalTurn = turn;
        break;
      }
      transcript.push(`ملاحظة النظام: لم تحدد أي tool_calls ولم تضع done: true. نفّذ الخطوة التالية بالأدوات أو اختم بـ done: true.`);
      continue;
    }

    const toolResults = [];
    for (const c of calls) {
      const tName = String(c?.tool || "").trim();
      const tArgs = c?.args && typeof c.args === "object" ? c.args : {};
      let result;
      try {
        result = executeAgentTool(tName, tArgs, { rootDir, touchedFiles, testRuns, readFiles, revision });
      } catch (e) {
        result = { ok: false, error: String(e?.message || e) };
      }
      const statusIcon = result.ok ? "✅" : "❌";
      const targetHint = tArgs.path || tArgs.projectDir || tArgs.dir || "";
      if (!result.ok && tName === "run_test_script") {
        stepLog.push(`${statusIcon} ${tName}${targetHint ? ` (${targetHint})` : ""} → فشل (exitCode=${result.exitCode ?? 1})`);
        stepLog.push(`----- stdout كامل (${tName}) -----\n${String(result.stdout ?? "").trim() || "(فاضي)"}`);
        stepLog.push(`----- stderr كامل (${tName}) -----\n${String(result.stderr ?? "").trim() || "(فاضي)"}`);
      } else if (!result.ok && tName === "audit_web_project") {
        stepLog.push(`${statusIcon} ${tName}${targetHint ? ` (${targetHint})` : ""} → فشل`);
        const auditIssues = Array.isArray(result.issues) && result.issues.length
          ? result.issues.join("\n")
          : String(result.error || "").trim() || "(فاضي)";
        stepLog.push(`----- نتيجة audit_web_project كاملة -----\n${auditIssues}`);
      } else {
        stepLog.push(`${statusIcon} ${tName}${targetHint ? ` (${targetHint})` : ""}${result.ok ? "" : ` → ${String(result.error || result.stderr || "").slice(0, 120)}`}`);
      }
      toolResults.push({ tool: tName, args: { path: tArgs.path, projectDir: tArgs.projectDir, dir: tArgs.dir }, result });
    }

    transcript.push(
      `نتائج الأدوات في الدورة ${iter}:\n${JSON.stringify(toolResults, null, 2).slice(0, 16000)}`
    );
  }

  // Detect built/edited project slug for live preview URL
  let projectSlug = String(finalTurn?.projectSlug || "").trim();
  if (!projectSlug) {
    const projFile = touchedFiles.find((f) => f.startsWith("projects/"));
    if (projFile) projectSlug = projFile.split("/")[1] || "";
  }
  const hasPreview =
    projectSlug && fs.existsSync(path.join(rootDir, "projects", projectSlug, "index.html"));
  const previewUrl = hasPreview ? `http://localhost:3000/projects/${projectSlug}/index.html` : "";

  // Final verification status: ONLY the latest run of each kind counts.
  // Earlier failures that were later fixed must never appear in the final summary.
  const verification = getVerificationState();
  const testsFailedAtEnd = !verification.allPassed;
  const finalRuns = [verification.latestNodeRun, verification.latestAuditRun, verification.latestProjectRun].filter(Boolean);
  const finalPassed = finalRuns.filter((t) => t.ok).length;
  const finalFailed = finalRuns.filter((t) => !t.ok).length;
  const tamperWarnings = detectTestEdits(testRuns);
  const acceptanceBlocked = Boolean(acceptanceFailedAtEnd || (testsFailedAtEnd === false && finalAcceptance && !finalAcceptance.allPassed));
  const ACCEPTANCE_BANNER = "❌ لم يكتمل: شروط القبول ناقصة";
  const FAILED_BANNER = "❌ لم يكتمل: الاختبارات فاشلة";
  let reply;
  if (testsFailedAtEnd) {
    const failedRuns = [...finalRuns].reverse().filter((t) => !t.ok);
    const latestFailed =
      failedRuns.find((t) => [t.stderr, t.stdout].some((x) => String(x || "").trim())) || failedRuns[0];
    const failureOutput = latestFailed
      ? [latestFailed.stderr, latestFailed.stdout].map((x) => String(x || "").trim()).filter(Boolean).join("\n")
      : "";
    reply = sanitizeArabicOutput(
      [
        FAILED_BANNER,
        `المهمة ما اكتملتش: الاختبارات لسه فاشلة بعد ${maxIterations} دورة (الحد الأقصى)${touchedFiles.length ? ` — الملفات المتأثرة: ${touchedFiles.join(", ")}` : ""}.`,
        failureOutput ? `آخر نتيجة اختبار فاشلة:\n${failureOutput}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  } else if (acceptanceBlocked) {
    const failedItems = (finalAcceptance?.items || []).filter((i) => !i.ok).map((i) => i.label);
    reply = sanitizeArabicOutput(
      [
        ACCEPTANCE_BANNER,
        `المهمة ما اكتملتش: شروط القبول لسه ناقصة بعد ${maxIterations} دورة (الحد الأقصى)${touchedFiles.length ? ` — الملفات المتأثرة: ${touchedFiles.join(", ")}` : ""}.`,
        failedItems.length ? `البنود الناقصة: ${failedItems.join("، ")}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  } else {
    const fallbackReply = touchedFiles.length
      ? `نفّذت الشغل على ${touchedFiles.length} ملف وآخر نتيجة للاختبارات ناجحة (${finalPassed} ناجح، ${finalFailed} فاشل).`
      : "راجعت الطلب ومفيش ملفات احتاجت تعديل — قولي لو عايز نبدأ نبني مشروع أو نعدل ملف محدد.";
    reply = sanitizeArabicOutput(String(finalTurn?.reply || fallbackReply).trim());
  }
  if (tamperWarnings.length) {
    reply += sanitizeArabicOutput(
      `\n⚠️ الاختبار اتعدّل بعد الفشل — ${tamperWarnings.map((w) => w.label).join(", ")} (الـ diff في التفاصيل).`
    );
  }

  const tamperBlock = tamperWarnings.length
    ? [
        "⚠️ الاختبار اتعدّل بعد الفشل",
        ...tamperWarnings.map((w) => `--- diff الاختبار (${w.label}) ---\n${w.diff}`),
      ].join("\n")
    : "";
  const acceptanceReport = formatAcceptanceReport(finalAcceptance);
  const failedAtEnd = testsFailedAtEnd || acceptanceBlocked;

  const detailsLines = [
    testsFailedAtEnd ? FAILED_BANNER : acceptanceBlocked ? ACCEPTANCE_BANNER : "",
    `🤖 المحرك الهندسي: ${lastModel || "autonomous-engineer-loop"}`,
    touchedFiles.length ? `📁 الملفات التي تم إنشاؤها/تعديلها فعلياً:\n${touchedFiles.map((f) => `  • ${f}`).join("\n")}` : "",
    finalRuns.length ? `🧪 نتيجة الاختبارات النهائية (آخر تشغيل لكل نوع): ${finalPassed} ناجح | ${finalFailed} فاشل` : "",
    acceptanceReport,
    tamperBlock,
    previewUrl && !failedAtEnd ? `🌐 المعاينة الحية: ${previewUrl}` : "",
    stepLog.length ? `📋 سجل التنفيذ الحقيقي خطوة بخطوة:\n${stepLog.join("\n")}` : "",
    finalTurn?.nextSuggestion && !failedAtEnd ? `💡 الخطوة الجاية المقترحة: ${sanitizeArabicOutput(finalTurn.nextSuggestion)}` : "",
  ].filter(Boolean);

  return {
    mode: "autonomous_engineer_loop",
    reply,
    details: detailsLines.join("\n\n"),
    equations: !failedAtEnd && Array.isArray(finalTurn?.equationsVerified)
      ? finalTurn.equationsVerified.map((x) => sanitizeArabicOutput(String(x))).slice(0, 8)
      : [],
    touchedFiles,
    testRuns,
    acceptance: finalAcceptance,
    projectSlug,
    action: previewUrl && !failedAtEnd ? { type: "open_preview", target: previewUrl } : { type: "none", target: "" },
  };
}
