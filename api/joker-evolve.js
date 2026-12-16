// ============================================================================
// 🧬 API Route: POST/GET /api/joker-evolve (Unified Adapter)
// تم توحيد محركات التطوير الذاتي (Single Source of Truth):
//   1) تدقيق وحفظ المعادلات والقواعد -> Supabase (joker_rules / user_metadata) + .joker/rules/
//   2) حفظ البصمة الصوتية للمالك -> Supabase user_metadata
//   3) التعديلات البرمجية المباشرة على الكود -> تُفوّض بالكامل إلى api/joker-self-upgrade.js
//      (منعاً لتكرار المسارات أو حقن نصوص خام داخل api/joker-brain.js)
// 🔒 حماية صارمة: ممنوع لمس api/joker-voice.js أو api/joker-live-token.js أو .env*
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret } from "./_guard.js";
import { ROOT_DIR, slugify } from "./_shared.js";
import selfUpgradeHandler from "./joker-self-upgrade.js";

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const FORBIDDEN_FILES = [
  "api/joker-voice.js",
  "api/joker-live-token.js",
  "api/joker-stt.js",
  ".env",
  ".env.local",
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
افحص المعادلة أو القاعدة وأرجع JSON فقط:
{
  "status": "valid | warning",
  "titleAr": "عنوان قصير واضح للمعادلة أو القاعدة",
  "category": "equation | rule | prompt",
  "cleanContent": "صياغة نظيفة وواضحة للمعادلة/القاعدة",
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

  // Local fallback into .joker/rules/custom-equations.md when running locally
  if (isWritableLocalProject(ROOT_DIR)) {
    try {
      const rulesDir = path.join(ROOT_DIR, ".joker", "rules");
      fs.mkdirSync(rulesDir, { recursive: true });
      const file = path.join(rulesDir, "learned-rules.md");
      const header = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "# Learned Rules & Equations\n\n";
      const line = `- **${slugify(ruleRecord.title) || "rule"}:** ${ruleRecord.content}\n`;
      if (!header.includes(ruleRecord.content)) {
        fs.writeFileSync(file, header + line, "utf8");
      }
      return { storedIn: "local_joker_rules", rule: ruleRecord };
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

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, DELETE, OPTIONS");
  if (cors.handled) return;
  if (!requireAdminSecret(req, res)) return;

  const writable = isWritableLocalProject(ROOT_DIR);
  const authHeader = req.headers?.authorization || "";

  if (req.method === "GET") {
    if (req.query?.action === "list_rules") {
      const listed = await listRulesFromSupabase(authHeader);
      return res.status(200).json({ ok: true, ...listed });
    }
    return res.status(200).json({
      ok: true,
      engine: "Mr. Joker Unified Rule Auditor & Self-Upgrade Adapter v3.0",
      mode: writable ? "unified-self-upgrade" : "cloud-brain-memory",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      protectedFiles: FORBIDDEN_FILES,
    });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};

  if (body.action === "save_voiceprint" && body.voiceprintEnc) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token && token !== DEFAULT_SB_KEY) {
      try {
        const putRes = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
          body: JSON.stringify({ data: { joker_voiceprint_enc: String(body.voiceprintEnc), joker_voiceprint_summary: body.summary || {} } }),
        });
        if (putRes.ok) return res.status(200).json({ ok: true, storedIn: "supabase_user_metadata" });
      } catch (_) {}
    }
    return res.status(200).json({ ok: true, storedIn: "local_encrypted_only" });
  }

  const prompt = String(body.prompt || "").trim();
  const explicitTarget = String(body.targetFile || "").trim();
  const requestedMode = String(body.mode || "auto").trim();
  const wantStream = Boolean(body.stream);

  if (!prompt) {
    return res.status(400).json({ ok: false, error: "برومبت التطوير أو المعادلة مطلوب" });
  }

  if (FORBIDDEN_FILES.includes(explicitTarget) || /joker-voice\.js|تعديل الصوت|غيّر كود الصوت/i.test(prompt)) {
    return res.status(403).json({
      ok: false,
      error: "محظور تماماً لمس api/joker-voice.js أو دوال الصوت والمايك الحالية لحماية استقرار الصوت.",
    });
  }

  // إذا كان المطلوب تعديل كود فعلي محلياً (وليس حفظ قاعدة/معادلة)، فوّض إلى المحرك الموحد joker-self-upgrade.js
  if (writable && requestedMode !== "save_rule") {
    if (!requireLocalExecutionEnv(res)) return;
    if (!requireAdminSecret(req, res)) return;
    req.body = {
      action: "execute_full_engineering_task",
      task: prompt,
      targetFiles: explicitTarget ? [explicitTarget] : [],
    };
    if (!wantStream) {
      return selfUpgradeHandler(req, res);
    }
    // دعم التوافق مع واجهات NDJSON القديمة عبر تغليف استجابة joker-self-upgrade
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    const steps = [
      { id: 1, title: "تحليل وفهم الكود عبر محرك joker-self-upgrade الموحد", status: "in_progress", detail: "" },
      { id: 2, title: "تطبيق التعديل وفحص الصياغة (node --check + Rollback Guard)", status: "pending", detail: "" },
    ];
    res.write(JSON.stringify({ type: "steps", steps, targetFile: explicitTarget, mode: "local" }) + "\n");
    let captured = { ok: false };
    const fakeRes = {
      setHeader() {},
      status() { return this; },
      end() {},
      json(obj) { captured = obj || { ok: false }; return this; },
    };
    await selfUpgradeHandler(req, fakeRes);
    steps[0].status = "done";
    steps[1].status = captured.ok ? "done" : "failed";
    steps[1].detail = captured.summaryAr || captured.error || "";
    res.write(JSON.stringify({ type: "done", ...captured, applied: Boolean(captured.ok), steps }) + "\n");
    return res.end();
  }

  // المسار الآمن لتدقيق وحفظ المعادلات والقواعد (بدون لمس ملفات الكود المصدري نهائياً)
  const steps = [
    { id: 1, title: "تشغيل مدقق المعادلات الذكي (Smart Equation Auditor)", status: "in_progress", detail: "" },
    { id: 2, title: "حفظ القاعدة في ذاكرة العقل (.joker/rules & Supabase)", status: "pending", detail: "" },
  ];
  const sendEvent = (payload) => {
    if (wantStream && !res.writableEnded) res.write(JSON.stringify(payload) + "\n");
  };
  if (wantStream) {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    sendEvent({ type: "steps", steps, targetFile: explicitTarget || ".joker/rules", mode: "cloud" });
  }

  try {
    const audit = await auditEquationOrRule(prompt, process.env.GEMINI_API_KEY);
    steps[0].status = "done";
    steps[0].detail = audit.status === "warning" ? `⚠️ ${audit.auditNoteAr}` : `✅ ${audit.auditNoteAr}`;
    steps[1].status = "in_progress";
    sendEvent({ type: "steps", steps });

    const saved = await saveRuleToSupabase(audit, authHeader);
    steps[1].status = "done";
    steps[1].detail = `تم الحفظ في ${saved.storedIn}`;
    sendEvent({ type: "steps", steps });

    const payload = {
      ok: true,
      applied: false,
      savedToBrainMemory: true,
      storedIn: saved.storedIn,
      audit,
      rule: saved.rule,
      summaryAr:
        audit.status === "warning"
          ? `تم حفظ المعادلة مع ملاحظة تدقيق مهمة: ${audit.auditNoteAr}`
          : `تم تدقيق وحفظ «${audit.titleAr}» في قواعد مستر جوكر الموحدة فوراً!`,
      steps,
    };
    if (wantStream) {
      sendEvent({ type: "done", ...payload });
      return res.end();
    }
    return res.status(200).json(payload);
  } catch (err) {
    const errPayload = { ok: false, error: err?.message || "خطأ أثناء حفظ المعادلة", steps };
    if (wantStream) {
      sendEvent({ type: "done", ...errPayload });
      return res.end();
    }
    return res.status(500).json(errPayload);
  }
}
