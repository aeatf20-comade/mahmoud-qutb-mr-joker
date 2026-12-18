// ============================================================================
// 📡 API Route & Live Listener: /api/joker-remote
// 1) مستمع الأوامر السحابي (Supabase Realtime / Live Poll على joker_remote_commands)
// 2) محرك تطبيق المعادلات التلقائي على الـ CRM (crm_formulas -> تحديث Supabase لحظياً)
// 3) وحدة التحكم في المواقع وصفحات الهبوط (mahmoud-landing, mr-speak, movie-night-lets-english)
// 🔒 حماية صارمة: لا يلمس api/joker-voice.js نهائياً
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret, getConfiguredAdminSecret, resolveSafePath } from "./_guard.js";
import { enforcePolicy, RISK_LEVELS } from "./core/policy-engine.js";

const SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const SB_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const WEB_ROOT = process.env.LOCAL_WORKSPACE_PATH || process.cwd();
const PROJECT_DIRS = {
  "mahmoud-landing": WEB_ROOT,
  "mr-speak": path.resolve(WEB_ROOT, "..", "MrSpeak-Latest-Full-Project 01015"),
  "movie-night-lets-english": path.join(WEB_ROOT, "generated-projects", "movie-night-lets-english"),
};

const LAPTOP_URL_MAP = {
  crm: "http://localhost:3000/crm",
  dashboard: "http://localhost:3000/crm",
  "command-center": "http://localhost:3000/command-center",
  command_center: "http://localhost:3000/command-center",
  starter: "http://localhost:3000/command-center",
  website: "http://localhost:3000/",
  site: "http://localhost:3000/",
  landing: "http://localhost:3000/",
  meeting: "http://localhost:3000/meeting",
  whatsapp: "https://web.whatsapp.com",
  vercel: "https://vercel.com",
  supabase: "https://supabase.com/dashboard/project/cdtmqkaxjoslteoodoou",
  github: "https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker",
  youtube: "https://www.youtube.com",
  facebook: "https://www.facebook.com",
  instagram: "https://www.instagram.com",
  google: "https://www.google.com",
  gmail: "https://mail.google.com/mail/u/0/#inbox",
  drive: "https://drive.google.com/drive/u/0/my-drive",
  gdrive: "https://drive.google.com/drive/u/0/my-drive",
  "movie-night": "http://localhost:3000/generated-projects/movie-night-lets-english/index.html",
  antigravity: "https://antigravity.google.com",
  chatgpt: "https://chatgpt.com",
};

function firstExistingPath(candidates) {
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch (_) {}
  }
  return null;
}

const BROWSER_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

const VSCODE_CANDIDATES = [
  path.join(process.env.LOCALAPPDATA || "C:\\Users\\Hp\\AppData\\Local", "Programs", "Microsoft VS Code", "Code.exe"),
  "C:\\Program Files\\Microsoft VS Code\\Code.exe",
];

function openTargetOnWindows(target) {
  const clean = String(target || "").trim();
  if (!clean) throw new Error("Empty laptop target");
  if (/^https?:\/\//i.test(clean)) {
    const browserExe = firstExistingPath(BROWSER_CANDIDATES);
    if (browserExe) {
      const child = spawn(browserExe, ["--new-tab", clean], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return clean;
    }
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-WindowStyle", "Hidden", "-Command", "Start-Process", "-FilePath", clean],
      { detached: true, stdio: "ignore", windowsHide: true }
    );
    child.unref();
    return clean;
  }
  const child = spawn("explorer.exe", [clean], { detached: true, stdio: "ignore" });
  child.unref();
  return clean;
}

async function executeLaptopControl(cmd) {
  const p = (cmd && typeof cmd.payload === "object" && cmd.payload) || {};
  const rawAction = String(p.action || "").trim().toLowerCase();
  let targetRaw = String(p.target || "").trim();
  let targetKey = targetRaw.toLowerCase();
  const textLower = String(cmd?.command_text || "").toLowerCase();

  let action = rawAction;
  if (!action) {
    if (/(باور\s*شيل|powershell|terminal|تيرمينال|cmd)/i.test(textLower)) {
      action = "open_app";
      targetRaw = targetRaw || "powershell";
      targetKey = targetRaw.toLowerCase();
    } else if (/(vscode|فيجوال|code)/i.test(textLower)) {
      action = "open_app";
      targetRaw = targetRaw || "vscode";
      targetKey = targetRaw.toLowerCase();
    } else if (/(مجلد|المشروع|folder)/i.test(textLower)) {
      action = "open_app";
      targetRaw = targetRaw || "project_folder";
      targetKey = targetRaw.toLowerCase();
    } else if (/(واتساب|whatsapp)/i.test(textLower)) {
      action = "open_url";
      targetRaw = targetRaw || "whatsapp";
      targetKey = targetRaw.toLowerCase();
    } else if (/(جيت\s*هاب|github)/i.test(textLower)) {
      action = "open_url";
      targetRaw = targetRaw || "github";
      targetKey = targetRaw.toLowerCase();
    } else if (/(يوتيوب|youtube)/i.test(textLower)) {
      action = "open_url";
      targetRaw = targetRaw || "youtube";
      targetKey = targetRaw.toLowerCase();
    } else if (/vercel/i.test(textLower)) {
      action = "open_url";
      targetRaw = targetRaw || "vercel";
      targetKey = targetRaw.toLowerCase();
    } else if (/(فيس\s*بوك|facebook)/i.test(textLower)) {
      action = "open_url";
      targetRaw = targetRaw || "facebook";
      targetKey = targetRaw.toLowerCase();
    } else if (/supabase/i.test(textLower)) {
      action = "open_url";
      targetRaw = targetRaw || "supabase";
      targetKey = targetRaw.toLowerCase();
    } else if (/(داشبورد|crm|لوحة التحكم|العملاء|لاب\s*توب|لابتوب)/i.test(textLower)) {
      action = "open_dashboard";
    } else if (/(ستارتر|starter|command[-_\s]?center|مركز\s*القيادة|الكنترول)/i.test(textLower)) {
      action = "open_command_center";
    } else if (/(اجتماع|meeting|قاعة)/i.test(textLower)) {
      action = "open_meeting";
    } else if (/(ويب\s*سايت|الموقع|landing|site|website)/i.test(textLower)) {
      action = "open_website";
    } else if (/(حالة|status|متصل|شغال)/i.test(textLower)) {
      action = "laptop_status";
    } else {
      action = "open_dashboard";
    }
  }

  if (action === "laptop_status") {
    return `✅ اللابتوب متصل وشغال الآن • المسار: ${WEB_ROOT} • الوقت: ${new Date().toISOString()} • الأوامر المنفذة: ${__remoteState.processedCount}`;
  }

  if (action === "open_dashboard" || action === "open_crm") {
    const url = openTargetOnWindows(LAPTOP_URL_MAP.crm);
    return `🖥️ تم فتح لوحة تحكم الـ CRM على اللابتوب: ${url}`;
  }

  if (action === "open_command_center" || action === "open_starter") {
    const url = openTargetOnWindows(LAPTOP_URL_MAP.starter);
    return `🖥️ تم فتح مركز القيادة (Starter) على اللابتوب: ${url}`;
  }

  if (action === "open_website") {
    const url = openTargetOnWindows(LAPTOP_URL_MAP.website);
    return `🖥️ تم فتح الموقع الرسمي على اللابتوب: ${url}`;
  }

  if (action === "open_meeting") {
    const url = openTargetOnWindows(LAPTOP_URL_MAP.meeting);
    return `🖥️ تم فتح قاعة الاجتماع على اللابتوب: ${url}`;
  }

  if (action === "open_url") {
    const mapped = LAPTOP_URL_MAP[targetKey];
    if (mapped) {
      const opened = openTargetOnWindows(mapped);
      return `🖥️ تم فتح الرابط على اللابتوب: ${opened}`;
    }
    let normalized = targetRaw;
    if (normalized && !/^https?:\/\//i.test(normalized) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    if (/^https?:\/\/[^\s"'<>]+$/i.test(normalized)) {
      const opened = openTargetOnWindows(normalized);
      return `🖥️ تم فتح الرابط على اللابتوب: ${opened}`;
    }
    throw new Error(`رابط غير مسموح أو غير صالح: ${targetRaw || "(فارغ)"}`);
  }

  if (action === "open_app") {
    if (targetKey === "powershell" || targetKey === "terminal" || targetKey === "pwsh") {
      const pwshExe = firstExistingPath([
        "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
        path.join(process.env.LOCALAPPDATA || "", "Microsoft\\WindowsApps\\pwsh.exe"),
      ]);
      const shellBin = pwshExe || "powershell.exe";
      const child = spawn("cmd.exe", ["/c", "start", "", shellBin, "-NoExit"], {
        cwd: WEB_ROOT,
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.unref();
      return `🖥️ تم فتح نافذة PowerShell (${pwshExe ? "PS 7" : "PS 5.1"}) على اللابتوب في: ${WEB_ROOT}`;
    }
    if (targetKey === "vscode" || targetKey === "code") {
      const codeExe = firstExistingPath(VSCODE_CANDIDATES);
      if (codeExe) {
        const child = spawn(codeExe, [WEB_ROOT], {
          detached: true,
          stdio: "ignore",
        });
        child.unref();
      } else {
        const child = spawn("cmd.exe", ["/c", "start", "", "code", WEB_ROOT], {
          cwd: WEB_ROOT,
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        child.unref();
      }
      return `🖥️ تم فتح VS Code على اللابتوب لمشروع: ${WEB_ROOT}`;
    }
    if (targetKey === "explorer" || targetKey === "folder" || targetKey === "project_folder") {
      const opened = openTargetOnWindows(WEB_ROOT);
      return `🖥️ تم فتح مجلد المشروع على اللابتوب: ${opened}`;
    }
    if (targetKey === "mobile_folder") {
      const mobileDir = path.resolve(WEB_ROOT, "..", "mr-joker-mobile");
      const opened = openTargetOnWindows(mobileDir);
      return `🖥️ تم فتح مجلد تطبيق الموبايل على اللابتوب: ${opened}`;
    }
    if (targetKey === "desktop") {
      const desktopDir = path.resolve(WEB_ROOT, "..");
      const opened = openTargetOnWindows(desktopDir);
      return `🖥️ تم فتح سطح المكتب على اللابتوب: ${opened}`;
    }
    if (LAPTOP_URL_MAP[targetKey]) {
      const opened = openTargetOnWindows(LAPTOP_URL_MAP[targetKey]);
      return `🖥️ تم فتح ${targetKey} على اللابتوب: ${opened}`;
    }
    throw new Error(`التطبيق غير مدرج في القائمة المسموحة: ${targetRaw || "(فارغ)"}`);
  }

  if (action === "run_engineering_task") {
    const adminToken = getConfiguredAdminSecret();
    const taskText = targetRaw || String(cmd?.command_text || "").trim();
    const r = await fetch("http://127.0.0.1:3000/api/joker-self-upgrade", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(adminToken ? { "x-joker-secret": adminToken, "x-joker-token": adminToken } : {}),
      },
      body: JSON.stringify({
        action: "execute_full_engineering_task",
        task: taskText,
        workspace: cmd?.target_project === "mr-joker-mobile" ? "mr-joker-mobile" : undefined,
      }),
    });
    const d = await r.json();
    return d.ok
      ? `🧠 [Laptop Engineer Done] ${d.summaryAr || "تم التنفيذ بنجاح."}`
      : `❌ ${d.error || "فشل التنفيذ على اللابتوب"}`;
  }

  throw new Error(`إجراء تحكم غير معروف: ${action}`);
}

// Shared across every module instance: dev-server.mjs imports API routes with a ?t= cache-buster,
// while the background listener is started from the plain module URL. Module-local flags would make
// GET /api/joker-remote report listenerActive:false forever and lose the processed counter.
const __remoteState = (globalThis.__jokerRemoteState ||= {
  listenerStarted: false,
  listenerBusy: false,
  processedCount: 0,
  lastPollAt: null,
});

function sbHeaders() {
  const adminToken = getConfiguredAdminSecret();
  return {
    apikey: SB_KEY,
    Authorization: `Bearer ${SB_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
    ...(adminToken ? { "x-joker-token": adminToken, "x-joker-secret": adminToken } : {}),
  };
}

function safeEvalFormula(expression, row) {
  const expr = String(expression || "").trim();
  if (!expr) return null;
  // السماح فقط بالمتغيرات الرقمية والعمليات الحسابية والمنطقية الآمنة
  const deal_value = Number(row.deal_value || 0);
  const progress = Number(row.progress || 0);
  const count = Number(row.count || 1);
  const price = Number(row.price || deal_value || 0);
  const safeExpr = expr
    .replace(/\bdeal_value\b/g, String(deal_value))
    .replace(/\bprogress\b/g, String(progress))
    .replace(/\bcount\b/g, String(count))
    .replace(/\bprice\b/g, String(price));
  if (!/^[\d\s+\-*/().?:<>!=&|]+$/.test(safeExpr)) {
    throw new Error(`صيغة معادلة غير مسموحة: ${expr}`);
  }
  // eslint-disable-next-line no-new-func
  const val = Function(`"use strict"; return (${safeExpr});`)();
  return Number.isFinite(Number(val)) ? Math.round(Number(val) * 100) / 100 : null;
}

export async function applyCrmFormula(formula) {
  const table = ["leads", "projects"].includes(formula.target_table) ? formula.target_table : "leads";
  const field = String(formula.target_field || (table === "leads" ? "deal_value" : "progress")).replace(/[^a-z0-9_]/gi, "");
  const r = await fetch(`${SB_URL}/rest/v1/${table}?select=*&limit=100`, { headers: sbHeaders() });
  if (!r.ok) throw new Error(`تعذر قراءة جدول ${table} (${r.status})`);
  const rows = await r.json();
  let updated = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    const computed = safeEvalFormula(formula.expression, row);
    if (computed === null || !row.id) continue;
    const patchBody = {};
    patchBody[field] = computed;
    const pr = await fetch(`${SB_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(row.id)}`, {
      method: "PATCH",
      headers: sbHeaders(),
      body: JSON.stringify(patchBody),
    });
    if (pr.ok) updated++;
  }
  if (formula.id) {
    await fetch(`${SB_URL}/rest/v1/crm_formulas?id=eq.${encodeURIComponent(formula.id)}`, {
      method: "PATCH",
      headers: sbHeaders(),
      body: JSON.stringify({ last_applied_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
    }).catch(() => {});
  }
  return { ok: true, table, field, expression: formula.expression, updatedRows: updated };
}

async function executeSitePageEdit(cmd) {
  const p = cmd.payload || {};
  const projectKey = String(cmd.target_project || p.project || "mahmoud-landing").trim();
  const baseDir = PROJECT_DIRS[projectKey] || PROJECT_DIRS["mahmoud-landing"];
  const fileRel = String(p.file || "landing.html").replace(/^[/\\]+/, "");
  if (/joker-voice\.js/i.test(fileRel)) {
    return "⛔ ملف joker-voice.js محمي ولا يمكن تعديله.";
  }

  const escHtml = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // إنشاء بيج جديدة لو المطلوب build_new_page
  if (p.mode === "new_page" || /بيج جديدة|صفحة جديدة/i.test(cmd.command_text || "")) {
    const slug = String(p.slug || `page-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    const outDir = path.join(PROJECT_DIRS["mahmoud-landing"], "generated-projects", slug);
    fs.mkdirSync(outDir, { recursive: true });
    const title = escHtml(p.title || cmd.command_text || "صفحة جديدة — محمود قطب");
    const bodyTxt = escHtml(p.body || cmd.command_text || "");
    const price = escHtml(p.price || "يبدأ من 4,500 ج.م");
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${title}</title><script src="https://cdn.tailwindcss.com"></script></head><body class="bg-[#04070F] text-slate-100 min-h-screen p-8 font-sans"><div class="max-w-4xl mx-auto space-y-6"><h1 class="text-3xl font-extrabold text-cyan-300">${title}</h1><p class="text-slate-300">${bodyTxt}</p><div class="p-5 rounded-2xl bg-slate-900 border border-cyan-400/40"><strong class="text-emerald-300">الباقة والتسعير:</strong> ${price}</div></div></body></html>`;
    const outPath = path.join(outDir, "index.html");
    fs.writeFileSync(outPath, html, "utf8");
    return `✅ تم إنشاء الصفحة الجديدة فعلياً على الهارد: ${outPath} (الرابط المحلي: http://localhost:3000/generated-projects/${slug}/index.html)`;
  }

  // تعديل نص/سعر حقيقي داخل ملف موجود (محمي ضد Path Traversal والملفات السرية)
  let targetPath;
  try {
    targetPath = resolveSafePath(baseDir, fileRel, { blockSecrets: true, blockSystemCore: true }).full;
  } catch (e) {
    return `⛔ مسار الملف مرفوض أمنياً: ${e.message}`;
  }
  if (p.findText && p.replaceText && fs.existsSync(targetPath)) {
    const raw = fs.readFileSync(targetPath, "utf8");
    if (raw.includes(p.findText)) {
      fs.writeFileSync(targetPath, raw.split(p.findText).join(p.replaceText), "utf8");
      return `✅ تم تعديل النص/السعر فعلياً داخل ${targetPath} وحفظه على الهارد ديسك.`;
    }
    return `⚠️ النص المطلوب (${p.findText}) غير موجود حرفياً في ${targetPath}.`;
  }

  return `✅ تم استلام أمر تعديل موقع (${projectKey}) — المسار النشط: ${baseDir} • الأمر: ${cmd.command_text}`;
}

async function processSingleRemoteCommand(cmd) {
  const id = cmd.id;
  await fetch(`${SB_URL}/rest/v1/joker_remote_commands?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: sbHeaders(),
    body: JSON.stringify({ status: "running", updated_at: new Date().toISOString() }),
  }).catch(() => {});

  let outputLog = "";
  let finalStatus = "done";

  try {
    const type = String(cmd.command_type || "joker_prompt");
    const ageMs = cmd?.created_at ? Date.now() - Date.parse(cmd.created_at) : 0;
    const payloadAction = String(cmd?.payload?.action || "").toLowerCase();
    const isNaturalLaptopOpen =
      /(افتح|شغل|شغّل|وريني|اعرض|open|launch)/i.test(cmd.command_text || "") &&
      /(لاب\s*توب|لابتوب|داشبورد|crm|ستارتر|starter|مركز\s*القيادة|موقع|ويب\s*سايت|اجتماع|قاعة|واتساب|whatsapp|فيس\s*بوك|facebook|باور\s*شيل|powershell|terminal|تيرمينال|vscode|code|فيجوال|مجلد|المشروع|جيت\s*هاب|github|يوتيوب|youtube|vercel|supabase)/i.test(cmd.command_text || "");
    if (type === "laptop_control" && payloadAction !== "run_engineering_task" && Number.isFinite(ageMs) && ageMs > 15 * 60 * 1000) {
      outputLog = "⏭️ تم تخطي أمر فتح نافذة قديم (أكثر من 15 دقيقة)";
    } else if (type === "laptop_control" || (type === "joker_prompt" && isNaturalLaptopOpen)) {
      outputLog = await executeLaptopControl(cmd);
    } else if (type === "self_upgrade" || type === "execute_full_engineering_task" || /(عدّل شاشة|عدل شاشة|عدّل صفحة|عدل صفحة|طلّع apk|طلع apk|طوّر نفسك|ابني موقع|ابني صفحة|برمج)/i.test(cmd.command_text || "")) {
      const adminToken = getConfiguredAdminSecret();
      const r = await fetch("http://127.0.0.1:3000/api/joker-self-upgrade", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { "x-joker-secret": adminToken, "x-joker-token": adminToken } : {}),
        },
        body: JSON.stringify({
          action: "execute_full_engineering_task",
          task: cmd.command_text,
          workspace: cmd.target_project === "mr-joker-mobile" ? "mr-joker-mobile" : undefined,
        }),
      });
      const d = await r.json();
      if (d.ok) {
        const eqBlock = Array.isArray(d.equations) && d.equations.length ? `\n📐 المعادلات والمنطق:\n• ${d.equations.join("\n• ")}` : "";
        const stBlock = Array.isArray(d.steps) && d.steps.length ? `\n⚡ الخطوات:\n${d.steps.map((s) => `✅ ${s.phase}: ${s.detail}`).join("\n")}` : "";
        const fBlock = Array.isArray(d.modifiedFiles) && d.modifiedFiles.length ? `\n📁 ملفات محققة:\n${d.modifiedFiles.map((f) => `${f.fullPath} (${f.sizeLabel || ""})`).join("\n")}` : "";
        outputLog = `🧠 [تم التنفيذ الفعلي ✅] ${d.summaryAr || ""}${eqBlock}${stBlock}${fBlock}${d.apkPath ? `\n📦 APK: ${d.apkPath}` : ""}`;
      } else {
        outputLog = `❌ ${d.error || "فشل التنفيذ الذاتي"}`;
      }
    } else if (type === "apply_formula") {
      const f = cmd.payload || {};
      const res = await applyCrmFormula(f);
      outputLog = `✅ تم تطبيق المعادلة (${res.expression}) على جدول ${res.table}.${res.field} — تم تحديث ${res.updatedRows} سجل في Supabase فوراً.`;
    } else if (type === "edit_site_page") {
      outputLog = await executeSitePageEdit(cmd);
    } else if (type === "build_flutter_app_now" || /build_flutter_app_now|ابني تطبيق|apk/i.test(cmd.command_text || "")) {
      const adminToken = getConfiguredAdminSecret();
      const r = await fetch("http://127.0.0.1:3000/api/joker-flutter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { "x-joker-secret": adminToken, "x-joker-token": adminToken } : {}),
        },
        body: JSON.stringify({ action: "build_flutter_app_now", appTitle: "Mr. Joker AI", stream: false }),
      });
      const d = await r.json();
      outputLog = d.ok
        ? `✅ تم التنفيذ الفوري في ${d.projectDir} (${d.filesCount} ملفات موثّقة)${d.apkPath ? ` • APK: ${d.apkPath}` : ""}`
        : `❌ ${d.error || "تعذر بناء التطبيق"}`;
    } else {
      // تمرير الأمر النصي/الصوتي لمحرك البناء/التنفيذ المحلي
      const r = await fetch("http://127.0.0.1:3000/api/joker-brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: cmd.command_text, screenContext: { page: "crm", remoteMobile: true } }),
        signal: AbortSignal.timeout(45000),
      });
      const d = await r.json();
      outputLog = `🃏 [Mr. Joker Laptop] ${d.reply || "تم تنفيذ الأمر بنجاح."}${d.details ? "\n" + d.details : ""}`;
    }
  } catch (err) {
    finalStatus = "error";
    outputLog = `❌ خطأ أثناء التنفيذ: ${err?.message || err}`;
  }

  await fetch(`${SB_URL}/rest/v1/joker_remote_commands?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: sbHeaders(),
    body: JSON.stringify({ status: finalStatus, output_log: outputLog, updated_at: new Date().toISOString() }),
  }).catch(() => {});
  __remoteState.processedCount++;
  return { id, status: finalStatus, outputLog };
}

export function startRemoteCommandListener() {
  if (__remoteState.listenerStarted) return;
  __remoteState.listenerStarted = true;
  console.log("📡 [Mr. Joker Remote Listener] Active on Supabase joker_remote_commands + crm_formulas");

  setInterval(async () => {
    if (__remoteState.listenerBusy) return;
    __remoteState.listenerBusy = true;
    __remoteState.lastPollAt = new Date().toISOString();
    try {
      const r = await fetch(
        `${SB_URL}/rest/v1/joker_remote_commands?status=eq.pending&command_type=neq.mobile_control&order=created_at.asc&limit=5`,
        { headers: sbHeaders() }
      );
      if (r.ok) {
        const pending = await r.json();
        if (Array.isArray(pending) && pending.length) {
          for (const cmd of pending) {
            await processSingleRemoteCommand(cmd);
          }
        }
      }
    } catch (_) {
    } finally {
      __remoteState.listenerBusy = false;
    }
  }, 1500);

  // 30s heartbeat so cloud clients know the laptop bridge is live
  setInterval(async () => {
    try {
      await fetch(`${SB_URL}/rest/v1/joker_live_tunnel?id=eq.primary`, {
        method: "PATCH",
        headers: sbHeaders(),
        body: JSON.stringify({ updated_at: new Date().toISOString() }),
      });
    } catch (_) {}
  }, 30000);
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;
  if (!requireAdminSecret(req, res)) return;

  try {
    if (req.method === "GET") {
      return res.status(200).json({
        ok: true,
        listenerActive: __remoteState.listenerStarted,
        processedCount: __remoteState.processedCount,
        lastPollAt: __remoteState.lastPollAt,
        managedSites: Object.keys(PROJECT_DIRS),
      });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "apply_formula").trim();

    if (action === "laptop_control") {
      const cmdPayload = body.payload && typeof body.payload === "object" ? body.payload : body;
      const cmdText = String(body.command_text || cmdPayload.action || "laptop_control").trim();
      const targetProj = String(body.target_project || "mahmoud-landing").trim();
      const outputLog = await executeLaptopControl({
        command_text: cmdText,
        target_project: targetProj,
        payload: cmdPayload,
      });
      __remoteState.processedCount++;
      fetch(`${SB_URL}/rest/v1/joker_remote_commands`, {
        method: "POST",
        headers: sbHeaders(),
        body: JSON.stringify({
          command_type: "laptop_control",
          command_text: cmdText,
          target_project: targetProj,
          payload: cmdPayload,
          status: "done",
          output_log: outputLog,
        }),
      }).catch(() => {});
      return res.status(200).json({ ok: true, status: "done", outputLog });
    }

    if (action === "apply_formula") {
      const result = await applyCrmFormula(body);
      return res.status(200).json(result);
    }

    if (action === "edit_site_page") {
      const targetProj = String(body.target_project || "mahmoud-landing").trim();
      if (!enforcePolicy(req, res, { operation: "remote.edit_site_page", requiredPermissions: ["remote:control", "workspace:write"], scope: targetProj, riskLevel: RISK_LEVELS.HIGH, requiresApproval: true, params: { target_project: targetProj, file: String(body.file || body.page || "") }, approvalPreview: `تعديل صفحة موقع عن بُعد في (${targetProj}).` })) return;
      const msg = await executeSitePageEdit({
        target_project: targetProj,
        command_text: body.command_text || "",
        payload: body,
      });
      return res.status(200).json({ ok: true, message: msg });
    }

    return res.status(400).json({ ok: false, error: `Unknown action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Remote listener error" });
  }
}
