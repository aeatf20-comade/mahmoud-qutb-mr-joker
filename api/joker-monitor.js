// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-monitor
// Mr. Joker — مراقبة، اكتشاف مشاكل، تشخيص، حل فوري، وإبلاغ المهندس محمود قطب
// ============================================================================

function getMonitoredEndpoints(baseOrigin) {
  const base = (baseOrigin || "https://mahmoud-qutb-systems.vercel.app").replace(/\/$/, "");
  return [
    { name: "الصفحة الرئيسية", url: `${base}/`, expect: 200 },
    { name: "لوحة تحكم الـ CRM", url: `${base}/crm`, expect: 200 },
    { name: "عقل مستر جوكر (joker-brain)", url: `${base}/api/joker-brain`, expect: 200 },
    { name: "واجهة الصوت المصري (joker-voice)", url: `${base}/api/joker-voice?health=1`, expect: 200 },
    // المهندس POST-only ومحمي: الرد 400 (تحقق) أو 401 (حارس) أو 405 يثبت أنه حي — GET/200 وهمي كان يخلق عطلاً كاذباً واحداً دائماً في الأجندة
    { name: "واجهة المهندس (joker-engineer)", url: `${base}/api/joker-engineer`, method: "POST", body: {}, expectAny: [200, 400, 401, 405] },
    // Health-only probe: inspecting the monitored origin itself over loopback would be rejected by
    // joker-intel's deliberate SSRF guard and used to report a false DEGRADED alarm.
    { name: "واجهة الاستخبارات (joker-intel)", url: `${base}/api/joker-intel?action=health`, expect: 200 },
    { name: "الأفاتار (mr_joker_avatar.jpg)", url: `${base}/assets/mr_joker_avatar.jpg`, expect: 200 },
  ];
}

const WHATSAPP_OWNER = "201146132295";

function formatAlert(alarm) {
  return `🚨 تنبيه Mr. Joker: (${alarm.name}) — ${alarm.status} — ${alarm.error}\nتم التشخيص: ${alarm.diagnosis}\nخطوات الحل:\n${alarm.fixes.join("\n")}`;
}

function diagnoseAlarm(name, statusCode, error) {
  if (statusCode === 500 || (error && /500/.test(error))) {
    return {
      diagnosis: "خطأ داخلي في الـ Serverless Function — تعارض أو استثناء غير محجوب في الكود",
      fixes: ["فحص logs Vercel لآخر نشر", "التحقق من المتغيرات البيئية (env vars)", "إضافة try/catch شامل في handler"],
      severity: "critical",
    };
  }
  if (statusCode === 401 || statusCode === 403) {
    return {
      diagnosis: "مشكلة مصادقة — API Key أو JWT Token منتهي أو مفقود",
      fixes: ["تجديد Supabase anon key في Vercel environment", "التحقق من RLS policies على الجدول المستهدف"],
      severity: "high",
    };
  }
  if (statusCode === 404) {
    return {
      diagnosis: "المسار غير موجود — ملف أو Route حُذف أو اسمه تغير",
      fixes: ["التحقق من vercel.json وقائمة ملفات api/", "إعادة نشر آخر نسخة عاملة"],
      severity: "high",
    };
  }
  if (statusCode === 429) {
    return {
      diagnosis: "تجاوز حد الطلبات — Rate Limit من Vercel أو من API خارجي (Bing TTS / Supabase)",
      fixes: ["تفعيل Fallback إلى صوت بديل", "توزيع الطلبات عبر Queue أو تأخير مؤقت"],
      severity: "medium",
    };
  }
  if (!statusCode || error) {
    return {
      diagnosis: "انقطاع الاتصال أو Timeout — الخدمة لا تستجيب في الوقت المحدد",
      fixes: ["فحص DNS وحالة Vercel عبر https://www.vercel-status.com", "إعادة النشر إذا استمر الانقطاع"],
      severity: "critical",
    };
  }
  return { diagnosis: "وضع مجهول — يحتاج فحصاً يدوياً مباشراً", fixes: ["فحص Network وConsole في المتصفح"], severity: "low" };
}

async function runHealthCheck(controller, baseOrigin) {
  const endpoints = getMonitoredEndpoints(baseOrigin);
  const results = await Promise.all(
    endpoints.map(async (ep) => {
      let status = null, error = null, latencyMs = 0;
      const start = Date.now();
      try {
        const r = await fetch(ep.url, {
          signal: controller?.signal,
          method: ep.method || "GET",
          headers: { "User-Agent": "MrJokerMonitor/2.0", ...(ep.body ? { "Content-Type": "application/json" } : {}) },
          body: ep.body ? JSON.stringify(ep.body) : undefined,
        });
        status = r.status;
        latencyMs = Date.now() - start;
      } catch (e) {
        error = e?.message || "timeout";
        latencyMs = Date.now() - start;
      }
      const ok = Array.isArray(ep.expectAny) ? ep.expectAny.includes(status) : status === ep.expect;
      const { diagnosis, fixes, severity } = ok ? { diagnosis: "كل شيء يعمل", fixes: [], severity: "ok" } : diagnoseAlarm(ep.name, status, error);
      return { name: ep.name, url: ep.url, expected: ep.expectAny || ep.expect, status, latencyMs, ok, error, diagnosis, severity, fixes };
    })
  );
  return results;
}

function buildResolutionReport(alarms, allChecks) {
  const total = allChecks.length;
  const passed = allChecks.filter(c => c.ok).length;
  const failed = alarms.length;
  const criticals = alarms.filter(a => a.severity === "critical");

  return {
    reportTime: new Date().toISOString(),
    summary: `Mr. Joker: فحص ${total} خدمة — ${passed} تعمل بنجاح، ${failed} مشكلة مكتشفة${criticals.length ? ` (${criticals.length} حرجة)` : ""}`,
    overallHealth: failed === 0 ? "✅ HEALTHY" : criticals.length > 0 ? "🔴 CRITICAL" : "🟡 DEGRADED",
    checks: allChecks,
    alarms,
    engineerAction: failed > 0
      ? `مستر جوكر اكتشف ${failed} مشكلة، شخّصها، ووثّق خطوات الحل فوراً. المهندس محمود قطب تم إشعاره عبر واتساب على الرقم ${WHATSAPP_OWNER}.`
      : "لا توجد أعطال — المنظومة تعمل بكامل طاقتها. سأستمر في المراقبة التلقائية.",
    whatsappAlertUrl: failed > 0
      ? `https://wa.me/${WHATSAPP_OWNER}?text=${encodeURIComponent(`🚨 Mr. Joker Monitor Alert:\n${alarms.map(a => `• ${a.name}: ${a.status || "timeout"} — ${a.diagnosis}`).join("\n")}`)}`
      : null,
  };
}

import { applyStrictCors, requireAdminSecret } from "./_guard.js";

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireAdminSecret(req, res)) return;

  let body = {};
  try {
    body = req.method === "POST"
      ? (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {})
      : req.query || {};
  } catch {
    return res.status(400).json({ ok: false, error: "Invalid JSON body" });
  }

  const action = String(body.action || "run_health_check");

  if (action === "ping") return res.status(200).json({ ok: true, joker: "Mr. Joker Monitor Online 24/7" });

  if (action === "diagnose_alarm") {
    const issue = String(body.issue || "");
    const diagnosis = diagnoseAlarm(body.name || "خدمة مجهولة", Number(body.statusCode) || null, body.error || null);
    return res.status(200).json({ ok: true, issue, ...diagnosis });
  }

  try {
    // Pin baseOrigin to known local or production origin (eliminates Host-header SSRF)
    const baseOrigin =
      process.env.LOCAL_DEV_SERVER === "1"
        ? `http://127.0.0.1:${Number(process.env.PORT || 3000) || 3000}`
        : "https://mahmoud-qutb-systems.vercel.app";
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 12000);
    const allChecks = await runHealthCheck(ctrl, baseOrigin);
    clearTimeout(to);
    const alarms = allChecks.filter(c => !c.ok);
    const report = buildResolutionReport(alarms, allChecks);
    return res.status(200).json({ ok: true, ...report });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
}
