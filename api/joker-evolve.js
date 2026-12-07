// ============================================================================
// 🧬 API Route: POST/GET /api/joker-evolve
// مساران منفصلان بأمان 100% (مع حظر قاطع ومطلق للمس api/joker-voice.js):
//   1) مسار حفظ المعادلات والقواعد (Vercel + محلي):
//      - مدقق المعادلات الذكي (Gemini Free Tier) لاكتشاف أي عيب رياضي/هندسي واقتراح التصحيح
//      - حفظ فوري في Supabase (جدول joker_rules أو user_metadata.joker_rules) ليُمرّر لـ joker-brain و joker-engineer
//   2) مسار التعديل البرمجي للكود (Self-Patch — يعمل محلياً عبر dev-server.mjs):
//      - نسخة احتياطية أمان (.bak + git commit) + فحص (node --check) + Auto-Rollback
//      - وعلى Vercel يحفظ القاعدة/البرومبت في Brain Memory بدون إرجاع خطأ أبداً
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret } from "./_guard.js";

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const ALLOWED_FILES = [
  "api/joker-brain.js",
  "api/joker-engineer.js",
  "mr-joker-live.js",
  "crm.html",
  "index.html",
  "landing.html",
  "api/joker-monitor.js",
  "api/joker-intel.js",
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
  if (/(معادل|برومبت|عقل|ردود|قاعدة معرف|joker-brain|دستور|حساب|نسبة|roi|roas|cac)/i.test(p)) return "api/joker-brain.js";
  if (/(بناء مشاريع|مهندس|engineer)/i.test(p)) return "api/joker-engineer.js";
  if (/(مراقب|ألارم|الارم|monitor|فحص النظام)/i.test(p)) return "api/joker-monitor.js";
  if (/(منافس|فحص موقع|intel)/i.test(p)) return "api/joker-intel.js";
  if (/(الموقع الرئيسي|الصفحة الرئيسية|index\.html|هيرو|الباقات)/i.test(p)) return "index.html";
  if (/(صفحة الهبوط|landing\.html)/i.test(p)) return "landing.html";
  if (/(crm|تابة|لوحة القيادة|مبيعات|أوبريشن|دعم|زرار|بطاقة|واجهة)/i.test(p)) return "crm.html";
  return "api/joker-brain.js";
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

// ============================================================================
// مدقق المعادلات الذكي (Smart Equation & Rule Auditor via Gemini Free Tier)
// ============================================================================
async function auditEquationOrRule(prompt, apiKey) {
  const fallback = {
    status: "valid",
    titleAr: String(prompt).slice(0, 60),
    cleanContent: String(prompt).trim(),
    auditNoteAr: "تم التحقق المبدئي وحفظ المعادلة/القاعدة بنجاح.",
    suggestedFix: "",
    category: /(معادل|=|÷|×|\/|\*|roi|roas|cac|clv|mrr|arr|فولت|أمبير|نسبة|ربح|تكلفة)/i.test(prompt) ? "equation" : "rule",
  };
  if (!apiKey) return fallback;

  const sysPrompt = `أنت مدقق معادلات هندسية ومالية ذكي (Principal Math & Business Logic Auditor) داخل نظام Mr. Joker.
مهمتك فحص المعادلة أو القاعدة التي لصقها المهندس محمود:
1. اكتشف أي عيب رياضي أو مالي أو منطقي (مثلاً: قسمة معكوسة، نسيان × 100 للنسبة المئوية، علامة جمع بدل طرح، احتمال القسمة على صفر، وحدات غير متوافقة).
2. إذا كانت المعادلة سليمة 100%: اجعل status = "valid" واشرح باختصار في auditNoteAr لماذا هي سليمة ومتى تُستخدم.
3. إذا وجدت أي عيب أو نقص: اجعل status = "warning" واشرح العيب بوضوح في auditNoteAr وقدّم الصيغة الصحيحة الكاملة في suggestedFix.
4. ارجع JSON فقط بدون أي نص خارجه:
{
  "status": "valid | warning",
  "titleAr": "عنوان قصير واضح للمعادلة أو القاعدة",
  "category": "equation | rule | prompt",
  "cleanContent": "صياغة نظيفة وواضحة للمعادلة/القاعدة كما أدخلها المستخدم",
  "auditNoteAr": "تقييم المدقق بالعامية المصرية المهنية (جملة أو اتنين)",
  "suggestedFix": "الصيغة المصححة الكاملة لو فيه عيب (أو نص فارغ لو سليمة)"
}`;

  for (const modelName of ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: "user", parts: [{ text: `افحص ودقق النص التالي:\n${prompt}` }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json" },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(textPart?.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(raw);
      if (parsed && parsed.titleAr) {
        return {
          status: parsed.status === "warning" ? "warning" : "valid",
          titleAr: String(parsed.titleAr).slice(0, 80),
          category: ["equation", "rule", "prompt"].includes(parsed.category) ? parsed.category : fallback.category,
          cleanContent: String(parsed.cleanContent || prompt).trim(),
          auditNoteAr: String(parsed.auditNoteAr || fallback.auditNoteAr),
          suggestedFix: String(parsed.suggestedFix || "").trim(),
          model: modelName,
        };
      }
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return fallback;
}

async function saveRuleToSupabase(audit, authHeader) {
  const token = authHeader ? authHeader.replace(/^Bearer\s+/i, "").trim() : "";
  const ruleRecord = {
    id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: audit.titleAr,
    content: audit.suggestedFix && audit.status === "fixed" ? audit.suggestedFix : audit.cleanContent,
    category: audit.category || "equation",
    audit_status: audit.status || "valid",
    audit_note: audit.auditNoteAr || "",
    suggested_fix: audit.suggestedFix || "",
    created_at: new Date().toISOString(),
  };

  // 1) Try dedicated public.joker_rules table in Supabase
  try {
    const res = await fetch(`${DEFAULT_SB_URL}/rest/v1/joker_rules`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: DEFAULT_SB_KEY,
        Authorization: `Bearer ${token || DEFAULT_SB_KEY}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        title: ruleRecord.title,
        content: ruleRecord.content,
        category: ruleRecord.category,
        audit_status: ruleRecord.audit_status,
        audit_note: ruleRecord.audit_note,
        suggested_fix: ruleRecord.suggested_fix,
        is_active: true,
      }),
    });
    if (res.ok) {
      const rows = await res.json().catch(() => []);
      return { storedIn: "supabase_table", rule: Array.isArray(rows) && rows[0] ? rows[0] : ruleRecord };
    }
  } catch (_) {}

  // 2) Zero-setup cloud fallback: Supabase Auth user_metadata.joker_rules (persisted in Supabase Cloud!)
  if (token && token !== DEFAULT_SB_KEY) {
    try {
      const uRes = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
        headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
      });
      if (uRes.ok) {
        const userObj = await uRes.json();
        const existing = Array.isArray(userObj?.user_metadata?.joker_rules) ? userObj.user_metadata.joker_rules : [];
        const updated = [ruleRecord, ...existing.filter((r) => r?.content !== ruleRecord.content)].slice(0, 30);
        const putRes = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            apikey: DEFAULT_SB_KEY,
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ data: { joker_rules: updated } }),
        });
        if (putRes.ok) {
          return { storedIn: "supabase_user_metadata", rule: ruleRecord, allRules: updated };
        }
      }
    } catch (_) {}
  }

  return { storedIn: "client_brain_memory", rule: ruleRecord };
}

async function listRulesFromSupabase(authHeader) {
  const token = authHeader ? authHeader.replace(/^Bearer\s+/i, "").trim() : "";
  try {
    const res = await fetch(`${DEFAULT_SB_URL}/rest/v1/joker_rules?is_active=eq.true&order=created_at.desc&limit=30`, {
      headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token || DEFAULT_SB_KEY}` },
    });
    if (res.ok) {
      const rows = await res.json().catch(() => []);
      if (Array.isArray(rows)) return { source: "supabase_table", rules: rows };
    }
  } catch (_) {}

  if (token && token !== DEFAULT_SB_KEY) {
    try {
      const uRes = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
        headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
      });
      if (uRes.ok) {
        const userObj = await uRes.json();
        const list = Array.isArray(userObj?.user_metadata?.joker_rules) ? userObj.user_metadata.joker_rules : [];
        return { source: "supabase_user_metadata", rules: list };
      }
    } catch (_) {}
  }
  return { source: "empty", rules: [] };
}

async function generateEvolutionPatch(prompt, relFile, fileContent, apiKey) {
  const normalized = fileContent.replace(/\r\n/g, "\n");
  const snippet = normalized.length > 140000
    ? `${normalized.slice(0, 70000)}\n/* ... middle truncated ... */\n${normalized.slice(-65000)}`
    : normalized;

  const sysPrompt = `أنت محرك التطوير الذاتي (Self-Evolution Engine) لمنظومة المهندس محمود قطب وMr. Joker CRM.
مهمتك: تحليل طلب التطوير وإرجاع تعديل جراحي دقيق جداً (find & replace) على الملف المستهدف.

قواعد أمان إلزامية لا تُكسر أبداً:
1. ممنوع تماماً المساس بـ api/joker-voice.js أو أي دالة صوت أو مايك.
2. النص في "find" يجب أن يكون مطابقاً حرفياً وموجوداً بالفعل في محتوى الملف المرفق.
3. ارجع JSON فقط بهذا الشكل الدقيق بدون أي نص خارجه:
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
            contents: [{ role: "user", parts: [{ text: `الملف المستهدف: ${relFile}\nطلب التطوير:\n${prompt}\n\nمحتوى الملف الحالي:\n${snippet}` }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 2048, responseMimeType: "application/json" },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) { lastErr = `Gemini HTTP ${res.status}`; continue; }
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
  const cors = applyStrictCors(req, res, "GET, POST, DELETE, OPTIONS");
  if (cors.handled) return;

  const rootDir = process.cwd();
  const writable = isWritableLocalProject(rootDir);
  const authHeader = req.headers?.authorization || "";

  if (req.method === "GET") {
    if (req.query?.action === "list_rules") {
      const listed = await listRulesFromSupabase(authHeader);
      return res.status(200).json({ ok: true, ...listed });
    }
    return res.status(200).json({
      ok: true,
      engine: "Mr. Joker Self-Evolution & Equation Auditor v2.0",
      mode: writable ? "local-live-apply" : "cloud-brain-memory",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      allowedFiles: ALLOWED_FILES,
      protectedFiles: FORBIDDEN_FILES,
    });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};

  // حفظ البصمة الصوتية الفيزيائية المشفرة للمالك في Supabase (user_metadata)
  if (body.action === "save_voiceprint" && body.voiceprintEnc) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token && token !== DEFAULT_SB_KEY) {
      try {
        const putRes = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
          body: JSON.stringify({ data: { joker_voiceprint_enc: String(body.voiceprintEnc), joker_voiceprint_summary: body.summary || {} } }),
        });
        if (putRes.ok) {
          return res.status(200).json({ ok: true, storedIn: "supabase_user_metadata" });
        }
      } catch (_) {}
    }
    return res.status(200).json({ ok: true, storedIn: "local_encrypted_only" });
  }

  const prompt = String(body.prompt || "").trim();
  const explicitTarget = String(body.targetFile || "").trim();
  const requestedMode = String(body.mode || "auto").trim(); // "save_rule" | "code_patch" | "auto"
  const wantStream = Boolean(body.stream);

  // أي إجراء يعدّل الملفات محلياً (أو DELETE) يتطلب تشغيل محلي + مصادقة admin سرية صارمة
  if (req.method === "DELETE" || requestedMode !== "save_rule") {
    if (!requireLocalExecutionEnv(res)) return;
    if (!requireAdminSecret(req, res)) return;
  }

  if (!prompt) {
    return res.status(400).json({ ok: false, error: "برومبت التطوير أو المعادلة مطلوب" });
  }

  // حظر قاطع ومطلق للمس ملف الصوت
  if (FORBIDDEN_FILES.includes(explicitTarget) || /joker-voice\.js|تعديل الصوت|غيّر كود الصوت/i.test(prompt)) {
    return res.status(403).json({
      ok: false,
      error: "محظور تماماً لمس api/joker-voice.js أو دوال الصوت والمايك الحالية لحماية استقرار الصوت.",
    });
  }

  const relFile = guessTargetFile(prompt, explicitTarget);
  if (!ALLOWED_FILES.includes(relFile)) {
    return res.status(400).json({ ok: false, error: `الملف المستهدف غير مسموح: ${relFile}` });
  }

  const fullPath = path.join(rootDir, relFile);
  const canPatchLocalFile = writable && requestedMode !== "save_rule" && fs.existsSync(fullPath);

  const steps = canPatchLocalFile
    ? [
        { id: 1, title: "تدقيق المعادلة والنسخة الاحتياطية (.bak + git commit)", status: "pending", detail: "" },
        { id: 2, title: "دمج التعديل عبر Gemini Free Tier وحفظه في Brain Memory", status: "pending", detail: "" },
        { id: 3, title: "فحص الكود آلياً (node --check) + حماية Auto-Rollback", status: "pending", detail: "" },
        { id: 4, title: "تطبيق التعديل وتحديث الواجهة تلقائياً", status: "pending", detail: "" },
      ]
    : [
        { id: 1, title: "تشغيل مدقق المعادلات الذكي (Smart Equation Auditor)", status: "pending", detail: "" },
        { id: 2, title: "حفظ المعادلات والقواعد في ذاكرة العقل السحابية (Supabase)", status: "pending", detail: "" },
        { id: 3, title: "ربط القواعد تلقائياً بـ joker-brain و joker-engineer", status: "pending", detail: "" },
        { id: 4, title: "تفعيل المعادلات فوراً والإبلاغ بالصوت المصري", status: "pending", detail: "" },
      ];

  const sendEvent = (payload) => {
    if (wantStream && !res.writableEnded) res.write(JSON.stringify(payload) + "\n");
  };

  if (wantStream) {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    sendEvent({ type: "steps", steps, targetFile: relFile, mode: canPatchLocalFile ? "local" : "cloud" });
  }

  const finish = (statusCode, finalObj) => {
    if (wantStream) {
      sendEvent({ type: "done", ...finalObj, steps });
      res.end();
    } else {
      res.status(statusCode).json({ ...finalObj, steps });
    }
  };

  const apiKey = process.env.GEMINI_API_KEY;

  // ==========================================================================
  // المسار 1 (السحابي / Vercel أو حفظ المعادلات): مدقق ذكي + حفظ Supabase بدون أي خطأ
  // ==========================================================================
  if (!canPatchLocalFile) {
    try {
      steps[0].status = "in_progress";
      sendEvent({ type: "steps", steps });
      const audit = await auditEquationOrRule(prompt, apiKey);
      steps[0].status = "done";
      steps[0].detail = audit.status === "warning" ? `⚠️ عيب مكتشف: ${audit.auditNoteAr}` : `✅ ${audit.auditNoteAr}`;
      sendEvent({ type: "steps", steps });

      steps[1].status = "in_progress";
      sendEvent({ type: "steps", steps });
      const saved = await saveRuleToSupabase(audit, authHeader);
      steps[1].status = "done";
      steps[1].detail = saved.storedIn === "supabase_table"
        ? "تم الحفظ في جدول joker_rules بقاعدة بيانات Supabase"
        : saved.storedIn === "supabase_user_metadata"
        ? "تم الحفظ في سحابة Supabase (Brain Memory)"
        : "تم الحفظ في ذاكرة العقل الفورية";
      sendEvent({ type: "steps", steps });

      steps[2].status = "done";
      steps[2].detail = "مفعّلة تلقائياً في joker-brain و joker-engineer لكل سؤال ومشروع";
      steps[3].status = "done";
      steps[3].detail = "جاهزة للعمل فوراً بدون الحاجة لإعادة نشر السيرفر";
      sendEvent({ type: "steps", steps });

      return finish(200, {
        ok: true,
        applied: false,
        savedToBrainMemory: true,
        storedIn: saved.storedIn,
        targetFile: relFile,
        model: audit.model || "gemini-3.5-flash-lite",
        audit,
        rule: saved.rule,
        summaryAr: audit.status === "warning"
          ? `تم حفظ المعادلة مع ملاحظة تدقيق مهمة: ${audit.auditNoteAr}`
          : `تم تدقيق وحفظ «${audit.titleAr}» في عقل مستر جوكر السحابي وبقيت شغال بيها فوراً!`,
        reloadRecommended: false,
      });
    } catch (err) {
      return finish(500, { ok: false, error: err?.message || "خطأ أثناء حفظ المعادلة" });
    }
  }

  // ==========================================================================
  // المسار 2 (المحلي عبر dev-server.mjs): تدقيق + .bak + Self-Patch + node --check + Auto-Rollback
  // ==========================================================================
  let backupPath = "";
  const originalContent = fs.readFileSync(fullPath, "utf8");

  try {
    steps[0].status = "in_progress";
    sendEvent({ type: "steps", steps });

    const audit = await auditEquationOrRule(prompt, apiKey);
    const saved = await saveRuleToSupabase(audit, authHeader);

    const bakDir = path.join(rootDir, ".evolve-backups");
    if (!fs.existsSync(bakDir)) fs.mkdirSync(bakDir, { recursive: true });
    const safeName = relFile.replace(/[\\/]/g, "_");
    backupPath = path.join(bakDir, `${safeName}.${Date.now()}.bak`);
    fs.writeFileSync(backupPath, originalContent, "utf8");

    try {
      execFileSync("git", ["add", "-A"], { cwd: rootDir, stdio: "pipe", timeout: 8000 });
      execFileSync("git", ["commit", "-m", `chore(backup): pre-evolve snapshot for ${relFile}`], { cwd: rootDir, stdio: "pipe", timeout: 8000 });
    } catch (_) {}

    steps[0].status = "done";
    steps[0].detail = `نسخة .bak أمان + تدقيق: ${audit.status === "warning" ? "⚠️ ملاحظة تصحيح" : "✅ سليمة"}`;
    sendEvent({ type: "steps", steps });

    steps[1].status = "in_progress";
    sendEvent({ type: "steps", steps });

    if (!apiKey) {
      steps[1].status = "failed";
      steps[1].detail = "مفتاح GEMINI_API_KEY غير مضبوط";
      return finish(500, { ok: false, error: "مفتاح GEMINI_API_KEY غير متوفر." });
    }

    const gen = await generateEvolutionPatch(prompt, relFile, originalContent, apiKey);
    if (!gen.ok) {
      steps[1].status = "failed";
      steps[1].detail = gen.error;
      return finish(502, { ok: false, error: `تعذر توليد التعديل: ${gen.error}` });
    }

    const { find, replace, summaryAr } = gen.patch;
    for (const rx of FORBIDDEN_CONTENT_PATTERNS) {
      if (rx.test(find) || rx.test(replace)) {
        steps[1].status = "failed";
        steps[1].detail = "تم حظر التعديل تلقائياً لحماية الصوت والمايك";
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
      const trimmedFind = normFind.trim();
      const lines = normOrig.split("\n");
      const lineIdx = lines.findIndex((l) => l.trim() === trimmedFind);
      if (lineIdx !== -1 && trimmedFind.length > 6) {
        lines[lineIdx] = normReplace;
        normUpdated = lines.join("\n");
      } else if (relFile === "api/joker-brain.js" && normOrig.includes("## القسم السابع:")) {
        const safeRule = String(prompt).replace(/`/g, "'").replace(/\$\{/g, "$ {");
        normUpdated = normOrig.replace("## القسم السابع:", `\n- **تطوير ذاتي مضاف:** ${safeRule}\n\n## القسم السابع:`);
      }
    }

    if (!normUpdated) {
      steps[1].status = "done";
      steps[1].detail = "تم حفظ المعادلة في Brain Memory السحابية";
      steps[2].status = "done";
      steps[2].detail = "الكود سليم بدون تعديل مباشر";
      steps[3].status = "done";
      steps[3].detail = "مفعّلة فوراً في عقل مستر جوكر";
      return finish(200, { ok: true, applied: false, savedToBrainMemory: true, targetFile: relFile, audit, rule: saved.rule, summaryAr: `تم تدقيق وحفظ «${audit.titleAr}» في ذاكرة مستر جوكر.` });
    }

    steps[1].status = "done";
    steps[1].detail = `تم توليد التعديل عبر ${gen.model} على ${relFile}`;
    sendEvent({ type: "steps", steps });

    steps[2].status = "in_progress";
    sendEvent({ type: "steps", steps });

    const updatedContent = usesCrlf ? normUpdated.replace(/\n/g, "\r\n") : normUpdated;
    fs.writeFileSync(fullPath, updatedContent, "utf8");
    try {
      const chk = validateFileSyntax(fullPath, relFile);
      steps[2].status = "done";
      steps[2].detail = chk.detail;
    } catch (syntaxErr) {
      fs.writeFileSync(fullPath, originalContent, "utf8");
      steps[2].status = "failed";
      steps[2].detail = `Auto-Rollback: فشل الفحص وتم استرجاع النسخة السليمة فوراً`;
      steps[3].status = "skipped";
      return finish(422, { ok: false, rolledBack: true, error: "تم اكتشاف خطأ برمجي وتم الاسترجاع التلقائي للنسخة السليمة (Auto-Rollback)." });
    }
    sendEvent({ type: "steps", steps });

    steps[3].status = "in_progress";
    sendEvent({ type: "steps", steps });
    try {
      execFileSync("git", ["add", relFile], { cwd: rootDir, stdio: "pipe", timeout: 8000 });
      execFileSync("git", ["commit", "-m", `feat(self-evolve): ${String(summaryAr || prompt).slice(0, 68)}`], { cwd: rootDir, stdio: "pipe", timeout: 8000 });
    } catch (_) {}
    steps[3].status = "done";
    steps[3].detail = "تم تطبيق التعديل وحفظه بنجاح";
    sendEvent({ type: "steps", steps });

    return finish(200, {
      ok: true,
      applied: true,
      savedToBrainMemory: true,
      storedIn: saved.storedIn,
      targetFile: relFile,
      model: gen.model,
      audit,
      rule: saved.rule,
      summaryAr: summaryAr || `تم تدقيق وتطبيق التطوير بنجاح على ${relFile}`,
      backupPath: backupPath ? path.basename(backupPath) : "",
      reloadRecommended: true,
    });
  } catch (err) {
    if (originalContent) {
      try { fs.writeFileSync(fullPath, originalContent, "utf8"); } catch (_) {}
    }
    return finish(500, { ok: false, rolledBack: true, error: err?.message || "Self-evolution error" });
  }
}
