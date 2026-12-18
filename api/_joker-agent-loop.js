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
import { execFileSync } from "node:child_process";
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

export const DEFAULT_MAX_ITERATIONS = 25;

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
function executeAgentTool(toolName, args = {}, ctx) {
  const { rootDir, touchedFiles, testRuns, readFiles } = ctx;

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
    const cleanContent = sanitizeArabicOutput(content);
    fs.writeFileSync(full, cleanContent, "utf8");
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
      return {
        ok: false,
        error: `النص المطلوب استبداله (target) غير موجود حرفياً في ${displayPath}. اقرأ الملف أولاً بـ read_file أو استخدم write_file.`,
      };
    }
    const backup = makeBackup(rootDir, full);
    const next = sanitizeArabicOutput(current.replace(target, replacement));
    fs.writeFileSync(full, next, "utf8");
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
    try {
      if (scriptFile) {
        const { full: fFull } = resolveAgentTargetPath(rootDir, scriptFile);
        if (!fs.existsSync(fFull)) return { ok: false, error: `ملف الاختبار غير موجود: ${scriptFile}` };
        execArgs = [fFull];
      } else if (scriptCode) {
        // Basic safety guard against destructive commands inside test scripts
        if (/\b(rm\s+-rf|rmdir|unlinkSync\s*\(\s*['"]\/|format\s+c:|shutdown|child_process)\b/i.test(scriptCode)) {
          return { ok: false, error: "ممنوع استخدام أوامر نظام أو child_process داخل سكريبت الاختبار." };
        }
        tempFile = path.join(cwdFull, `.__joker_verify_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mjs`);
        fs.writeFileSync(tempFile, scriptCode, "utf8");
        execArgs = [tempFile];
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
        stdout: String(stdout || "").trim(),
        stderr: "",
      };
      testRuns.push(rec);
      return rec;
    } catch (e) {
      const rec = {
        kind: "script",
        ok: false,
        exitCode: typeof e.status === "number" ? e.status : 1,
        cwd: cwdDisplay,
        stdout: String(e.stdout || "").trim(),
        stderr: String(e.stderr || e.message || "").trim(),
        error: "الاختبار فشل! اقرأ stderr/stdout كاملين وأصلح الكود ثم أعد تشغيل الاختبار.",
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

    // Check for mock/placeholder code
    const combined = html + "\n" + appJs;
    if (/\b(TODO|FIXME|mockResult|lorem ipsum)\b/i.test(combined)) {
      issues.push("تم رصد نصوص نائبة أو منطق وهمي (TODO/Mock/Lorem) — يجب استبدالها بكود حقيقي.");
    }

    const res = { ok: issues.length === 0, projectDir: displayPath, checkedFiles, issues };
    testRuns.push({ kind: "audit", ok: res.ok, exitCode: res.ok ? 0 : 1, cwd: displayPath, stdout: `audit_web_project: ${res.ok ? "PASS" : issues.join(" | ")}`, stderr: "" });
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

// ---- LLM Caller for Agent Loop (Gemini Free Tier -> Local DeepSeek fallback, with working-provider cache) ----
async function callEngineerLLM(systemPrompt, conversationPrompt, llmState = {}) {
  const errors = [];
  // 1) Try Gemini Free Tier unless it already failed with quota/network in this loop
  if (!llmState.skipGemini && geminiApiKeys().length > 0) {
    try {
      const preferredModels = llmState.workingGeminiModel
        ? [llmState.workingGeminiModel, ...["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"].filter((m) => m !== llmState.workingGeminiModel)]
        : ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
      const { data, model } = await callGeminiGenerate(
        `${systemPrompt}\n\n${conversationPrompt}`,
        {
          models: preferredModels,
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.15,
            maxOutputTokens: 16384,
          },
          timeoutMs: 25000,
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

  // 2) Fallback to Local DeepSeek (Ollama)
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

// ---- Main Autonomous Software Engineer Loop ----
export async function runAutonomousEngineerLoop({
  message,
  screenContext = {},
  history = [],
  rootDir = ROOT_DIR,
  maxIterations = DEFAULT_MAX_ITERATIONS,
}) {
  const touchedFiles = [];
  const testRuns = [];
  const stepLog = [];
  const readFiles = new Set();
  let lastModel = "";

  const runKind = (t) =>
    t?.kind === "audit" || String(t?.stdout || "").startsWith("audit_web_project:")
      ? "audit"
      : "script";
  const latestRunOfKind = (kind) => {
    for (let i = testRuns.length - 1; i >= 0; i--) {
      if (runKind(testRuns[i]) === kind) return testRuns[i];
    }
    return null;
  };
  const getVerificationState = () => {
    const hasJsWrites = touchedFiles.some((f) => /\.(js|mjs|html)$/i.test(f));
    const hasHtmlWrites = touchedFiles.some((f) => /\.html$/i.test(f));
    const latestNodeRun = latestRunOfKind("script");
    const latestAuditRun = latestRunOfKind("audit");
    const nodeOk = Boolean(latestNodeRun?.ok);
    const auditOk = Boolean(latestAuditRun?.ok);
    const missing = [];
    if (hasJsWrites && !nodeOk) {
      missing.push("run_test_script (اختبار فعلي ناجح للمعادلات والدوال بـ Node.js)");
    }
    if (hasHtmlWrites && !auditOk) {
      missing.push("audit_web_project (فحص ربط index.html مع app.js و equations.js و type='module' وعدد المعاملات)");
    }
    // Only the LATEST run of each kind decides the final status; fixed earlier failures don't count.
    const allPassed =
      (!hasJsWrites || nodeOk) &&
      (!hasHtmlWrites || auditOk) &&
      (!latestNodeRun || latestNodeRun.ok) &&
      (!latestAuditRun || latestAuditRun.ok);
    return { hasJsWrites, hasHtmlWrites, latestNodeRun, latestAuditRun, missing, allPassed };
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
  const llmState = {};

  for (let iter = 1; iter <= maxIterations; iter++) {
    const promptForIter =
      transcript.join("\n\n") +
      `\n\n[الدورة ${iter} من ${maxIterations} — أرجع JSON صالح فقط حسب الصيغة المحددة]`;

    const { text, model } = await callEngineerLLM(systemPrompt, promptForIter, llmState);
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
      const vs = getVerificationState();
      if (!vs.allPassed && iter < maxIterations) {
        const missing =
          vs.missing.join(" و ") || "إعادة تشغيل الاختبارات بعد إصلاح الكود حتى تنجح آخر نتيجة";
        stepLog.push(`🔍 [دورة ${iter}] منع الإنهاء قبل اكتمال الاختبارات — مطلوب: ${missing}`);
        transcript.push(
          `تنبيه هندسي إلزامي: كتبت/عدّلت ملفات (${touchedFiles.join(", ")}) لكن لم يكتمل بعد: ${missing}. شغّله الآن وأصلح أي خطأ يظهر قبل أن تقول done: true.`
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
        result = executeAgentTool(tName, tArgs, { rootDir, touchedFiles, testRuns, readFiles });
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
  const finalRuns = [verification.latestNodeRun, verification.latestAuditRun].filter(Boolean);
  const finalPassed = finalRuns.filter((t) => t.ok).length;
  const finalFailed = finalRuns.filter((t) => !t.ok).length;

  const FAILED_BANNER = "❌ لم يكتمل: الاختبارات فاشلة";
  let reply;
  if (testsFailedAtEnd) {
    const latestFailed = [...finalRuns].reverse().find((t) => !t.ok);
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
  } else {
    const fallbackReply = touchedFiles.length
      ? `نفّذت الشغل على ${touchedFiles.length} ملف وآخر نتيجة للاختبارات ناجحة (${finalPassed} ناجح، ${finalFailed} فاشل).`
      : "راجعت الطلب ومفيش ملفات احتاجت تعديل — قولي لو عايز نبدأ نبني مشروع أو نعدل ملف محدد.";
    reply = sanitizeArabicOutput(String(finalTurn?.reply || fallbackReply).trim());
  }

  const detailsLines = [
    testsFailedAtEnd ? FAILED_BANNER : "",
    `🤖 المحرك الهندسي: ${lastModel || "autonomous-engineer-loop"}`,
    touchedFiles.length ? `📁 الملفات التي تم إنشاؤها/تعديلها فعلياً:\n${touchedFiles.map((f) => `  • ${f}`).join("\n")}` : "",
    finalRuns.length ? `🧪 نتيجة الاختبارات النهائية (آخر تشغيل لكل نوع): ${finalPassed} ناجح | ${finalFailed} فاشل` : "",
    previewUrl && !testsFailedAtEnd ? `🌐 المعاينة الحية: ${previewUrl}` : "",
    stepLog.length ? `📋 سجل التنفيذ الحقيقي خطوة بخطوة:\n${stepLog.join("\n")}` : "",
    finalTurn?.nextSuggestion && !testsFailedAtEnd ? `💡 الخطوة الجاية المقترحة: ${sanitizeArabicOutput(finalTurn.nextSuggestion)}` : "",
  ].filter(Boolean);

  return {
    mode: "autonomous_engineer_loop",
    reply,
    details: detailsLines.join("\n\n"),
    equations: !testsFailedAtEnd && Array.isArray(finalTurn?.equationsVerified)
      ? finalTurn.equationsVerified.map((x) => sanitizeArabicOutput(String(x))).slice(0, 8)
      : [],
    touchedFiles,
    testRuns,
    projectSlug,
    action: previewUrl && !testsFailedAtEnd ? { type: "open_preview", target: previewUrl } : { type: "none", target: "" },
  };
}
