// ============================================================================
// ⚡ Modular Autonomous Action Engine: api/_joker-actions.js
// Executes real local owner commands from VS Code MQ Chat, Command Center & Mobile:
// 1) Learn & save formulas / rules / prompts into .joker/skills/ (with backup)
// 2) Live pricing & landing page control (website.suggest_pricing / website.update_landing)
// 3) Real Desktop listing & safe preview open (local owner only, shell:false)
// 4) Real project/design build trigger via /api/joker-engineer + live screenshot on Desktop
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
async function safeExecuteRegisteredTool(args) {
  const { executeRegisteredTool } = await import("./core/agent-orchestrator.js");
  return executeRegisteredTool(args);
}
import { calcPertTime, calcProjectPricing } from "./_shared.js";

const DESKTOP_DIR = path.join(os.homedir(), "OneDrive", "Desktop");

function ensureBackup(rootDir, filePath) {
  if (!fs.existsSync(filePath)) return "";
  const bakDir = path.join(rootDir, ".self-upgrade-backups");
  fs.mkdirSync(bakDir, { recursive: true });
  const bakPath = path.join(bakDir, `${path.basename(filePath)}-${Date.now()}.bak`);
  fs.copyFileSync(filePath, bakPath);
  return path.relative(rootDir, bakPath).replace(/\\/g, "/");
}

function capturePreviewPng(url, outPngPath) {
  const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  if (!fs.existsSync(chrome)) return false;
  try {
    execFileSync(
      chrome,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--window-size=1440,900",
        "--force-device-scale-factor=1",
        `--screenshot=${outPngPath}`,
        url,
      ],
      { stdio: "pipe", timeout: 20000 }
    );
    return fs.existsSync(outPngPath) && fs.statSync(outPngPath).size > 5000;
  } catch (_) {
    return false;
  }
}

export async function tryExecuteAutonomousAction({ req, message, rootDir, isOwner }) {
  if (!message || process.env.VERCEL || !isOwner) return null;
  const msg = String(message).trim();

  // 1) اقتراح أسعار السوق أو تعديل أسعار اللاندينج بيدج مباشرة من الشات (أوامر تسعير الموقع فقط)
  // ملاحظة: بناء المشاريع، كتابة المعادلات، الاختبار، وإصلاح الكود كلها بتتنفذ الآن عبر Autonomous Engineer Loop الحقيقي في _joker-agent-loop.js!
  if (/(?:هات\s+اسعار\s+السوق|اقترح\s+اسعار|اقترح\s+أسعار|سع[ّ]?ر\s+باقة)/i.test(msg)) {
    const hoursMatch = msg.match(/(\d+)\s*(?:ساعة|ساعات|hour)/i);
    const market = /خليج|سعودية|إمارات|gulf/i.test(msg) ? "gulf" : /مصر|egypt/i.test(msg) ? "egypt" : "hybrid";
    const out = await safeExecuteRegisteredTool({
      req,
      toolName: "website.suggest_pricing",
      params: { hours: hoursMatch ? Number(hoursMatch[1]) : 45, market },
      agentId: "backend_engineer",
      scope: "main-website",
    });
    if (out?.ok && out?.result) {
      return {
        mode: "local_pricing_suggest",
        reply: out.result.summaryAr,
        details: JSON.stringify(out.result, null, 2).slice(0, 1200),
      };
    }
  }

  if (/(?:اعمل\s+خصم|عد[ّ]?ل\s+اسعار\s+الموقع|عد[ّ]?ل\s+أسعار\s+الموقع|حد[ّ]?ث\s+اسعار\s+اللاندينج)/i.test(msg)) {
    const discMatch = msg.match(/(\d{1,2})\s*%/);
    const discountPct = discMatch ? Number(discMatch[1]) : 20;
    const out = await safeExecuteRegisteredTool({
      req,
      toolName: "website.update_landing",
      params: {
        packageId: "saas-crm-pro",
        discountPct,
        bannerDiscountPct: discountPct,
        bannerTextAr: `خصم ${discountPct}% على باقات الـ CRM والتأجير الشهري — لفترة محدودة`,
      },
      agentId: "backend_engineer",
      scope: "main-website",
    });
    if (out?.ok && out?.result) {
      return {
        mode: "local_landing_update",
        reply: out.result.summaryAr,
        details: `الملف: ${out.result.file}\nالتغييرات: ${(out.result.changes || []).join("، ")}\nالنسخة الاحتياطية: ${out.result.backupPath}`,
      };
    }
  }

  // 3) عرض ملفات سطح المكتب الحقيقية فقط عند الطلب الصريح بوضوح في بداية الجملة
  if (/^(?:اعرض|وريني|شوف|إيه\s+اللي\s+على)\s+(?:ملفات\s+)?(?:سطح\s*المكتب|الديسكتوب|desktop)\s*$/i.test(msg)) {
    if (fs.existsSync(DESKTOP_DIR)) {
      const items = fs.readdirSync(DESKTOP_DIR, { withFileTypes: true }).slice(0, 25);
      const list = items.map((e) => `${e.isDirectory() ? "📁" : "📄"} ${e.name}`).join("\n");
      return {
        mode: "local_desktop_list",
        reply: `دي الملفات والمجلدات الموجودة فعلياً على سطح المكتب دلوقتي (${items.length} عنصر):`,
        details: `المسار: ${DESKTOP_DIR}\n${list}`,
      };
    }
  }

  return null;
}
