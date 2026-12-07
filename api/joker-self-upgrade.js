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
import { execSync, spawn } from "node:child_process";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret } from "./_guard.js";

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

function safeResolveInWorkspace(workspaceKey, relPath) {
  const root = WORKSPACES[workspaceKey];
  if (!root) throw new Error(`مساحة عمل غير مصرح بها: ${workspaceKey}`);
  const cleanRel = String(relPath || "").replace(/^[/\\]+/, "").replace(/\.\./g, "");
  if (!cleanRel) throw new Error("مسار الملف فارغ.");
  if (/joker-voice\.js$/i.test(cleanRel) || /api[\\/]joker-voice\.js/i.test(cleanRel)) {
    throw new Error("⛔ ملف api/joker-voice.js محمي ولا يُسمح بتعديله.");
  }
  const full = path.resolve(root, cleanRel);
  if (!full.toLowerCase().startsWith(root.toLowerCase())) {
    throw new Error("⛔ محاولة كتابة خارج مسار المشروع المسموح.");
  }
  return { full, rel: cleanRel, root };
}

function detectTargetWorkspace(taskText, explicitWorkspace) {
  if (explicitWorkspace && WORKSPACES[explicitWorkspace]) return explicitWorkspace;
  const s = String(taskText || "");
  if (/(موبايل|فلاتر|flutter|apk|أندرويد|اندرويد|lib\/|dart|mr-joker-mobile|تبويب|شاشة التطبيق)/i.test(s)) {
    return "mr-joker-mobile";
  }
  return "mahmoud-landing";
}

function listWorkspaceContextFiles(workspaceKey) {
  const root = WORKSPACES[workspaceKey];
  if (!root || !fs.existsSync(root)) return [];
  if (workspaceKey === "mr-joker-mobile") {
    return [
      "pubspec.yaml",
      "lib/main.dart",
      "lib/services/supabase_crm_service.dart",
      "lib/screens/remote_controller_tab.dart",
      "lib/screens/crm_formulas_tab.dart",
      "lib/screens/sites_controller_tab.dart",
    ].filter((f) => fs.existsSync(path.join(root, f)));
  }
  return [
    "config.js",
    "index.html",
    "landing.html",
    "crm.html",
    "command-center.html",
    "api/joker-remote.js",
    "api/joker-flutter.js",
    "api/joker-engineer.js",
  ].filter((f) => fs.existsSync(path.join(root, f)));
}

async function generateAutonomousEditsWithGemini(workspaceKey, taskText, targetFilesHint = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const root = WORKSPACES[workspaceKey];
  const candidateFiles = targetFilesHint.length ? targetFilesHint : listWorkspaceContextFiles(workspaceKey);
  const contextSnippets = [];

  for (const rel of candidateFiles.slice(0, 5)) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, "utf8");
    // للملفات الكبيرة نأخذ مقتطفاً ذكياً لعدم تجاوز السياق
    const sliced = content.length > 12000 ? content.slice(0, 12000) + "\n/* ...truncated... */" : content;
    contextSnippets.push(`--- FILE: ${rel} ---\n${sliced}`);
  }

  const systemPrompt = `أنت "مستر جوكر" — كبير مهندسي البرمجيات المستقل بداخل جهاز المهندس محمود قطب.
مساحة العمل الحالية: ${workspaceKey} (${root}).
ممنوع منعاً باتاً تعديل api/joker-voice.js أو استخدام window.prompt() أو confirm() في ملفات الويب.
ممنوع الوعود المستقبلية — نفّذ التعديل البرمجي الكامل مباشرة!
أرجع ردك بالتنسيق الصارم التالي فقط:
<<<SUMMARY_AR>>>
ملخص مصري واضح في سطرين لما تم تعديله فعلياً.
<<<END_SUMMARY_AR>>>
<<<RUN_FLUTTER_BUILD>>>
yes أو no
<<<END_RUN_FLUTTER_BUILD>>>
وبعدها لكل ملف تريد كتابته أو تعديله بالكامل (أو استبدال جزء محدد منه):
<<<EDIT_REPLACE:relative/path>>>
<<<FIND>>>
النص القديم المطابق حرفياً
<<<END_FIND>>>
<<<REPLACE>>>
النص الجديد البديل
<<<END_REPLACE>>>
<<<END_EDIT_REPLACE>>>
أو لكتابة ملف كامل (مفضل لملفات Flutter Dart الصغيرة أو الملفات الجديدة):
<<<WRITE_FILE:relative/path>>>
...محتوى الملف الكامل...
<<<END_WRITE_FILE>>>`;

  const userPrompt = `طلب المهندس محمود التنفيذي:\n${taskText}\n\nملفات المشروع المتاحة:\n${candidateFiles.join(", ")}\n\nمحتوى الملفات الحالية:\n${contextSnippets.join("\n\n")}`;

  const models = ["gemini-2.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 7000 },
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

  return {
    summaryAr: sumM ? sumM[1].trim() : "تم تنفيذ التعديل البرمجي بنجاح.",
    wantsFlutterBuild: flM ? /yes|true|نعم/i.test(flM[1]) : false,
    writeFiles,
    replaceEdits,
  };
}

function runCommandSyncLogged(cmd, cwd, env, logs, timeoutMs = 180000) {
  logs.push(`$ ${cmd}`);
  try {
    const out = execSync(cmd, { cwd, env, stdio: "pipe", timeout: timeoutMs }).toString("utf8").trim();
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
        autonomousReady: Boolean(process.env.GEMINI_API_KEY),
        workspaces: WORKSPACES,
        protectedFiles: ["api/joker-voice.js"],
        recentTasks: Array.isArray(history) ? history.slice(0, 10) : [],
      });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "execute_full_engineering_task").trim();

    if (action === "restart_local_server") {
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
    const workspaceRoot = WORKSPACES[workspaceKey];
    const explicitWrites = Array.isArray(body.writeFiles) ? body.writeFiles : [];
    const explicitEdits = Array.isArray(body.replaceEdits) ? body.replaceEdits : [];
    const logs = [`> [execute_full_engineering_task] Workspace: ${workspaceKey} (${workspaceRoot})`, `> Task: ${taskText || "Direct file task"}`];
    const checksRun = [];
    const modifiedFiles = [];
    const backups = [];
    let summaryAr = "";
    let wantsFlutterBuild = body.rebuildApk === true || /(apk|بناء التطبيق|طلّع apk|طلع apk|فلاتر|flutter)/i.test(taskText);

    // 1) التخطيط وتوليد التعديلات ذاتياً عبر Gemini إذا لم تُمرر تعديلات جاهزة
    let writeQueue = [...explicitWrites];
    let editQueue = [...explicitEdits];

    if (!writeQueue.length && !editQueue.length && taskText) {
      logs.push("> [AI Architect] تحليل الملفات الحالية وتجهيز التعديل البرمجي...");
      const aiRes = await generateAutonomousEditsWithGemini(workspaceKey, taskText, Array.isArray(body.targetFiles) ? body.targetFiles : []);
      if (aiRes) {
        const plan = parseAutonomousPlan(aiRes.raw);
        summaryAr = plan.summaryAr;
        if (plan.wantsFlutterBuild) wantsFlutterBuild = true;
        writeQueue = plan.writeFiles;
        editQueue = plan.replaceEdits;
        logs.push(`> [AI Model: ${aiRes.model}] خطة التنفيذ: ${writeQueue.length} كتابة ملف • ${editQueue.length} تعديل موضعي`);
      } else {
        logs.push("> [WARN] تعذر توليد تعديلات AI تلقائية — الانتقال للفحص أو البناء المباشر.");
      }
    }

    // 2) تطبيق الكتابة والتعديلات على الهارد ديسك مع نسخ احتياطي آمن
    ensureDir(BACKUP_ROOT);
    const stamp = Date.now();

    for (const w of writeQueue) {
      const { full, rel } = safeResolveInWorkspace(workspaceKey, w.path);
      if (fs.existsSync(full)) {
        const bakPath = path.join(BACKUP_ROOT, `${stamp}_${path.basename(full)}.bak`);
        fs.copyFileSync(full, bakPath);
        backups.push({ original: full, backup: bakPath });
      }
      ensureDir(path.dirname(full));
      fs.writeFileSync(full, String(w.content || ""), "utf8");
      if (fs.existsSync(full)) {
        const st = fs.statSync(full);
        modifiedFiles.push({ rel, fullPath: full, bytes: st.size, sizeLabel: formatBytes(st.size), op: "write" });
        logs.push(`✅ [WRITTEN] ${full} (${formatBytes(st.size)})`);
      }
    }

    for (const ed of editQueue) {
      const { full, rel } = safeResolveInWorkspace(workspaceKey, ed.path);
      if (!fs.existsSync(full)) {
        logs.push(`⚠️ [SKIP] الملف غير موجود للتعديل: ${full}`);
        continue;
      }
      const raw = fs.readFileSync(full, "utf8");
      if (!raw.includes(ed.find)) {
        logs.push(`⚠️ [NO MATCH] النص المستهدف غير مطابق حرفياً في ${rel}`);
        continue;
      }
      const bakPath = path.join(BACKUP_ROOT, `${stamp}_${path.basename(full)}.bak`);
      fs.copyFileSync(full, bakPath);
      backups.push({ original: full, backup: bakPath });
      const updated = raw.replace(ed.find, ed.replace);
      fs.writeFileSync(full, updated, "utf8");
      const st = fs.statSync(full);
      modifiedFiles.push({ rel, fullPath: full, bytes: st.size, sizeLabel: formatBytes(st.size), op: "replace" });
      logs.push(`✅ [EDITED] ${full} (${formatBytes(st.size)})`);
    }

    // 3) فحص الصياغة الفعلي (node --check) لأي ملف JS/MJS/CJS معدل مع Rollback تلقائي عند الخطأ
    const buildEnv = getBuildEnv();
    let syntaxFailed = false;
    for (const mf of modifiedFiles) {
      if (/\.(js|mjs|cjs)$/i.test(mf.fullPath)) {
        checksRun.push(`node --check ${mf.rel}`);
        const chk = runCommandSyncLogged(`node --check "${mf.fullPath}"`, workspaceRoot, buildEnv, logs, 12000);
        if (!chk.ok) {
          syntaxFailed = true;
          const bak = backups.find((b) => b.original === mf.fullPath);
          if (bak && fs.existsSync(bak.backup)) {
            fs.copyFileSync(bak.backup, mf.fullPath);
            logs.push(`↩️ [ROLLBACK] تم استعادة النسخة السليمة تلقائياً لـ ${mf.rel}`);
          }
        }
      }
    }

    // 4) بناء APK حقيقي إذا كان المستهدف تطبيق الموبايل أو طُلب بناء APK
    let apkPath = "";
    if (!syntaxFailed && (wantsFlutterBuild || workspaceKey === "mr-joker-mobile")) {
      const flutterBin = resolveFlutterBin();
      const mobileDir = WORKSPACES["mr-joker-mobile"];
      checksRun.push("flutter pub get", "flutter build apk --release");
      const pubRes = runCommandSyncLogged(`"${flutterBin}" pub get`, mobileDir, buildEnv, logs, 60000);
      if (pubRes.ok) {
        const apkRes = runCommandSyncLogged(`"${flutterBin}" build apk --release`, mobileDir, buildEnv, logs, 240000);
        const builtApk = path.join(mobileDir, "build", "app", "outputs", "flutter-apk", "app-release.apk");
        if (apkRes.ok && fs.existsSync(builtApk)) {
          fs.copyFileSync(builtApk, DESKTOP_APK_PATH);
          apkPath = DESKTOP_APK_PATH;
          const st = fs.statSync(DESKTOP_APK_PATH);
          logs.push(`🎉 [APK BUILT & COPIED] ${DESKTOP_APK_PATH} (${formatBytes(st.size)})`);
        }
      }
    }

    const result = {
      ok: !syntaxFailed,
      toolName: "execute_full_engineering_task",
      workspace: workspaceKey,
      workspaceRoot,
      task: taskText,
      summaryAr:
        summaryAr ||
        (apkPath
          ? `تم التنفيذ الذاتي وبناء ملف APK النهائي في ${apkPath}`
          : `تم تنفيذ المهمة الهندسية على ${modifiedFiles.length} ملف داخل ${workspaceKey}`),
      modifiedFiles,
      checksRun,
      apkPath,
      terminalLogs: logs,
      executedAt: new Date().toISOString(),
    };

    recordHistoryAndPow(result);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Self-upgrade engine error" });
  }
}
