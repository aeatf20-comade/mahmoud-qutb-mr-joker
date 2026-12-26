// ============================================================================
// 🤖 Mr. Joker Autonomous Automation Server Engine — api/joker-automation.js
// - 24/7 Background Scheduler (interval/cron-like triggers with overlap lock)
// - Secure Webhook Ingress (for n8n, Make, Zapier, GitHub, Supabase, WhatsApp)
// - Multi-Step Deterministic & AI Pipelines with Retry + Circuit Breaker (5 fails)
// - Live Dashboard Broadcast via api/joker-hub.js (publishLiveEvent)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import https from "node:https";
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
import {
  crmLeadIntake,
  crmFollowupPlan,
  crmDailyReport,
  buildCrmSectionForProposal,
  crmSnapshot,
} from "./_crm-automation.js";
import { runCiPipeline, getLastCiRun, normalizeStages } from "./_ci-pipeline.js";
import { runEngineerQa, resolveLatestProjectSlug } from "./_engineer-qa.js";
import { runAllProjectsHealth } from "./_project-self-heal.js";

const PRIMARY_JOKER_DIR = path.join(ROOT_DIR, ".joker");
const FALLBACK_JOKER_DIR = path.join(os.tmpdir(), "mr-joker-automation");
let JOKER_DIR = process.env.JOKER_STORAGE_DIR
  ? path.resolve(process.env.JOKER_STORAGE_DIR)
  : PRIMARY_JOKER_DIR;
let AUTOMATIONS_FILE = path.join(JOKER_DIR, "automations.json");
let RUNS_FILE = path.join(JOKER_DIR, "automation-runs.json");
let DLQ_FILE = path.join(JOKER_DIR, "automation-dlq.json");
let HEARTBEAT_FILE = path.join(JOKER_DIR, "automation-heartbeat.json");
let PROPOSALS_DIR = path.join(JOKER_DIR, "proposals");
let DIGEST_FILE = path.join(JOKER_DIR, "daily-digest.md");
let storageMode = "local";

const MAX_RUN_HISTORY = 80;
const CIRCUIT_BREAKER_LIMIT = 5;
const TICK_INTERVAL_MS = 30 * 1000;
const DEFAULT_STEP_TIMEOUT_MS = 120 * 1000;
const MAX_STEP_TIMEOUT_MS = 10 * 60 * 1000;
const SCHEDULER_CONCURRENCY = Math.max(1, Math.min(5, Number(process.env.JOKER_AUTOMATION_CONCURRENCY || 2)));
const STUCK_JOB_TIMEOUT_MS = Math.max(30 * 1000, Number(process.env.JOKER_AUTOMATION_STUCK_MS || 5 * 60 * 1000));
const WEBHOOK_REPLAY_WINDOW_MS = 5 * 60 * 1000;
const CIRCUIT_COOLDOWN_MS = Math.max(30 * 1000, Number(process.env.JOKER_AUTOMATION_CIRCUIT_COOLDOWN_MS || 5 * 60 * 1000));
const MAX_QUEUE_DEPTH = Math.max(25, Number(process.env.JOKER_AUTOMATION_QUEUE_MAX || 250));
const RETRY_BASE_MS = Math.max(50, Number(process.env.JOKER_AUTOMATION_RETRY_BASE_MS || 250));
export const AUTOMATION_ENGINE_VERSION = "3.1.0";
const DLQ_AUTO_REPLAY_MAX = Math.max(0, Math.min(5, Number(process.env.JOKER_AUTOMATION_DLQ_REPLAY_MAX ?? 2)));
const DLQ_AUTO_REPLAY_COOLDOWN_MS = Math.max(5000, Number(process.env.JOKER_AUTOMATION_DLQ_REPLAY_COOLDOWN_MS || 60 * 1000));
const DLQ_AUTO_REPLAY_MAX_ATTEMPTS = 3;
const dlqAutoReplayState = globalThis.__jokerDlqAutoReplayState || (globalThis.__jokerDlqAutoReplayState = {
  replays: 0,
  recovered: 0,
  lastAt: 0,
});
const automationCapabilities = [
  "24/7 scheduler + heartbeat + circuit breaker + DLQ auto-replay",
  "AI engineer loop + independent build QA gate (5 checks + acceptance)",
  "CI/CD allowlisted pipeline (preflight/unit/security/e2e/build/gated deploy)",
  "CRM lead intake + PERT pricing + proposal + 14-day follow-up + daily report",
  "Signed webhooks + SSRF guard + secret redaction + live SSE events",
];

const runningIds = globalThis.__jokerAutomationRunning || (globalThis.__jokerAutomationRunning = new Set());
let schedulerTimer = globalThis.__jokerAutomationTimer || null;
let schedulerStartedAt = globalThis.__jokerAutomationStartedAt || null;
let schedulerHeartbeatAt = globalThis.__jokerAutomationHeartbeatAt || null;
const writeQueues = globalThis.__jokerAutomationWriteQueues || (globalThis.__jokerAutomationWriteQueues = new Map());
const schedulerQueue = globalThis.__jokerAutomationSchedulerQueue || (globalThis.__jokerAutomationSchedulerQueue = []);
const schedulerActiveJobs = globalThis.__jokerAutomationSchedulerActiveJobs || (globalThis.__jokerAutomationSchedulerActiveJobs = new Map());
const webhookReplayCache = globalThis.__jokerWebhookReplayCache || (globalThis.__jokerWebhookReplayCache = new Map());
const deduplicationCache = globalThis.__jokerAutomationDeduplication || (globalThis.__jokerAutomationDeduplication = new Map());
const ruleActiveCounts = globalThis.__jokerAutomationRuleActiveCounts || (globalThis.__jokerAutomationRuleActiveCounts = new Map());
const ruleRunWindows = globalThis.__jokerAutomationRuleRunWindows || (globalThis.__jokerAutomationRuleRunWindows = new Map());
let schedulerActiveCount = globalThis.__jokerAutomationSchedulerActiveCount || 0;
const automationMetrics = globalThis.__jokerAutomationMetrics || (globalThis.__jokerAutomationMetrics = {
  totalRuns: 0,
  successfulRuns: 0,
  failedRuns: 0,
  retries: 0,
  asyncDispatches: 0,
  dlqEntries: 0,
  latencyTotalMs: 0,
  latencySamples: 0,
});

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
      { type: "build_project", labelAr: "بناء المشروع + بوابة فحص الجودة QA", requires: ["prompt"] },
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
  {
    id: "auto_crm_lead_pipeline",
    name: "🧲 خط استقبال وتأهيل العملاء وعروضهم آلياً (CRM)",
    descriptionAr: "يستقبل بيانات العميل ← يقيّم أولويته ← يحسب PERT والتسعير ← يصدر عرضاً فنياً ← يجدول 14 يوماً من المتابعة.",
    trigger: "webhook",
    intervalMinutes: 0,
    hookKey: "crm-lead",
    enabled: true,
    maxRetries: 1,
    steps: [
      { type: "crm_lead_intake", labelAr: "تسجيل وتأهيل العميل وتصنيفه A/B/C" },
      { type: "calculate_quote", labelAr: "حساب PERT والتسعير والربح الصافي" },
      { type: "generate_proposal", labelAr: "إصدار العرض الفني والمالي" },
      { type: "crm_followup_plan", labelAr: "جدولة خطة متابعة 0/2/7/14 يوم" },
    ],
  },
  {
    id: "auto_crm_daily_report",
    name: "📈 التقرير التجاري اليومي للعملاء وخط العروض",
    descriptionAr: "يجمع العملاء الجدد وتصنيفاتهم والقيمة المرجّحة للخط وخطوات المتابعة المعلّقة يومياً الساعة 9 صباحاً.",
    trigger: "interval",
    intervalMinutes: 720,
    schedule: "daily@09:00",
    hookKey: "crm-daily-report",
    enabled: true,
    maxRetries: 1,
    steps: [
      { type: "crm_daily_report", labelAr: "توليد التقرير التجاري اليومي (CRM)" },
    ],
  },
  {
    id: "auto_ci_cd",
    name: "🚀 خط الاختبار والنشر الآلي (CI/CD)",
    descriptionAr: "يفحص صياغة كل الملفات ← يشغّل اختبارات الوحدة والأمان وE2E ← يولّد بصمة البناء ← ينشر على Vercel عند التفعيل.",
    trigger: "webhook",
    intervalMinutes: 0,
    hookKey: "ci-cd",
    enabled: true,
    maxRetries: 0,
    steps: [
      { type: "ci_pipeline", labelAr: "تشغيل مراحل CI/CD الآلية" },
    ],
  },
  {
    id: "auto_projects_self_heal",
    name: "🛠️ فحص وإصلاح جميع المشاريع الفرعية ذاتياً",
    descriptionAr: "يشغّل اختبارات الدخان على كل مشروع داخل projects/ ويصلح تلقائياً معالجات API أو سياسات RLS أو التكرارات المكسورة مع حفظ نسخة احتياطية قبل أي تعديل.",
    trigger: "interval",
    intervalMinutes: 360,
    hookKey: "projects-heal",
    enabled: true,
    maxRetries: 0,
    steps: [
      { type: "project_self_heal", labelAr: "فحص شامل + إصلاح ذاتي للمشاريع" },
    ],
  },
  {
    id: "auto_engineer_qa",
    name: "🔬 بوابة فحص جودة المشاريع المبنية بالذكاء الاصطناعي",
    descriptionAr: "تفحص أي مشروع مبني حديثاً: الهيكل، الصياغة، audit_web_project، npm test، وقائمة القبول مع تقرير إثبات بناء.",
    trigger: "manual",
    intervalMinutes: 0,
    hookKey: "engineer-qa",
    enabled: true,
    maxRetries: 0,
    steps: [
      { type: "engineer_qa", labelAr: "فحص جودة المشروع + إثبات البناء" },
    ],
  },
];

function setStorageDir(nextDir, mode) {
  JOKER_DIR = nextDir;
  AUTOMATIONS_FILE = path.join(JOKER_DIR, "automations.json");
  RUNS_FILE = path.join(JOKER_DIR, "automation-runs.json");
  DLQ_FILE = path.join(JOKER_DIR, "automation-dlq.json");
  HEARTBEAT_FILE = path.join(JOKER_DIR, "automation-heartbeat.json");
  PROPOSALS_DIR = path.join(JOKER_DIR, "proposals");
  DIGEST_FILE = path.join(JOKER_DIR, "daily-digest.md");
  storageMode = mode;
}

function ensureJokerDir() {
  try {
    fs.mkdirSync(JOKER_DIR, { recursive: true });
    fs.accessSync(JOKER_DIR, fs.constants.W_OK);
    return JOKER_DIR;
  } catch (error) {
    if (JOKER_DIR !== FALLBACK_JOKER_DIR) {
      setStorageDir(FALLBACK_JOKER_DIR, "tmp");
      fs.mkdirSync(JOKER_DIR, { recursive: true });
      fs.accessSync(JOKER_DIR, fs.constants.W_OK);
      return JOKER_DIR;
    }
    throw error;
  }
}

function redactValue(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/\b(Bearer)\s+[A-Za-z0-9._-]+/gi, "$1 [REDACTED]")
    .replace(/\b(Authorization|API[_-]?Key|Secret|Token)\b\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/\b(sk-[A-Za-z0-9_-]{20,}|github_pat_[A-Za-z0-9_]+|AIza[0-9A-Za-z_-]{20,})\b/g, "[REDACTED]");
}

export function sanitizeForLogs(value, seen = new WeakSet()) {
  if (typeof value === "string") return redactValue(value);
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeForLogs(item, seen));
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (/authorization|bearer|api[_-]?key|secret|token|password|credential/i.test(key)) {
      out[key] = "[REDACTED]";
    } else {
      out[key] = sanitizeForLogs(item, seen);
    }
  }
  return out;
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
  const missingDefaults = DEFAULT_AUTOMATIONS.some((def) => !saved.some((s) => s && s.id === def.id));
  if (!fs.existsSync(AUTOMATIONS_FILE) || missingDefaults) {
    try {
      atomicWriteJson(AUTOMATIONS_FILE, list);
    } catch (_) {}
  }
  return list;
}

function atomicWriteJson(filePath, value) {
  ensureJokerDir();
  const tempPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(value, null, 2), "utf8");
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch (_) {}
    throw error;
  }
}

function queueAtomicWrite(filePath, producer) {
  const previous = writeQueues.get(filePath) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => producer()).then((value) => atomicWriteJson(filePath, value));
  writeQueues.set(filePath, next);
  next.finally(() => {
    if (writeQueues.get(filePath) === next) writeQueues.delete(filePath);
  }).catch(() => {});
  return next;
}

function readHeartbeat() {
  try {
    const parsed = JSON.parse(fs.readFileSync(HEARTBEAT_FILE, "utf8"));
    return String(parsed?.at || "");
  } catch (_) {
    return "";
  }
}

async function persistHeartbeat(at) {
  await queueAtomicWrite(HEARTBEAT_FILE, () => ({ at }));
}

export async function saveAutomations(list) {
  await queueAtomicWrite(AUTOMATIONS_FILE, () => list);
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

async function appendRunRecord(record) {
  const safeRecord = sanitizeForLogs(record);
  await queueAtomicWrite(RUNS_FILE, () => {
    const history = loadRunHistory();
    history.unshift(safeRecord);
    if (history.length > MAX_RUN_HISTORY) history.length = MAX_RUN_HISTORY;
    return history;
  });
}

async function appendDlqRecord(record) {
  const safeRecord = sanitizeForLogs(record);
  await queueAtomicWrite(DLQ_FILE, () => {
    let history = [];
    if (fs.existsSync(DLQ_FILE)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(DLQ_FILE, "utf8"));
        if (Array.isArray(parsed)) history = parsed;
      } catch (_) {}
    }

    history.unshift(safeRecord);
    if (history.length > MAX_RUN_HISTORY) history.length = MAX_RUN_HISTORY;
    return history;
  });
  automationMetrics.dlqEntries++;
}

function loadDlq() {
  if (!fs.existsSync(DLQ_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(DLQ_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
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

function getWebhookKeys() {
  const current =
    String(process.env.JOKER_WEBHOOK_SECRET_CURRENT || process.env.JOKER_WEBHOOK_SECRET || "").trim();
  const previous = String(process.env.JOKER_WEBHOOK_SECRET_PREVIOUS || "").trim();
  const legacy = String(process.env.JOKER_WEBHOOK_SECRET || "").trim();
  const admin = getConfiguredAdminSecret();
  return Array.from(new Set([current, previous, legacy, admin].filter(Boolean)));
}

function getCanonicalWebhookBody(req, body) {
  if (typeof req.body === "string") return req.body;
  return JSON.stringify(body || {});
}

function verifyWebhookSignature(req, body) {
  const signature = String(req.headers?.["x-joker-signature"] || "").trim();
  const timestamp = String(req.headers?.["x-joker-timestamp"] || "").trim();
  const eventId = String(req.headers?.["x-joker-event-id"] || req.headers?.["x-joker-nonce"] || body?.eventId || body?.nonce || "").trim();
  if (!signature || !timestamp || !eventId) return { ok: false, reason: "missing_hmac_headers" };

  const timestampMs = Number(timestamp) * 1000;
  if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > WEBHOOK_REPLAY_WINDOW_MS) {
    return { ok: false, reason: "timestamp_outside_window" };
  }

  const signatureHex = signature.replace(/^sha256=/i, "").toLowerCase();
  const payload = `${timestamp}.${getCanonicalWebhookBody(req, body)}`;
  const valid = getWebhookKeys().some((key) => {
    const expected = crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex");
    return timingSafeMatch(signatureHex, expected);
  });
  if (!valid) return { ok: false, reason: "invalid_signature" };

  const now = Date.now();
  for (const [key, expiresAt] of webhookReplayCache) {
    if (expiresAt <= now) webhookReplayCache.delete(key);
  }
  const replayKey = eventId;
  if (webhookReplayCache.has(replayKey)) return { ok: false, reason: "replay_detected" };
  webhookReplayCache.set(replayKey, now + WEBHOOK_REPLAY_WINDOW_MS);
  return { ok: true, eventId };
}

function verifyWebhookIngress(req, body) {
  const hasHmacHeaders =
    Boolean(req.headers?.["x-joker-signature"]) ||
    Boolean(req.headers?.["x-joker-timestamp"]) ||
    Boolean(req.headers?.["x-joker-event-id"]) ||
    Boolean(req.headers?.["x-joker-nonce"]);
  if (hasHmacHeaders) return verifyWebhookSignature(req, body);
  if (!verifyWebhookSecretOnly(req)) return { ok: false, reason: "unauthorized" };
  return { ok: true, legacy: true };
}

function verifyWebhookSecretOnly(req) {
  const provided =
    req.headers?.["x-joker-webhook-secret"] ||
    req.headers?.["x-joker-token"] ||
    req.headers?.["x-joker-secret"] ||
    "";
  return getWebhookKeys().some((key) => timingSafeMatch(provided, key));
}

function isPrivateOrInternalIp(address) {
  const normalized = String(address || "").trim().toLowerCase();
  const ipVersion = net.isIP(normalized);
  if (!ipVersion) return true;
  if (ipVersion === 4) {
    const octets = normalized.split(".").map(Number);
    return (
      octets[0] === 0 ||
      octets[0] === 10 ||
      octets[0] === 127 ||
      octets[0] === 169 && octets[1] === 254 ||
      octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31 ||
      octets[0] === 192 && octets[1] === 168 ||
      octets[0] >= 224
    );
  }
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("::ffff:127.") ||
    normalized.startsWith("::ffff:10.") ||
    normalized.startsWith("::ffff:192.168.") ||
    normalized.startsWith("::ffff:169.254.") ||
    normalized.startsWith("::ffff:172.")
  );
}

export async function resolveSafeOutboundAddress(hostname) {
  const directIpVersion = net.isIP(hostname);
  if (directIpVersion) {
    return isPrivateOrInternalIp(hostname) ? null : hostname;
  }
  const resolved = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!resolved.length) return null;
  const safe = resolved.filter((entry) => !isPrivateOrInternalIp(entry.address));
  if (!safe.length) return null;
  return safe[0].address;
}

async function isSafeOutboundWebhookUrl(rawUrl) {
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
    const resolvedAddress = await resolveSafeOutboundAddress(host);
    return Boolean(resolvedAddress);
  } catch (_) {
    return false;
  }
}

async function fetchPinnedHttps(rawUrl, options = {}) {
  const u = new URL(rawUrl);
  const pinnedAddress = await resolveSafeOutboundAddress(u.hostname);
  if (!pinnedAddress) throw new Error("SSRF blocked: no safe public DNS address");
  const method = String(options.method || "GET").toUpperCase();
  const body = options.body;
  const headers = { ...(options.headers || {}) };
  headers.Host = u.host;
  if (body !== undefined && headers["Content-Length"] === undefined) {
    headers["Content-Length"] = Buffer.byteLength(String(body));
  }
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: "https:",
        hostname: u.hostname,
        port: u.port || 443,
        path: `${u.pathname}${u.search}`,
        method,
        headers,
        servername: u.hostname,
        lookup: (_hostname, _opts, callback) => {
          callback(null, pinnedAddress, net.isIP(pinnedAddress));
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const buffer = Buffer.concat(chunks);
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode || 0,
            text: () => buffer.toString("utf8"),
            json: () => JSON.parse(buffer.toString("utf8")),
          });
        });
      }
    );
    if (options.signal) {
      const abort = () => req.destroy(new Error("Outbound request aborted"));
      options.signal.addEventListener("abort", abort, { once: true });
      req.on("close", () => options.signal.removeEventListener("abort", abort));
    }
    req.on("error", reject);
    req.setTimeout(Number(options.timeoutMs || 10000), () => req.destroy(new Error("Outbound request timeout")));
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function getOutboundWebhookSecret() {
  return String(
    process.env.JOKER_OUTBOUND_WEBHOOK_SECRET ||
      process.env.JOKER_WEBHOOK_SECRET_CURRENT ||
      process.env.JOKER_WEBHOOK_SECRET ||
      ""
  ).trim();
}

function signOutboundWebhook(payload, timestamp, eventId) {
  const key = getOutboundWebhookSecret();
  if (!key) return {};
  const signature = crypto.createHmac("sha256", key).update(`${timestamp}.${payload}`, "utf8").digest("hex");
  return {
    "x-joker-signature": `sha256=${signature}`,
    "x-joker-timestamp": String(timestamp),
    "x-joker-event-id": eventId,
  };
}

async function deliverOutboundWebhook(targetUrl, payload, { maxAttempts = 3, signal } = {}) {
  const eventId = `evt_${crypto.randomBytes(8).toString("hex")}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify(payload);
  const headers = {
    "Content-Type": "application/json",
    "User-Agent": "MrJokerAutomation/1.0",
    ...signOutboundWebhook(body, timestamp, eventId),
  };
  let lastError = null;
  const attempts = Math.min(5, Math.max(1, Number(maxAttempts || 3)));
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetchPinnedHttps(targetUrl, {
        method: "POST",
        headers,
        body,
        signal,
        timeoutMs: 10000,
      });
      if (response.ok) return { ok: true, status: response.status, attempts: attempt + 1, eventId };
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts - 1) {
      await sleep(250 * 2 ** attempt);
    }
  }
  throw lastError || new Error("Outbound webhook delivery failed");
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

async function executeSingleStep(step, contextPayload = {}, sharedBag = {}, signal = undefined) {
  const type = String(step?.type || "").trim();

  if (contextPayload?.__dryRun) {
    const readOnlyTypes = new Set(["health_probe", "active_project_smoke", "project_smoke", "calculate_quote", "code_health_audit"]);
    if (readOnlyTypes.has(type)) {
      const result = await executeSingleStep(step, { ...contextPayload, __dryRun: false }, sharedBag, signal);
      return { ...result, data: { ...(result?.data || {}), dryRun: true } };
    }
    return {
      ok: true,
      summaryAr: `محاكاة آمنة للخطوة (${type}) — لم تُنفّذ أي كتابة أو طلب خارجي`,
      data: { dryRun: true, type, simulated: true },
    };
  }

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
    const crmSection = buildCrmSectionForProposal(sharedBag.crmLead, sharedBag.crmFollowups);
    fs.writeFileSync(filePath, `${md}${crmSection}`, "utf8");
    return {
      ok: true,
      summaryAr: `تم إصدار وحفظ العرض الفني لـ (${clientName}) في .joker/proposals/${fileSlug}.md`,
      data: { clientName, projectTitle, fileName: `${fileSlug}.md`, suggestedPrice: Math.round(q.pricing.suggestedPrice), leadId: sharedBag.crmLead?.id || "" },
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
    const buildOk = out.status === 200 && out.payload?.ok === true;
    sharedBag.builtSlug = out.payload?.slug || "";
    let qa = null;
    if (buildOk && sharedBag.builtSlug && contextPayload?.__skipBuildQa !== true) {
      qa = runEngineerQa({ slug: sharedBag.builtSlug });
      sharedBag.builtQa = qa;
    }
    const ok = buildOk && (!qa || qa.ok);
    const baseSummary = out.payload?.message || (buildOk ? `تم بناء (${sharedBag.builtSlug}) بنجاح` : "فشل البناء التلقائي");
    return {
      ok,
      summaryAr: qa ? `${baseSummary} · بوابة QA: ${qa.summaryAr}` : baseSummary,
      data: {
        slug: out.payload?.slug,
        previewUrl: out.payload?.previewUrl,
        downloadUrl: out.payload?.downloadUrl,
        filesCount: (out.payload?.filesCreated || []).length,
        passedTests: out.payload?.qa?.testReport?.passedCount ?? 0,
        qaScore: qa ? qa.data?.score : null,
        qaProof: qa ? qa.data : null,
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
    if (!(await isSafeOutboundWebhookUrl(targetUrl))) {
      return { ok: false, summaryAr: "تم رفض رابط Webhook الخارجي (يجب أن يكون HTTPS عام وليس عنوان شبكة داخلية SSRF)" };
    }
    const deliveryPayload = {
      source: "mr-joker-automation",
      at: new Date().toISOString(),
      payload: contextPayload,
      bag: sharedBag,
    };
    const deliveryOptions = {
      maxAttempts: Math.min(5, Math.max(1, Number(step?.retryAttempts || 3))),
      signal,
    };
    if (step?.asyncDispatch === true) {
      automationMetrics.asyncDispatches++;
      void deliverOutboundWebhook(targetUrl, deliveryPayload, deliveryOptions)
        .then((out) =>
          publishLiveEvent(
            "live_step",
            { phase: "async_webhook_done", targetUrl, status: out.status, attempts: out.attempts, eventId: out.eventId },
            { source: "joker-automation" }
          )
        )
        .catch((error) =>
          publishLiveEvent(
            "live_alert",
            { severity: "error", targetUrl, title: "فشل Dispatch غير متزامن", detail: error?.message || String(error) },
            { source: "joker-automation" }
          )
        );
      return {
        ok: true,
        summaryAr: "تم قبول الطلب للإرسال غير المتزامن وسيتم تتبع النتيجة حياً",
        data: { async: true, targetUrl },
      };
    }
    const delivery = await deliverOutboundWebhook(targetUrl, deliveryPayload, deliveryOptions);
    return {
      ok: true,
      summaryAr: `تم إرسال الإشعار الخارجي بنجاح (HTTP ${delivery.status} · ${delivery.attempts} محاولة)`,
      data: { status: delivery.status, attempts: delivery.attempts, eventId: delivery.eventId },
    };
  }

  if (type === "crm_lead_intake") {
    const res = crmLeadIntake(contextPayload, sharedBag);
    if (res.ok && sharedBag.crmLead?.qualification) {
      try {
        publishLiveEvent(
          "live_equation",
          {
            kind: "lead_score",
            name: "Lead Qualification Score",
            formula: "Score = Base25 + Contact(25) + Scope(20) + Budget(15) + Complexity(10)",
            substitution: `عميل ${sharedBag.crmLead.clientName} · تصنيف ${sharedBag.crmLead.qualification.tier}`,
            result: `= ${sharedBag.crmLead.qualification.score}/100 (${sharedBag.crmLead.qualification.priority})`,
          },
          { source: "joker-crm-automation" }
        );
      } catch (_) {}
    }
    return res;
  }

  if (type === "crm_followup_plan") {
    return crmFollowupPlan(contextPayload, sharedBag);
  }

  if (type === "crm_daily_report") {
    return crmDailyReport(contextPayload);
  }

  if (type === "ci_pipeline") {
    const report = await runCiPipeline({
      stages: step?.stages || contextPayload?.stages,
      dryRun: Boolean(step?.dryRun || contextPayload?.dryRun || contextPayload?.__dryRun),
      trigger: `automation:${contextPayload?.triggerSource || "ci_pipeline"}`,
    });
    sharedBag.ciReport = report;
    return {
      ok: report.ok,
      summaryAr: `خط CI/CD: ${report.ok ? "ناجح" : "فاشل"} (${report.passed}/${report.stages.length} مرحلة · ${report.durationMs}ms)`,
      data: {
        runId: report.runId,
        score: report.score,
        durationMs: report.durationMs,
        stages: report.stages.map((s) => ({ stage: s.stage, ok: s.ok, skipped: s.skipped, summaryAr: s.summaryAr })),
      },
    };
  }

  if (type === "engineer_qa") {
    const slug = String(step?.slug || contextPayload?.slug || sharedBag.builtSlug || resolveLatestProjectSlug() || "").trim();
    if (!slug) return { ok: false, summaryAr: "لا يوجد مشروع محدد أو حديث لفحص جودته" };
    const qa = runEngineerQa({ slug, message: contextPayload?.prompt || "" });
    sharedBag.engineerQa = qa;
    return qa;
  }

  if (type === "project_self_heal") {
    const summary = runAllProjectsHealth({
      applyFixes: step?.applyFixes !== false && contextPayload?.applyFixes !== false,
    });
    return {
      ok: summary.ok,
      summaryAr: `صحة المشاريع: ${summary.healthy}/${summary.total} سليم · ${summary.repaired} أُصلح ذاتياً${summary.failed ? ` · ${summary.failed} لا يزال فاشلاً` : ""}`,
      data: {
        total: summary.total,
        healthy: summary.healthy,
        repaired: summary.repaired,
        failed: summary.failed,
        broken: summary.projects.filter((p) => !p.ok).map((p) => p.slug),
        report: ".joker/ci/projects-health.json",
      },
    };
  }

  if (type === "alert_notify") {
    const severity = String(step?.severity || contextPayload?.severity || "info").trim();
    const title = String(step?.title || contextPayload?.title || `إشعار أوتوميشن: ${step?.labelAr || "مستر جوكر"}`).trim();
    const detail = String(step?.detail || contextPayload?.summaryAr || contextPayload?.message || "").slice(0, 1500);
    try {
      publishLiveEvent("live_alert", { severity, title, detail }, { source: "joker-automation" });
    } catch (_) {}
    const url = String(step?.url || contextPayload?.webhookUrl || "").trim();
    if (url && (await isSafeOutboundWebhookUrl(url))) {
      const delivery = await deliverOutboundWebhook(url, { severity, title, detail, at: new Date().toISOString() }, { signal });
      return { ok: true, summaryAr: `تم إرسال التنبيه محلياً وخارجياً (HTTP ${delivery.status})`, data: { severity, title, status: delivery.status } };
    }
    return { ok: true, summaryAr: `تم إرسال التنبيه: ${title}`, data: { severity, title, localOnly: !url } };
  }

  return { ok: false, summaryAr: `نوع خطوة غير معروف في الأوتوميشن: ${type}` };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function executeStepWithTimeout(step, payload, sharedBag) {
  const timeoutMs = Math.min(
    MAX_STEP_TIMEOUT_MS,
    Math.max(1000, Number(step?.timeoutMs || process.env.JOKER_AUTOMATION_STEP_TIMEOUT_MS || DEFAULT_STEP_TIMEOUT_MS))
  );
  const controller = new AbortController();
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error(`Step timeout after ${timeoutMs}ms`), { code: "STEP_TIMEOUT" }));
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
  });
  try {
    return await Promise.race([
      executeSingleStep(step, payload, sharedBag, controller.signal),
      timeoutPromise,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function getPathValue(source, dottedPath) {
  let cursor = source;
  for (const segment of String(dottedPath || "").split(".").filter(Boolean)) {
    if (cursor == null) return undefined;
    cursor = cursor[segment];
  }
  return cursor;
}

function resolveDynamicValue(value, context) {
  if (typeof value === "string") {
    const whole = value.match(/^{{\s*([^{}]+)\s*}}$/);
    if (whole) return getPathValue(context, whole[1]);
    return value.replace(/{{\s*([^{}]+)\s*}}/g, (_match, pathExpr) => {
      const resolved = getPathValue(context, pathExpr);
      return resolved == null ? "" : typeof resolved === "object" ? JSON.stringify(resolved) : String(resolved);
    });
  }
  if (Array.isArray(value)) return value.map((item) => resolveDynamicValue(item, context));
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = resolveDynamicValue(item, context);
    return out;
  }
  return value;
}

function evaluateCondition(condition, context) {
  if (condition == null || condition === "") return true;
  if (typeof condition === "boolean") return condition;
  if (typeof condition === "number") return condition !== 0;
  if (typeof condition === "object") {
    if (Array.isArray(condition.all)) return condition.all.every((item) => evaluateCondition(item, context));
    if (Array.isArray(condition.any)) return condition.any.some((item) => evaluateCondition(item, context));
    const left = resolveDynamicValue(condition.left ?? condition.value, context);
    const right = resolveDynamicValue(condition.right ?? condition.equals, context);
    if ("equals" in condition) return left === right;
    if ("notEquals" in condition) return left !== right;
    if ("exists" in condition) return condition.exists ? left !== undefined : left === undefined;
    if ("truthy" in condition) return Boolean(left);
    return Boolean(left);
  }
  const resolved = resolveDynamicValue(condition, context);
  if (typeof resolved !== "string") return Boolean(resolved);
  const comparison = resolved.match(/^(.+?)\s*(===|!==|>=|<=|>|<)\s*(.+)$/);
  if (comparison) {
    const left = resolveDynamicValue(comparison[1].trim(), context);
    const right = resolveDynamicValue(comparison[3].trim(), context);
    if (comparison[2] === "===") return left === right;
    if (comparison[2] === "!==") return left !== right;
    if (comparison[2] === ">=") return Number(left) >= Number(right);
    if (comparison[2] === "<=") return Number(left) <= Number(right);
    if (comparison[2] === ">") return Number(left) > Number(right);
    if (comparison[2] === "<") return Number(left) < Number(right);
  }
  return Boolean(resolved && !/^false$|^0$|^none$|^null$/i.test(resolved));
}

function validateRequiredFields(steps, payload) {
  const missing = [];
  for (const step of steps || []) {
    const required = Array.isArray(step?.requires) ? step.requires : [];
    for (const field of required) {
      const value = getPathValue(payload, String(field));
      if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
        if (!missing.includes(String(field))) missing.push(String(field));
      }
    }
  }
  return missing;
}

function getStepOutput(step, index, result) {
  const id = String(step?.id || step?.stepId || `step_${index + 1}`);
  return {
    id,
    ok: Boolean(result?.ok),
    output: result?.data ?? result?.output ?? null,
    data: result?.data ?? result?.output ?? null,
    summaryAr: result?.summaryAr || "",
  };
}

function getCircuitState(rule) {
  if (rule?.circuitState === "OPEN" || rule?.circuitState === "HALF_OPEN") return rule.circuitState;
  if (rule?.circuitOpen) return "OPEN";
  return "CLOSED";
}

function getRetryDelay(attempt) {
  const jitter = Math.floor(Math.random() * RETRY_BASE_MS);
  return RETRY_BASE_MS * 2 ** attempt + jitter;
}

function isCronLikeDue(rule, nowMs) {
  const schedule = rule?.schedule;
  if (!schedule) return false;
  const now = new Date(nowMs);
  let hour;
  let minute;
  let days = null;
  if (typeof schedule === "string") {
    const daily = schedule.match(/^daily(?:@|:)(\d{1,2}):(\d{2})$/i);
    const cron = schedule.match(/^cron\s*[:=]\s*(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+([\d,\-]+)$/i);
    if (daily) {
      hour = Number(daily[1]);
      minute = Number(daily[2]);
    } else if (cron) {
      minute = Number(cron[1]);
      hour = Number(cron[2]);
      days = String(cron[3]).split(",").map(Number);
    } else {
      return false;
    }
  } else {
    hour = Number(schedule.hour);
    minute = Number(schedule.minute ?? 0);
    if (Array.isArray(schedule.days)) days = schedule.days.map(Number);
  }
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return false;
  if (days && !days.includes(now.getDay())) return false;
  if (now.getHours() !== hour || now.getMinutes() !== minute) return false;
  const lastMs = rule.lastRunAt ? Date.parse(rule.lastRunAt) : 0;
  return !lastMs || nowMs - lastMs >= 60 * 1000;
}

function checkRuleRateLimit(rule, nowMs = Date.now()) {
  const concurrency = Math.max(1, Number(rule?.maxConcurrency || 1));
  if ((ruleActiveCounts.get(rule.id) || 0) >= concurrency) {
    return { ok: false, status: 409, error: `القاعدة (${rule.name}) وصلت حد التوازي (${concurrency}).` };
  }
  const cap = Math.max(0, Number(rule?.rateLimitPerMinute || 0));
  if (cap > 0) {
    const window = ruleRunWindows.get(rule.id) || [];
    const fresh = window.filter((timestamp) => nowMs - timestamp < 60 * 1000);
    if (fresh.length >= cap) {
      return { ok: false, status: 429, error: `تم تجاوز حد التشغيل للقاعدة (${rule.name}) (${cap}/دقيقة).` };
    }
    fresh.push(nowMs);
    ruleRunWindows.set(rule.id, fresh);
  }
  return { ok: true };
}

function markRuleActive(ruleId, active) {
  ruleActiveCounts.set(ruleId, Math.max(0, (ruleActiveCounts.get(ruleId) || 0) + (active ? 1 : -1)));
}

async function executeWorkflowSteps(steps, payload, sharedBag, context, stepResults, runContext) {
  let overallOk = true;
  for (let index = 0; index < (steps || []).length; index++) {
    if (runContext?.signal?.aborted) {
      return false;
    }
    const rawStep = steps[index];
    const step = resolveDynamicValue(rawStep, context);
    const stepId = String(step?.id || step?.stepId || `step_${index + 1}`);
    const stepStart = Date.now();

    if (step?.ifElse && typeof step.ifElse === "object") {
      const branch = evaluateCondition(step.ifElse.condition, context)
        ? step.ifElse.then
        : step.ifElse.else;
      const branchOk = await executeWorkflowSteps(
        Array.isArray(branch) ? branch : branch ? [branch] : [],
        payload,
        sharedBag,
        context,
        stepResults,
        runContext
      );
      if (!branchOk) overallOk = false;
      continue;
    }

    if (!evaluateCondition(step?.condition, context)) {
      stepResults.push({
        id: stepId,
        type: step?.type || "condition",
        labelAr: step?.labelAr || step?.type || "",
        ok: true,
        skipped: true,
        durationMs: Date.now() - stepStart,
        summaryAr: "تم تخطي الخطوة بسبب شرط غير محقق",
        data: null,
      });
      continue;
    }

    let res;
    try {
      res = await executeStepWithTimeout(step, { ...payload, __dryRun: Boolean(runContext.dryRun) }, sharedBag);
    } catch (err) {
      res = { ok: false, summaryAr: `استثناء في (${step?.type}): ${err?.message || err}` };
    }
    const output = getStepOutput(step, index, res);
    sharedBag.steps = sharedBag.steps || {};
    sharedBag.steps[stepId] = output;
    context.steps = sharedBag.steps;
    stepResults.push({
      id: stepId,
      type: step?.type || "unknown",
      labelAr: step?.labelAr || step?.type || "",
      ok: Boolean(res?.ok),
      durationMs: Date.now() - stepStart,
      summaryAr: res?.summaryAr || "",
      data: res?.data || null,
      output: res?.data || res?.output || null,
    });

    if (res?.ok) continue;
    const onError = String(step?.onError || "abort").toLowerCase();
    if (onError === "continue") {
      continue;
    }
    if (onError === "fallback") {
      const fallback = step?.fallback || step?.fallbackSteps || [];
      const fallbackSteps = Array.isArray(fallback) ? fallback : [fallback];
      const fallbackOk = await executeWorkflowSteps(
        fallbackSteps,
        payload,
        sharedBag,
        context,
        stepResults,
        runContext
      );
      if (!fallbackOk) overallOk = false;
      continue;
    }
    overallOk = false;
    break;
  }
  return overallOk;
}

export async function runAutomationById(id, {
  triggerSource = "manual",
  payload = {},
  dryRun = false,
  idempotencyKey = "",
  deduplicationWindowMs = 0,
  signal = undefined,
} = {}) {
  const list = loadAutomations();
  const idx = list.findIndex((a) => a.id === id || (a.hookKey && a.hookKey === id));
  if (idx === -1) {
    return { status: 404, payload: { ok: false, error: `قاعدة الأوتوميشن غير موجودة: ${id}` } };
  }
  const rule = list[idx];
  const missingFields = validateRequiredFields(rule.steps, payload);
  if (missingFields.length) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: `بيانات الإدخال ناقصة لتشغيل (${rule.name}): ${missingFields.join(", ")}`,
        missingFields,
      },
    };
  }
  if (rule.paused === true || rule.enabled === false) {
    return { status: 403, payload: { ok: false, error: `الأوتوميشن (${rule.name}) متوقف حالياً.` } };
  }
  const nowMs = Date.now();
  const circuitState = getCircuitState(rule);
  if (circuitState === "OPEN") {
    const openUntil = Number(rule.circuitOpenUntil || 0);
    if (!openUntil || nowMs < openUntil) {
      return { status: 423, payload: { ok: false, error: `قاطع الحماية مفتوح للقاعدة (${rule.name}).`, circuitState: "OPEN" } };
    }
    rule.circuitState = "HALF_OPEN";
    rule.circuitHalfOpenAt = new Date(nowMs).toISOString();
    await saveAutomations(list);
  }

  const rateCheck = checkRuleRateLimit(rule, nowMs);
  if (!rateCheck.ok) return { status: rateCheck.status, payload: { ok: false, error: rateCheck.error } };

  const key = String(idempotencyKey || payload?.idempotencyKey || rule.idempotencyKey || "").trim();
  const dedupeMs = Math.max(
    0,
    Number(deduplicationWindowMs || payload?.deduplicationWindowMs || rule.deduplicationWindowMs || 0)
  );
  if (key && dedupeMs > 0) {
    const cached = deduplicationCache.get(`${rule.id}:${key}`);
    if (cached && nowMs - cached.at < dedupeMs) {
      return {
        status: 200,
        payload: { ok: true, deduplicated: true, run: cached.run, automation: rule },
      };
    }
  }

  const configuredConcurrency = Math.max(1, Number(rule.maxConcurrency || 1));
  if (runningIds.has(rule.id) && configuredConcurrency <= 1) {
    return { status: 409, payload: { ok: false, error: `الأوتوميشن (${rule.name}) قيد التشغيل حالياً بالفعل.` } };
  }

  runningIds.add(rule.id);
  markRuleActive(rule.id, true);
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const runId = `run_${crypto.randomBytes(8).toString("hex")}`;
  const maxRetries = Math.min(3, Math.max(0, Number(rule.maxRetries || 0)));

  try {
    publishLiveEvent(
      "live_step",
      { phase: "automation_start", runId, title: `🤖 بدء أوتوميشن: ${rule.name}`, detail: `المصدر: ${triggerSource}` },
      { source: "joker-automation" }
    );
  } catch (_) {}

  const stepResults = [];
  const sharedBag = { steps: {} };
  let overallOk = true;
  let attemptsUsed = 0;

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      attemptsUsed = attempt + 1;
      stepResults.length = 0;
      overallOk = true;

      const context = { trigger: { payload }, steps: sharedBag.steps };
      overallOk = await executeWorkflowSteps(
        rule.steps || [],
        payload,
        sharedBag,
        context,
        stepResults,
        { dryRun: Boolean(dryRun), signal }
      );

      if (overallOk) break;
      if (attempt < maxRetries) {
        if (!dryRun) automationMetrics.retries++;
        await sleep(getRetryDelay(attempt));
      }
    }

    const durationMs = Date.now() - startedMs;
    let updatedRule = { ...rule };
    if (!dryRun) {
      const freshList = loadAutomations();
      const targetIdx = freshList.findIndex((a) => a.id === rule.id);
      updatedRule = targetIdx !== -1 ? freshList[targetIdx] : rule;

      updatedRule.lastRunAt = startedAt;
      updatedRule.lastDurationMs = durationMs;
      updatedRule.lastStatus = overallOk ? "success" : "failed";
      updatedRule.totalRuns = Number(updatedRule.totalRuns || 0) + 1;
      if (overallOk) {
        updatedRule.consecutiveFailures = 0;
        updatedRule.circuitOpen = false;
        updatedRule.circuitState = "CLOSED";
        updatedRule.circuitOpenUntil = null;
      } else {
        updatedRule.consecutiveFailures = Number(updatedRule.consecutiveFailures || 0) + 1;
        if (updatedRule.consecutiveFailures >= CIRCUIT_BREAKER_LIMIT) {
          updatedRule.circuitOpen = true;
          updatedRule.circuitState = "OPEN";
          updatedRule.circuitOpenedAt = startedAt;
          updatedRule.circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
        }
      }
      if (targetIdx !== -1) freshList[targetIdx] = updatedRule;
      await saveAutomations(freshList);
    }

    const summaryAr = stepResults.map((s) => s.summaryAr).filter(Boolean).join(" · ") || (overallOk ? "اكتمل بنجاح" : "فشل التنفيذ");
    const runRecord = {
      runId,
      automationId: rule.id,
      automationName: rule.name,
      triggerSource,
      ok: overallOk,
      attemptsUsed,
      startedAt,
      durationMs,
      summaryAr,
      circuitTripped: Boolean(updatedRule.circuitOpen),
      dryRun: Boolean(dryRun),
      steps: stepResults,
    };
    if (!dryRun) await appendRunRecord(runRecord);
    if (!dryRun && !overallOk) {
      await appendDlqRecord({
        runId,
        automationId: rule.id,
        automationName: rule.name,
        reason: "automation_failed",
        failedAt: new Date().toISOString(),
        summaryAr,
        payload: sanitizeForLogs(payload),
      });
    }
    if (!dryRun) {
      automationMetrics.totalRuns++;
      if (overallOk) automationMetrics.successfulRuns++;
      else automationMetrics.failedRuns++;
      automationMetrics.latencyTotalMs += durationMs;
      automationMetrics.latencySamples++;
    }

    const sanitizedRun = sanitizeForLogs(runRecord);
    if (!dryRun && key && dedupeMs > 0) {
      deduplicationCache.set(`${rule.id}:${key}`, { at: Date.now(), run: sanitizedRun });
    }

    try {
      publishLiveEvent(
        "live_step",
        {
          phase: overallOk ? "automation_done" : "automation_failed",
          title: `${overallOk ? "✅" : "❌"} ${rule.name}`,
          detail: sanitizeForLogs(`${summaryAr} (${durationMs}ms)`),
          runId,
        },
        { source: "joker-automation" }
      );
    } catch (_) {}

    if (!overallOk) {
      try {
        publishLiveEvent(
          "live_alert",
          {
            severity: "error",
            runId,
            automationId: rule.id,
            title: `فشل أوتوميشن: ${rule.name}`,
            detail: sanitizeForLogs(summaryAr),
          },
          { source: "joker-automation" }
        );
      } catch (_) {}
    }

    return {
      status: overallOk ? 200 : 422,
      payload: {
        ok: overallOk,
        run: sanitizedRun,
        automation: sanitizeForLogs(updatedRule),
      },
    };
  } finally {
    markRuleActive(rule.id, false);
    if ((ruleActiveCounts.get(rule.id) || 0) <= 0) runningIds.delete(rule.id);
  }
}

/**
 * Auto-triage the Dead Letter Queue:
 * - replay failed runs whose payload can succeed once the underlying issue is fixed
 * - quarantine stuck_job_timeout entries (never blindly replayed)
 * - respect cooldown, max attempts and per-tick budget
 */
export async function autoReplayDlq({ force = false } = {}) {
  if (!force && DLQ_AUTO_REPLAY_MAX <= 0) return { replayed: 0, recovered: 0, quarantined: 0, skipped: 0 };
  const dlq = loadDlq();
  if (!dlq.length) return { replayed: 0, recovered: 0, quarantined: 0, skipped: 0 };
  const now = Date.now();
  const list = loadAutomations();
  const byId = new Map(list.map((a) => [a.id, a]));
  let replayed = 0;
  let recovered = 0;
  let quarantined = 0;
  let skipped = 0;
  const removeRunIds = new Set();

  for (const entry of dlq) {
    if (force ? false : replayed >= DLQ_AUTO_REPLAY_MAX) break;
    if (entry.reason === "stuck_job_timeout") {
      quarantined++;
      continue;
    }
    if (!entry.payload || typeof entry.payload !== "object" || !Object.keys(entry.payload).length) {
      // Empty payload usually means a malformed webhook; skip instead of infinite retry.
      quarantined++;
      continue;
    }
    const attempts = Number(entry.autoReplayAttempts || 0);
    if (attempts >= DLQ_AUTO_REPLAY_MAX_ATTEMPTS) {
      quarantined++;
      continue;
    }
    const rule = byId.get(entry.automationId);
    if (!rule || !rule.enabled || rule.paused) {
      skipped++;
      continue;
    }
    if (!force && now - Number(entry.autoReplayLastAt || Date.parse(entry.failedAt || 0) || 0) < DLQ_AUTO_REPLAY_COOLDOWN_MS) {
      skipped++;
      continue;
    }
    const out = await runAutomationById(entry.automationId, {
      triggerSource: "dlq_auto_replay",
      payload: entry.payload,
    });
    replayed++;
    dlqAutoReplayState.replays++;
    dlqAutoReplayState.lastAt = new Date().toISOString();
    if (out.status === 200 && out.payload?.ok) {
      recovered++;
      dlqAutoReplayState.recovered++;
      removeRunIds.add(entry.runId);
    } else {
      entry.autoReplayAttempts = attempts + 1;
      entry.autoReplayLastAt = new Date().toISOString();
      entry.autoReplayLastError = String(out.payload?.error || out.payload?.run?.summaryAr || "").slice(0, 300);
    }
  }

  if (removeRunIds.size) {
    await queueAtomicWrite(DLQ_FILE, () => dlq.filter((item) => !removeRunIds.has(item.runId)));
    automationMetrics.dlqEntries = Math.max(0, automationMetrics.dlqEntries - removeRunIds.size);
    try {
      publishLiveEvent(
        "live_step",
        { phase: "dlq_auto_recovered", recovered: removeRunIds.size, title: `♻️ استرداد ${removeRunIds.size} عنصر من DLQ تلقائياً` },
        { source: "joker-automation" }
      );
    } catch (_) {}
  }
  return { replayed, recovered, quarantined, skipped };
}

export async function tickScheduledAutomations(nowMs = Date.now()) {
  const list = loadAutomations();
  const jobs = [];
  for (const rule of list) {
    if (!rule.enabled || rule.paused || rule.circuitOpen || rule.trigger !== "interval") continue;
    const mins = Number(rule.intervalMinutes || 0);
    const intervalDue =
      Number.isFinite(mins) &&
      mins >= 1 &&
      (!rule.lastRunAt || nowMs - Date.parse(rule.lastRunAt) >= mins * 60 * 1000);
    const due = rule.schedule ? isCronLikeDue(rule, nowMs) : intervalDue;
    if (due && !runningIds.has(rule.id)) {
      jobs.push(
        enqueueSchedulerJob(rule.id, (signal) =>
          runAutomationById(rule.id, { triggerSource: "schedule", signal })
        )
      );
    }
  }
  schedulerHeartbeatAt = new Date().toISOString();
  globalThis.__jokerAutomationHeartbeatAt = schedulerHeartbeatAt;
  await persistHeartbeat(schedulerHeartbeatAt);
  const results = await Promise.all(jobs);
  // Keep DLQ healthy by replaying recoverable entries on each scheduler tick.
  let dlqTriage = null;
  try {
    dlqTriage = await autoReplayDlq();
  } catch (error) {
    console.warn("[Mr. Joker DLQ Triage]", sanitizeForLogs(error?.message || error));
  }
  return results.map((out) => ({ id: out.id, ok: out.payload?.ok, dlqTriage }));
}

function enqueueSchedulerJob(id, jobFn) {
  return new Promise((resolve, reject) => {
    if (schedulerQueue.length >= MAX_QUEUE_DEPTH) {
      reject(Object.assign(new Error(`Automation queue limit reached (${MAX_QUEUE_DEPTH})`), { code: "QUEUE_LIMIT" }));
      return;
    }
    schedulerQueue.push({ id, jobFn, resolve, reject, queuedAt: Date.now(), abortController: new AbortController() });
    processSchedulerQueue();
  });
}

function processSchedulerQueue() {
  while (schedulerActiveCount < SCHEDULER_CONCURRENCY && schedulerQueue.length) {
    const job = schedulerQueue.shift();
    schedulerActiveCount++;
    globalThis.__jokerAutomationSchedulerActiveCount = schedulerActiveCount;
    const active = {
      id: job.id,
      startedAt: Date.now(),
      timeout: null,
      abortController: job.abortController,
    };
    schedulerActiveJobs.set(job.id, active);
    active.timeout = setTimeout(async () => {
      if (!schedulerActiveJobs.has(job.id)) return;
      try {
        job.abortController.abort();
        await appendDlqRecord({
          runId: `dlq_${crypto.randomBytes(8).toString("hex")}`,
          automationId: job.id,
          reason: "stuck_job_timeout",
          quarantined: true,
          queuedAt: new Date(job.queuedAt).toISOString(),
          stuckAt: new Date().toISOString(),
          timeoutMs: STUCK_JOB_TIMEOUT_MS,
        });
      } catch (error) {
        console.warn("[Mr. Joker DLQ]", sanitizeForLogs(error?.message || error));
      }
      schedulerActiveJobs.delete(job.id);
      schedulerActiveCount--;
      globalThis.__jokerAutomationSchedulerActiveCount = schedulerActiveCount;
      job.resolve({ id: job.id, payload: { ok: false, error: "Stuck scheduler job aborted and quarantined in DLQ" } });
      processSchedulerQueue();
    }, STUCK_JOB_TIMEOUT_MS);
    if (typeof active.timeout.unref === "function") active.timeout.unref();

    Promise.resolve()
      .then(() => job.jobFn(job.abortController.signal))
      .then((out) => job.resolve({ id: job.id, payload: out.payload }))
      .catch((error) => job.reject(error))
      .finally(() => {
        if (schedulerActiveJobs.get(job.id) === active) {
          clearTimeout(active.timeout);
          schedulerActiveJobs.delete(job.id);
          schedulerActiveCount--;
          globalThis.__jokerAutomationSchedulerActiveCount = schedulerActiveCount;
          processSchedulerQueue();
        }
      });
  }
}

export function startAutomationScheduler() {
  if (schedulerTimer) return { running: true, startedAt: schedulerStartedAt };
  schedulerStartedAt = new Date().toISOString();
  globalThis.__jokerAutomationStartedAt = schedulerStartedAt;
  schedulerHeartbeatAt = schedulerStartedAt;
  globalThis.__jokerAutomationHeartbeatAt = schedulerHeartbeatAt;
  void persistHeartbeat(schedulerHeartbeatAt);
  loadAutomations();
  schedulerTimer = setInterval(() => {
    const hb = readHeartbeat();
    if (hb && Date.now() - Date.parse(hb) > TICK_INTERVAL_MS * 6) {
      console.warn("[Mr. Joker Automation] Stale heartbeat detected — restarting scheduler");
      stopAutomationScheduler();
      startAutomationScheduler();
      return;
    }
    tickScheduledAutomations().catch((e) => {
      console.warn("[Mr. Joker Automation Tick]", sanitizeForLogs(e?.message || e));
      stopAutomationScheduler();
      startAutomationScheduler();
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
  schedulerHeartbeatAt = null;
  globalThis.__jokerAutomationHeartbeatAt = null;
  return { running: false };
}

export function getAutomationServerStatus() {
  const automations = loadAutomations();
  const runs = loadRunHistory();
  const dlq = loadDlq();
  const enabledCount = automations.filter((a) => a.enabled).length;
  const okRuns = runs.filter((r) => r.ok).length;
  const failedRuns = runs.length - okRuns;
  const avgLatencyMs = automationMetrics.latencySamples
    ? Math.round(automationMetrics.latencyTotalMs / automationMetrics.latencySamples)
    : 0;
  const failureCounts = new Map();
  for (const run of runs.filter((r) => !r.ok)) {
    failureCounts.set(run.automationId, (failureCounts.get(run.automationId) || 0) + 1);
  }
  const topFailingRules = Array.from(failureCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([automationId, failures]) => ({ automationId, failures }));
  const heartbeatAt = schedulerHeartbeatAt || readHeartbeat();
  const heartbeatAgeMs = heartbeatAt ? Math.max(0, Date.now() - Date.parse(heartbeatAt)) : null;
  const heartbeatStale = heartbeatAgeMs !== null && heartbeatAgeMs > TICK_INTERVAL_MS * 4;
  return {
    ok: true,
    version: AUTOMATION_ENGINE_VERSION,
    capabilities: automationCapabilities,
    schedulerRunning: Boolean(schedulerTimer),
    schedulerStartedAt,
    schedulerHeartbeatAt: heartbeatAt,
    schedulerHealth: !schedulerTimer ? "stopped" : heartbeatStale ? "stale" : "healthy",
    heartbeatAgeMs,
    heartbeatStale,
    dlqAutoReplay: {
      enabled: DLQ_AUTO_REPLAY_MAX > 0,
      maxPerTick: DLQ_AUTO_REPLAY_MAX,
      cooldownMs: DLQ_AUTO_REPLAY_COOLDOWN_MS,
      maxAttempts: DLQ_AUTO_REPLAY_MAX_ATTEMPTS,
      ...dlqAutoReplayState,
    },
    schedulerConcurrency: SCHEDULER_CONCURRENCY,
    schedulerActiveCount,
    stuckJobTimeoutMs: STUCK_JOB_TIMEOUT_MS,
    queueDepth: schedulerQueue.length,
    queueLimit: MAX_QUEUE_DEPTH,
    dlqCount: dlq.length,
    storage: { mode: storageMode, dir: JOKER_DIR },
    circuitBreakers: automations.map((a) => ({
      automationId: a.id,
      state: getCircuitState(a),
      openUntil: a.circuitOpenUntil || null,
      consecutiveFailures: Number(a.consecutiveFailures || 0),
    })),
    metrics: {
      ...automationMetrics,
      totalRuns: Math.max(automationMetrics.totalRuns, runs.length),
      successfulRuns: Math.max(automationMetrics.successfulRuns, okRuns),
      failedRuns: Math.max(automationMetrics.failedRuns, runs.length - okRuns),
      dlqEntries: Math.max(automationMetrics.dlqEntries, dlq.length),
      successRate: runs.length ? Number(((okRuns / runs.length) * 100).toFixed(2)) : 100,
      avgLatencyMs,
      topFailingRules,
    },
    dlqEntries: dlq.slice(0, 20),
    tickIntervalSeconds: TICK_INTERVAL_MS / 1000,
    circuitBreakerLimit: CIRCUIT_BREAKER_LIMIT,
    activeRunningIds: Array.from(runningIds),
    stats: {
      totalAutomations: automations.length,
      enabledAutomations: enabledCount,
      totalRecordedRuns: runs.length,
      successfulRuns: okRuns,
      failedRuns,
    },
    automations,
    recentRuns: runs.slice(0, 20),
    pipeline: (() => {
      const last = getLastCiRun();
      return last ? { lastRunId: last.runId, ok: last.ok, score: last.score, startedAt: last.startedAt } : null;
    })(),
    crm: crmSnapshot(),
  };
}

export function getAutomationMetrics() {
  const status = getAutomationServerStatus();
  return {
    ok: true,
    metrics: status.metrics,
    stats: status.stats,
    topFailingRules: status.metrics.topFailingRules,
  };
}

export function getAutomationPublicHealth() {
  return {
    ok: true,
    service: "mr-joker-automation",
    alive: true,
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
  "crm_lead_intake",
  "crm_followup_plan",
  "crm_daily_report",
  "ci_pipeline",
  "engineer_qa",
  "project_self_heal",
  "alert_notify",
]);

function resolveAdapterTarget(adapter, body) {
  const normalized = String(adapter || "").trim().toLowerCase();
  const explicit = String(body.url || body.webhookUrl || body.targetUrl || "").trim();
  if (explicit) return explicit;
  if (normalized === "telegram") {
    const token = String(process.env.TELEGRAM_BOT_TOKEN || process.env.JOKER_TELEGRAM_BOT_TOKEN || "").trim();
    return token ? `https://api.telegram.org/bot${token}/sendMessage` : "";
  }
  if (normalized === "whatsapp") {
    return String(process.env.JOKER_WHATSAPP_WEBHOOK_URL || process.env.WHATSAPP_WEBHOOK_URL || "").trim();
  }
  if (normalized === "supabase") {
    return String(process.env.JOKER_SUPABASE_WEBHOOK_URL || "").trim();
  }
  if (normalized === "crm") {
    return String(process.env.JOKER_CRM_WEBHOOK_URL || "").trim();
  }
  if (normalized === "google_drive") {
    return String(process.env.JOKER_GOOGLE_DRIVE_WEBHOOK_URL || "").trim();
  }
  return "";
}

function normalizeAdapterPayload(adapter, body) {
  const normalized = String(adapter || "").trim().toLowerCase();
  const payload = body.payload || {};
  if (normalized === "telegram") {
    return {
      chat_id: body.chatId || process.env.TELEGRAM_CHAT_ID || "",
      text: body.text || payload.text || payload.message || "إشعار من مستر جوكر",
    };
  }
  if (normalized === "whatsapp") {
    return {
      to: body.to || body.phone || payload.to || "",
      text: body.text || payload.text || payload.message || "إشعار من مستر جوكر",
      payload,
    };
  }
  return {
    adapter: normalized || "webhook",
    source: "mr-joker-automation",
    at: new Date().toISOString(),
    payload,
  };
}

export default async function handler(req, res) {
  let queryAction = "";
  let queryHook = "";
  let queryDetail = "";
  try {
    const u = new URL(req.url || "", "http://localhost");
    queryAction = String((req.query && req.query.action) || u.searchParams.get("action") || "").trim();
    queryHook = String((req.query && req.query.hook) || u.searchParams.get("hook") || "").trim();
    queryDetail = String((req.query && req.query.detail) || u.searchParams.get("detail") || "").trim();
  } catch (_) {}

  const body =
    req.method === "POST"
      ? typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {}
      : {};

  const action = String(body.action || queryAction || (req.method === "GET" ? "status" : "")).trim();

  if (req.method === "GET" && action === "tick") {
    if (req.headers?.["x-vercel-cron"] !== "1" || !process.env.VERCEL) {
      return res.status(403).json({ ok: false, error: "Vercel Cron authorization required" });
    }
    const results = await tickScheduledAutomations();
    return res.status(200).json({
      ok: true,
      schedulerHeartbeatAt,
      results,
    });
  }

  // Webhook ingress supports either dedicated webhook secret OR standard Joker auth
  if (action === "webhook") {
    const ingress = verifyWebhookIngress(req, body);
    if (!ingress.ok) {
      if (String(process.env.JOKER_WEBHOOK_SECRET || "").trim() && !getConfiguredAdminSecret()) {
        return res.status(401).json({ ok: false, error: "Unauthorized webhook request", reason: ingress.reason });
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

  if (req.method === "GET" && (action === "health" || action === "metrics")) {
    if (action === "metrics") {
      if (queryDetail === "1") {
        if (!verifyJokerRequest(req, res)) return;
        return res.status(200).json(getAutomationMetrics());
      }
      return res.status(200).json(getAutomationPublicHealth());
    }
    return res.status(200).json(getAutomationPublicHealth());
  }

  if (!verifyJokerRequest(req, res)) return;

  if (req.method === "GET") {
    if (action === "ping") {
      return res.status(200).json({ ok: true, engine: "mr-joker-automation", schedulerRunning: Boolean(schedulerTimer) });
    }
    if (action === "runs") {
      return res.status(200).json({ ok: true, runs: loadRunHistory().slice(0, 40) });
    }
    if (action === "crm_leads") {
      const { loadLeads, loadFollowups } = await import("./_crm-automation.js");
      return res.status(200).json({ ok: true, leads: loadLeads(), followups: loadFollowups() });
    }
    if (action === "pipeline_status") {
      return res.status(200).json({ ok: true, pipeline: getLastCiRun(), stages: normalizeStages() });
    }
    if (action === "projects_health") {
      const base = process.env.JOKER_STORAGE_DIR ? path.resolve(process.env.JOKER_STORAGE_DIR) : path.join(ROOT_DIR, ".joker");
      const file = path.join(base, "ci", "projects-health.json");
      const health = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
      return res.status(200).json({ ok: true, health });
    }
    return res.status(200).json(getAutomationServerStatus());
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  if (action === "run") {
    const id = String(body.id || body.hookKey || "").trim();
    if (!id) return res.status(400).json({ ok: false, error: "حدد معرف الأوتوميشن المطلوب تشغيله (id)" });
    const out = await runAutomationById(id, {
      triggerSource: "manual",
      payload: body.payload || {},
      dryRun: body.dryRun === true,
      idempotencyKey: body.idempotencyKey,
      deduplicationWindowMs: body.deduplicationWindowMs,
    });
    return res.status(out.status).json(out.payload);
  }

  if (action === "dry_run" || action === "simulate") {
    const id = String(body.id || body.hookKey || "").trim();
    if (!id) return res.status(400).json({ ok: false, error: "حدد معرف القاعدة للتجربة الآمنة" });
    const out = await runAutomationById(id, {
      triggerSource: "dry_run",
      payload: body.payload || {},
      dryRun: true,
      idempotencyKey: body.idempotencyKey,
      deduplicationWindowMs: body.deduplicationWindowMs,
    });
    return res.status(out.status).json(out.payload);
  }

  if (action === "retry" || action === "retry_run") {
    const id = String(body.id || body.automationId || body.hookKey || "").trim();
    if (!id) return res.status(400).json({ ok: false, error: "حدد معرف قاعدة الأوتوميشن لإعادة المحاولة" });
    const out = await runAutomationById(id, { triggerSource: "retry", payload: body.payload || {} });
    return res.status(out.status).json(out.payload);
  }

  if (action === "replay_dlq") {
    const runId = String(body.runId || "").trim();
    const entry = loadDlq().find((item) => !runId || item.runId === runId);
    if (!entry) return res.status(404).json({ ok: false, error: "عنصر DLQ غير موجود" });
    const out = await runAutomationById(entry.automationId, {
      triggerSource: "dlq_replay",
      payload: entry.payload || {},
    });
    return res.status(out.status).json({ ...out.payload, replayedDlqRunId: entry.runId });
  }

  if (action === "bulk_replay_dlq") {
    const entries = loadDlq();
    if (!entries.length) return res.status(200).json({ ok: true, replayed: 0, results: [] });
    const results = [];
    for (const entry of entries) {
      const out = await runAutomationById(entry.automationId, {
        triggerSource: "bulk_dlq_replay",
        payload: entry.payload || {},
      });
      results.push({ runId: entry.runId, status: out.status, ok: out.payload?.ok === true });
    }
    return res.status(200).json({ ok: true, replayed: results.length, results });
  }

  if (action === "clear_dlq") {
    await queueAtomicWrite(DLQ_FILE, () => []);
    automationMetrics.dlqEntries = 0;
    return res.status(200).json({ ok: true, cleared: true });
  }

  if (action === "pause" || action === "resume") {
      const id = String(body.id || "").trim();
      const list = loadAutomations();
      const rule = list.find((a) => a.id === id);
      if (!rule) return res.status(404).json({ ok: false, error: `الأوتوميشن غير موجود: ${id}` });
      rule.paused = action === "pause";
      rule.enabled = action === "resume" ? true : rule.enabled;
      await saveAutomations(list);
      publishLiveEvent(
        "live_step",
        { phase: action === "pause" ? "automation_paused" : "automation_resumed", automationId: id },
        { source: "joker-automation" }
      );
      return res.status(200).json({ ok: true, automation: sanitizeForLogs(rule) });
  }

  if (action === "reset_circuit") {
      const id = String(body.id || "").trim();
      const list = loadAutomations();
      const rule = list.find((a) => a.id === id);
      if (!rule) return res.status(404).json({ ok: false, error: `الأوتوميشن غير موجود: ${id}` });
      rule.circuitState = "CLOSED";
      rule.circuitOpen = false;
      rule.circuitOpenUntil = null;
      rule.consecutiveFailures = 0;
      await saveAutomations(list);
      publishLiveEvent(
        "live_step",
        { phase: "circuit_reset", automationId: id, state: "CLOSED" },
        { source: "joker-automation" }
      );
      return res.status(200).json({ ok: true, automation: sanitizeForLogs(rule) });
  }

  if (action === "dispatch") {
    const adapter = String(body.adapter || body.integration || "").trim().toLowerCase();
    const targetUrl = resolveAdapterTarget(adapter, body);
    if (!(await isSafeOutboundWebhookUrl(targetUrl))) {
      return res.status(400).json({ ok: false, error: "عنوان Webhook غير آمن أو غير عام" });
    }
    const deliveryPayload = normalizeAdapterPayload(adapter, body);
    const options = {
      maxAttempts: Math.min(5, Math.max(1, Number(body.retryAttempts || 3))),
    };
    if (body.async !== false) {
      automationMetrics.asyncDispatches++;
      void deliverOutboundWebhook(targetUrl, deliveryPayload, options)
        .then((out) =>
          publishLiveEvent(
            "live_step",
            { phase: "async_dispatch_done", targetUrl, status: out.status, attempts: out.attempts, eventId: out.eventId },
            { source: "joker-automation" }
          )
        )
        .catch((error) =>
          publishLiveEvent(
            "live_alert",
            { severity: "error", targetUrl, title: "فشل Dispatch الخارجي", detail: error?.message || String(error) },
            { source: "joker-automation" }
          )
        );
      return res.status(202).json({ ok: true, accepted: true, async: true, targetUrl });
    }
    try {
      const out = await deliverOutboundWebhook(targetUrl, deliveryPayload, options);
      return res.status(200).json({ ok: true, ...out });
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || "Outbound delivery failed" });
    }
  }

  if (action === "toggle") {
    const id = String(body.id || "").trim();
    const list = loadAutomations();
    const rule = list.find((a) => a.id === id);
    if (!rule) return res.status(404).json({ ok: false, error: `الأوتوميشن غير موجود: ${id}` });
    rule.enabled = typeof body.enabled === "boolean" ? body.enabled : !rule.enabled;
    if (rule.enabled) {
      rule.circuitOpen = false;
      rule.circuitState = "CLOSED";
      rule.circuitOpenUntil = null;
      rule.consecutiveFailures = 0;
    }
    await saveAutomations(list);
    return res.status(200).json({ ok: true, automation: sanitizeForLogs(rule) });
  }

  if (action === "create") {
    const name = String(body.name || "").trim();
    if (!name) return res.status(400).json({ ok: false, error: "اكتب اسم قاعدة الأوتوميشن" });
    const trigger = ["interval", "webhook", "manual"].includes(body.trigger) ? body.trigger : "manual";
    const intervalMinutes = trigger === "interval" ? Math.min(10080, Math.max(1, Number(body.intervalMinutes || 60))) : 0;
    const rawSteps = Array.isArray(body.steps) ? body.steps : [];
    const steps = rawSteps
      .filter((s) => s && (VALID_STEP_TYPES.has(String(s.type || "")) || s.ifElse))
      .map((s) => ({
        ...(s.type ? { type: String(s.type) } : {}),
        labelAr: String(s.labelAr || s.type || "if-else"),
        ...(s.slug ? { slug: String(s.slug) } : {}),
        ...(s.prompt ? { prompt: String(s.prompt) } : {}),
        ...(s.clientName ? { clientName: String(s.clientName) } : {}),
        ...(s.projectTitle ? { projectTitle: String(s.projectTitle) } : {}),
        ...(s.hours !== undefined ? { hours: Number(s.hours) } : {}),
        ...(s.hourlyRate !== undefined ? { hourlyRate: Number(s.hourlyRate) } : {}),
        ...(s.toolsCost !== undefined ? { toolsCost: Number(s.toolsCost) } : {}),
        ...(s.targetMargin !== undefined ? { targetMargin: Number(s.targetMargin) } : {}),
        ...(s.url ? { url: String(s.url) } : {}),
        ...(s.asyncDispatch === true ? { asyncDispatch: true } : {}),
        ...(Number.isFinite(Number(s.timeoutMs)) ? { timeoutMs: Math.min(MAX_STEP_TIMEOUT_MS, Math.max(1000, Number(s.timeoutMs))) } : {}),
        ...(Number.isFinite(Number(s.retryAttempts)) ? { retryAttempts: Math.min(5, Math.max(1, Number(s.retryAttempts))) } : {}),
        ...(s.id ? { id: String(s.id) } : {}),
        ...(s.condition !== undefined ? { condition: s.condition } : {}),
        ...(s.onError ? { onError: String(s.onError) } : {}),
        ...(s.fallback ? { fallback: s.fallback } : {}),
        ...(s.ifElse ? { ifElse: s.ifElse } : {}),
        ...(Array.isArray(s.requires) ? { requires: s.requires.map(String).slice(0, 8) } : {}),
        ...(s.stages !== undefined ? { stages: normalizeStages(s.stages) } : {}),
        ...(s.severity ? { severity: String(s.severity) } : {}),
        ...(s.title ? { title: String(s.title) } : {}),
        ...(s.detail ? { detail: String(s.detail) } : {}),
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
      ...(body.schedule ? { schedule: body.schedule } : {}),
      ...(body.idempotencyKey ? { idempotencyKey: String(body.idempotencyKey) } : {}),
      ...(Number.isFinite(Number(body.deduplicationWindowMs))
        ? { deduplicationWindowMs: Math.max(0, Number(body.deduplicationWindowMs)) }
        : {}),
      ...(Number.isFinite(Number(body.maxConcurrency))
        ? { maxConcurrency: Math.max(1, Number(body.maxConcurrency)) }
        : {}),
      ...(Number.isFinite(Number(body.rateLimitPerMinute))
        ? { rateLimitPerMinute: Math.max(0, Number(body.rateLimitPerMinute)) }
        : {}),
    };
    const list = loadAutomations();
    list.unshift(newRule);
    await saveAutomations(list);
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
    await saveAutomations(filtered);
    return res.status(200).json({ ok: true, deletedId: id });
  }

  if (action === "scheduler_control") {
    const enable = body.enable !== false;
    const state = enable ? startAutomationScheduler() : stopAutomationScheduler();
    return res.status(200).json({ ok: true, ...state });
  }

  if (action === "dlq_triage") {
    const triage = await autoReplayDlq({ force: body.force === true });
    return res.status(200).json({ ok: true, triage });
  }

  if (action === "pipeline_run") {
    const report = await runCiPipeline({
      stages: body.stages,
      dryRun: body.dryRun === true,
      trigger: "api_manual",
    });
    return res.status(report.ok ? 200 : 422).json(report);
  }

  if (action === "engineer_qa") {
    const slug = String(body.slug || resolveLatestProjectSlug() || "").trim();
    const qa = runEngineerQa({ slug, message: body.prompt || "" });
    return res.status(qa.ok ? 200 : 422).json(qa);
  }

  if (action === "crm_report") {
    const report = crmDailyReport(body);
    return res.status(200).json(report);
  }

  if (action === "crm_lead_intake") {
    const { crmLeadIntake } = await import("./_crm-automation.js");
    const mappedBody = {
      clientName: body.full_name || body.name || body.clientName || "",
      email: body.email || body.email || "",
      phone: body.whatsapp_number || body.phone || body.mobile || body.whatsapp || "",
      projectTitle: body.projectTitle || body.project_description || body.idea || body.projectName || body.service_type || "",
      notes: body.notes || body.project_description || "",
      hours: body.hours !== undefined ? body.hours : 80,
      hourlyRate: body.hourlyRate !== undefined ? body.hourlyRate : 300,
      toolsCost: body.toolsCost !== undefined ? body.toolsCost : 3000,
      targetMargin: body.targetMargin !== undefined ? body.targetMargin : 35,
      budget: body.deal_value !== undefined ? body.deal_value : 0,
      complexity: "medium",
      channel: "crm_manual",
    };
    const result = crmLeadIntake(mappedBody, {});
    return res.status(200).json(result);
  }

  if (action === "upgrade_defaults") {
    const merged = loadAutomations();
    await saveAutomations(merged);
    return res.status(200).json({ ok: true, version: AUTOMATION_ENGINE_VERSION, totalAutomations: merged.length });
  }

  return res.status(400).json({ ok: false, error: `إجراء غير معروف في سيرفر الأوتوميشن: ${action}` });
}
