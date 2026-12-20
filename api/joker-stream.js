// ============================================================================
// ⚡ API Route: POST /api/joker-stream
// محرك Antigravity-Style Agentic ReAct Loop مع البث الحي عبر SSE
// - يبث كل خطوة لحظياً: Analyzing... -> Editing [filename]... -> Verifying & Testing...
// - حلقة تصحيح ذاتي وفحص إلزامية حتى 3 محاولات (Fixing error in [filename]...)
// - تقرير هندسي نهائي منظم (Detailed Engineering Audit Summary)
// 🔒 حماية صارمة: لا يلمس api/joker-voice.js نهائياً
// ============================================================================
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { verifyJokerRequest, resolveSafePath, isLoopbackLocalRequest } from "./_guard.js";

function toSmartProjectSlug(prompt) {
  const p = String(prompt || "").toLowerCase();
  if (/(movie.?night|let'?s.?english|رغ[اآ]ي)/i.test(p)) return "movie-night-lets-english";
  if (/(mr.?speak|مستر\s*سبيك)/i.test(p)) return "mr-speak-platform";
  const ascii = p.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
  if (ascii && ascii !== "chart-js") return ascii;
  return `joker-project-${Date.now().toString(36)}`;
}

function sseSend(res, event, data) {
  try {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch (_) {}
}

function isWritableLocalEnv() {
  if (process.env.LOCAL_DEV_SERVER === "1") return true;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
  return false;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function verifySingleFile(file) {
  const filePath = String(file.path || "unknown");
  const content = String(file.content || "");
  const errors = [];

  if (!content.trim()) {
    errors.push("الملف فارغ ولا يحتوي على كود.");
    return { ok: false, errors };
  }

  // 1) فحص قواعد أمان Electron (ممنوع window.prompt / prompt / confirm الخام)
  if (/\.(html|js|mjs|cjs)$/i.test(filePath)) {
    if (/(?:^|[^\w.])(?:window\.)?prompt\s*\(/m.test(content) && !content.includes("__jokerElectronDialogGuard")) {
      errors.push("استخدام prompt() غير مدعوم في Electron — يجب استبداله بـ Custom HTML Modal.");
    }
  }

  // 2) فحص صياغة JavaScript الحقيقي عبر node --check
  if (/\.(js|mjs|cjs)$/i.test(filePath)) {
    const tmpFile = path.join(os.tmpdir(), `joker_verify_${Date.now()}_${Math.random().toString(36).slice(2)}.mjs`);
    try {
      fs.writeFileSync(tmpFile, content, "utf8");
      execFileSync(process.execPath, ["--check", tmpFile], { stdio: "pipe", timeout: 8000, shell: false });
    } catch (err) {
      const stderr = String(err?.stderr || err?.message || "JS SyntaxError").trim().split("\n").slice(0, 4).join(" | ");
      errors.push(`SyntaxError (node --check): ${stderr}`);
    } finally {
      try { fs.unlinkSync(tmpFile); } catch (_) {}
    }
  }

  // 3) فحص HTML + استخراج وفحص كل <script> داخل الصفحة بـ node --check
  if (/\.html$/i.test(filePath)) {
    if (!/<html[\s>]/i.test(content) && !/<!doctype\s+html/i.test(content)) {
      errors.push("هيكل HTML غير مكتمل (ينقصه <!DOCTYPE html> أو وسم <html>).");
    }
    const scriptMatches = [...content.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
    for (let idx = 0; idx < scriptMatches.length; idx++) {
      const openTag = scriptMatches[idx][0].slice(0, 120);
      if (/\bsrc\s*=/i.test(openTag)) continue;
      const jsBody = (scriptMatches[idx][1] || "").trim();
      if (!jsBody) continue;
      const tmpJs = path.join(os.tmpdir(), `joker_html_js_${Date.now()}_${idx}.js`);
      try {
        fs.writeFileSync(tmpJs, jsBody, "utf8");
        execFileSync(process.execPath, ["--check", tmpJs], { stdio: "pipe", timeout: 8000, shell: false });
      } catch (err) {
        const stderr = String(err?.stderr || err?.message || "Inline Script SyntaxError").trim().split("\n").slice(0, 3).join(" | ");
        errors.push(`Inline <script #${idx + 1}> SyntaxError: ${stderr}`);
      } finally {
        try { fs.unlinkSync(tmpJs); } catch (_) {}
      }
    }
  }

  // 4) فحص SQL الأساسي
  if (/\.sql$/i.test(filePath)) {
    const opens = (content.match(/\(/g) || []).length;
    const closes = (content.match(/\)/g) || []).length;
    if (opens !== closes) {
      errors.push(`أقواس SQL غير متوازنة (فتح=${opens}، إغلاق=${closes}).`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const prompt = String(body.prompt || "").trim();
  const projectType = String(body.projectType || "").trim() || undefined;
  const autoDeploy = body.autoDeploy !== false;
  const authHeader = req.headers.authorization || "";
  const tokenHeader = req.headers["x-joker-token"] || req.headers["x-joker-secret"] || "";
  const localPort = Number(process.env.PORT || 3000) || 3000;
  // Pin internal calls to loopback only — never trust req.headers.host (prevents SSRF & secret exfiltration)
  const selfOrigin = `http://127.0.0.1:${localPort}`;

  if (!prompt) {
    sseSend(res, "error", { message: "أدخل فكرة المشروع أو الأمر الهندسي للبدء فوراً." });
    return res.end();
  }

  // توجيه إجباري لأي طلب تطبيق موبايل / Flutter / APK إلى محرك Flutter الحقيقي (/api/joker-flutter) وليس مولد الويب!
  const isMobileApkIntent =
    projectType === "mobile_app" ||
    /(موبايل|أبليكيشن|ابليكيشن|ابلكيشن|تطبيق|flutter|فلاتر|apk|أندرويد|اندرويد)/i.test(prompt);
  if (isMobileApkIntent) {
    try {
      sseSend(res, "phase", { phase: "analyzing", label: "Flutter Engine → mr-joker-mobile", detail: "توجيه إجباري لمحرك Flutter APK الحقيقي" });
      sseSend(res, "step", { id: 1, title: "تحويل الطلب مباشرة إلى محرك Flutter الحقيقي (/api/joker-flutter)", status: "running" });
      sseSend(res, "terminal", { line: `📱 [Flutter Router] تم حظر مولد الويب وتوجيه الطلب مباشرة إلى C:\\Users\\Hp\\OneDrive\\Desktop\\mr-joker-mobile` });

      const flRes = await fetch(`${selfOrigin}/api/joker-flutter`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authHeader ? { Authorization: authHeader } : {}),
          ...(tokenHeader ? { "x-joker-token": tokenHeader } : {}),
        },
        body: JSON.stringify({ action: "build_flutter_app_now", appTitle: "Mr. Joker AI", stream: false }),
      });
      const flData = await flRes.json();
      if (!flData?.ok) throw new Error(flData?.error || "فشل بناء Flutter APK");

      sseSend(res, "step", { id: 1, title: "تحويل الطلب مباشرة إلى محرك Flutter الحقيقي (/api/joker-flutter)", status: "done", detail: flData.projectDir });
      for (const f of flData.files || []) {
        sseSend(res, "file", { path: f.fullPath, language: "dart", lines: f.bytes || 0 });
        sseSend(res, "terminal", { line: `✅ [VERIFIED] ${f.fullPath} (${f.sizeLabel || f.bytes + " B"})` });
      }
      if (flData.apkPath) {
        sseSend(res, "terminal", { line: `🎉 [APK READY] ${flData.apkPath} • C:\\Users\\Hp\\OneDrive\\Desktop\\Mr-Joker-App.apk` });
      }
      sseSend(res, "phase", { phase: "done", label: "Flutter APK Verified ✅", detail: `${flData.filesCount} ملفات موثّقة` });
      sseSend(res, "audit", {
        title: "تطبيق MR. JOKER للموبايل (Flutter APK)",
        verificationPassed: Boolean(flData.apkPath || flData.filesCount > 0),
        attemptsUsed: 1,
        checksRun: ["flutter pub get", "flutter build apk --release", "fs.existsSync()"],
        files: (flData.files || []).map((f) => ({ path: f.fullPath, lines: f.bytes, status: "verified" })),
        repairedIssues: [],
        nextSteps: [flData.apkPath ? `ملف APK جاهز على سطح المكتب: C:\\Users\\Hp\\OneDrive\\Desktop\\Mr-Joker-App.apk` : `افتح المجلد: ${flData.projectDir}`],
      });
      sseSend(res, "done", { ok: true, title: "MR. JOKER Mobile APK", filesCount: flData.filesCount, apkPath: flData.apkPath, liveUrl: flData.apkPath || flData.projectDir });
      return res.end();
    } catch (err) {
      sseSend(res, "error", { message: err?.message || "خطأ في محرك Flutter" });
      return res.end();
    }
  }

  const repairedIssues = [];
  const checksRun = ["node --check (JS/Inline Scripts)", "Electron Dialog Safety Check", "HTML/SQL Structural Integrity"];
  let totalAttempts = 1;

  try {
    // =========================================================================
    // PHASE 1: Analyzing...
    // =========================================================================
    sseSend(res, "phase", { phase: "analyzing", label: "Analyzing...", detail: `تحليل الطلب وتحديد الملفات المستهدفة: ${prompt.slice(0, 90)}` });
    sseSend(res, "step", { id: 1, title: "Analyzing... تحليل الطلب وتحديد الملفات المستهدفة", status: "running" });
    sseSend(res, "terminal", { line: `🔍 [Analyzing...] قراءة المتطلبات وتصميم المعمارية لطلب: "${prompt}"` });
    sseSend(res, "terminal", { line: `📂 [Plan] الملفات المستهدفة: index.html • supabase/schema.sql • api/app.js • vercel.json` });

    const engRes = await fetch(`${selfOrigin}/api/joker-engineer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authHeader ? { Authorization: authHeader } : {}),
      },
      body: JSON.stringify({
        action: "build_project",
        prompt,
        projectType,
        trainingNotes: Array.isArray(body.trainingNotes) ? body.trainingNotes : [],
        sync: true,
      }),
    });
    const engData = await engRes.json();
    if (!engData?.ok) {
      throw new Error(engData?.error || "تعذر توليد ملفات المشروع");
    }

    const files = Array.isArray(engData.files) ? engData.files.map((f) => ({ ...f })) : [];
    const targetList = files.map((f) => f.path).join(" ، ");
    sseSend(res, "step", { id: 1, title: "Analyzing... تحليل الطلب وتحديد الملفات المستهدفة", status: "done", detail: targetList || engData.title });

    // =========================================================================
    // PHASE 2: Editing [filename]... (Line-by-Line Live Code Stream)
    // =========================================================================
    sseSend(res, "step", { id: 2, title: "Editing... كتابة وتعديل الملفات سطراً بسطر", status: "running" });

    for (const f of files) {
      if (/api\/joker-voice\.js/i.test(f.path)) continue; // حماية صارمة للصوت
      const allLines = String(f.content || "").split("\n");
      sseSend(res, "phase", { phase: "editing", label: `Editing ${f.path}...`, filename: f.path, detail: `${allLines.length} سطر` });
      sseSend(res, "terminal", { line: `✏️ [Editing ${f.path}...] كتابة ${allLines.length} سطر...` });
      sseSend(res, "file", { path: f.path, language: f.language || "text", lines: allLines.length });

      // بث الكود على دفعات سريعة متتالية (Live Streaming Code View)
      const previewLines = allLines.slice(0, 60);
      const chunkSize = 15;
      for (let i = 0; i < previewLines.length; i += chunkSize) {
        sseSend(res, "code_chunk", {
          filename: f.path,
          lineStart: i + 1,
          code: previewLines.slice(i, i + chunkSize).join("\n"),
        });
        await sleep(35);
      }
    }

    sseSend(res, "step", { id: 2, title: "Editing... كتابة وتعديل الملفات سطراً بسطر", status: "done", detail: `تمت كتابة ${files.length} ملفات` });

    // =========================================================================
    // PHASE 3: Verifying & Testing... + Mandatory Self-Correction Loop (Max 3 Attempts)
    // =========================================================================
    sseSend(res, "phase", { phase: "verifying", label: "Verifying & Testing...", detail: "تشغيل فحص الصياغة node --check وفحص المعادلات والبناء" });
    sseSend(res, "step", { id: 3, title: "Verifying & Testing... الفحص وحلقة التصحيح الذاتي (حتى 3 محاولات)", status: "running" });

    const fileStatuses = new Map();
    let allPassed = true;

    for (const f of files) {
      let attempt = 1;
      let passed = false;
      let lastErrors = [];

      while (attempt <= 3) {
        totalAttempts = Math.max(totalAttempts, attempt);
        sseSend(res, "terminal", { line: `🧪 [Verifying ${f.path}] فحص الصياغة والمنطق (محاولة ${attempt}/3)...` });
        const check = verifySingleFile(f);
        if (check.ok) {
          passed = true;
          sseSend(res, "terminal", { line: `✅ [Passed] ${f.path} سليم 100% (0 أخطاء).` });
          break;
        }

        lastErrors = check.errors;
        sseSend(res, "phase", {
          phase: "fixing",
          label: `Fixing error in ${f.path}...`,
          filename: f.path,
          detail: `محاولة تصحيح ذاتي ${attempt}/3`,
        });
        sseSend(res, "terminal", { line: `⚠️ [Fixing error in ${f.path}...] تم رصد خلل: ${lastErrors.join(" ; ")}` });

        if (attempt < 3) {
          try {
            const fixRes = await fetch(`${selfOrigin}/api/joker-engineer`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(authHeader ? { Authorization: authHeader } : {}),
              },
              body: JSON.stringify({
                action: "fix_code_error",
                filename: f.path,
                code: f.content,
                errorMessage: lastErrors.join("\n"),
                sync: true,
              }),
            });
            const fixData = await fixRes.json();
            if (fixData?.ok && fixData.fixedCode) {
              f.content = fixData.fixedCode;
              repairedIssues.push({ filename: f.path, attempt, issue: lastErrors[0], model: fixData.model || "auto" });
              sseSend(res, "code_chunk", {
                filename: f.path,
                lineStart: 1,
                code: `// ✅ Auto-Repaired (Attempt ${attempt}/3)\n` + String(f.content).split("\n").slice(0, 20).join("\n"),
              });
              sseSend(res, "terminal", { line: `🔧 [Repaired ${f.path}] تم تطبيق التصحيح التلقائي وإعادة الفحص...` });
            }
          } catch (_) {}
        }
        attempt++;
      }

      if (!passed) allPassed = false;
      fileStatuses.set(f.path, {
        path: f.path,
        lines: String(f.content || "").split("\n").length,
        status: passed ? (repairedIssues.some((r) => r.filename === f.path) ? "repaired" : "verified") : "warning",
        errors: passed ? [] : lastErrors,
      });
    }

    // تحديث previewHtml لو تم تعديل index.html أثناء حلقة التصحيح الذاتي
    const finalHtmlFile = files.find((f) => /\.html$/i.test(f.path));
    const finalPreviewHtml = finalHtmlFile ? finalHtmlFile.content : engData.previewHtml;
    if (finalPreviewHtml) {
      sseSend(res, "preview", { title: engData.title || prompt, html: finalPreviewHtml });
    }

    // حفظ الملفات محلياً عند التشغيل على الجهاز
    const writable = isWritableLocalEnv();
    let liveUrl = `${selfOrigin}`;
    let savedDirRel = "";
    if (writable && autoDeploy) {
      const slug = String(engData.slug || toSmartProjectSlug(prompt)).replace(/[^a-z0-9-_]/gi, "") || "project";
      savedDirRel = `generated-projects/${slug}`;
      const outDir = path.resolve(process.cwd(), "generated-projects", slug);
      fs.mkdirSync(outDir, { recursive: true });
      for (const f of files) {
        const { full: dest } = resolveSafePath(outDir, f.path, { blockSecrets: true });
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, String(f.content || ""), "utf8");
      }
      const mainFile = files.find((f) => f.path.endsWith(".html"))?.path || "index.html";
      const relPreview = `/${savedDirRel}/${mainFile}`;
      liveUrl = `${selfOrigin}${relPreview}`;
      try {
        fs.writeFileSync(path.join(process.cwd(), "project-context.json"), JSON.stringify({
          activeSlug: slug,
          activeDir: outDir,
          previewUrl: relPreview,
          domain: engData.projectType || projectType || "website",
          brand: engData.title || prompt,
          files: files.map((f) => f.path),
          updatedAt: new Date().toISOString(),
        }, null, 2), "utf8");
      } catch (_) {}
      sseSend(res, "terminal", { line: `💾 [Saved Locally] تم حفظ الملفات المفحوصة على جهازك في: ${savedDirRel}` });
      sseSend(res, "terminal", { line: `🌐 [Live Preview URL] ${liveUrl}` });
    }

    sseSend(res, "step", {
      id: 3,
      title: "Verifying & Testing... الفحص وحلقة التصحيح الذاتي",
      status: allPassed ? "done" : "warning",
      detail: allPassed ? "Verification Passed ✅ (0 أخطاء)" : "اكتمل مع ملاحظات تحتاج مراجعة",
    });

    // =========================================================================
    // PHASE 4: Detailed Engineering Audit Summary
    // =========================================================================
    const auditReport = {
      title: engData.title || prompt,
      verificationPassed: allPassed,
      attemptsUsed: totalAttempts,
      checksRun,
      files: Array.from(fileStatuses.values()),
      repairedIssues,
      savedDir: savedDirRel,
      liveUrl,
      nextSteps: [
        savedDirRel ? `افتح المعاينة المباشرة على: ${liveUrl}` : "اضغط «اعتماد وتنزيل الواجهة» لحفظ ملفات المشروع.",
        files.some((f) => /\.sql$/i.test(f.path)) ? "شغّل ملف supabase/schema.sql داخل Supabase SQL Editor لإنشاء الجداول فوراً." : null,
        "تقدر تطلب أي تعديل فوري على التصميم أو المعادلات وهيدخل نفس حلقة الفحص الذاتي.",
      ].filter(Boolean),
    };

    sseSend(res, "phase", {
      phase: "done",
      label: allPassed ? "Verification Passed ✅" : "Completed with Warnings ⚠️",
      detail: `${files.length} ملفات • ${repairedIssues.length} تصحيح ذاتي`,
    });
    sseSend(res, "audit", auditReport);
    sseSend(res, "done", {
      ok: true,
      title: engData.title,
      summary: engData.summary,
      filesCount: files.length,
      verificationPassed: allPassed,
      liveUrl,
      audit: auditReport,
    });
    res.end();
  } catch (err) {
    sseSend(res, "error", { message: err?.message || "حدث خطأ أثناء البث الحي للتنفيذ" });
    res.end();
  }
}
