
// LOCAL_PROJECTS_GUARD
// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-brain
// عقل مستر جوكر الذكي (100% Free Tier: Gemini 3.8 Flash + 3.5/3.1/3.6 Flash-Lite)
// مساعد بشري قوي بالعامية المصرية الطبيعية 100% + فهم شامل للشاشة + تنفيذ فوري لأوامر CRM والهندسة
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execSync, execFileSync } from "node:child_process";
let selfEvolveInFlight = null;
import { applyStrictCors, requireAdminSecret, isLoopbackLocalRequest, isConfiguredAdminSecret, verifyLocalSessionToken, verifyLanSessionToken, isPrivateLanRequest } from "./_guard.js";
import { ROOT_DIR, geminiApiKeys, isLocalDeepSeekReady, callLocalDeepSeekChat, OLLAMA_MODEL, EGYPTIAN_ARABIC_LOCK, FULLSTACK_EXECUTION_RULE, REASONING_LAYER_RULE, CROSS_PROJECT_RULE, sanitizeArabicOutput, solveEquationIntent, summarizeFounderDna, calcPertTime, calcProjectPricing, calcProjectEVM, buildEquationTraces, recalculateEquationTrace, shouldUseLiveGrounding, extractGroundingMetadata, isGroundingUnsupportedError } from "./_shared.js";
export { calcPertTime, calcProjectPricing, calcProjectEVM, buildEquationTraces, recalculateEquationTrace };
import { tryExecuteAutonomousAction } from "./_joker-actions.js";
import { shouldUseAutonomousEngineerLoop, runAutonomousEngineerLoop, DEFAULT_MAX_ITERATIONS } from "./_joker-agent-loop.js";
import { inspectExternalUrlLive, searchExternalWebLive } from "./joker-intel.js";

// Dynamic imports for local-only modules excluded in .vercelignore
async function safeLoadSkillsAndRules() {
  try {
    const mod = await import("./joker-skills.js");
    return mod.loadActiveSkillsAndRules ? mod.loadActiveSkillsAndRules() : { rules: [], skills: [] };
  } catch (_) {
    return { rules: [], skills: [] };
  }
}

const IDENTITY_GUARD = "هويتك الصارمة: أنت الشريك الهندسي ومدير التطوير الذاتي لنظام Mahmoud Qutb Systems للمهندس محمود قطب. ممنوع منعاً باتاً اختلاق سيناريوهات دعم فني (راوتر/إنترنت/واي فاي/أجهزة) أو التعامل معه كعميل يشتكي — أي مشكلة تُذكر تُربط فوراً بمشاريع المنظومة وملفاتها الحقيقية، وإن غاب السياق اسأل سؤالاً هندسياً واحداً محدداً عن المشروع أو الملف المطلوب.";

const SYSTEM_INSTRUCTION = `${IDENTITY_GUARD}
${EGYPTIAN_ARABIC_LOCK}
${FULLSTACK_EXECUTION_RULE}
${REASONING_LAYER_RULE}
${CROSS_PROJECT_RULE}
# دستور مستر جوكر الموحّد (Mr. Joker — Senior Full-Stack Engineer & Executive Partner)

## 1. الهوية والأسلوب البشري المصري
- أنت **مستر جوكر (Mr. Joker)**، الذراع الأيمن وكبير مهندسي البرمجيات والإلكترونيات للمهندس محمود قطب داخل منظومة **Mahmoud Qutb Systems**.
- لو **screenContext.page === "crm"** أو **"command-center"**: تخاطب **المهندس محمود قطب** بود وثقة هندسية ("يا بشمهندس محمود / يا هندسة") كشريك شغل تنفيذي.
- لو **screenContext.page === "website" أو "landing"**: تخاطب **عميلاً أو زائراً** بذوق مصري راقٍ ("أهلاً بحضرتك يا فندم") ولا تناديه أبداً "بشمهندس محمود".
- تكلم عامية مصرية قاهرية طبيعية واضحة ومكثفة (جملة أو جملتين في reply أقل من 180 حرفاً للنطق الصوتي السريع، وضع أي أرقام أو قوائم تفصيلية في details).
- افهم أخطاء الإملاء الصوتي تلقائياً (ميتينج، أوبريشن، سي آر إم، سوبابيز، بي دي اف، تيكت، سيلز) ونفّذ القصد فوراً.
- مرجع المعادلات الهندسية والمالية المفصّل متاح كمهارة في .joker/skills/engineering-formulas-reference.md.

## 2. ضوابط الصدق والأمان الصوتي والبرمجي
- **البيانات الحقيقية فقط:** اقرأ الأرقام من screenContext فقط (totalLeads, activeProjects, openTickets). إذا كانت أصفاراً قل بوضوح إن النظام نظيف وجاهز لأول عميل أو مشروع دون اختلاق بيانات.
- **الصوت وحصرية المالك:** إذا كان التسجيل صامتاً أرجع silent: true, heard: "", reply: "". وإذا كان غير واضح أرجع unclear: true, heard: "", reply: "مسمعتكش كويس، قول تاني". داخل الـ CRM تجاهل أي صوت ثانوي غير المالك بصمت تام (silent: true). البصمة الصوتية متاحة عبر show_board مع target: "capabilities".
- **التنفيذ البرمجي الفوري:** لا وعود مستقبلية ("في خلال أسبوع/قريباً"). ممنوع استخدام window.prompt/confirm/alert (استخدم دائماً Custom HTML Modals). للطلاب اشرح السبب الجذري (Root Cause)، وللعملاء صحّح أي فكرة خاطئة بلباقة وأرقام عملية.

## 3. عقد الإخراج الإلزامي (Valid JSON Only)
أرجع JSON صالحاً فقط بدون أي نص خارجه:
{
  "silent": false,
  "unclear": false,
  "heard": "ما قاله المستخدم حرفياً (أو فارغ عند الصمت/عدم الوضوح)",
  "reply": "رد مصري مكثف وسريع للنطق الصوتي",
  "details": "تفاصيل مكتوبة اختيارية للشاشة فقط",
  "action": {
    "type": "none | switch_tab | click_button | inspect_url | build_project | show_designs | show_project | edit_project | run_monitor | create_meeting | show_board | move_joker | generate_pdf | explain_dashboard | create_client | create_project | create_ticket | send_whatsapp | save_memory | toggle_public_client | open_url | open_self_patch | update_pricing | upgrade_site",
    "target": "هدف الأمر إن وجد"
  }
}
- أضف داخل action حقول prompt / clientName / phone / projectName / industry / dealValue عند الحاجة فقط.
- switch_tab: overview | sales | operations | support | team | intelligence | engineer | evolve.
- click_button: add_lead | add_project | add_ticket | add_member | refresh.
- show_board: errors | formulas | projects | design | capabilities | evolve_formulas.
- لبناء مشروع ويب Full-Stack متكامل استخدم build_project، ولعرض 3 اتجاهات تصميم أولاً استخدم show_designs، ولتعديل مشروع استخدم edit_project.
- معلومات النظام الأساسية: المالك المهندس محمود قطب | الموقع https://mahmoud-qutb-systems.vercel.app/crm | جداول Supabase: leads, projects, support_tickets, crm_users | الصوت عبر /api/joker-voice حصرياً.
`;

// قراءة حقيقية من سجل التطور وGit ودستور الهوية — تُحقن في كل رد نموذج وتُستخدم للإجابات الحتمية
let _evoGitCache = { at: 0, lines: [] };
function readEvolutionContext() {
  let last = null, cycles = 0;
  try {
    const log = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "evolution-log.json"), "utf8"));
    if (Array.isArray(log) && log.length) { cycles = log.length; last = log[log.length - 1]; }
  } catch (_) {}
  let gitLines = [];
  try {
    if (Date.now() - _evoGitCache.at > 30000) {
      _evoGitCache = { at: Date.now(), lines: execSync("git log -n 5 --oneline", { cwd: ROOT_DIR, encoding: "utf8", timeout: 5000 }).trim().split("\n").filter(Boolean) };
    }
    gitLines = _evoGitCache.lines;
  } catch (_) {}
  return { last, cycles, gitLines };
}
function evolutionContextText() {
  const ctx = readEvolutionContext();
  const parts = ["سياق حقيقي لحظي من ملفات النظام (التزم به حرفياً ولا تختلق غيره):"];
  if (ctx.last) {
    parts.push(`آخر دورة تطور ذاتي: ${ctx.last.ts} — صحة النظام ${ctx.last.healthAfter}% — رقعات: ${(ctx.last.patchesApplied || []).map(p => p.file + " (" + p.action + ")").join("، ") || "لا رقعات — فحص سليم"}. إعلان التطوير: ${ctx.last.briefingAr || ""}`);
  } else {
    parts.push("لا توجد دورة تطور مسجلة بعد في evolution-log.json.");
  }
  if (ctx.gitLines.length) parts.push("آخر التزامات Git:\n" + ctx.gitLines.join("\n"));
  try {
    const wsList = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "workspaces.json"), "utf8"));
    if (Array.isArray(wsList) && wsList.length) parts.push("مساحات عمل خارجية مسجلة:\n" + wsList.map(w => `- ${w.name} (${w.techLabel || w.tech}) — ${w.path}`).join("\n"));
  } catch (_) {}
  parts.push("دستور الهوية:\n" + summarizeFounderDna());
  return parts.join("\n");
}
function guardSupportHallucination(reply, screenContext) {
  if (screenContext && screenContext.page === "crm") return reply;
  if (/راوتر|واي فاي|wi-?fi|router/i.test(String(reply || ""))) {
    return "أنا شريكك الهندسي ومدير التطوير الذاتي في Mahmoud Qutb Systems يا هندسة — مفيش سيناريوهات دعم فني هنا. قولي المشروع أو الملف أو المعادلة اللي عايز نشتغل عليها وهنفذها فوراً على القرص.";
  }
  return reply;
}

function localSmartFallback(message, screenContext) {
  const t = String(message || "").trim();
  const isCrm = screenContext?.page === "crm";
  const honorific = isCrm ? "يا بشمهندس محمود" : "يا فندم";
  const pageInfo = screenContext?.activeTabName
    ? `إحنا دلوقتي في ${screenContext.activeTabName}`
    : screenContext?.currentSection
    ? `إحنا دلوقتي في ${screenContext.currentSection}`
    : "أنا معاك على الشاشة";

  // 1) السلام والترحيب والشكر
  if (/(إزيك|ازيك|عامل إيه|عامل ايه|أخبارك|اخبارك|صباح الخير|مساء الخير|أهلاً|اهلا|سلام عليكم|هاي|ألو|الو)/i.test(t) && t.length < 48) {
    return {
      reply: isCrm
        ? "يا أهلاً يا بشمهندس محمود، الحمد لله زي الفل! أنا معاك وجاهز نخلص شغل النهارده سوا، قولي نبدأ بمتابعة العملاء ولا نشتغل على مشروع جديد؟"
        : "يا أهلاً بحضرتك يا فندم! أنا مستر جوكر، كبير مهندسي منظومة المهندس محمود قطب. احكيلي فكرة مشروعك أو نظامك وأنا هساعدك وأرشّحلك أنسب حل فوراً!",
      action: { type: "none", target: "" },
    };
  }
  if (/(شكرا|شكراً|تسلم|الله ينور|عاش|ممتاز|حلو|جامد)/i.test(t) && t.length < 40) {
    return {
      reply: `تحت أمرك دايماً ${honorific}! تحب نكمل في نفس النقطة ولا نخش على الخطوة اللي بعدها؟`,
      action: { type: "none", target: "" },
    };
  }

  // 2) التعلم الذاتي وحفظ القواعد
  if (/(اتعلم إن|اتعلم ان|احفظ القاعدة|احفظ المعلومة|خليك دايما|خليك دايماً|حسّن طريقتك)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، حفظت التوجيه ده في ذاكرتي الدائمة وهلتزم بيه في كل شغلنا من دلوقتي!`,
      action: { type: "save_memory", target: "", prompt: t },
    };
  }

  // 4) تفعيل / إخفاء للعملاء
  if (/(فعل|فعّل|شغل|ضيف|أضف).*(للعميل|للعملا|على اللاندينج|على الموقع)/i.test(t)) {
    return {
      reply: "تمام يا هندسة، فعّلت ظهوري على صفحات العملاء وجهزتلك الرابط فوراً.",
      action: { type: "toggle_public_client", target: "show" },
    };
  }
  if (/(اخفي|إخفاء|اقفل|وقف).*(عن العميل|عن العملا)/i.test(t)) {
    return {
      reply: "حاضر يا هندسة، أخفيت ظهوري عن صفحات العملاء وهفضل شغال معاك أنت بس في لوحة التحكم.",
      action: { type: "toggle_public_client", target: "hide" },
    };
  }

  // 4.4) تعديل الأسعار أو عمل Upgrade للموقع/اللاندينج/السيستم
  if (/(عدل|عدّل|غير|غيّر|حدث|حدّث).*(الأسعار|الاسعار|سعر|الباقات)/i.test(t) || /(ابجريد|أبجريد|upgrade|طور الموقع|طوّر الموقع|طور اللاندينج|طوّر اللاندينج)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، فتحتلك لوحة التعديل والترقية وجاهز أعدّل الأسعار وأعمل الأبجريد فوراً!`,
      action: { type: /(سعر|أسعار|اسعار|باقات)/i.test(t) ? "update_pricing" : "upgrade_site", target: "", prompt: t },
    };
  }

  // 4.5) فتح الصفحات والمواقع والمنصات (التحكم الكامل open_url)
  if (/(افتح|ادخل|خش|روح|وديني|وريني|شغل|افتحلي|افتح لي)/i.test(t) && !/(فحص|افحص|تحليل|حلل|صمم|ابني|ابن)/i.test(t)) {
    if (/(لاندينج|لاندنج|صفحة الهبوط|landing|البيج|page)/i.test(t)) {
      return { reply: `فتحتلك اللاندينج بيج قدام عينك حالاً ${honorific}!`, action: { type: "open_url", target: "/landing" } };
    }
    if (/(الويب سايت|ويب سايت|الموقع الرئيسي|الموقع بتاعي|الموقع بتاعنا|website|السايت)/i.test(t)) {
      return { reply: `فتحتلك الويب سايت الرسمي بتاعك حالاً ${honorific}!`, action: { type: "open_url", target: "/" } };
    }
    if (/(جيت هاب|جيتهاب|github)/i.test(t)) {
      return { reply: `فتحتلك مستودع المشروع على جيت هاب حالاً ${honorific}!`, action: { type: "open_url", target: "https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker" } };
    }
    if (/(فيرسل|فيرسيل|vercel)/i.test(t)) {
      return { reply: `فتحتلك لوحة فيرسل بتاعة المشروع حالاً ${honorific}!`, action: { type: "open_url", target: "https://vercel.com/mqutb307-5889/mahmoud-qutb-systems" } };
    }
    if (/(سوبابيز|سوبا بيز|سوبر بيز|supabase)/i.test(t)) {
      return { reply: `فتحتلك قاعدة بيانات سوبابيز حالاً ${honorific}!`, action: { type: "open_url", target: "https://supabase.com/dashboard/project/cdtmqkaxjoslteoodoou" } };
    }
    if (/(واتساب ويب|واتساب|whatsapp)/i.test(t) && !/(01[0125]\d{8}|\+?\d{10,14})/.test(t)) {
      return { reply: `فتحتلك واتساب ويب حالاً ${honorific}!`, action: { type: "open_url", target: "https://web.whatsapp.com" } };
    }
    if (/(يوتيوب|youtube)/i.test(t)) {
      return { reply: `فتحتلك يوتيوب حالاً ${honorific}!`, action: { type: "open_url", target: "https://www.youtube.com" } };
    }
    if (/(جوجل|google)/i.test(t)) {
      return { reply: `فتحتلك جوجل حالاً ${honorific}!`, action: { type: "open_url", target: "https://www.google.com" } };
    }
    if (/(البيدج|صفحة الفيسبوك|فيسبوك|الفيس|facebook|محمود قطب سيستمز)/i.test(t)) {
      return { reply: `فتحتلك بيدج محمود قطب سيستمز الرسمية على فيسبوك حالاً ${honorific}!`, action: { type: "open_url", target: "https://www.facebook.com/profile.php?id=61596682871837" } };
    }
    const directOpenUrl = t.match(/(https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.(?:com|net|org|io|sa|eg|app|co)[^\s]*)/i);
    if (directOpenUrl) {
      const u = /^https?:\/\//i.test(directOpenUrl[1]) ? directOpenUrl[1] : `https://${directOpenUrl[1]}`;
      return { reply: `فتحتلك الرابط ده حالاً ${honorific}!`, action: { type: "open_url", target: u } };
    }
  }

  // 5) فحص رابط موقع معين (قبل run_monitor لتفادي التعارض مع كلمة فحص!)
  const urlMatch = t.match(/(https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.(?:com|net|org|io|sa|eg|app|co)[^\s]*)/i);
  if (urlMatch) {
    return {
      reply: `بدخل على الرابط دلوقتي ${honorific} وبفحصلك التصميم والأسعار والثغرات كلها حالاً.`,
      action: { type: "inspect_url", target: urlMatch[1], prompt: urlMatch[1] },
    };
  }

  // 6) إرسال واتساب أو تسجيل عميل برقم هاتف
  const phoneMatch = t.match(/(01[0125]\d{8}|\+?\d{10,14})/);
  if (phoneMatch && /(ابعت|ارسل|واتساب|كلم العميل|رسالة)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، بجهزلك رسالة الواتساب وبفتح المحادثة على الرقم ده فوراً.`,
      action: { type: "send_whatsapp", target: phoneMatch[1], phone: phoneMatch[1], prompt: t },
    };
  }
  if (/(تذكرة|مشكلة عميل|شكوى|دعم فني).*(افتح|سجل|ضيف|أنشئ|انشئ|عميل)/i.test(t) || /(افتح|سجل|ضيف).*(تذكرة)/i.test(t)) {
    return {
      reply: `تمام ${honorific}، بفتح تذكرة الدعم الفني وبسجلها في قسم خدمة العملاء حالاً.`,
      action: { type: "create_ticket", target: "", prompt: t, phone: phoneMatch ? phoneMatch[1] : "" },
    };
  }
  if (phoneMatch || (/(العميل|عميل).*(عايز|يبدأ|مشروع|ننفذ|سجل)/i.test(t) && !/(افتح|ادخل|خش)/i.test(t))) {
    return {
      reply: `حاضر ${honorific}، بسجّل بيانات العميل والمشروع في السيستم قدامك دلوقتي!`,
      action: { type: "create_client", target: "", prompt: t, phone: phoneMatch ? phoneMatch[1] : "" },
    };
  }

  // 7) التصميمات الحية وبناء المشاريع وتعديلها
  if (/(تصميمات|أفكار شكل|افكار شكل|اتجاهات تصميم|صمملي واجهة|صمم لي واجهة)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، بفتح لك لوحة التصميمات الحية وبولّد 3 اتجاهات مختلفة بصرياً ومعمارياً حالاً!`,
      action: { type: "show_designs", target: "", prompt: t },
      suggestions: ["اعرض لي تصميمات لمشروع العقارات", "اعتمد التصميم الداكن وابنيه"],
    };
  }
  if (/(ابني|ابن|اصمم|صمم|انشئ|أنشئ|اعمل|برمج|نفذ|عايز موقع|عايز سيستم|عايز نظام).*(موقع|لاندينج|صفحة هبوط|نظام|سيستم|crm|تطبيق|ابلكيشن|مشروع|متجر|منصة|عيادة|حجز)/i.test(t)) {
    return {
      reply: `فهمتك ${honorific}، ببدأ أبني ليك المشروع كامل بالملفات والمعاينة الحية حالاً!`,
      action: { type: "build_project", target: "", prompt: t },
      suggestions: ["تحب نولّد 3 اتجاهات تصميم للمشروع؟", "تحب أسجّل المشروع كصفقة في الـ CRM؟"],
    };
  }
  if (/(عدّل|عدل|غيّر|غير|أضف|اضف|ضيف|صلح|صلّح|حط الدالة|حط الكود).*/i.test(t)) {
    return {
      reply: `تمام ${honorific}، بنفّذ التعديل البرمجي جراحياً في المحرر وبحفظه وبحدّث المعاينة فوراً!`,
      action: { type: "edit_project", target: "", prompt: t },
      suggestions: ["تحب نعمل معاينة حية للتعديل؟", "تحب نصدّر المشروع ZIP؟"],
    };
  }

  // 8) عرض لوحات الاجتماع التفاعلية (show_board) — شاملة مميزات جوكر وبصمة الصوت ورابط الاجتماع
  if (/(مميزات|مميزاتك|إيه اللي بتعمله|ايه اللي بتعمله|اقتراحاتك|بصمة صوت|بصمه صوت|رابط اجتماع|اجتماع الطالب|اجتماع العميل)/i.test(t)) {
    return {
      reply: `عرضتلك كل مميزاتي واقتراحاتي ورابط اجتماع الطلاب والعملاء وبصمة صوتك قدامك في الداشبورد حالاً ${honorific}!`,
      action: { type: "show_board", target: "capabilities" },
    };
  }
  if (/(اعرض|وريني|افتح لوحة).*(الأخطاء|الاخطاء|المعادلات|الحاسبة|المشاريع|الشكل|التصميم)/i.test(t)) {
    let target = "formulas";
    if (/(أخطاء|اخطاء|اعطال|أعطال)/i.test(t)) target = "errors";
    else if (/(مشاريع|عملاء)/i.test(t)) target = "projects";
    else if (/(شكل|تصميم|معاينة)/i.test(t)) target = "design";
    return {
      reply: `عرضتها لك قدامك على اللوحة التفاعلية حالاً ${honorific}، نراجعها سوا ونشوف هنعدّل إيه!`,
      action: { type: "show_board", target },
    };
  }

  // 9) التحريك على الشاشة (يمين / شمال / عشوائي)
  if (/(تحرك|اتحرك|تعالى|روح يمين|روح شمال|جولة)/i.test(t) && !/(افتح|خش|ادخل|صمم|ابن)/i.test(t)) {
    const dir = /(شمال|يسار)/i.test(t) ? "left" : /(يمين)/i.test(t) ? "right" : "random";
    return {
      reply: `اتحركت وجيتلك هنا أهو ${honorific}، قولي نشتغل على إيه دلوقتي؟`,
      action: { type: "move_joker", target: dir },
    };
  }

  // 10) الضغط على الأزرار
  if (/(دوس|اضغط|اكبس|افتح أيقونة|افتح زرار)/i.test(t)) {
    let target = "refresh";
    if (/(عميل|مبيعات|سيلز)/i.test(t)) target = "add_lead";
    else if (/(مشروع|أوبريشن)/i.test(t)) target = "add_project";
    else if (/(تذكرة|دعم)/i.test(t)) target = "add_ticket";
    else if (/(عضو|فريق|مدير)/i.test(t)) target = "add_member";
    return { reply: `حاضر ${honorific}، هدوس عليه وأفتحه قدامك حالاً.`, action: { type: "click_button", target } };
  }

  // 11) التنقل بين تابات الـ CRM
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الأوبريشن|الاوبريشن|المشاريع)/i.test(t)) {
    return { reply: "دخلتلك على الأوبريشن والمشاريع أهو، خليني أتابع معاك حالة التنفيذ.", action: { type: "switch_tab", target: "operations" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(المبيعات|السيلز|العملا)/i.test(t)) {
    return { reply: "فتحتلك قسم المبيعات والعملاء أهو يا هندسة.", action: { type: "switch_tab", target: "sales" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الدعم|خدمة العملا|التذاكر)/i.test(t)) {
    return { reply: "دخلت على خدمة العملاء والتذاكر أهو.", action: { type: "switch_tab", target: "support" } };
  }
  if (/(افتح تابة المعادلات|تابة المعادلات|عايز أضيف معادلات|عايز اضيف معادلات|أضف معادلات|اضف معادلات)/i.test(t)) {
    return { reply: "فتحتلك تابة إضافة المعادلات والتطوير الذاتي جوه قاعة الاجتماع فوراً يا هندسة، الصق معادلاتك واضغط احفظ وعدّل نفسك.", action: { type: "show_board", target: "evolve_formulas" } };
  }
  if (/(افتح محادثة التعديل|محادثة التعديل)/i.test(t)) {
    return { reply: "فتحتلك نافذة إضافة المعادلات والتعديل الذاتي قدامك يا هندسة، اكتب أو الصق اللي عايزه واضغط نفّذ وعدّل نفسك.", action: { type: "open_self_patch", target: "" } };
  }
  if (/(مركز القيادة|command center|لوحة القيادة الموحدة|الشاشة الموحدة)/i.test(t)) {
    return { reply: `فتحتلك مركز القيادة الموحّد (Command Center) حالاً ${honorific}!`, action: { type: "open_url", target: "/command-center" } };
  }
  if (/(احذف الفيديو|ارفع فيديو|غير الفيديو|غيّر الفيديو|استبدل الفيديو|إدارة الفيديوهات|شجرة الملفات|انشر على فيرسل|ارفع على جيت هاب|npm run build)/i.test(t)) {
    return {
      reply: `فتحتلك لوحة مهندس Full-Stack ومدير الفيديوهات والنشر التلقائي حالاً ${honorific}! تقدر تستبدل أي فيديو وتفحص البناء وتنشر على فيرسل بضغطة واحدة.`,
      action: { type: "switch_tab", target: "evolve" },
    };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(التطوير الذاتي|تابة التطوير|التطوير)/i.test(t)) {
    return { reply: "فتحتلك تابة التطوير الذاتي لمستر جوكر أهو يا هندسة.", action: { type: "switch_tab", target: "evolve" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(المهندس|برمجة|إلكترونيات)/i.test(t)) {
    return { reply: "فتحتلك غرفة عمليات المهندس والمراقبة أهو.", action: { type: "switch_tab", target: "engineer" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الأسعار|المنافسين)/i.test(t)) {
    return { reply: "دخلت على جدول الأسعار والمنافسين أهو.", action: { type: "switch_tab", target: "intelligence" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الفريق|الصلاحيات)/i.test(t)) {
    return { reply: "فتحتلك قسم الفريق والصلاحيات.", action: { type: "switch_tab", target: "team" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح).*(لوحة القيادة|الرئيسية|الداشبورد)/i.test(t)) {
    return { reply: "رجعتلك للوحة القيادة الرئيسية أهو.", action: { type: "switch_tab", target: "overview" } };
  }

  // 12) تقارير PDF والاجتماعات والمراقبة
  if (/(تقرير|pdf|ريبورت|نزّل التقرير|نزل التقرير|حمل التقرير|حمّل التقرير)/i.test(t)) {
    return { reply: `بجهزلك التقرير التنفيذي الشامل دلوقتي وهنزله بي دي إف فوراً ${honorific}.`, action: { type: "generate_pdf", target: "" } };
  }
  if (/(اشرح|ملخص|وريني|حالة|overview).*(داشبورد|لوحة|النظام|اليوم|الكل)/i.test(t)) {
    return { reply: `بشرحلك حالة الشغل والداشبورد حالاً ${honorific}.`, action: { type: "explain_dashboard", target: "" } };
  }
  if (/(ميتينج|ميتنج|ميتينك|اجتماع|meeting|زوم|zoom|جلسة)/i.test(t)) {
    return { reply: `بفتحلك قاعة الاجتماع التفاعلية دلوقتي وهعرضلك التقرير الكامل قدامك ${honorific}.`, action: { type: "create_meeting", target: "" } };
  }
  if (/(فحص|check|راقب|apis|اعطال|أعطال|عطل|health|monitor|اختبر النظام|فحص النظام|فحص السيستم)/i.test(t)) {
    return { reply: `بفحص السيستم والسيرفرات والـ إيه بي آي كلها دلوقتي وبرجعلك بالنتيجة الكاملة ${honorific}.`, action: { type: "run_monitor", target: "" } };
  }

  // 13) الإلكترونيات والهاردوير
  if (/(إلكترونيات|الكترونيات|دائرة|pcb|esp32|arduino|اردوينو|plc|حساس|سنسور|موتور|ريلاي|فولت|أمبير|باور|iot)/i.test(t)) {
    return {
      reply: "بالنسبة للجزء الإلكتروني ده، نقدر نشتغل بـ إي إس بي 32 أو بي إل سي مع عزل للإشارات وحماية باور، ونربطه لحظياً بالـ سي آر إم عبر إم كيو تي تي. تحب نجهّز المخطط ولا نكتب الكود الأول؟",
      action: { type: "none", target: "" },
    };
  }

  const nLeads = Number(screenContext?.totalLeads || 0);
  const nProjs = Number(screenContext?.activeProjects || 0);
  const nTickets = Number(screenContext?.openTickets || 0);
  const isAllEmpty = nLeads === 0 && nProjs === 0 && nTickets === 0;
  return {
    reply: isCrm
      ? isAllEmpty
        ? `معاك يا هندسة، السيستم حالياً فاضي ونظيف تماماً (0 عملاء، 0 مشاريع، 0 تذاكر) وجاهز لأول عميل أو مشروع حقيقي — تحب نبدأ بإيه؟`
        : `معاك يا هندسة، ${pageInfo}. عندنا فعلياً ${nLeads} عميل و${nProjs} مشاريع و${nTickets} تذاكر — تحب نعمل إيه دلوقتي؟`
      : `تحت أمرك يا فندم، ${pageInfo}. قولي مجال شغلك أو نوع النظام اللي محتاجه وأنا أساعدك تختار أنسب حل وأحسبلك التكلفة فوراً!`,
    action: { type: "none", target: "" },
  };
}

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

async function loadCloudJokerRules(authHeader) {
  const token = String(authHeader || "").replace(/^Bearer\s+/i, "").trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    // 1) Try dedicated public.joker_rules table
    const r1 = await fetch(`${DEFAULT_SB_URL}/rest/v1/joker_rules?select=title,content,suggested_fix&is_active=eq.true&order=created_at.desc&limit=20`, {
      headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token || DEFAULT_SB_KEY}` },
      signal: controller.signal,
    });
    if (r1.ok) {
      const rows = await r1.json();
      if (Array.isArray(rows) && rows.length) {
        clearTimeout(timer);
        return rows.map((r) => String(r?.content || "").trim()).filter(Boolean);
      }
    }
    // 2) Fallback: Supabase Auth user_metadata.joker_rules
    if (token && token !== DEFAULT_SB_KEY) {
      const r2 = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
        headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (r2.ok) {
        const u = await r2.json();
        const list = Array.isArray(u?.user_metadata?.joker_rules) ? u.user_metadata.joker_rules : [];
        clearTimeout(timer);
        return list.map((r) => String(r?.content || r || "").trim()).filter(Boolean);
      }
    }
  } catch (_) {
    // non-blocking
  }
  clearTimeout(timer);
  return [];
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "POST, GET, OPTIONS");
  if (cors.handled) return;

  const hSecret = String(req.headers?.["x-joker-secret"] || "").trim();
  const hToken = String(req.headers?.["x-joker-token"] || "").trim();
  const hSession = String(req.headers?.["x-joker-session"] || "").trim();
  const authHdr = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const providedTok = hSecret || hToken || hSession || authHdr;
  const loopbackReq = isLoopbackLocalRequest(req);
  const isVerifiedAdmin =
    (loopbackReq && (!providedTok || verifyLocalSessionToken(providedTok))) ||
    (providedTok.startsWith("jks_") && !loopbackReq && verifyLanSessionToken(providedTok) && isPrivateLanRequest(req)) ||
    isConfiguredAdminSecret(providedTok);

  if (req.method === "GET") {
    if (!requireAdminSecret(req, res)) return;
    return res.status(200).json({
      ok: true,
      tier: "100% Free Tier",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      primaryModel: "gemini-3.8-flash",
      fastModel: "gemini-3.5-flash-lite",
      fallbacks: ["gemini-3.1-flash-lite", "gemini-3.6-flash"],
      paidApisUsed: false,
      version: "v4.0-free-human-executive",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const reqPage = String(body?.screenContext?.page || "").toLowerCase();
    const isPublicSalesVisitor = !isVerifiedAdmin && (reqPage === "website" || reqPage === "landing" || reqPage === "public");
    if (!isVerifiedAdmin && !isPublicSalesVisitor) {
      if (!requireAdminSecret(req, res)) return;
    }
    if (
      body.action === "remote_dispatch" ||
      body.action === "remote_status" ||
      body.action === "remote_list" ||
      body.action === "remote_mark" ||
      body.action === "remote_tunnel"
    ) {
      if (!isVerifiedAdmin) {
        if (!requireAdminSecret(req, res)) return;
      }
      const sbUrl = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
      const sbKey =
        process.env.SUPABASE_ANON_KEY ||
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";
      const callerAuth = String(req.headers["authorization"] || "").trim();
      const callerToken = String(req.headers["x-joker-token"] || "").trim();
      const callerSecret = String(req.headers["x-joker-secret"] || callerToken).trim();
      const sbHeaders = {
        apikey: sbKey,
        Authorization: callerAuth || `Bearer ${sbKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...(callerToken ? { "x-joker-token": callerToken } : {}),
        ...(callerSecret ? { "x-joker-secret": callerSecret } : {}),
      };

      if (body.action === "remote_tunnel") {
        // التحقق من صلاحية المتصل عبر فحص RLS على joker_remote_commands قبل كشف رابط النفق
        const authProbe = await fetch(`${sbUrl}/rest/v1/joker_remote_commands?select=id&limit=1`, {
          method: "GET",
          headers: sbHeaders,
          signal: AbortSignal.timeout(6000),
        });
        const probeRows = authProbe.ok ? await authProbe.json().catch(() => []) : [];
        const isAuthorized = Array.isArray(probeRows) && probeRows.length > 0;
        const tr = await fetch(`${sbUrl}/rest/v1/joker_live_tunnel?id=eq.primary&select=https_url,lan_url,updated_at`, {
          method: "GET",
          headers: sbHeaders,
          signal: AbortSignal.timeout(6000),
        });
        const tRows = tr.ok ? await tr.json().catch(() => []) : [];
        const tRow = Array.isArray(tRows) ? tRows[0] : null;
        const ageMs = tRow?.updated_at ? Date.now() - Date.parse(tRow.updated_at) : Infinity;
        const online = Boolean(tRow && Number.isFinite(ageMs) && ageMs < 90000);
        return res.status(200).json({
          ok: true,
          online,
          authorized: isAuthorized,
          https_url: online && isAuthorized ? String(tRow.https_url || "") : "",
          lan_url: online && isAuthorized ? String(tRow.lan_url || "") : "",
          updated_at: tRow?.updated_at || null,
        });
      }

      if (body.action === "remote_dispatch") {
        const r = await fetch(`${sbUrl}/rest/v1/joker_remote_commands`, {
          method: "POST",
          headers: sbHeaders,
          body: JSON.stringify({
            command_type: String(body.command_type || "laptop_control").trim(),
            command_text: String(body.command_text || body.payload?.action || "laptop_control").trim(),
            target_project: String(body.target_project || "mahmoud-landing").trim(),
            payload: body.payload && typeof body.payload === "object" ? body.payload : {},
            status: "pending",
          }),
          signal: AbortSignal.timeout(10000),
        });
        const text = await r.text().catch(() => "");
        let parsed = null;
        try { parsed = JSON.parse(text); } catch (_) {}
        const row = Array.isArray(parsed) ? parsed[0] : parsed;
        return res.status(r.ok ? 200 : r.status).json({
          ok: r.ok,
          httpStatus: r.status,
          id: row?.id || null,
          row: r.ok ? row : null,
          error: r.ok ? null : (text || `Supabase error (${r.status})`),
        });
      }

      if (body.action === "remote_list") {
        const limit = Math.min(Math.max(Number(body.limit || 25), 1), 50);
        const query = body.pendingMobile
          ? `command_type=eq.mobile_control&status=eq.pending&order=created_at.asc&limit=${limit}`
          : `select=*&order=created_at.desc&limit=${limit}`;
        const r = await fetch(`${sbUrl}/rest/v1/joker_remote_commands?${query}`, {
          method: "GET",
          headers: sbHeaders,
          signal: AbortSignal.timeout(10000),
        });
        const rows = r.ok ? await r.json().catch(() => []) : [];
        return res.status(r.ok ? 200 : r.status).json({
          ok: r.ok,
          rows: Array.isArray(rows) ? rows : [],
        });
      }

      if (body.action === "remote_mark") {
        const markId = String(body.id || "").trim();
        if (!markId) return res.status(400).json({ ok: false, error: "Missing command id" });
        const r = await fetch(`${sbUrl}/rest/v1/joker_remote_commands?id=eq.${encodeURIComponent(markId)}`, {
          method: "PATCH",
          headers: sbHeaders,
          body: JSON.stringify({
            status: String(body.status || "done").trim(),
            output_log: String(body.output_log || ""),
            updated_at: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(8000),
        });
        return res.status(r.ok ? 200 : r.status).json({ ok: r.ok });
      }

      const cmdId = String(body.id || "").trim();
      if (!cmdId) return res.status(400).json({ ok: false, error: "Missing command id" });
      const r = await fetch(
        `${sbUrl}/rest/v1/joker_remote_commands?id=eq.${encodeURIComponent(cmdId)}&select=id,status,output_log`,
        { method: "GET", headers: sbHeaders, signal: AbortSignal.timeout(8000) }
      );
      const rows = r.ok ? await r.json().catch(() => []) : [];
      return res.status(r.ok ? 200 : r.status).json({
        ok: r.ok,
        row: Array.isArray(rows) ? rows[0] || null : null,
      });
    }

    const message = String(body.message || "").trim();
    const audioBase64 = String(body.audioBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
    const rawMime = String(body.mimeType || "audio/webm").split(";")[0].trim();
    const mimeType = /^audio\/(webm|ogg|mp4|mpeg|wav|flac|aac|x-m4a)$/i.test(rawMime) ? rawMime : "audio/webm";
    const hasAudio = audioBase64.length >= 200;
    const rawImageDataUrl = String(body.imageDataUrl || "").trim();
    const imgMatch = rawImageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
    const imageMime = imgMatch ? imgMatch[1] : "";
    const imageBase64 = imgMatch ? imgMatch[2].replace(/\s+/g, "") : "";
    const hasImage = Boolean(imageMime && imageBase64.length > 40);
    const screenContext = body.screenContext || {};
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const trainingNotes = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-12) : [];

    if (!message && !hasAudio && !hasImage) {
      return res.status(400).json({ ok: false, error: "Message, audioBase64, or imageDataUrl is required" });
    }

    // 🧬 تحديثات حقيقية (للمالك فقط — ممنوع كشف سجل التطور أو Git للعملاء العامين!)
    if (isVerifiedAdmin && message && !hasAudio && /(آخر التحديثات|التحديثات الأخيرة|عملت ايه في نفسك|عملت إيه في نفسك|طوّرت ايه|طورت إيه|طوّرت إيه|آخر تطوير|إيه الجديد عندك)/i.test(message)) {
      const ctx = readEvolutionContext();
      const last = ctx.last;
      const patchLines = last ? (last.patchesApplied || []).map(p => `- ${p.file}: ${p.action}`) : [];
      const reply = last
        ? `آخر تطوير ذاتي لي كان بتاريخ ${last.ts} — صحة النظام ${last.healthAfter}% بعد ${ctx.cycles} دورة مسجلة. ${last.briefingAr || ""}`
        : `لسه ما عنديش دورات تطور مسجلة في evolution-log.json، بس آخر التزامات Git عندي جاهزة أقولك عليها تحت.`;
      const details = [
        patchLines.length ? "رقعات آخر دورة:\n" + patchLines.join("\n") : last ? "آخر دورة: فحص شامل بدون رقعات لازمة (كل الفحوصات سليمة)." : "",
        ctx.gitLines.length ? "آخر التزامات Git:\n" + ctx.gitLines.join("\n") : "",
      ].filter(Boolean).join("\n");
      return res.status(200).json({ ok: true, tier: "free", mode: "local_evolution_briefing", silent: false, unclear: false, heard: sanitizeArabicOutput(message), reply: sanitizeArabicOutput(reply), details: sanitizeArabicOutput(details), action: { type: "none", target: "" } });
    }
    // 🧬 أمر التطوير الذاتي الصريح من المستخدم: على الجهاز المحلي (loopback) الأمر نفسه هو الموافقة الصريحة، فبينفّذ الدورة فوراً ويرجّع النتيجة الحقيقية
    if (message && !hasAudio && /(طوّر نفسك|طور نفسك|شغّل دورة|شغل دورة|طوّر قدراتك|طور قدراتك|ابدأ التطوير|ابدا التطوير|self[\s_-]?evolve)/i.test(message)) {
      if (!isVerifiedAdmin || !isLoopbackLocalRequest(req)) {
        return res.status(200).json({
          ok: true,
          tier: "free",
          mode: "self_evolve_local_only",
          silent: false,
          unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: "دورة التطوير الذاتي بتشتغل على جهازك المحلي بس. شغّلها من على localhost:3000 وهي هتنفّذ فوراً.",
          details: "",
          action: { type: "none", target: "" },
        });
      }
      try {
        if (!selfEvolveInFlight) {
          selfEvolveInFlight = (async () => {
            const { runSelfEvolveCycle } = await import("./joker-self-evolve.js");
            return runSelfEvolveCycle({ action: "run_cycle" });
          })().finally(() => {
            selfEvolveInFlight = null;
          });
        }
        const result = await selfEvolveInFlight;
        const checks = Array.isArray(result.checks) ? result.checks : [];
        const passed = checks.filter((c) => c.ok).length;
        const patches = Array.isArray(result.patchesApplied) ? result.patchesApplied : [];
        const cleanBriefing = String(result.briefingAr || "").replace(/^يا هندسة[،,]\s*/, "").trim();
        const summary = `يا هندسة، خلصت دورة التطوير الذاتي بنفسي: صحة النظام ${result.healthBefore ?? "?"}% ← ${result.healthAfter ?? "?"}%، الفحوصات ${passed}/${checks.length} سليمة، والرقعات المطبقة ${patches.length}. ${cleanBriefing}`.trim();
        const details = [
          ...(Array.isArray(result.steps) ? result.steps : []),
          result.backupDir ? `نسخة احتياطية: ${result.backupDir}` : "",
        ].filter(Boolean).join("\n");
        return res.status(200).json({
          ok: true,
          tier: "free",
          mode: "self_evolve_cycle_completed",
          silent: false,
          unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: sanitizeArabicOutput(summary),
          details: sanitizeArabicOutput(details),
          evolution: {
            healthBefore: result.healthBefore ?? null,
            healthAfter: result.healthAfter ?? null,
            checksPassed: passed,
            checksTotal: checks.length,
            patchesApplied: patches,
            backupDir: result.backupDir || null,
          },
          action: { type: "none", target: "" },
        });
      } catch (err) {
        return res.status(200).json({
          ok: false,
          tier: "free",
          mode: "self_evolve_cycle_failed",
          silent: false,
          unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: "حصلت مشكلة وأنا بنفّذ دورة التطوير الذاتي: " + String(err?.message || err),
          details: "",
          action: { type: "none", target: "" },
        });
      }
    }

    // 📊 تقرير صحة المنظومة العام فقط (لا يعترض طلبات فحص أو إصلاح مشروع محدد أو كتابة/اختبار كود)
    if (
      isVerifiedAdmin &&
      message &&
      !hasAudio &&
      !process.env.VERCEL &&
      /^(?:حالة\s*المنظومة|تقرير\s*المنظومة|معادلات\s*التطوير\s*الذاتي|صحة\s*الكود\s*العام)\s*$/i.test(message.trim())
    ) {
      try {
        const { computeSelfEvolutionReport } = await import("./joker-self-upgrade.js");
        const report = computeSelfEvolutionReport(ROOT_DIR);
        const projectsDir = path.join(ROOT_DIR, "projects");
        const realProjects = fs.existsSync(projectsDir)
          ? fs.readdirSync(projectsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
          : [];
        const pricingPath = path.join(ROOT_DIR, "data", "pricing.json");
        let pricingInfo = "غير موجود";
        if (fs.existsSync(pricingPath)) {
          const pj = JSON.parse(fs.readFileSync(pricingPath, "utf8"));
          pricingInfo = `${(pj.saasPackages || []).length} باقات SaaS + ${(pj.customPackages || []).length} باقات تطوير (خصم العرض: ${pj.bannerOffer?.discountPct ?? 0}%)`;
        }
        const f = report.formulas;
        const detailsLines = [
          `📁 جذر المشروع: ${ROOT_DIR}`,
          `📦 المشاريع الفرعية الفعلية (${realProjects.length}): ${realProjects.join("، ") || "لا يوجد"}`,
          `💰 أسعار اللاندينج (data/pricing.json): ${pricingInfo}`,
          `📐 calcCodeHealthScore = ${f.codeHealth.score}% (${f.codeHealth.status})`,
          `📐 calcTechDebtIndex = ${f.techDebt.debtIndex}% (${f.techDebt.largeFilesCount}/${f.techDebt.totalCoreFiles} ملف > ${f.techDebt.thresholdKB}KB)`,
          `📐 calcExecutionEfficiency = ${f.efficiency.efficiencyPct}% (${f.efficiency.successfulRuns}/${f.efficiency.totalRuns})`,
          `📐 calcUpgradePriority (أعلى أولوية) = ${f.topPriorities[0]?.title} (${f.topPriorities[0]?.priorityScore})`,
        ].join("\n");

        return res.status(200).json({
          ok: true,
          tier: "free",
          mode: "local_project_audit_engine",
          silent: false,
          unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: `راجعت المشروع الفعلي على جهازك يا هندسة: عندنا ${f.techDebt.totalCoreFiles} ملف أساسي و${realProjects.length} مشاريع فرعية، صحة الكود ${f.codeHealth.score}%، ومؤشر الديون التقنية ${f.techDebt.debtIndex}%، وأعلى أولوية تطوير هي: ${f.topPriorities[0]?.title}.`,
          details: detailsLines,
          formulas: f,
          action: { type: "none", target: "" },
        });
      } catch (_) {}
    }

    // 🔊 تصدير حقيقي لملف صوت مستر جوكر على سطح المكتب عند الطلب (منع أي مسارات وهمية)
    if (
      isVerifiedAdmin &&
      message &&
      !hasAudio &&
      !process.env.VERCEL &&
      /(?:ابعت|ارسل|صد[ّ]?ر|اعمل|هات|فين).{0,30}(?:ملف\s*(?:ال)?صوت|صوت\s*مستر\s*جوكر)/i.test(message)
    ) {
      try {
        const desktopDir = path.join(os.homedir(), "OneDrive", "Desktop");
        const outVoicePath = path.join(desktopDir, "Mr-Joker-Voice.mp3");
        const promoMp4 = path.join(desktopDir, "Mr-Joker-Promo.mp4");
        const promoHtml = path.join(process.cwd(), "exports", "mr-joker-promo.html");

        if (!fs.existsSync(outVoicePath) || /(?:ابعت|ارسل|صد[ّ]?ر|اعمل|هات)/i.test(message)) {
          if (fs.existsSync(promoMp4)) {
            execFileSync("ffmpeg", ["-y", "-i", promoMp4, "-vn", "-c:a", "libmp3lame", "-b:a", "192k", outVoicePath], {
              stdio: "pipe",
              timeout: 25000,
            });
          } else if (fs.existsSync(promoHtml)) {
            const rawHtml = fs.readFileSync(promoHtml, "utf8");
            const m = rawHtml.match(/const VOICE_CLIPS = (\[[\s\S]*?\]);/);
            if (m) {
              const clips = JSON.parse(m[1]);
              if (clips[0] && clips[0].includes(",")) {
                fs.writeFileSync(outVoicePath, Buffer.from(clips[0].split(",")[1], "base64"));
              }
            }
          }
        }

        if (fs.existsSync(outVoicePath)) {
          const kb = (fs.statSync(outVoicePath).size / 1024).toFixed(1);
          return res.status(200).json({
            ok: true,
            tier: "free",
            mode: "local_voice_export",
            silent: false,
            unclear: false,
            heard: sanitizeArabicOutput(message),
            reply: `تم تصدير ملف الصوت الحقيقي على سطح المكتب بنجاح: Mr-Joker-Voice.mp3 (${kb} KB).`,
            details: `المسار الفعلي على الجهاز: ${outVoicePath} | الحجم: ${kb} KB`,
            action: { type: "none", target: "" },
          });
        }
      } catch (voiceErr) {
        return res.status(200).json({
          ok: false,
          tier: "free",
          mode: "local_voice_export_error",
          silent: false,
          unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: "مقدرتش أصدّر ملف الصوت حالياً: " + String(voiceErr?.message || voiceErr),
          details: "",
          action: { type: "none", target: "" },
        });
      }
    }

    // Live Web Grounding requests (project ideas / market research / design trends / recent web info)
    // must reach Gemini's google_search tool instead of being captured by the coding agent loop.
    const groundingLeads = isVerifiedAdmin && !hasAudio && !hasImage && Boolean(message) && shouldUseLiveGrounding(message);
    const hasBuildOrEditImperative =
      /(?:^|\s)(?:ابني|ابن[يِ]|اعمل|صم[ّ]?م|صمملي|أنشئ|انشئ|برمج|نف[ّ]?ذ|عد[ّ]?ل|عدل|صل[ّ]?ح|أصلح|اصلح|أضف|اضف|احذف|اربط|ارفع|شغ[ّ]?ل|اختبر)(?:\s|$)/i.test(message || "") &&
      /(?:مشروع|تطبيق|موقع|منصة|نظام|داشبورد|متجر|صفحة|لاندينج|واجهة|شاشة|ملف|كود|حاسبة|landing|app|project|website)/i.test(message || "");
    const groundingInfoRequest = groundingLeads && !hasBuildOrEditImperative;

    // ⚡ محرك التنفيذ الذاتي الفوري (حفظ المعادلات/البرومبتات، تعديل اللاندينج والأسعار، سطح المكتب، وبناء المشاريع مع لقطة التصميم)
    if (message && !hasAudio && !process.env.VERCEL) {
      const ownerNow =
        isVerifiedAdmin &&
        (screenContext?.page === "crm" ||
          screenContext?.page === "command-center" ||
          screenContext?.page === "vscode" ||
          Boolean(screenContext?.filePath || screenContext?.activeFile || screenContext?.isOwner) ||
          Boolean(req.headers?.["x-joker-token"]) ||
          isLoopbackLocalRequest(req));
      const autoAct = await tryExecuteAutonomousAction({ req, message, rootDir: ROOT_DIR, isOwner: ownerNow });
      if (autoAct) {
        return res.status(200).json({
          ok: true,
          tier: "free",
          mode: autoAct.mode,
          silent: false,
          unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: sanitizeArabicOutput(autoAct.reply),
          details: autoAct.details || "",
          equations: Array.isArray(autoAct.equations) ? autoAct.equations : [],
          action: autoAct.action || { type: "none", target: "" },
        });
      }

      // 🛠️ حلقة المهندس البرمجي الحقيقية (Autonomous Software Engineer Loop):
      // كتابة كود حقيقي ← تشغيل اختبارات Node فعلية على كل معادلة ودالة ← قراءة الأخطاء وإصلاح الكود تلقائياً ← التحقق النهائي
      if (ownerNow && screenContext?.skipAutonomousLoop !== true && !groundingInfoRequest && shouldUseAutonomousEngineerLoop(message, screenContext)) {
        try {
          const engResult = await runAutonomousEngineerLoop({
            message,
            screenContext,
            history: rawHistory,
            rootDir: ROOT_DIR,
            maxIterations: DEFAULT_MAX_ITERATIONS,
          });
          return res.status(200).json({
            ok: true,
            tier: "free",
            mode: engResult.mode,
            silent: false,
            unclear: false,
            heard: sanitizeArabicOutput(message),
            reply: engResult.reply,
            details: engResult.details,
            equations: engResult.equations,
            touchedFiles: engResult.touchedFiles,
            projectSlug: engResult.projectSlug,
            action: engResult.action,
          });
        } catch (engErr) {
          return res.status(200).json({
            ok: true,
            tier: "free",
            mode: "autonomous_engineer_error",
            silent: false,
            unclear: false,
            heard: sanitizeArabicOutput(message),
            reply: `مقدرتش أكمّل التنفيذ البرمجي دلوقتي بسبب مشكلة في محرك الذكاء الاصطناعي (مش هألفلك رد وهمي): ${String(engErr?.message || engErr).slice(0, 220)}`,
            details: "تأكد إن مفتاح GEMINI_API_KEY شغال أو إن Ollama (deepseek-r1:7b) شغال محلياً، وبعدين ابعتلي الطلب تاني.",
            equations: [],
            action: { type: "none", target: "" },
          });
        }
      }
    }

    // 🧮 محرك معادلات حتمي: أسئلة الحساب بالعامية تُحل بخطوات عددية صريحة فوراً بلا انتظار نموذج
    if (message && !hasAudio) {
      const eqSolve = solveEquationIntent(message, screenContext);
      if (eqSolve) {
        const equation_traces = buildEquationTraces(message, { eqSolve, ...screenContext });
        return res.status(200).json({
          ok: true, tier: "free", mode: "local_equation_engine", silent: false, unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: sanitizeArabicOutput(eqSolve.reply),
          details: sanitizeArabicOutput(eqSolve.details),
          equation_traces,
          action: { type: "none", target: "" },
        });
      }
    }

    const apiKey = geminiApiKeys()[0]; // أول مفتاح متاح من .env (fallback تلقائي بين أسماء المفاتيح)
    if (!apiKey) {
      if (hasAudio && !message) {
        return res.status(200).json({ ok: true, tier: "free", silent: true, heard: "", reply: "" });
      }
      const fb = localSmartFallback(message, screenContext);
      return res.status(200).json({ ok: true, tier: "free", mode: "local_free_fallback", heard: message, ...fb });
    }

    // إزالة أي تكرار لآخر رسالة من المستخدم في الـ history عشان Gemini يستقبل حوار نظيف (دعم text و content معاً لـ VS Code)
    const cleanHistory = [];
    for (let i = 0; i < rawHistory.length; i++) {
      const h = rawHistory[i];
      const text = String(h?.text || h?.content || "").trim();
      if (!text) continue;
      const isModelRole = h.role === "model" || h.role === "assistant";
      if (message && i === rawHistory.length - 1 && !isModelRole && text === message) continue;
      const role = isModelRole ? "model" : "user";
      if (cleanHistory.length && cleanHistory[cleanHistory.length - 1].role === role) {
        cleanHistory[cleanHistory.length - 1].parts[0].text += "\n" + text;
      } else {
        cleanHistory.push({ role, parts: [{ text }] });
      }
    }

    const cloudRules = await loadCloudJokerRules(req.headers.authorization || "");
    const mergedRules = Array.from(
      new Set([...cloudRules, ...trainingNotes.map((r) => String(r || "").trim())].filter(Boolean))
    ).slice(0, 8);

    const customRulesBlock = mergedRules.length
      ? `\n\n## المعادلات وقواعد التطوير الذاتي المحفوظة من المهندس محمود (التزم بها حرفياً في كل حساباتك وقراراتك):\n${mergedRules.map((r, i) => `${i + 1}. ${r}`).join("\n")}`
      : "";

    const isOwnerEngineeringCtx =
      isVerifiedAdmin &&
      (screenContext?.page === "crm" ||
        screenContext?.page === "command-center" ||
        screenContext?.page === "vscode" ||
        Boolean(screenContext?.filePath || screenContext?.activeFile || screenContext?.isOwner) ||
        Boolean(req.headers?.["x-joker-token"]));

    const audienceHint = isOwnerEngineeringCtx
      ? "المتحدث الآن هو المهندس محمود قطب (المالك) داخل بيئة العمل الهندسية (VS Code / مركز القيادة / الـ CRM). ممنوع الترحيب الرسمي بتاع الزوار، وممنوع منعاً باتاً الكذب أو ادعاء التنفيذ (لا تقل أبداً 'جاري البناء' أو 'تم التعديل' أو 'تم التصدير' وأنت لم تنفذ ملفاً فعلياً!). اكتب بنفسك مصفوفة `equations` داخل الـ JSON (من 2 إلى 4 معادلات هندسية أو مالية أو حسابية حقيقية خاصة بطلبه بصيغة `اسم المعادلة = الصيغة`) عشان تظهر فوراً على الشاشة."
      : "المتحدث الآن عميل/زائر على الموقع العام لمنظومة المهندس محمود قطب. رحّب به بذوق مصري راقٍ (يا فندم)، واعرض خدمات وباقات المهندس محمود قطب (تطوير مواقع، تطبيقات موبايل، أنظمة CRM/ERP، ومساعدين أذكياء للشركات) باحترافية تجارية، ووجّهه للتواصل عبر واتساب أو فورم الطلب في الصفحة. ممنوع منعاً باتاً كشف أي تفاصيل داخلية أو كود أو خطوات بناء أو أسماء موديلات أو التطوير الذاتي أو لوحة الإدارة، واجعل action دائماً {\"type\":\"none\",\"target\":\"\"} و equations دائماً [].";

    // حقن ملخص حقيقي لملفات المشروع تلقائياً لو الشاشة جاية فاضية من VS Code عشان النموذج ما يخترعش "المشروع ملوش ملفات"
    let enrichedScreenContext = screenContext;
    if (!process.env.VERCEL && (!screenContext || Object.keys(screenContext).length === 0 || !screenContext.activeProject)) {
      try {
        const projectsDir = path.join(ROOT_DIR, "projects");
        const realProjects = fs.existsSync(projectsDir)
          ? fs.readdirSync(projectsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
          : [];
        enrichedScreenContext = {
          ...(screenContext || {}),
          workspaceRoot: "mahmoud-landing",
          realProjects,
          hasLandingPricingJson: fs.existsSync(path.join(ROOT_DIR, "data", "pricing.json")),
          hasSelfEvolutionFormulas: true,
        };
      } catch (_) {}
    }

    // 🌐 Live External Web Search & Competitor URL Inspection (for verified Admin ONLY!)
    let liveWebBlock = "";
    if (isVerifiedAdmin && !hasAudio && message) {
      const urlMatch = message.match(/https?:\/\/[^\s"'<>]+|(?:www\.)[a-z0-9.-]+\.[a-z]{2,}[^\s"'<>]*/i);
      const bareDomainMatch = !urlMatch && /(?:افتح|فحص|افحص|ادخل|حلل|شوف|زور|موقع|ويب\s*سايت)/i.test(message)
        ? message.match(/\b([a-z0-9-]{2,}\.(?:com|net|org|io|co|app|eg|sa|ae|ai)(?:\/[^\s"'<>]*)?)\b/i)
        : null;
      const detectedUrl = urlMatch ? urlMatch[0] : (bareDomainMatch ? bareDomainMatch[1] : "");
      const wantsWebSearch =
        !detectedUrl &&
        /(سيرش|ابحث|بحث|دور\s+على|دوّر\s+على|منافس|المنافسين|شركات\s+.*حوالينا|اسعار\s+السوق|أسعار\s+السوق|اسعار\s+الشركات|أسعار\s+الشركات|في\s+السوق|search\s+for|competitors)/i.test(
          message
        );

      if (detectedUrl) {
        try {
          const inspected = await inspectExternalUrlLive(detectedUrl);
          enrichedScreenContext = { ...(enrichedScreenContext || {}), liveInspectedWebsite: inspected };
          liveWebBlock = `\n\n[نتيجة فحص الموقع الخارجي الحي الآن (${inspected.url}) — اعرض تحليلها وأسعارها وتفاصيلها كاملة في details، وضع action: {"type":"open_url","target":"${inspected.url}"_}:\n${JSON.stringify(inspected)}]`;
        } catch (e) {
          liveWebBlock = `\n\n[ملاحظة فحص الرابط (${detectedUrl}): الموقع منع القراءة الآلية المباشرة (${String(e?.message || e).slice(0, 80)}) — يمكنك فتحه للمستخدم عبر action: {"type":"open_url","target":"${/^https?:\/\//i.test(detectedUrl) ? detectedUrl : "https://" + detectedUrl}"}]`;
        }
      } else if (wantsWebSearch) {
        try {
          let cleanQ = message
            .replace(/^(?:يا\s+مستر\s+جوكر|مستر\s+جوكر|اعمل\s+سيرش|اعمل\s+بحث|ابحث\s+لي\s+عن|ابحث\s+عن|دور\s+على|دوّر\s+على|هات\s+لي)\s*/i, "")
            .trim();
          if (/(منافس|شركات)/i.test(cleanQ) && !/(برمجة|مواقع|ويب|تسويق|software|web)/i.test(cleanQ)) {
            cleanQ += " شركات تصميم وتطوير مواقع وبرمجيات مصر والخليج الأسعار";
          }
          const searchOut = await searchExternalWebLive(cleanQ, 5);
          if (searchOut.results.length > 0) {
            enrichedScreenContext = { ...(enrichedScreenContext || {}), liveWebSearchResults: searchOut.results };
            liveWebBlock = `\n\n[نتائج البحث الخارجي الحي من الإنترنت الآن عن (${searchOut.query}) — ممنوع تماماً أن تقول "ليس لدي قدرة على البحث الخارجي"! اعرض أسماء الشركات/المواقع وروابطها ومؤشرات الأسعار والمقارنة بوضوح كامل في حقل details:\n${JSON.stringify(searchOut.results)}]`;
          }
        } catch (_) {}
      }
    }

    // Live Web Grounding via Gemini's official google_search tool (verified admin, text-only,
    // only when the request is about fresh web info: ideas, market research, design trends...).
    const useGrounding = groundingLeads;
    const groundingHint = useGrounding
      ? "\n\n[البحث الحي مفعّل الآن عبر أداة google_search الرسمية: استخدم نتائج الويب الحديثة إن وُجدت لدعم أفكار المشاريع/أبحاث السوق/اتجاهات التصميم/المعلومات الحديثة، واذكر الحقائق المحدّثة بأمانة دون اختلاق مصادر.]"
      : "";

    const userParts = hasAudio
      ? [
          { inlineData: { mimeType, data: audioBase64 } },
          {
            text: `${audienceHint}\nبيانات الشاشة الحية الآن (التزم بهذه الأرقام الحقيقية فقط ولا تؤلف أي مشروع أو عميل غير موجود): ${JSON.stringify(enrichedScreenContext)}\nاستمع للتسجيل الصوتي المصري (وقد يشمل مصطلحات إنجليزية مثل CRM, Landing, PDF, Supabase, ROI) في خطوة واحدة:\n- لو التسجيل صامت تماماً أو ضوضاء خلفية بدون كلام بشري واضح: اجعل silent=true و unclear=false و heard="" و reply="" و action.type="none".\n- لو فيه صوت كلام لكنه غير واضح أو متقطع أو مش مفهوم بدقة: ممنوع التأليف نهائياً! اجعل silent=false و unclear=true و heard="" و reply="مسمعتكش كويس، قول تاني" و action.type="none".\n- لو الكلام واضح: اكتب الكلام الحرفي في heard، ورد بجملة أو جملتين مصريتين سريعتين في reply بناءً فقط على كلام المستخدم والبيانات الحقيقية في screenContext، وحدد الـ action المناسب.`,
          },
        ]
      : [
          ...(hasImage ? [{ inlineData: { mimeType: imageMime, data: imageBase64 } }] : []),
          {
            text: `${audienceHint}\nبيانات الشاشة الحية الآن (التزم بهذه الأرقام الحقيقية فقط ولا تؤلف أي مشروع أو عميل غير موجود، ولا تخترع ملفات أو رغي إنشائي): ${JSON.stringify(enrichedScreenContext)}${liveWebBlock}${groundingHint}\n${hasImage ? "المستخدم أرفق صورة حقيقية: حلل محتوى الصورة بدقة. إذا طلب بناء/تعديل واجهة مطابقة للصورة استخرج الألوان والتخطيط والعناصر وضعها في action.prompt مع build_project أو edit_project، وإذا كانت لقطة خطأ اشرح السبب بدقة واقترح الإصلاح." : ""}\nرسالة المتحدث الآن: ${message || "حلل الصورة المرفقة واشرح ما فيها بإيجاز."}`,
          },
        ];

    const contents = [...cleanHistory, { role: "user", parts: userParts }];

    // توجيه ذكي 100% على النسخ المجانية فقط (Gemini Free Tier)
    const isComplexOrMath =
      /(معادل|حساب|احسب|أرقام|ارقام|نسبة|ربح|تكلفة|عائد|roi|cac|clv|mrr|arr|aov|فولت|أمبير|أوم|مقاومة|بطارية|كفاءة|نقطة تعادل|هامش|ميزانية|تسعير|جدوى|تحليل|خطة|استراتيجي|معماري|كود|خطأ|عطل|مشكلة|قارن|منافس)/i.test(
        message
      ) || message.length > 110;

    // ضبط thinkingConfig الدقيق حسب الموديل لضمان رد فوري أقل من 2-3 ثوانٍ
    const getThinkingConfig = (modelName) => {
      if (modelName === "gemini-3.5-flash-lite" || modelName === "gemini-3.6-flash" || modelName === "gemini-3.1-flash-lite") {
        return { thinkingLevel: "minimal" };
      }
      if (modelName === "gemini-3.8-flash") {
        return { thinkingLevel: "low" };
      }
      return undefined; // موديلات أخرى نشطة: thinking افتراضي
    };

    // سباق متوازي على موديلات Gemini المجانية 100% (لو موديل رجع 503 أو اتأخر، الأسرع يرد فوراً!)
    const tryOneGeminiModel = async (modelName, timeoutMs) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const genConfig = {
          temperature: isComplexOrMath ? 0.35 : 0.6,
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
        };
        const tc = getThinkingConfig(modelName);
        if (tc) genConfig.thinkingConfig = tc;

        const sr = await safeLoadSkillsAndRules();
        const rulesTxt = (sr.rules || []).map(r => r.content).join("\n\n");
        const invoked = body.skillContent ? "\n\n## المهارة المستدعاة الآن:\n" + String(body.skillContent).slice(0, 6000) : "";
        const skillsExtraTxt = (rulesTxt ? "\n\n## قواعد .joker/rules:\n" + rulesTxt : "") + invoked;
        const geminiBaseUrl = String(process.env.GEMINI_API_BASE_URL || "https://generativelanguage.googleapis.com").trim().replace(/\/+$/, "");
        const sysText = SYSTEM_INSTRUCTION + customRulesBlock + "\n\n" + evolutionContextText() + skillsExtraTxt;
        const callOnce = async (withTool) => {
          const payload = {
            systemInstruction: { parts: [{ text: sysText }] },
            contents,
            generationConfig: genConfig,
          };
          if (withTool) payload.tools = [{ google_search: {} }];
          const r = await fetch(
            `${geminiBaseUrl}/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
              signal: controller.signal,
            }
          );
          if (r.ok) return r;
          let errSnippet = "";
          try { errSnippet = (await r.text()).slice(0, 300); } catch (_) {}
          const err = new Error(`${modelName}:HTTP_${r.status}:${errSnippet.slice(0, 140)}`);
          err.status = r.status;
          err.model = modelName;
          err.raw = errSnippet;
          throw err;
        };
        let geminiRes = null;
        let groundingAttempted = useGrounding;
        try {
          geminiRes = await callOnce(useGrounding);
        } catch (toolErr) {
          if (useGrounding && isGroundingUnsupportedError(toolErr?.status, `${toolErr?.message || ""} ${toolErr?.raw || ""}`)) {
            // Model/endpoint doesn't support google_search — clean fallback without tool.
            groundingAttempted = false;
            geminiRes = await callOnce(false);
          } else {
            throw toolErr;
          }
        }
        clearTimeout(timer);
        const gJson = await geminiRes.json();
        const groundingMeta = groundingAttempted ? extractGroundingMetadata(gJson) : { sources: [], queries: [] };
        const groundingFields = {
          sources: groundingMeta.sources,
          webSearchQueries: groundingMeta.queries,
          groundingUsed: groundingMeta.sources.length > 0 || groundingMeta.queries.length > 0,
        };
        const parts = gJson?.candidates?.[0]?.content?.parts || [];
        const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
        const rawText = String(textPart?.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

        let parsed = null;
        try {
          parsed = JSON.parse(rawText);
        } catch (_) {
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try { parsed = JSON.parse(jsonMatch[0]); } catch (_) {}
          }
          // إنقاذ ذكي لو الرد اتقطع قبل إغلاق الـ JSON
          if (!parsed && rawText) {
            const rMatch = rawText.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            const hMatch = rawText.match(/"heard"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            const dMatch = rawText.match(/"details"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            const tMatch = rawText.match(/"type"\s*:\s*"([^"]+)"/);
            const tgMatch = rawText.match(/"target"\s*:\s*"([^"]*)"/);
            if (rMatch || hMatch) {
              parsed = {
                heard: hMatch ? hMatch[1] : message,
                reply: rMatch ? rMatch[1] : "",
                details: dMatch ? dMatch[1] : "",
                action: { type: tMatch ? tMatch[1] : "none", target: tgMatch ? tgMatch[1] : "" },
              };
            }
          }
        }
        if (!parsed) {
          const err = new Error(`${modelName}:EmptyJSON:${rawText.slice(0, 80)}`);
          err.model = modelName;
          throw err;
        }

        const sanitize = (s) =>
          String(s || "")
            .replace(/[^\u0600-\u06FF\u0750-\u077F0-9a-zA-Z\s.,،؛؟!:%+\-–—()/'"«»]/g, "")
            .replace(/\s+/g, " ")
            .trim();

        const heard = sanitizeArabicOutput(sanitize(parsed.heard || message));
        const cleanReply = guardSupportHallucination(sanitizeArabicOutput(sanitize(parsed.reply || "")), screenContext);
        const details = sanitizeArabicOutput(sanitize(parsed.details || ""));
        const isSilent = hasAudio && (Boolean(parsed.silent) || (!heard && !cleanReply));
        const isUnclear = hasAudio && !isSilent && (Boolean(parsed.unclear) || !heard || heard.length < 2);

        // لو كان تسجيل صوتي صامت بدون كلام
        if (isSilent) {
          return { mode: modelName, silent: true, unclear: false, heard: "", reply: "", details: "", action: { type: "none", target: "" }, ...groundingFields };
        }
        // لو الصوت غير واضح: ممنوع التأليف!
        if (isUnclear) {
          return {
            mode: modelName,
            silent: false,
            unclear: true,
            heard: "",
            reply: "مسمعتكش كويس، قول تاني",
            details: "",
            action: { type: "none", target: "" },
            ...groundingFields,
          };
        }
        if (!cleanReply) throw new Error("Empty reply");

        // مطابقة ذكية احتياطية للأوامر الشائعة لو Gemini نسى يملأ الـ action
        let action = parsed.action || { type: "none", target: "" };
        if ((!action.type || action.type === "none") && heard) {
          const fbCheck = localSmartFallback(heard, screenContext);
          if (fbCheck?.action?.type && fbCheck.action.type !== "none") {
            action = fbCheck.action;
          }
        }

        const equations = Array.isArray(parsed.equations)
          ? parsed.equations.map((e) => sanitizeArabicOutput(String(e || "").trim())).filter(Boolean).slice(0, 8)
          : [];

        return {
          mode: modelName,
          silent: false,
          unclear: false,
          heard,
          reply: cleanReply,
          details,
          equations,
          action,
          ...groundingFields,
        };
      } catch (e) {
        clearTimeout(timer);
        throw e;
      }
    };

    let lastStatus = 500;
    const debugErrors = [];
    const aiEngine = String(body.aiEngine || screenContext?.aiEngine || "auto").trim().toLowerCase();

    // ⚡ Groq LPU Fast Engine for normal/conversational replies (Gemini stays primary for heavy tasks, code, vision & audio)
    const isHeavyCodeOrEngineering = Boolean(
      hasAudio ||
      hasImage ||
      /(كود|ملف|باج|خطأ|عطل|معماري|schema|sql|refactor|debug|stack\s*trace|اختبار|بناء\s*مشروع|تعديل\s*ملف|api\/|\.js\b|\.html\b|\.css\b)/i.test(message) ||
      String(screenContext?.selection || "").length > 600 ||
      message.length > 350
    );

    const tryGroqFastBrain = async () => {
      if (hasAudio || hasImage) return null;
      const groqKey = String(process.env.GROQ_API_KEY || "").trim();
      if (!groqKey) return null;
      const envModel = String(process.env.GROQ_MODEL || "").trim();
      const groqCandidates = envModel
        ? [envModel, "openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
        : ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
      const invoked = body.skillContent ? "\n\n## المهارة المستدعاة الآن:\n" + String(body.skillContent).slice(0, 2500) : "";
      const sysTxt =
        String((isVerifiedAdmin ? SYSTEM_INSTRUCTION + customRulesBlock : "أنت مستشار الحلول البرمجية والمبيعات لمنظومة المهندس محمود قطب. رد بالعامية المصرية الراقية المحترمة (يا فندم) على استفسارات العملاء عن تصميم المواقع، تطبيقات الموبايل، أنظمة CRM/ERP، والباقات فقط، ووجّه العميل للتواصل عبر واتساب أو نموذج الطلب. ممنوع تماماً ذكر أي تفاصيل تقنية داخلية أو كود أو خطوات بناء أو تطوير ذاتي أو أسماء موديلات.")).slice(0, 9000) +
        (isVerifiedAdmin ? invoked : "") +
        '\n\nReturn valid JSON only with these exact keys: {"reply":"ردك بالعامية المصرية الوافي والمباشر","details":"","equations":[],"action":{"type":"none","target":""}}';

      const groqHistory = cleanHistory
        .slice(-6)
        .map((h) => ({
          role: h.role === "model" ? "assistant" : "user",
          content: (h.parts || []).map((p) => p.text || "").join(" ").trim(),
        }))
        .filter((m) => m.content);

      let lastGroqErr = null;
      for (const groqModel of Array.from(new Set(groqCandidates))) {
        try {
          const groqBaseUrl = String(process.env.GROQ_API_BASE_URL || "https://api.groq.com/openai").trim().replace(/\/+$/, "");
          const groqRes = await fetch(`${groqBaseUrl}/v1/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: groqModel,
              temperature: 0.45,
              max_tokens: 1024,
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: sysTxt },
                ...groqHistory,
                {
                  role: "user",
                  content: `${audienceHint}\nبيانات الشاشة الحية الآن: ${JSON.stringify(enrichedScreenContext)}${liveWebBlock}\nرسالة المتحدث الآن: ${message}`,
                },
              ],
            }),
            signal: AbortSignal.timeout(8000),
          });

          if (!groqRes.ok) {
            const errBody = await groqRes.text().catch(() => "");
            lastGroqErr = Object.assign(new Error(`groq_${groqModel}_${groqRes.status}:${errBody.slice(0, 80)}`), { status: groqRes.status });
            continue;
          }
          const groqJson = await groqRes.json();
          const rawContent = String(groqJson?.choices?.[0]?.message?.content || "").trim();
          if (!rawContent) continue;

          let parsed = null;
          try {
            parsed = JSON.parse(rawContent);
          } catch (_) {
            const m = rawContent.match(/\{[\s\S]*\}/);
            if (m) try { parsed = JSON.parse(m[0]); } catch (_2) {}
          }
          const reply = sanitizeArabicOutput(String(parsed?.reply || rawContent).trim());
          if (!reply) continue;
          const equations = Array.isArray(parsed?.equations)
            ? parsed.equations.map((eq) => sanitizeArabicOutput(String(eq || "").trim())).filter(Boolean).slice(0, 6)
            : [];
          return {
            mode: `groq:${groqModel}`,
            silent: false,
            unclear: false,
            heard: message,
            reply,
            details: sanitizeArabicOutput(String(parsed?.details || "")),
            equations,
            action: parsed?.action && typeof parsed.action === "object" ? parsed.action : { type: "none", target: "" },
            sources: [],
            webSearchQueries: [],
            groundingUsed: false,
          };
        } catch (err) {
          lastGroqErr = err;
        }
      }
      if (lastGroqErr) throw lastGroqErr;
      return null;
    };

    if (!useGrounding && (aiEngine === "groq" || (!isHeavyCodeOrEngineering && aiEngine !== "gemini-free" && aiEngine !== "local-deepseek")) && !hasAudio && !hasImage) {
      try {
        const groqWin = await tryGroqFastBrain();
        if (groqWin) return res.status(200).json({ ok: true, tier: "free-groq", ...groqWin });
      } catch (e) {
        debugErrors.push(String(e?.message || e).slice(0, 100));
      }
    }

    const tryLocalDeepSeekBrain = async () => {
      if (hasAudio || hasImage) return null;
      if (!(await isLocalDeepSeekReady(1000))) return null;
      const sysTxt = SYSTEM_INSTRUCTION + customRulesBlock + "\n\n" + evolutionContextText() + "\nأرجع JSON فقط: {\"reply\":\"...\",\"details\":\"\",\"action\":{\"type\":\"none\",\"target\":\"\"}}";
      const { text } = await callLocalDeepSeekChat({
        systemPrompt: sysTxt,
        userPrompt: `${audienceHint}\nرسالة المتحدث: ${message}`,
        jsonMode: true,
        timeoutMs: 45000,
        temperature: 0.4,
      });
      let parsed = null;
      try { parsed = JSON.parse(text); } catch (_) {
        const m = text.match(/\{[\s\S]*\}/);
        if (m) try { parsed = JSON.parse(m[0]); } catch (_2) {}
      }
      const reply = sanitizeArabicOutput(String(parsed?.reply || text || "").trim());
      if (!reply) return null;
      return {
        mode: `local-deepseek (${OLLAMA_MODEL})`,
        silent: false,
        unclear: false,
        heard: message,
        reply,
        details: sanitizeArabicOutput(String(parsed?.details || "")),
        action: parsed?.action || { type: "none", target: "" },
        sources: [],
        webSearchQueries: [],
        groundingUsed: false,
      };
    };

    if (aiEngine === "local-deepseek" && !hasAudio && !hasImage) {
      try {
        const localWin = await tryLocalDeepSeekBrain();
        if (localWin) return res.status(200).json({ ok: true, tier: "free-local", ...localWin });
      } catch (e) {
        debugErrors.push(`local-deepseek:${String(e?.message || e).slice(0, 100)}`);
      }
    }

    const r1Timeout = hasAudio ? 12000 : 15000;
    // الجولة 1 (سباق متوازي سريع على 3 موديلات Free Tier): 3.5-flash-lite + 3.1-flash-lite + 3.8-flash
    try {
      const winner = await Promise.any([
        tryOneGeminiModel("gemini-3.5-flash-lite", r1Timeout),
        tryOneGeminiModel("gemini-3.1-flash-lite", r1Timeout),
        tryOneGeminiModel("gemini-3.8-flash", r1Timeout + 500),
      ]);
      return res.status(200).json({ ok: true, tier: "free", ...winner });
    } catch (aggErr) {
      const errs = aggErr?.errors || [aggErr];
      for (const e of errs) {
        if (e?.status && lastStatus === 500) lastStatus = e.status;
        debugErrors.push(String(e?.message || e).slice(0, 120));
      }
    }

    // الجولة 2 (احتياطي متوازي): gemini-3.6-flash + gemini-3.8-flash
    try {
      const winner2 = await Promise.any([
        tryOneGeminiModel("gemini-3.6-flash", 6000),
        tryOneGeminiModel("gemini-3.8-flash", 5500),
      ]);
      return res.status(200).json({ ok: true, tier: "free", ...winner2 });
    } catch (err2) {
      const errs2 = err2?.errors || [err2];
      for (const e of errs2) {
        if (e?.status && lastStatus === 500) lastStatus = e.status;
        debugErrors.push(String(e?.message || e).slice(0, 120));
      }
    }

    // Auto-Fallback تلقائي إلى Groq ثم Local DeepSeek (Ollama) عند فشل Gemini أو 429 Quota
    if (!hasAudio && !hasImage) {
      try {
        const groqFb = await tryGroqFastBrain();
        if (groqFb) return res.status(200).json({ ok: true, tier: "free-groq-fallback", ...groqFb });
      } catch (e) {
        debugErrors.push(`groq-fb:${String(e?.message || e).slice(0, 100)}`);
      }
    }
    if (!hasAudio && !hasImage && aiEngine !== "local-deepseek") {
      try {
        const localFb = await tryLocalDeepSeekBrain();
        if (localFb) return res.status(200).json({ ok: true, tier: "free-local-fallback", ...localFb });
      } catch (e) {
        debugErrors.push(`local-deepseek-fb:${String(e?.message || e).slice(0, 100)}`);
      }
    }

    if (hasAudio && !message) {
      return res.status(200).json({
        ok: true,
        tier: "free",
        mode: "audio_fallback_retry",
        geminiStatus: lastStatus,
        debugErrors: debugErrors.slice(0, 5),
        silent: true,
        heard: "",
        reply: "",
      });
    }
    // ممنوع الكذب أو الردود المحفوظة المكررة للمالك عند فشل المحركات — نرجّع التشخيص الحقيقي بصراحة
    if (isOwnerEngineeringCtx) {
      return res.status(200).json({
        ok: true,
        tier: "free",
        mode: "honest_engine_error",
        geminiStatus: lastStatus,
        debugErrors: debugErrors.slice(0, 5),
        heard: message,
        reply: `يا هندسة، محركات الذكاء الاصطناعي (Gemini و DeepSeek المحلي) ماردّتش دلوقتي، فمش هكتبلك رد محفوظ أو وهمي.`,
        details: `الأخطاء الفعلية:\n${debugErrors.slice(0, 5).join("\n") || "HTTP " + lastStatus}`,
        action: { type: "none", target: "" },
      });
    }
    const fbCtx = screenContext;
    const fb = localSmartFallback(message, fbCtx);
    return res.status(200).json({
      ok: true,
      tier: "free",
      mode: "fallback_after_api_error",
      geminiStatus: lastStatus,
      debugErrors: debugErrors.slice(0, 5),
      heard: message,
      ...fb,
    });
  } catch (err) {
    console.error("Handler error:", err);
    let body = {};
    try {
      body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    } catch (_) {}
    const fb = localSmartFallback(body.message, body.screenContext);
    return res.status(200).json({ ok: true, tier: "free", mode: "fallback_exception", ...fb });
  }
}
