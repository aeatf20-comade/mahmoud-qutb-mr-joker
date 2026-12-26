// ============================================================================
// 💼 Mr. Joker CRM Automation Engine — api/_crm-automation.js
// Lead intake -> qualification scoring -> quote linkage -> follow-up plan -> daily report
// Local-first, deterministic, zero external dependencies, secrets-safe.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT_DIR, slugify } from "./_shared.js";
import { publishLiveEvent } from "./joker-hub.js";

const MAX_LEADS = 500;
const MAX_FOLLOWUPS = 800;

function getCrmDir() {
  const base = process.env.JOKER_STORAGE_DIR
    ? path.resolve(process.env.JOKER_STORAGE_DIR)
    : path.join(ROOT_DIR, ".joker");
  return path.join(base, "crm");
}

function getCrmFile(name) {
  return path.join(getCrmDir(), name);
}

function readJsonArray(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

function cleanText(value, maxLen = 240) {
  return String(value ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

export function normalizePhone(raw) {
  let phone = String(raw ?? "").replace(/[^\d+]/g, "");
  if (phone.startsWith("0020")) phone = `0${phone.slice(4)}`;
  else if (phone.startsWith("20") && phone.length >= 12) phone = `0${phone.slice(2)}`;
  else if (phone.startsWith("+20")) phone = `0${phone.slice(3)}`;
  return phone.slice(0, 20);
}

export function normalizeLead(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const email = cleanText(source.email || source.leadEmail, 160).toLowerCase();
  const phone = normalizePhone(source.phone || source.mobile || source.whatsapp);
  return {
    clientName: cleanText(source.clientName || source.name || source.leadName || "عميل جديد", 120),
    company: cleanText(source.company || source.companyName, 120),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    phone,
    projectTitle: cleanText(source.projectTitle || source.idea || source.projectName || "منصة رقمية متكاملة", 180),
    hours: Number(source.hours) > 0 ? Number(source.hours) : 80,
    hourlyRate: Number(source.hourlyRate) > 0 ? Number(source.hourlyRate) : 300,
    toolsCost: Number(source.toolsCost) >= 0 ? Number(source.toolsCost) : 3000,
    targetMargin: Number(source.targetMargin) > 0 ? Number(source.targetMargin) : 35,
    budget: Number(source.budget) >= 0 ? Number(source.budget) : 0,
    complexity: cleanText(source.complexity || "medium", 32).toLowerCase(),
    channel: cleanText(source.channel || source.source || "webhook", 48),
    notes: cleanText(source.notes || source.message, 500),
  };
}

export function scoreLead(lead) {
  let score = 25;
  if (lead.phone) score += 15;
  if (lead.email) score += 10;
  if (lead.company) score += 5;
  if (lead.hours >= 120) score += 20;
  else if (lead.hours >= 60) score += 12;
  if (lead.budget >= 50000) score += 15;
  else if (lead.budget >= 20000) score += 8;
  if (/^(high|enterprise|معقد|متقدم)$/i.test(lead.complexity)) score += 10;
  score = Math.max(0, Math.min(100, score));
  const tier = score >= 75 ? "A" : score >= 50 ? "B" : "C";
  const priority = tier === "A" ? "عاجل — تواصل خلال 24 ساعة" : tier === "B" ? "مجدول — تواصل خلال 3 أيام" : "متابعة دورية";
  return { score, tier, priority };
}

export function loadLeads() {
  return readJsonArray(getCrmFile("leads.json"));
}

export function saveLeads(list) {
  writeJsonAtomic(getCrmFile("leads.json"), list.slice(-MAX_LEADS));
}

export function loadFollowups() {
  return readJsonArray(getCrmFile("followups.json"));
}

export function saveFollowups(list) {
  writeJsonAtomic(getCrmFile("followups.json"), list.slice(-MAX_FOLLOWUPS));
}

export function crmLeadIntake(payload = {}, sharedBag = {}) {
  const lead = normalizeLead(payload);
  const qualification = scoreLead(lead);
  const now = new Date();
  const leads = loadLeads();
  const duplicate = leads.find(
    (item) =>
      (lead.phone && item.phone === lead.phone) ||
      (lead.email && item.email === lead.email)
  );
  if (duplicate) {
    duplicate.touchCount = Number(duplicate.touchCount || 0) + 1;
    duplicate.lastSeenAt = now.toISOString();
    duplicate.qualification = qualification;
    duplicate.notes = lead.notes || duplicate.notes;
    saveLeads(leads);
    sharedBag.crmLead = duplicate;
    return {
      ok: true,
      summaryAr: `تحديث عميل موجود (${duplicate.id}) — تصنيف ${qualification.tier} (${qualification.score}/100) · ${duplicate.touchCount} تفاعل`,
      data: { lead: duplicate, duplicate: true, qualification },
    };
  }
  const record = {
    id: `lead_${now.getTime().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    status: "new",
    createdAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
    touchCount: 1,
    ...lead,
    qualification,
  };
  leads.push(record);
  saveLeads(leads);
  sharedBag.crmLead = record;
  try {
    publishLiveEvent(
      "live_step",
      {
        phase: "crm_lead_qualified",
        leadId: record.id,
        tier: qualification.tier,
        score: qualification.score,
        title: `💼 عميل جديد: ${record.clientName} (${qualification.tier})`,
      },
      { source: "joker-crm-automation" }
    );
  } catch (_) {}
  return {
    ok: true,
    summaryAr: `تسجيل عميل جديد (${record.id}) — تصنيف ${qualification.tier} (${qualification.score}/100) · ${qualification.priority}`,
    data: { lead: record, duplicate: false, qualification },
  };
}

export function crmFollowupPlan(payload = {}, sharedBag = {}) {
  const lead = sharedBag.crmLead || normalizeLead(payload);
  const quote = sharedBag.quote || null;
  const price = Math.round(quote?.pricing?.suggestedPrice || 0).toLocaleString("en-US");
  const days = quote?.pert?.finalWithBuffer ? quote.pert.finalWithBuffer.toFixed(1) : "غير محدد";
  const firstName = String(lead.clientName || "حضرتك").split(" ")[0];
  const plan = [
    {
      step: 1,
      dayOffset: 0,
      channel: lead.phone ? "whatsapp" : "email",
      subject: "تأكيد استلام الطلب والعرض المبدئي",
      message: `أهلاً ${firstName}، استلمت طلبك بخصوص «${lead.projectTitle}» وهجهز لك العرض الفني والمالي اليوم. أي تفاصيل إضافية تفضل تشاركها؟`,
    },
    {
      step: 2,
      dayOffset: 2,
      channel: "whatsapp",
      subject: "متابعة العرض الفني والمالي",
      message: `${firstName}، العرض جاهز${price ? ` بقيمة ${price} جنيه ومدة تسليم ${days} يوم عمل` : ""}. تحب نراجع نطاق العمل سوا؟`,
    },
    {
      step: 3,
      dayOffset: 7,
      channel: "call",
      subject: "مكالمة توضيح نطاق التنفيذ",
      message: `مكالمة قصيرة 15 دقيقة لمراجعة المتطلبات والمعادلات المعتمدة وخطوات التسليم لمشروع «${lead.projectTitle}».`,
    },
    {
      step: 4,
      dayOffset: 14,
      channel: "whatsapp",
      subject: "تحديث آخر موعد للعرض",
      message: `${firstName}، العرض الفني ساري لمدة 14 يوم. لو حابب نبدأ التنفيذ أقدر أثبّت لك الجدول الزمني اليوم.`,
    },
  ];
  const now = Date.now();
  const records = plan.map((item) => ({
    id: `fu_${now.toString(36)}_${item.step}`,
    leadId: lead.id || "",
    clientName: lead.clientName || "عميل جديد",
    status: "scheduled",
    dueAt: new Date(now + item.dayOffset * 24 * 60 * 60 * 1000).toISOString(),
    ...item,
  }));
  const all = loadFollowups().concat(records);
  saveFollowups(all);
  sharedBag.crmFollowups = records;
  return {
    ok: true,
    summaryAr: `تم جدولة ${records.length} خطوات متابعة للعميل (${lead.clientName || "عميل جديد"}) على مدار 14 يوماً`,
    data: { leadId: lead.id || "", count: records.length, followups: records, quotedPrice: quote?.pricing?.suggestedPrice || 0 },
  };
}

export function crmDailyReport(payload = {}) {
  const leads = loadLeads();
  const followups = loadFollowups();
  const now = new Date();
  const isoDay = now.toISOString().slice(0, 10);
  const dayStart = Date.parse(`${isoDay}T00:00:00.000Z`);
  const weekStart = dayStart - 6 * 24 * 60 * 60 * 1000;
  const today = leads.filter((l) => Date.parse(l.createdAt || 0) >= dayStart);
  const week = leads.filter((l) => Date.parse(l.createdAt || 0) >= weekStart);
  const tierCounts = { A: 0, B: 0, C: 0 };
  for (const lead of leads) {
    const tier = lead.qualification?.tier;
    if (tier in tierCounts) tierCounts[tier]++;
  }
  const weightedPipeline = leads.reduce((sum, l) => {
    const mult = l.qualification?.tier === "A" ? 0.7 : l.qualification?.tier === "B" ? 0.4 : 0.15;
    return sum + (Number(l.budget) || 0) * mult;
  }, 0);
  const pendingFollowups = followups.filter((f) => f.status !== "done").length;
  const md = `# التقرير التجاري اليومي — مستر جوكر (${isoDay})
- **عملاء جدد اليوم:** ${today.length}
- **عملاء آخر 7 أيام:** ${week.length}
- **إجمالي قاعدة العملاء:** ${leads.length} (A: ${tierCounts.A} · B: ${tierCounts.B} · C: ${tierCounts.C})
- **خطوات متابعة معلّقة:** ${pendingFollowups}
- **القيمة التقديرية المرجّحة للخط (Weighted Pipeline):** ${Math.round(weightedPipeline).toLocaleString("en-US")} جنيه

## أولوية التواصل اليوم
${leads
  .filter((l) => l.qualification?.tier === "A")
  .slice(-5)
  .map((l) => `- ${l.clientName} · ${l.projectTitle} · ${l.phone || l.email || "بدون وسيلة تواصل"}`)
  .join("\n") || "- لا يوجد عملاء تصنيف A حالياً"}
`;
  const file = getCrmFile(`daily-report-${isoDay}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, md, "utf8");
  const data = {
    date: isoDay,
    file: `.joker/crm/daily-report-${isoDay}.md`,
    newToday: today.length,
    newWeek: week.length,
    totalLeads: leads.length,
    tierCounts,
    pendingFollowups,
    weightedPipeline: Math.round(weightedPipeline),
  };
  return { ok: true, summaryAr: `تقرير CRM اليومي: ${today.length} عميل جديد · ${leads.length} إجمالي · خط مرجّح ${data.weightedPipeline.toLocaleString("en-US")} جنيه`, data };
}

export function crmSnapshot() {
  return {
    leadsCount: loadLeads().length,
    followupsCount: loadFollowups().length,
    reportsDir: ".joker/crm",
  };
}

export function buildCrmSectionForProposal(lead, followups) {
  if (!lead) return "";
  const lines = [
    "",
    "## 4. بيانات العميل والمتابعة",
    `- **العميل:** ${lead.clientName}${lead.company ? ` — ${lead.company}` : ""}`,
    `- **تصنيف الأولوية:** ${lead.qualification?.tier || "B"} (${lead.qualification?.score ?? 50}/100)`,
    lead.phone ? `- ** وسيلة التواصل:** ${lead.phone}` : "",
    `- **صلاحية العرض:** 14 يوماً من تاريخ الإصدار`,
    Array.isArray(followups) && followups.length
      ? `- **خطة المتابعة:** ${followups.length} نقاط تواصل مجدولة (يوم 0 / 2 / 7 / 14)`
      : "",
  ].filter(Boolean);
  return `${lines.join("\n")}\n`;
}

export { slugify };
