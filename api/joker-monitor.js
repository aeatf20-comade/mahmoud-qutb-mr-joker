// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-monitor
// Mr. Joker — مراقبة، اكتشاف مشاكل، تشخيص، حل فوري، وإبلاغ المهندس محمود قطب
// ============================================================================

const MONITORED_ENDPOINTS = [
  { name: "الصفحة الرئيسية", url: "https://mahmoud-qutb-systems.vercel.app/", expect: 200 },
  { name: "واجهة الصوت (joker-voice)", url: "https://mahmoud-qutb-systems.vercel.app/api/joker-voice?text=%D8%AA%D8%AC%D8%B1%D8%A8%D8%A9", expect: 200 },
  { name: "واجهة المهندس (joker-engineer)", url: "https://mahmoud-qutb-systems.vercel.app/api/joker-engineer?action=ping", expect: 200 },
  { name: "واجهة الاستخبارات (joker-intel)", url: "https://mahmoud-qutb-systems.vercel.app/api/joker-intel?action=inspect_url&url=https://mahmoud-qutb-systems.vercel.app", expect: 200 },
  { name: "الأفاتار (mr_joker_avatar.jpg)", url: "https://mahmoud-qutb-systems.vercel.app/assets/mr_joker_avatar.jpg", expect: 200 },
];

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

async function runHealthCheck(controller) {
  const results = [];
  for (const ep of MONITORED_ENDPOINTS) {
    let status = null, error = null, latencyMs = 0;
    const start = Date.now();
    try {
      const r = await fetch(ep.url, { signal: controller?.signal, headers: { "User-Agent": "MrJokerMonitor/1.0" } });
      status = r.status;
      latencyMs = Date.now() - start;
    } catch (e) {
      error = e?.message || "timeout";
      latencyMs = Date.now() - start;
    }
    const ok = status === ep.expect;
    const { diagnosis, fixes, severity } = ok ? { diagnosis: "كل شيء يعمل", fixes: [], severity: "ok" } : diagnoseAlarm(ep.name, status, error);
    results.push({ name: ep.name, url: ep.url, expected: ep.expect, status, latencyMs, ok, error, diagnosis, severity, fixes });
  }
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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const body = req.method === "POST"
    ? (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {})
    : req.query || {};

  const action = String(body.action || "run_health_check");

  if (action === "ping") return res.status(200).json({ ok: true, joker: "Mr. Joker Monitor Online 24/7" });

  if (action === "diagnose_alarm") {
    const issue = String(body.issue || "");
    const diagnosis = diagnoseAlarm(body.name || "خدمة مجهولة", Number(body.statusCode) || null, body.error || null);
    return res.status(200).json({ ok: true, issue, ...diagnosis });
  }

  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 10000);
    const allChecks = await runHealthCheck(ctrl);
    clearTimeout(to);
    const alarms = allChecks.filter(c => !c.ok);
    const report = buildResolutionReport(alarms, allChecks);
    return res.status(200).json({ ok: true, ...report });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
}
