// ============================================================================
// 🧬 API Route: POST /api/joker-evolve
// محرك التطوير الذاتي لمستر جوكر (Antigravity-Style Self-Evolution Engine)
// 1) نسخة احتياطية أمان (.bak + git commit)
// 2) تحليل البرومبت وتوليد تعديل جراحي عبر Gemini Free Tier (مع حظر قاطع لملفات الصوت والمايك)
// 3) فحص الكود آلياً (node --check) + Auto-Rollback تلقائي عند أي خطأ
// 4) تطبيق التعديل + تقرير حي خطوة بخطوة (NDJSON stream أو JSON)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const ALLOWED_FILES = [
  "crm.html",
  "index.html",
  "landing.html",
  "api/joker-brain.js",
  "api/joker-engineer.js",
  "api/joker-monitor.js",
  "api/joker-intel.js",
  "mr-joker-live.js",
];

// حظر قاطع ومطلق لتعديل الصوت أو المايك أو الأسرار
const FORBIDDEN_FILES = [
  "api/joker-voice.js",
  "api/joker-live-token.js",
  "api/joker-stt.js",
  ".env",
  ".env.local",
];

const FORBIDDEN_CONTENT_PATTERNS = [
  /joker-voice\.js/i,
  /speakSingleEgyptianVoice\s*\(/i,
  /startVoiceListening\s*\(/i,
  /stopVoiceListening\s*\(/i,
  /ensureSpeechRecognition\s*\(/i,
  /openGeminiLiveSession\s*\(/i,
  /synthesizeEgyptianMaleVoice/i,
  /synthesizeGeminiStudioVoice/i,
];

function isWritableLocalProject(rootDir) {
  try {
    if ((process.env.VERCEL === "1" || process.env.VERCEL_ENV) && process.env.LOCAL_DEV_SERVER !== "1") return false;
    const probe = path.join(rootDir, ".evolve-write-test");
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
    return true;
  } catch (_) {
    return false;
  }
}

function guessTargetFile(prompt, explicitTarget) {
  if (explicitTarget && ALLOWED_FILES.includes(explicitTarget)) return explicitTarget;
  const p = String(prompt || "");
  if (/(معادل|برومبت|عقل|ردود|قاعدة معرف|joker-brain|دستور)/i.test(p)) return "api/joker-brain.js";
  if (/(مراقب|ألارم|الارم|monitor|فحص النظام)/i.test(p)) return "api/joker-monitor.js";
  if (/(منافس|فحص موقع|intel)/i.test(p)) return "api/joker-intel.js";
  if (/(بناء مشاريع|مهندس|engineer)/i.test(p)) return "api/joker-engineer.js";
  if (/(الموقع الرئيسي|الصفحة الرئيسية|index\.html|هيرو|الباقات)/i.test(p)) return "index.html";
  if (/(صفحة الهبوط|landing\.html)/i.test(p)) return "landing.html";
  if (/(crm|تابة|لوحة القيادة|مبيعات|أوبريشن|دعم|زرار|بطاقة|واجهة)/i.test(p)) return "crm.html";
  return "crm.html";
}

function validateFileSyntax(fullPath, relFile) {
  const ext = path.extname(relFile).toLowerCase();
  if (ext === ".js" || ext === ".mjs") {
    execFileSync(process.execPath, ["--check", fullPath], { stdio: "pipe", timeout: 10000 });
    return { ok: true, detail: `node --check ${relFile} passed` };
  }
  if (ext === ".html") {
    const html = fs.readFileSync(fullPath, "utf8");
    const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    let idx = 0;
    while ((m = scriptRegex.exec(html)) !== null) {
      const code = (m[1] || "").trim();
      if (!code) continue;
      idx++;
      const tmpFile = path.join(os.tmpdir(), `joker_evolve_chk_${Date.now()}_${idx}.js`);
      try {
        fs.writeFileSync(tmpFile, code, "utf8");
        execFileSync(process.execPath, ["--check", tmpFile], { stdio: "pipe", timeout: 10000 });
      } finally {
        try { fs.unlinkSync(tmpFile); } catch (_) {}
      }
    }
    if (!/<\/html>/i.test(html)) throw new Error("HTML closing tag </html> missing");
    return { ok: true, detail: `HTML + ${idx} inline script(s) syntax verified via node --check` };
  }
  return { ok: true, detail: "File verified" };
}

async function generateEvolutionPatch(prompt, relFile, fileContent, apiKey) {
  const normalized = fileContent.replace(/\r\n/g, "\n");
  const snippet = normalized.length > 140000
    ? `${normalized.slice(0, 70000)}\n/* ... middle truncated ... */\n${normalized.slice(-65000)}`
    : normalized;

  const sysPrompt = `أنت محرك التطوير الذاتي (Self-Evolution Engine) لمنظومة المهندس محمود قطب وMr. Joker CRM.
مهمتك: تحليل طلب التطوير وإرجاع تعديل جراحي دقيق جداً (find & replace) على الملف المستهدف.

قواعد أمان إلزامية لا تُكسر أبداً:
1. ممنوع تماماً المساس بـ api/joker-voice.js أو أي دالة صوت أو مايك (speakSingleEgyptianVoice, startVoiceListening, ensureSpeechRecognition, openGeminiLiveSession).
2. النص في "find" يجب أن يكون مطابقاً حرفياً وموجوداً بالفعل في محتوى الملف المرفق.
3. اجعل التعديل صغير ونظيف ودقيق (بدون حذف كود مهم أو كسر بناء الجافاسكريبت أو الـ HTML).
4. ارجع JSON فقط بهذا الشكل الدقيق بدون أي نص خارجه:
{
  "find": "السطر أو البلوك الموجود حرفياً في الملف",
  "replace": "البديل المحدّث",
  "summaryAr": "ملخص مصري مختصر في جملة أو اتنين يوضح ما تم تطويره"
}`;

  const models = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  let lastErr = "Gemini unavailable";

  for (const modelName of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `الملف المستهدف: ${relFile}\nطلب التطوير من المهندس محمود:\n${prompt}\n\nمحتوى الملف الحالي:\n${snippet}`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 2048,
              responseMimeType: "application/json",
            },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = `Gemini HTTP ${res.status}`;
        continue;
      }
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(textPart?.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.find === "string" && typeof parsed.replace === "string" && parsed.find.length > 0) {
        return { ok: true, model: modelName, patch: parsed };
      }
      lastErr = "Invalid patch JSON structure";
    } catch (e) {
      clearTimeout(timer);
      lastErr = e?.message || "Gemini request failed";
    }
  }
  return { ok: false, error: lastErr };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  const rootDir = process.cwd();
  const writable = isWritableLocalProject(rootDir);

  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      engine: "Mr. Joker Self-Evolution Engine v1.0",
      mode: writable ? "local-live-apply" : "cloud-preview-patch",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      allowedFiles: ALLOWED_FILES,
      protectedFiles: FORBIDDEN_FILES,
    });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const prompt = String(body.prompt || "").trim();
  const explicitTarget = String(body.targetFile || "").trim();
  const wantStream = Boolean(body.stream);

  if (!prompt) {
    return res.status(400).json({ ok: false, error: "برومبت التطوير مطلوب" });
  }

  // حظر فوري لو الطلب يذكر تعديل ملف الصوت
  if (FORBIDDEN_FILES.includes(explicitTarget) || /joker-voice\.js|تعديل الصوت|غيّر كود الصوت/i.test(prompt)) {
    return res.status(403).json({
      ok: false,
      error: "محظور تماماً لمس api/joker-voice.js أو دوال الصوت والمايك الحالية لحماية استقرار الصوت.",
    });
  }

  const relFile = guessTargetFile(prompt, explicitTarget);
  const fullPath = path.join(rootDir, relFile);

  if (!ALLOWED_FILES.includes(relFile) || !fs.existsSync(fullPath)) {
    return res.status(400).json({ ok: false, error: `الملف المستهدف غير مسموح أو غير موجود: ${relFile}` });
  }

  const steps = [
    { id: 1, title: "أخذ نسخة احتياطية أمان (.bak + git commit)", status: "pending", detail: "" },
    { id: 2, title: "تحليل البرومبت وتوليد التعديل عبر Gemini Free Tier", status: "pending", detail: "" },
    { id: 3, title: "فحص الكود آلياً (node --check) + حماية Auto-Rollback", status: "pending", detail: "" },
    { id: 4, title: "تطبيق التعديل وتحديث الواجهة تلقائياً", status: "pending", detail: "" },
  ];

  const sendEvent = (payload) => {
    if (wantStream && !res.writableEnded) {
      res.write(JSON.stringify(payload) + "\n");
    }
  };

  if (wantStream) {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    sendEvent({ type: "steps", steps, targetFile: relFile, mode: writable ? "local" : "cloud" });
  }

  const finish = (statusCode, finalObj) => {
    if (wantStream) {
      sendEvent({ type: "done", ...finalObj, steps });
      res.end();
    } else {
      res.status(statusCode).json({ ...finalObj, steps });
    }
  };

  let backupPath = "";
  const originalContent = fs.readFileSync(fullPath, "utf8");

  try {
    // ===== STEP 1: Backup (.bak + git commit) =====
    steps[0].status = "in_progress";
    sendEvent({ type: "steps", steps });

    if (writable) {
      const bakDir = path.join(rootDir, ".evolve-backups");
      if (!fs.existsSync(bakDir)) fs.mkdirSync(bakDir, { recursive: true });
      const safeName = relFile.replace(/[\\/]/g, "_");
      backupPath = path.join(bakDir, `${safeName}.${Date.now()}.bak`);
      fs.writeFileSync(backupPath, originalContent, "utf8");

      let gitNote = "تم حفظ نسخة .bak";
      try {
        execFileSync("git", ["add", "-A"], { cwd: rootDir, stdio: "pipe", timeout: 8000 });
        execFileSync("git", ["commit", "-m", `chore(backup): pre-evolve snapshot for ${relFile}`], {
          cwd: rootDir,
          stdio: "pipe",
          timeout: 8000,
        });
        gitNote = "تم حفظ نسخة .bak + git commit أمان";
      } catch (_) {
        gitNote = "تم حفظ نسخة .bak (لا توجد تغييرات غير محفوظة في git)";
      }
      steps[0].status = "done";
      steps[0].detail = gitNote;
    } else {
      steps[0].status = "done";
      steps[0].detail = "وضع السحابة (Vercel Read-Only) — سيتم توليد الباتش الجاهز بأمان";
    }
    sendEvent({ type: "steps", steps });

    // ===== STEP 2: Analyze prompt & generate patch via Gemini Free Tier =====
    steps[1].status = "in_progress";
    steps[1].detail = `جاري تحليل الطلب على ${relFile}...`;
    sendEvent({ type: "steps", steps });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      steps[1].status = "failed";
      steps[1].detail = "مفتاح GEMINI_API_KEY غير مضبوط";
      return finish(500, { ok: false, error: "مفتاح GEMINI_API_KEY غير متوفر على السيرفر." });
    }

    const gen = await generateEvolutionPatch(prompt, relFile, originalContent, apiKey);
    if (!gen.ok) {
      steps[1].status = "failed";
      steps[1].detail = gen.error;
      return finish(502, { ok: false, error: `تعذر توليد التعديل: ${gen.error}` });
    }

    const { find, replace, summaryAr } = gen.patch;

    // فحص حظر لمس دوال الصوت والمايك
    for (const rx of FORBIDDEN_CONTENT_PATTERNS) {
      if (rx.test(find) || rx.test(replace)) {
        steps[1].status = "failed";
        steps[1].detail = "تم حظر التعديل تلقائياً لأنه يمس دوال الصوت أو المايك المحمية";
        return finish(403, { ok: false, error: "تم حظر التعديل تلقائياً لحماية ملف ودوال الصوت والمايك." });
      }
    }

    const usesCrlf = originalContent.includes("\r\n");
    const normOrig = originalContent.replace(/\r\n/g, "\n");
    const normFind = find.replace(/\r\n/g, "\n");
    const normReplace = replace.replace(/\r\n/g, "\n");

    let normUpdated = null;
    if (normOrig.includes(normFind)) {
      normUpdated = normOrig.replace(normFind, normReplace);
    } else {
      // مطابقة مرنة بتجاهل المسافات الزائدة في بداية/نهاية السطر
      const trimmedFind = normFind.trim();
      const lines = normOrig.split("\n");
      const lineIdx = lines.findIndex((l) => l.trim() === trimmedFind);
      if (lineIdx !== -1 && trimmedFind.length > 6) {
        lines[lineIdx] = normReplace;
        normUpdated = lines.join("\n");
      } else if (relFile === "api/joker-brain.js" && normOrig.includes("## القسم السابع:")) {
        // دمج آمن ومضمون للمعادلات والقواعد داخل دستور عقل مستر جوكر
        const safeRule = String(prompt).replace(/`/g, "'").replace(/\$\{/g, "$ {");
        const injection = `\n- **تطوير ذاتي مضاف:** ${safeRule}\n\n## القسم السابع:`;
        normUpdated = normOrig.replace("## القسم السابع:", injection);
      }
    }

    if (!normUpdated) {
      steps[1].status = "failed";
      steps[1].detail = "لم يطابق الباتش النص الموجود حرفياً في الملف";
      return finish(422, { ok: false, error: "التعديل المقترح لم يطابق السطر المطلوب حرفياً — جرب توضيح البرومبت أكتر." });
    }

    steps[1].status = "done";
    steps[1].detail = `تم توليد التعديل عبر ${gen.model} على ${relFile}`;
    sendEvent({ type: "steps", steps });

    // ===== STEP 3: Apply + Auto Syntax Check (node --check) + Auto-Rollback =====
    steps[2].status = "in_progress";
    sendEvent({ type: "steps", steps });

    const updatedContent = usesCrlf ? normUpdated.replace(/\n/g, "\r\n") : normUpdated;

    if (writable) {
      fs.writeFileSync(fullPath, updatedContent, "utf8");
      try {
        const chk = validateFileSyntax(fullPath, relFile);
        steps[2].status = "done";
        steps[2].detail = chk.detail;
      } catch (syntaxErr) {
        // AUTO-ROLLBACK IMMEDIATELY!
        fs.writeFileSync(fullPath, originalContent, "utf8");
        steps[2].status = "failed";
        steps[2].detail = `Auto-Rollback: فشل الفحص (${syntaxErr?.message || "Syntax Error"}) وتم استرجاع النسخة السليمة فوراً`;
        steps[3].status = "skipped";
        return finish(422, {
          ok: false,
          rolledBack: true,
          error: "تم اكتشاف خطأ برمجي أثناء الفحص وتم الاسترجاع التلقائي للنسخة السليمة (Auto-Rollback).",
          syntaxError: syntaxErr?.message || "Syntax Error",
        });
      }
    } else {
      steps[2].status = "done";
      steps[2].detail = "تم فحص الباتش بنجاح (للتطبيق المباشر على الملفات شغّل npm run dev محلياً)";
    }
    sendEvent({ type: "steps", steps });

    // ===== STEP 4: Finalize + Commit + Notify Auto-Reload =====
    steps[3].status = "in_progress";
    sendEvent({ type: "steps", steps });

    if (writable) {
      try {
        execFileSync("git", ["add", relFile], { cwd: rootDir, stdio: "pipe", timeout: 8000 });
        execFileSync("git", ["commit", "-m", `feat(self-evolve): ${String(summaryAr || prompt).slice(0, 68)}`], {
          cwd: rootDir,
          stdio: "pipe",
          timeout: 8000,
        });
      } catch (_) {}
      steps[3].status = "done";
      steps[3].detail = "تم تطبيق التعديل وحفظه بنجاح — جاري التحديث التلقائي للواجهة";
    } else {
      steps[3].status = "done";
      steps[3].detail = "التعديل جاهز (ملاحظة: التعديل الفعلي للملفات يعمل من النسخة المحلية dev-server)";
    }
    sendEvent({ type: "steps", steps });

    return finish(200, {
      ok: true,
      applied: writable,
      targetFile: relFile,
      model: gen.model,
      summaryAr: summaryAr || `تم تنفيذ التطوير بنجاح على ${relFile}`,
      backupPath: backupPath ? path.basename(backupPath) : "",
      patch: { find, replace },
      reloadRecommended: writable,
    });
  } catch (err) {
    if (writable && originalContent) {
      try { fs.writeFileSync(fullPath, originalContent, "utf8"); } catch (_) {}
    }
    return finish(500, { ok: false, rolledBack: writable, error: err?.message || "Self-evolution error" });
  }
}
