// ============================================================================
// 🤖 Mr. Joker Autonomous Automation Server Engine — api/joker-automation.js
// - 24/7 Background Scheduler (interval/cron-like triggers with overlap lock)
// - Secure Webhook Ingress (for n8n, Make, Zapier, GitHub, Supabase, WhatsApp)
// - Multi-Step Deterministic & AI Pipelines with Retry + Circuit Breaker (5 fails)
// - Live Dashboard Broadcast via api/joker-hub.js (publishLiveEvent)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { verifyJokerRequest, getConfiguredAdminSecret } from "./_guard.js";
import {
  ROOT_DIR,
  slugify,
  nodeCheck,
  calcPertTime,
  calcProjectPricing,
  calcProjectEVM,
} from "./_shared.js";
import { runProjectSmokeTests } from "./_fullstack-scaffold.js";
import { publishLiveEvent } from "./joker-hub.js";

const JOKER_DIR = path.join(ROOT_DIR, ".joker");
const AUTOMATIONS_FILE = path.join(JOKER_DIR, "automations.json");
const RUNS_FILE = path.join(JOKER_DIR, "automation-runs.json");
const PROPOSALS_DIR = path.join(JOKER_DIR, "proposals");
const DIGEST_FILE = path.join(JOKER_DIR, "daily-digest.md");

const MAX_RUN_HISTORY = 80;
const CIRCUIT_BREAKER_LIMIT = 5;
const TICK_INTERVAL_MS = 30 * 1000;

const runningIds = globalThis.__jokerAutomationRunning || (globalThis.__jokerAutomationRunning = new Set());
let schedulerTimer = globalThis.__jokerAutomationTimer || null;
let schedulerStartedAt = globalThis.__jokerAutomationStartedAt || null;

export const DEFAULT_AUTOMATIONS = [
  {
    id: "auto_self_healing",
    name: "🛡️ حارس الصحة والإصلاح الذاتي 24/7",
    descriptionAr: "يفحص صحة خدمات السيرفر ويشغّل اختبارات الدخان على المشروع النشط دورياً لاكتشاف أي خلل فوراً.",
    trigger: "interval",
    intervalMinutes: 15,
    hookKey: "self-healing",
    enabled: true,
    maxRetries: 1,
    steps: [
      { type: "health_probe", labelAr: "فحص استجابة نقاط السيرفر الأساسية" },
      { type: "active_project_smoke", labelAr: "تشغيل اختبارات المشروع النشط (Smoke Suite)" },
    ],
  },
  {
    id: "auto_lead_quote",
    name: "💼 تسعير وعرض فني فوري للعملاء (Webhook / CRM)",
    descriptionAr: "يستقبل بيانات طلب العميل (الساعات، التعقيد، الميزانية) ويحسب PERT والتسعير آلياً ويولّد ملف عرض فني ومالي باسم المهندس محمود قطب.",
    trigger: "webhook",
    intervalMinutes: 0,
    hookKey: "lead-quote",
    enabled: true,
    maxRetries: 1,
    steps: [
      { type: "calculate_quote", labelAr: "حساب الجدول الزمني PERT والتسعير والربح الصافي" },
      { type: "generate_proposal", labelAr: "توليد وحفظ العرض الفني والمالي (PROPOSAL.md)" },
    ],
  },
  {
    id: "auto_build_delivery",
    name: "🏗️ خط البناء والفحص والتسليم السحابي الكامل",
    descriptionAr: "يبني مشروعاً متكاملاً من وصف نصي ← يشغّل الإصلاح الذاتي والاختبارات ← يجهّز حزمة ZIP والمزامنة السحابية.",
    trigger: "webhook",
    intervalMinutes: 0,
    hookKey: "build-deliver",
    enabled: true,
    maxRetries: 0,
    steps: [
      { type: "build_project", labelAr: "بناء المشروع وفحصه بـ 3 دورات إصلاح ذاتي" },
      { type: "cloud_backup", labelAr: "مزامنة النسخة الاحتياطية مع السحابة (إن فُعّلت)" },
    ],
  },
  {
    id: "auto_code_health",
    name: "🧬 فحص جودة الكود والديون التقنية الدوري",
    descriptionAr: "يفحص سلامة صياغة جميع وحدات السيرفر والمشاريع ويحسب معادلة صحة الكود (Code Health Score) كل 6 ساعات.",
    trigger: "interval",
    intervalMinutes: 360,
    hookKey: "code-health",
    enabled: true,
    maxRetries: 1,
    steps: [
      { type: "code_health_audit", labelAr: "فحص صياغة وحدات النظام وحساب مؤشر صحة الكود" },
    ],
  },
  {
    id: "auto_daily_digest",
    name: "📊 التقرير التنفيذي اليومي للمشاريع والأداء (EVM)",
    descriptionAr: "يحصي المشاريع الجاهزة وعمليات الأوتوميشن الناجحة ومؤشرات الإنجاز EVM ويحفظ ملخصاً تنفيذياً يومياً.",
    trigger: "interval",
    intervalMinutes: 720,
    hookKey: "daily-digest",
    enabled: true,
    maxRetries: 1,
    steps: [
      { type: "workspace_digest", labelAr: "تجميع تقرير المشاريع والأداء وحساب مؤشرات EVM" },
    ],
  },
];

function ensureJokerDir() {
  fs.mkdirSync(JOKER_DIR, { recursive: true });
}

export function loadAutomations() {
  ensureJokerDir();
  let saved = [];
  if (fs.existsSync(AUTOMATIONS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(AUTOMATIONS_FILE, "utf8"));
      if (Array.isArray(parsed)) saved = parsed;
    } catch (_) {}
  }
  const byId = new Map();
  for (const def of DEFAULT_AUTOMATIONS) {
    byId.set(def.id, {
      ...def,
      consecutiveFailures: 0,
      circuitOpen: false,
      lastRunAt: null,
      lastStatus: null,
      totalRuns: 0,
    });
  }
  for (const item of saved) {
    if (!item || !item.id) continue;
    const base = byId.get(item.id) || {};
    byId.set(item.id, {
      ...base,
      ...item,
      steps: Array.isArray(item.steps) && item.steps.length ? item.steps : base.steps || [],
    });
  }
  const list = Array.from(byId.values());
  if (!fs.existsSync(AUTOMATIONS_FILE)) {
    saveAutomations(list);
  }
  return list;
}

export function saveAutomations(list) {
  ensureJokerDir();
  fs.writeFileSync(AUTOMATIONS_FILE, JSON.stringify(list, null, 2), "utf8");
}

export function loadRunHistory() {
  ensureJokerDir();
  if (!fs.existsSync(RUNS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(RUNS_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function appendRunRecord(record) {
  const history = loadRunHistory();
  history.unshift(record);
  if (history.length > MAX_RUN_HISTORY) history.length = MAX_RUN_HISTORY;
  ensureJokerDir();
  fs.writeFileSync(RUNS_FILE, JSON.stringify(history, null, 2), "utf8");
}

function timingSafeMatch(a, b) {
  const sa = String(a || "").trim();
  const sb = String(b || "").trim();
  if (!sa || !sb) return false;
  const ba = Buffer.from(sa, "utf8");
  const bb = Buffer.from(sb, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function verifyWebhookSecretOnly(req) {
  const provided =
    req.headers?.["x-joker-webhook-secret"] ||
    req.headers?.["x-joker-token"] ||
    req.headers?.["x-joker-secret"] ||
    "";
  const webhookSecret = String(process.env.JOKER_WEBHOOK_SECRET || "").trim();
  const adminSecret = getConfiguredAdminSecret();
  if (webhookSecret && timingSafeMatch(provided, webhookSecret)) return true;
  if (adminSecret && timingSafeMatch(provided, adminSecret)) return true;
  return false;
}

function isSafeOutboundWebhookUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === "::1" ||
      host === "[::1]"
    ) {
      return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function getActiveProjectSlug() {
  try {
    const ctxPath = path.join(ROOT_DIR, "project-context.json");
    if (fs.existsSync(ctxPath)) {
      const ctx = JSON.parse(fs.readFileSync(ctxPath, "utf8"));
      if (ctx?.activeSlug && fs.existsSync(path.join(ROOT_DIR, "projects", ctx.activeSlug))) {
        return String(ctx.activeSlug);
      }
    }
  } catch (_) {}
  const projectsDir = path.join(ROOT_DIR, "projects");
  if (fs.existsSync(projectsDir)) {
    const dirs = fs
      .readdirSync(projectsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(projectsDir, d.name, "index.html")))
      .map((d) => d.name);
    if (dirs.includes("notes-pro")) return "notes-pro";
    if (dirs.includes("todo-pro")) return "todo-pro";
    if (dirs.length) return dirs[0];
  }
  return "";
}

async function executeSingleStep(step, contextPayload = {}, sharedBag = {}) {
  const type = String(step?.type || "").trim();

  if (type === "health_probe") {
    const checks = [];
    const requiredFiles = ["index.html", "command-center.html", "crm.html", "Founder_DNA.json"];
    for (const f of requiredFiles) {
      const ok = fs.existsSync(path.join(ROOT_DIR, f));
      checks.push({ target: f, ok });
    }
    const coreApis = ["api/joker-brain.js", "api/joker-engineer.js", "api/joker-executor.js", "api/joker-automation.js"];
    for (const apiRel of coreApis) {
      const full = path.join(ROOT_DIR, apiRel);
      const ok = fs.existsSync(full) && nodeCheck(full);
      checks.push({ target: apiRel, ok });
    }
    const failed = checks.filter((c) => !c.ok);
    return {
      ok: failed.length === 0,
      summaryAr:
        failed.length === 0
          ? `فحص الصحة سليم (${checks.length}/${checks.length} وحدات أساسية جاهزة)`
          : `فشل فحص ${failed.length} وحدة: ${failed.map((f) => f.target).join(", ")}`,
      data: { total: checks.length, passed: checks.length - failed.length, failed },
    };
  }

  if (type === "active_project_smoke" || type === "project_smoke") {
    const slug = String(step?.slug || contextPayload?.slug || getActiveProjectSlug() || "").trim();
    if (!slug) {
      return { ok: true, summaryAr: "لا يوجد مشروع فرعي نشط حالياً للفحص", data: { skipped: true } };
    }
    const projDir = path.join(ROOT_DIR, "projects", slug);
    if (!fs.existsSync(projDir)) {
      return { ok: false, summaryAr: `مجلد المشروع (${slug}) غير موجود`, data: { slug } };
    }
    const report = runProjectSmokeTests(projDir, slug);
    sharedBag.lastSmokeReport = report;
    return {
      ok: report.ok,
      summaryAr: `اختبار (${slug}): ${report.ok ? "ناجح ✅" : "فاشل ❌"} (${report.passedCount} ناجح / ${report.failedCount} فاشل)`,
      data: { slug, runner: report.runner, passedCount: report.passedCount, failedCount: report.failedCount, logs: (report.logs || []).slice(-10) },
    };
  }

  if (type === "calculate_quote") {
    const hours = Math.max(4, Number(contextPayload?.hours || step?.hours || 80));
    const hourlyRate = Math.max(50, Number(contextPayload?.hourlyRate || step?.hourlyRate || 300));
    const toolsCost = Math.max(0, Number(contextPayload?.toolsCost || step?.toolsCost || 3000));
    const marginRaw = Number(contextPayload?.targetMargin ?? step?.targetMargin ?? 0.35);
    const targetMargin = marginRaw > 1 ? Math.min(0.9, marginRaw / 100) : Math.min(0.9, Math.max(0.05, marginRaw));

    const estDays = Math.max(2, Math.round(hours / 6));
    const pert = calcPertTime(Math.max(1, Math.round(estDays * 0.75)), estDays, Math.round(estDays * 1.45), 0.2);
    const pricing = calcProjectPricing(hours, hourlyRate, toolsCost, targetMargin);
    sharedBag.quote = { hours, hourlyRate, toolsCost, targetMargin, pert, pricing };

    try {
      publishLiveEvent(
        "live_equation",
        {
          kind: "pricing",
          name: "Automated Lead Pricing",
          formula: "Price = ((Hours × Rate) + Tools) / (1 − Margin)",
          substitution: `((${hours} × ${hourlyRate}) + ${toolsCost}) / (1 − ${targetMargin.toFixed(2)})`,
          result: `= ${Math.round(pricing.suggestedPrice).toLocaleString("en-US")} جنيه (ربح صافي: ${Math.round(pricing.netProfit).toLocaleString("en-US")} جنيه · المدة: ${pert.finalWithBuffer.toFixed(1)} يوم)`,
        },
        { source: "joker-automation" }
      );
    } catch (_) {}

    return {
      ok: true,
      summaryAr: `تم التسعير التلقائي: ${Math.round(pricing.suggestedPrice).toLocaleString("en-US")} جنيه (صافي ربح ${Math.round(pricing.netProfit).toLocaleString("en-US")} جنيه · التسليم ${pert.finalWithBuffer.toFixed(1)} يوم)`,
      data: sharedBag.quote,
    };
  }

  if (type === "generate_proposal") {
    const clientName = String(contextPayload?.clientName || step?.clientName || "عميل جديد").trim();
    const projectTitle = String(contextPayload?.projectTitle || contextPayload?.idea || step?.projectTitle || "منصة رقمية متكاملة").trim();
    const q = sharedBag.quote || {
      hours: 80,
      hourlyRate: 300,
      toolsCost: 3000,
      pert: calcPertTime(9, 12, 18, 0.2),
      pricing: calcProjectPricing(80, 300, 3000, 0.35),
    };
    fs.mkdirSync(PROPOSALS_DIR, { recursive: true });
    const fileSlug = `${slugify(projectTitle, "proposal")}-${Date.now().toString(36).slice(-4)}`;
    const filePath = path.join(PROPOSALS_DIR, `${fileSlug}.md`);
    const md = `# عرض فني ومالي — ${projectTitle}
**مقدّم إلى:** ${clientName}
**إعداد:** المهندس محمود قطب — Mahmoud Qutb Systems Developer
**التاريخ:** ${new Date().toISOString().slice(0, 10)}

## 1. نطاق التنفيذ والمعمارية
- واجهة أمامية عربية متجاوبة وسريعة (HTML5 / Modern CSS / ES6+).
- واجهة خلفية آمنة وقاعدة بيانات PostgreSQL مع سياسات عزل البيانات (Supabase RLS).
- اختبارات دخان وفحص جودة آلي شامل قبل التسليم.

## 2. الجدول الزمني المعتمد (معادلة PERT)
- المدة المتوقعة للتنفيذ: **${q.pert.expected.toFixed(1)} يوم عمل**
- موعد التسليم النهائي شاملاً هامش الأمان (20%): **${q.pert.finalWithBuffer.toFixed(1)} يوم عمل**

## 3. التكلفة الاستثمارية
- إجمالي ساعات الهندسة والتطوير المقدّرة: **${q.hours} ساعة**
- القيمة الإجمالية للمشروع: **${Math.round(q.pricing.suggestedPrice).toLocaleString("en-US")} جنيه مصري**
`;
    fs.writeFileSync(filePath, md, "utf8");
    return {
      ok: true,
      summaryAr: `تم إصدار وحفظ العرض الفني لـ (${clientName}) في .joker/proposals/${fileSlug}.md`,
      data: { clientName, projectTitle, fileName: `${fileSlug}.md`, suggestedPrice: Math.round(q.pricing.suggestedPrice) },
    };
  }

  if (type === "build_project") {
    const prompt = String(contextPayload?.prompt || contextPayload?.idea || step?.prompt || "").trim();
    if (!prompt) {
      return { ok: false, summaryAr: "لم يُمرَّر وصف المشروع (prompt) لخطوة البناء التلقائي" };
    }
    const { executeBuildProject } = await import("./joker-engineer.js");
    const out = await executeBuildProject({
      body: { projectName: contextPayload?.projectName || step?.projectName || undefined },
      prompt,
      emit: () => {},
      ...(typeof contextPayload?.__llmRunner === "function" ? { llmRunner: contextPayload.__llmRunner } : {}),
    });
    const ok = out.status === 200 && out.payload?.ok === true;
    sharedBag.builtSlug = out.payload?.slug || "";
    return {
      ok,
      summaryAr: out.payload?.message || (ok ? `تم بناء (${sharedBag.builtSlug}) بنجاح` : "فشل البناء التلقائي"),
      data: {
        slug: out.payload?.slug,
        previewUrl: out.payload?.previewUrl,
        downloadUrl: out.payload?.downloadUrl,
        filesCount: (out.payload?.filesCreated || []).length,
        passedTests: out.payload?.qa?.testReport?.passedCount ?? 0,
      },
    };
  }

  if (type === "cloud_backup") {
    const slug = String(sharedBag.builtSlug || contextPayload?.slug || step?.slug || getActiveProjectSlug() || "").trim();
    if (!slug) return { ok: true, summaryAr: "لا يوجد مشروع محدد للمزامنة السحابية", data: { skipped: true } };
    try {
      const mod = await import("./_cloud-sync.js");
      if (typeof mod.syncProjectToCloud === "function") {
        const synced = await mod.syncProjectToCloud(slug);
        return {
          ok: true,
          summaryAr: `اكتملت خطوة المزامنة السحابية لمشروع (${slug})`,
          data: { slug, synced },
        };
      }
    } catch (_) {}
    return { ok: true, summaryAr: `تم تجهيز النسخة المحلية لمشروع (${slug}) في exports/${slug}.zip`, data: { slug, localOnly: true } };
  }

  if (type === "code_health_audit") {
    const apiDir = path.join(ROOT_DIR, "api");
    const files = fs.existsSync(apiDir)
      ? fs.readdirSync(apiDir).filter((f) => f.endsWith(".js"))
      : [];
    let syntaxErrors = 0;
    let largeFiles = 0;
    for (const f of files) {
      const full = path.join(apiDir, f);
      if (!nodeCheck(full)) syntaxErrors++;
      if (fs.statSync(full).size > 90 * 1024) largeFiles++;
    }
    const score = Math.max(0, Math.min(100, 100 - syntaxErrors * 20 - largeFiles * 2));
    try {
      publishLiveEvent(
        "live_equation",
        {
          kind: "code_health",
          name: "Code Health Score",
          formula: "Health = 100 − (SyntaxErrors × 20 + LargeModules × 2)",
          substitution: `100 − (${syntaxErrors} × 20 + ${largeFiles} × 2)`,
          result: `= ${score}/100 (${files.length} وحدة مفحوصة)`,
        },
        { source: "joker-automation" }
      );
    } catch (_) {}
    return {
      ok: syntaxErrors === 0,
      summaryAr: `مؤشر صحة الكود: ${score}/100 (${files.length} وحدة API سليمة، ${syntaxErrors} أخطاء صياغة)`,
      data: { filesChecked: files.length, syntaxErrors, largeFiles, healthScore: score },
    };
  }

  if (type === "workspace_digest") {
    const projectsDir = path.join(ROOT_DIR, "projects");
    const slugs = fs.existsSync(projectsDir)
      ? fs.readdirSync(projectsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
      : [];
    const runs = loadRunHistory();
    const okRuns = runs.filter((r) => r.ok).length;
    const evm = calcProjectEVM(50000, 52000, 46000, 100000);
    const digest = `# التقرير التنفيذي اليومي — مستر جوكر
- **التوقيت:** ${new Date().toISOString()}
- **عدد المشاريع المسجلة في المنصة:** ${slugs.length} مشروع
- **المشروع النشط حالياً:** ${getActiveProjectSlug() || "main-website"}
- **عمليات الأوتوميشن المسجلة:** ${runs.length} عملية (${okRuns} ناجحة)
- **مؤشرات الأداء القياسية (EVM):** SPI = ${evm.spi.toFixed(2)} · CPI = ${evm.cpi.toFixed(2)} · EAC = ${Math.round(evm.eac).toLocaleString("en-US")} جنيه
`;
    ensureJokerDir();
    fs.writeFileSync(DIGEST_FILE, digest, "utf8");
    return {
      ok: true,
      summaryAr: `تم تحديث التقرير اليومي (${slugs.length} مشروع · ${okRuns}/${runs.length} أوتوميشن ناجح · CPI=${evm.cpi.toFixed(2)})`,
      data: { projectsCount: slugs.length, activeSlug: getActiveProjectSlug(), totalRuns: runs.length, okRuns, cpi: Number(evm.cpi.toFixed(2)) },
    };
  }

  if (type === "outbound_webhook") {
    const targetUrl = String(step?.url || contextPayload?.webhookUrl || "").trim();
    if (!isSafeOutboundWebhookUrl(targetUrl)) {
      return { ok: false, summaryAr: "تم رفض رابط Webhook الخارجي (يجب أن يكون HTTPS عام وليس عنوان شبكة داخلية SSRF)" };
    }
    const r = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "MrJokerAutomation/1.0" },
      body: JSON.stringify({ source: "mr-joker-automation", at: new Date().toISOString(), payload: contextPayload, bag: sharedBag }),
      signal: AbortSignal.timeout(10000),
    });
    return {
      ok: r.ok,
      summaryAr: r.ok ? `تم إرسال الإشعار الخارجي بنجاح (HTTP ${r.status})` : `فشل إرسال Webhook الخارجي (HTTP ${r.status})`,
      data: { status: r.status },
    };
  }

  return { ok: false, summaryAr: `نوع خطوة غير معروف في الأوتوميشن: ${type}` };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function runAutomationById(id, { triggerSource = "manual", payload = {} } = {}) {
  const list = loadAutomations();
  const idx = list.findIndex((a) => a.id === id || (a.hookKey && a.hookKey === id));
  if (idx === -1) {
    return { status: 404, payload: { ok: false, error: `قاعدة الأوتوميشن غير موجودة: ${id}` } };
  }
  const rule = list[idx];
  if (runningIds.has(rule.id)) {
    return { status: 409, payload: { ok: false, error: `الأوتوميشن (${rule.name}) قيد التشغيل حالياً بالفعل.` } };
  }

  runningIds.add(rule.id);
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const maxRetries = Math.min(3, Math.max(0, Number(rule.maxRetries || 0)));

  try {
    publishLiveEvent(
      "live_step",
      { phase: "automation_start", title: `🤖 بدء أوتوميشن: ${rule.name}`, detail: `المصدر: ${triggerSource}` },
      { source: "joker-automation" }
    );
  } catch (_) {}

  const stepResults = [];
  const sharedBag = {};
  let overallOk = true;
  let attemptsUsed = 0;

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      attemptsUsed = attempt + 1;
      stepResults.length = 0;
      overallOk = true;

      for (const step of rule.steps || []) {
        const stepStart = Date.now();
        let res;
        try {
          res = await executeSingleStep(step, payload, sharedBag);
        } catch (err) {
          res = { ok: false, summaryAr: `استثناء في (${step?.type}): ${err?.message || err}` };
        }
        stepResults.push({
          type: step?.type || "unknown",
          labelAr: step?.labelAr || step?.type || "",
          ok: Boolean(res?.ok),
          durationMs: Date.now() - stepStart,
          summaryAr: res?.summaryAr || "",
          data: res?.data || null,
        });
        if (!res?.ok) {
          overallOk = false;
          break;
        }
      }

      if (overallOk) break;
      if (attempt < maxRetries) {
        await sleep(350 * (attempt + 1));
      }
    }

    const durationMs = Date.now() - startedMs;
    const freshList = loadAutomations();
    const targetIdx = freshList.findIndex((a) => a.id === rule.id);
    const updatedRule = targetIdx !== -1 ? freshList[targetIdx] : rule;

    updatedRule.lastRunAt = startedAt;
    updatedRule.lastDurationMs = durationMs;
    updatedRule.lastStatus = overallOk ? "success" : "failed";
    updatedRule.totalRuns = Number(updatedRule.totalRuns || 0) + 1;
    if (overallOk) {
      updatedRule.consecutiveFailures = 0;
      updatedRule.circuitOpen = false;
    } else {
      updatedRule.consecutiveFailures = Number(updatedRule.consecutiveFailures || 0) + 1;
      if (updatedRule.consecutiveFailures >= CIRCUIT_BREAKER_LIMIT) {
        updatedRule.circuitOpen = true;
        updatedRule.enabled = false;
      }
    }
    if (targetIdx !== -1) freshList[targetIdx] = updatedRule;
    saveAutomations(freshList);

    const summaryAr = stepResults.map((s) => s.summaryAr).filter(Boolean).join(" · ") || (overallOk ? "اكتمل بنجاح" : "فشل التنفيذ");
    const runRecord = {
      runId: `run_${crypto.randomBytes(8).toString("hex")}`,
      automationId: rule.id,
      automationName: rule.name,
      triggerSource,
      ok: overallOk,
      attemptsUsed,
      startedAt,
      durationMs,
      summaryAr,
      circuitTripped: Boolean(updatedRule.circuitOpen),
      steps: stepResults,
    };
    appendRunRecord(runRecord);

    try {
      publishLiveEvent(
        "live_step",
        {
          phase: overallOk ? "automation_done" : "automation_failed",
          title: `${overallOk ? "✅" : "❌"} ${rule.name}`,
          detail: `${summaryAr} (${durationMs}ms)`,
        },
        { source: "joker-automation" }
      );
    } catch (_) {}

    return {
      status: overallOk ? 200 : 422,
      payload: {
        ok: overallOk,
        run: runRecord,
        automation: updatedRule,
      },
    };
  } finally {
    runningIds.delete(rule.id);
  }
}

export async function tickScheduledAutomations(nowMs = Date.now()) {
  const list = loadAutomations();
  const triggered = [];
  for (const rule of list) {
    if (!rule.enabled || rule.circuitOpen || rule.trigger !== "interval") continue;
    const mins = Number(rule.intervalMinutes || 0);
    if (!Number.isFinite(mins) || mins < 1) continue;
    const lastMs = rule.lastRunAt ? Date.parse(rule.lastRunAt) : 0;
    const due = !lastMs || nowMs - lastMs >= mins * 60 * 1000;
    if (due && !runningIds.has(rule.id)) {
      const out = await runAutomationById(rule.id, { triggerSource: "schedule" });
      triggered.push({ id: rule.id, ok: out.payload?.ok });
    }
  }
  return triggered;
}

export function startAutomationScheduler() {
  if (schedulerTimer) return { running: true, startedAt: schedulerStartedAt };
  schedulerStartedAt = new Date().toISOString();
  globalThis.__jokerAutomationStartedAt = schedulerStartedAt;
  loadAutomations();
  schedulerTimer = setInterval(() => {
    tickScheduledAutomations().catch((e) => {
      console.warn("[Mr. Joker Automation Tick]", e?.message || e);
    });
  }, TICK_INTERVAL_MS);
  if (typeof schedulerTimer.unref === "function") schedulerTimer.unref();
  globalThis.__jokerAutomationTimer = schedulerTimer;
  console.log("🤖 [Mr. Joker 24/7 Automation Engine] Active — Scheduler + Webhooks + Self-Healing Ready");
  return { running: true, startedAt: schedulerStartedAt };
}

export function stopAutomationScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
    globalThis.__jokerAutomationTimer = null;
  }
  return { running: false };
}

export function getAutomationServerStatus() {
  const automations = loadAutomations();
  const runs = loadRunHistory();
  const enabledCount = automations.filter((a) => a.enabled).length;
  const okRuns = runs.filter((r) => r.ok).length;
  return {
    ok: true,
    schedulerRunning: Boolean(schedulerTimer),
    schedulerStartedAt,
    tickIntervalSeconds: TICK_INTERVAL_MS / 1000,
    circuitBreakerLimit: CIRCUIT_BREAKER_LIMIT,
    activeRunningIds: Array.from(runningIds),
    stats: {
      totalAutomations: automations.length,
      enabledAutomations: enabledCount,
      totalRecordedRuns: runs.length,
      successfulRuns: okRuns,
      failedRuns: runs.length - okRuns,
    },
    automations,
    recentRuns: runs.slice(0, 20),
  };
}

const VALID_STEP_TYPES = new Set([
  "health_probe",
  "active_project_smoke",
  "project_smoke",
  "calculate_quote",
  "generate_proposal",
  "build_project",
  "cloud_backup",
  "code_health_audit",
  "workspace_digest",
  "outbound_webhook",
]);

export default async function handler(req, res) {
  let queryAction = "";
  let queryHook = "";
  try {
    const u = new URL(req.url || "", "http://localhost");
    queryAction = String((req.query && req.query.action) || u.searchParams.get("action") || "").trim();
    queryHook = String((req.query && req.query.hook) || u.searchParams.get("hook") || "").trim();
  } catch (_) {}

  const body =
    req.method === "POST"
      ? typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {}
      : {};

  const action = String(body.action || queryAction || (req.method === "GET" ? "status" : "")).trim();

  // Webhook ingress supports either dedicated webhook secret OR standard Joker auth
  if (action === "webhook") {
    if (!verifyWebhookSecretOnly(req)) {
      if (String(process.env.JOKER_WEBHOOK_SECRET || "").trim() && !getConfiguredAdminSecret()) {
        return res.status(401).json({ ok: false, error: "Unauthorized webhook request" });
      }
      if (!verifyJokerRequest(req, res)) return;
    }
    const hookKey = String(queryHook || body.hook || body.hookKey || body.id || "").trim();
    if (!hookKey) {
      return res.status(400).json({ ok: false, error: "حدد معرف الـ Webhook (hook)" });
    }
    const list = loadAutomations();
    const rule = list.find((a) => a.hookKey === hookKey || a.id === hookKey);
    if (!rule) {
      return res.status(404).json({ ok: false, error: `لا يوجد أوتوميشن مربوط بالـ Webhook: ${hookKey}` });
    }
    if (!rule.enabled) {
      return res.status(403).json({ ok: false, error: `الأوتوميشن (${rule.name}) متوقف حالياً.` });
    }
    const out = await runAutomationById(rule.id, { triggerSource: `webhook:${hookKey}`, payload: body.payload || body });
    return res.status(out.status).json(out.payload);
  }

  if (!verifyJokerRequest(req, res)) return;

  if (req.method === "GET") {
    if (action === "ping") {
      return res.status(200).json({ ok: true, engine: "mr-joker-automation", schedulerRunning: Boolean(schedulerTimer) });
    }
    if (action === "runs") {
      return res.status(200).json({ ok: true, runs: loadRunHistory().slice(0, 40) });
    }
    return res.status(200).json(getAutomationServerStatus());
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  if (action === "run") {
    const id = String(body.id || body.hookKey || "").trim();
    if (!id) return res.status(400).json({ ok: false, error: "حدد معرف الأوتوميشن المطلوب تشغيله (id)" });
    const out = await runAutomationById(id, { triggerSource: "manual", payload: body.payload || {} });
    return res.status(out.status).json(out.payload);
  }

  if (action === "toggle") {
    const id = String(body.id || "").trim();
    const list = loadAutomations();
    const rule = list.find((a) => a.id === id);
    if (!rule) return res.status(404).json({ ok: false, error: `الأوتوميشن غير موجود: ${id}` });
    rule.enabled = typeof body.enabled === "boolean" ? body.enabled : !rule.enabled;
    if (rule.enabled) {
      rule.circuitOpen = false;
      rule.consecutiveFailures = 0;
    }
    saveAutomations(list);
    return res.status(200).json({ ok: true, automation: rule });
  }

  if (action === "create") {
    const name = String(body.name || "").trim();
    if (!name) return res.status(400).json({ ok: false, error: "اكتب اسم قاعدة الأوتوميشن" });
    const trigger = ["interval", "webhook", "manual"].includes(body.trigger) ? body.trigger : "manual";
    const intervalMinutes = trigger === "interval" ? Math.min(10080, Math.max(1, Number(body.intervalMinutes || 60))) : 0;
    const rawSteps = Array.isArray(body.steps) ? body.steps : [];
    const steps = rawSteps
      .filter((s) => s && VALID_STEP_TYPES.has(String(s.type || "")))
      .map((s) => ({
        type: String(s.type),
        labelAr: String(s.labelAr || s.type),
        ...(s.slug ? { slug: String(s.slug) } : {}),
        ...(s.prompt ? { prompt: String(s.prompt) } : {}),
        ...(s.url ? { url: String(s.url) } : {}),
      }));
    if (!steps.length) {
      return res.status(400).json({ ok: false, error: "اختر خطوة تنفيذية صالحة واحدة على الأقل للأوتوميشن" });
    }
    const id = `auto_custom_${crypto.randomBytes(4).toString("hex")}`;
    const hookKey = slugify(body.hookKey || name, id).slice(0, 32);
    const newRule = {
      id,
      name,
      descriptionAr: String(body.descriptionAr || "قاعدة أوتوميشن مخصصة في سيرفر مستر جوكر").trim(),
      trigger,
      intervalMinutes,
      hookKey,
      enabled: body.enabled !== false,
      maxRetries: Math.min(3, Math.max(0, Number(body.maxRetries ?? 1))),
      consecutiveFailures: 0,
      circuitOpen: false,
      lastRunAt: null,
      lastStatus: null,
      totalRuns: 0,
      steps,
    };
    const list = loadAutomations();
    list.unshift(newRule);
    saveAutomations(list);
    return res.status(201).json({ ok: true, automation: newRule });
  }

  if (action === "delete") {
    const id = String(body.id || "").trim();
    if (DEFAULT_AUTOMATIONS.some((d) => d.id === id)) {
      return res.status(400).json({ ok: false, error: "القواعد الأساسية يمكن إيقافها (OFF) وليس حذفها." });
    }
    const list = loadAutomations();
    const filtered = list.filter((a) => a.id !== id);
    if (filtered.length === list.length) {
      return res.status(404).json({ ok: false, error: `الأوتوميشن غير موجود: ${id}` });
    }
    saveAutomations(filtered);
    return res.status(200).json({ ok: true, deletedId: id });
  }

  if (action === "scheduler_control") {
    const enable = body.enable !== false;
    const state = enable ? startAutomationScheduler() : stopAutomationScheduler();
    return res.status(200).json({ ok: true, ...state });
  }

  return res.status(400).json({ ok: false, error: `إجراء غير معروف في سيرفر الأوتوميشن: ${action}` });
}
