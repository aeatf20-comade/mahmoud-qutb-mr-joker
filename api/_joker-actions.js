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
import { executeRegisteredTool } from "./core/agent-orchestrator.js";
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

  // 1) حفظ معادلة أو قاعدة أو برومبت جديد في ذاكرة مستر جوكر (.joker/skills/engineering-formulas-reference.md)
  if (/^(?:ضيف|أضف|احفظ|سج[ّ]?ل)\s+(?:لي\s+)?(?:معادلة|قاعدة|برومبت|قانون)/i.test(msg)) {
    const cleanEntry = msg
      .replace(/^(?:ضيف|أضف|احفظ|سج[ّ]?ل)\s+(?:لي\s+)?(?:معادلة|قاعدة|برومبت|قانون)(?:\s+لنفسك|\s+في\s+ذاكرتك|\s+جديدة|\s+جديد)?\s*[:：-]?\s*/i, "")
      .trim();
    if (cleanEntry.length < 3) {
      return {
        mode: "local_learn_formula",
        reply: "ابعتلي نص المعادلة أو القاعدة بعد النقطتين (مثال: ضيف معادلة لنفسك: صافي الربح = الإيراد - المصاريف) وهحفظها في ذاكرتي فوراً.",
        details: "",
      };
    }
    const targetFile = path.join(rootDir, ".joker", "skills", "engineering-formulas-reference.md");
    const backupRel = ensureBackup(rootDir, targetFile);
    const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
    const lineToAppend = `\n- **Custom Owner Rule (${stamp}):** \`${cleanEntry}\``;
    const current = fs.existsSync(targetFile) ? fs.readFileSync(targetFile, "utf8") : "# Engineering & Financial Formulas Reference\n";
    const sectionHeader = "\n\n## Custom Learned Formulas & Prompts (Added by Mahmoud Qutb)";
    const nextContent = current.includes("## Custom Learned Formulas & Prompts")
      ? current + lineToAppend + "\n"
      : current.trimEnd() + sectionHeader + lineToAppend + "\n";
    fs.writeFileSync(targetFile, nextContent, "utf8");

    return {
      mode: "local_learn_formula",
      reply: `تم حفظ المعادلة/القاعدة في ذاكرتي الدائمة بنجاح يا هندسة وهستخدمها تلقائياً في كل المشاريع الجاية.`,
      details: `الملف: .joker/skills/engineering-formulas-reference.md\nالإضافة: ${cleanEntry}\nنسخة احتياطية: ${backupRel || "تم الإنشاء"}`,
    };
  }

  // 2) اقتراح أسعار السوق أو تعديل أسعار اللاندينج بيدج مباشرة من الشات
  if (/(?:هات\s+اسعار\s+السوق|اقترح\s+اسعار|اقترح\s+أسعار|سع[ّ]?ر\s+باقة)/i.test(msg)) {
    const hoursMatch = msg.match(/(\d+)\s*(?:ساعة|ساعات|hour)/i);
    const market = /خليج|سعودية|إمارات|gulf/i.test(msg) ? "gulf" : /مصر|egypt/i.test(msg) ? "egypt" : "hybrid";
    const out = await executeRegisteredTool({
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
    const out = await executeRegisteredTool({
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

  // 3) عرض ملفات سطح المكتب الحقيقية (التحكم على سطح المكتب)
  if (/(?:اعرض|وريني|شوف|إيه\s+اللي\s+على|ملفات)\s+.*(?:سطح\s*المكتب|الديسكتوب|desktop)/i.test(msg) && !/(?:صوت|فيديو|apk)/i.test(msg)) {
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

  // 4) تنفيذ وبناء مشروع أو تصميم ويب/CRM/لاندينج/منصة/تطبيق فعلياً مع حساب معادلات المشروع وتصوير معاينته على سطح المكتب
  if (
    /(?:^|\s)(?:ابني|صم[ّ]?م|اعمل|انشئ|أنشئ|نف[ّ]?ذ|عايز)\s+(?:لي\s+)?(?:مشروع|منصة|موقع|تطبيق|أبليكيشن|نظام|صفحة\s*هبوط|لاندينج|داشبورد|متجر|تصميم)/i.test(msg) &&
    !/^(?:ابني|صم[ّ]?م|اعمل|انشئ|أنشئ)\s+(?:لي\s+)?(?:فيديو|برومو)/i.test(msg)
  ) {
    try {
      const tok = String(req.headers?.["x-joker-token"] || process.env.JOKER_ADMIN_SECRET || "").trim();
      const engRes = await fetch("http://127.0.0.1:3000/api/joker-engineer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(tok ? { "x-joker-token": tok } : {}),
        },
        body: JSON.stringify({ prompt: msg, action: "build" }),
      });
      const data = await engRes.json().catch(() => ({}));
      if (engRes.ok && data?.ok) {
        const slug = data.slug || data.projectSlug || "";
        const previewUrl = slug ? `http://localhost:3000/projects/${slug}/index.html` : "";
        let shotInfo = "";
        if (previewUrl) {
          const shotPath = path.join(DESKTOP_DIR, `${slug}-preview.png`);
          if (capturePreviewPng(previewUrl, shotPath)) {
            shotInfo = `\n📸 تم حفظ لقطة التصميم الحقيقية على سطح المكتب: ${shotPath}`;
          }
        }
        const filesCreated = Array.isArray(data.filesCreated) ? data.filesCreated : [];
        const qaOk = data.qa?.ok !== false;
        const qaIssues = Array.isArray(data.qa?.issues) ? data.qa.issues : [];
        const estHours = Math.max(16, filesCreated.length * 4);
        const pert = calcPertTime({ optimistic: Math.round(estHours * 0.7), mostLikely: estHours, pessimistic: Math.round(estHours * 1.5), bufferPct: 0.2 });
        const pricing = calcProjectPricing({ hours: Math.round(pert.finalWithBuffer), hourlyRate: 450, toolsCost: 1500, targetMargin: 0.35 });
        const deterministicEqs = [
          `PERT Expected Time = (${Math.round(estHours * 0.7)} + 4×${estHours} + ${Math.round(estHours * 1.5)}) / 6 = ${pert.expected}h (مع هامش أمان 20%: ${pert.finalWithBuffer}h)`,
          `Project Pricing = (${Math.round(pert.finalWithBuffer)}h × 450 + 1,500) / (1 - 0.35) = ${Math.round(pricing.suggestedPrice).toLocaleString("en-US")} ج.م (صافي ربح: ${Math.round(pricing.netProfit).toLocaleString("en-US")} ج.م)`,
          `Build Verification = ${filesCreated.length} ملف | Syntax=${data.qa?.jsSyntaxOk !== false ? "PASS" : "FAIL"} | ZeroMock&DOM=${data.qa?.zeroMockAndDomOk !== false ? "PASS" : "CHECK"} (issues=${qaIssues.length})`,
          ...(Array.isArray(data.equations) ? data.equations : []),
        ];
        const eqs = "\n📐 المعادلات التي بناها مستر جوكر للمشروع:\n" + deterministicEqs.map((e) => `• ${e}`).join("\n");
        const reasoning = data.reasoningSummaryAr ? `\n🧠 خطوات الهندسة: ${data.reasoningSummaryAr}` : "";
        return {
          mode: "local_autonomous_build",
          reply: `تم حساب معادلات المشروع وبناؤه فعلياً يا هندسة (${slug || "المشروع الجديد"}) بـ ${filesCreated.length} ملف — ودي المعادلات اللي اتبنى عليها المشروع:`,
          details: `المجلد: projects/${slug}\nالمعاينة الحية: ${previewUrl}${reasoning}${eqs}${shotInfo}`,
          equations: deterministicEqs,
          action: previewUrl ? { type: "open_preview", target: previewUrl } : { type: "none", target: "" },
        };
      }
    } catch (_) {}
  }

  return null;
}
