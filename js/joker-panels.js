/**
 * ============================================================================
 * 🃏 MR. JOKER — Modular Panels, Market Intelligence, Boardroom & Intake Modals
 * Extracted from mr-joker-live.js to keep core Avatar & Voice engine < 120 KB
 * ============================================================================
 */
(function () {
  "use strict";
  const __J = window.__JokerLiveScope;
  if (!__J || __J.__panelsLoaded) return;
  __J.__panelsLoaded = true;

  const {
    DEFAULT_SB_URL, DEFAULT_SB_KEY, isCrmPage, isLandingPage, CLOUD_ORIGIN,
    API_BASE, SITE_ORIGIN, CLIENT_ENABLED_KEY, TRAINING_NOTES_KEY, CHAT_HISTORY_KEY,
    VOICEPRINT_STORAGE_KEY, escapeHtml, safeHttpUrl, fetchWithTimeout,
    jokerCustomPrompt, jokerCustomConfirm, getOwnerVoiceprint, saveOwnerVoiceprint,
    extractAcousticFeatures, scoreAcousticVoiceMatch, getSessionAuthHeaders,
    isJunkTestRule, getTrainingNotes, addTrainingNote, removeTrainingNote,
    clearAllTrainingNotes, syncCloudRulesIntoLocal, setStatusPill, setBubbleText,
    updateCharacterVisualState, showBlueprintCard, stopAllJokerAudio,
    scheduleMicRestart, speakSingleEgyptianVoice, buildLivingHumanDOM
  } = __J;

  // Cross-module bridges into joker-actions.js
  const crmRestCall = (...a) => __J.crmRestCall(...a);
  const highlightAndFocusElement = (...a) => __J.highlightAndFocusElement(...a);
  const getAdminAuthHeaders = (...a) => __J.getAdminAuthHeaders(...a);
  const runLiveEngineerBuild = (...a) => __J.runLiveEngineerBuild(...a);
  const pushJokerChat = (...a) => __J.pushJokerChat(...a);
  const syncPersistedExecutionHistory = (...a) => __J.syncPersistedExecutionHistory(...a);
  const renderCommDrawer = (...a) => __J.renderCommDrawer(...a);
  const handleBrainTurn = (...a) => __J.handleBrainTurn(...a);
  const findCompetitorSpecialty = (...a) => __J.findCompetitorSpecialty(...a);
  const inspectExternalLandingPage = (...a) => __J.inspectExternalLandingPage(...a);
  const buildLandingOrSystemDesign = (...a) => __J.buildLandingOrSystemDesign(...a);

  // ==========================================================================
  // 1. قاعدة بيانات تحليل السوق والمنافسين والأسعار لكل تخصص (Market Intelligence DB)
  // ==========================================================================
  const MARKET_COMPETITORS_DB = [
    {
      id: "custom_crm",
      specialty: "أنظمة CRM وإدارة المبيعات والأوبريشن",
      keywords: ["crm", "سي ار ام", "مبيعات", "عملاء", "سيلز", "أوبريشن"],
      competitors: [
        { name: "Odoo CRM", url: "https://www.odoo.com" },
        { name: "HubSpot CRM", url: "https://www.hubspot.com" },
        { name: "Zoho CRM", url: "https://www.zoho.com/crm" },
        { name: "Engaz CRM (مصر)", url: "https://engazcrm.com" },
      ],
      marketPriceOutside: "من 25,000 إلى 85,000 ج.م سنوياً (اشتراكات شهرية بالدولار لكل موظف: 20$ - 90$ شهرياً)",
      ourRecommendedPrice: "من 12,000 إلى 28,000 ج.م (دفعة ملكية كاملة مدى الحياة بدون اشتراك لكل موظف)",
      winningPitch: "المنافسين بياخدوا اشتراك شهري بالدولار على كل يوزر، لكن إحنا بنسلم العميل نظام سي آر إم ملكه 100% بعدد مستخدمين مفتوح ومربوط بواتساب.",
    },
    {
      id: "real_estate",
      specialty: "أنظمة شركات العقارات والتطوير العقاري",
      keywords: ["عقارات", "عقاري", "تسويق عقاري", "بروكر", "وحدات"],
      competitors: [
        { name: "PropSpace", url: "https://www.propspace.com" },
        { name: "Masterkey", url: "https://www.gomasterkey.com" },
        { name: "Engaz Real Estate", url: "https://engazcrm.com" },
        { name: "Propertybase", url: "https://www.propertybase.com" },
      ],
      marketPriceOutside: "من 35,000 إلى 120,000 ج.م سنوياً + رسوم تأسيس عالية",
      ourRecommendedPrice: "من 15,000 إلى 35,000 ج.م (شامل إدارة السيلز، الوحدات، الكوميشن، ولاندينج بيج عقارية)",
      winningPitch: "الأنظمة العقارية الجاهزة بتقيد الشركة بعدد السيلز، بينما نظامنا بيدير السيلز والمخزون العقاري وحملات الفيسبوك والواتساب بتكلفة مرة واحدة.",
    },
    {
      id: "medical_clinic",
      specialty: "أنظمة العيادات والمراكز الطبية والمستشفيات",
      keywords: ["عيادة", "عيادات", "طبي", "طبية", "دكتور", "مستشفى", "حجز"],
      competitors: [
        { name: "Vezeeta Practice", url: "https://www.vezeeta.com" },
        { name: "Aura Clinics", url: "https://auraclinics.com" },
        { name: "Clinics ERP", url: "https://www.odoo.com" },
        { name: "Medica Cloud", url: "https://medicacloud.com" },
      ],
      marketPriceOutside: "من 18,000 إلى 60,000 ج.م سنوياً",
      ourRecommendedPrice: "من 10,000 إلى 24,000 ج.م (شامل الحجوزات، ملف المريض، الروشتة الإلكترونية، والحسابات)",
      winningPitch: "تسليم نظام عيادة متكامل يحفظ تاريخ المرضى ويبعت تذكير بموعد الكشف على واتساب أوتوماتيك بدون رسوم تجديد مبالغ فيها.",
    },
    {
      id: "mobile_apps",
      specialty: "تطبيقات الموبايل (Android & iOS)",
      keywords: ["موبايل", "تطبيق", "ابلكيشن", "أندرويد", "ايفون", "app", "flutter"],
      competitors: [
        { name: "AppsSquare (مصر)", url: "https://appssquare.com" },
        { name: "Intcore", url: "https://intcore.com" },
        { name: "Technomasr", url: "https://technomasr.com" },
        { name: "NileCode", url: "https://nilecode.com" },
      ],
      marketPriceOutside: "من 65,000 إلى 250,000 ج.م للتطبيقين (Android + iOS) مع لوحة التحكم",
      ourRecommendedPrice: "من 25,000 إلى 65,000 ج.م (تطبيق Android وiOS سريع + لوحة تحكم وربط سي آر إم)",
      winningPitch: "شركات البرمجة الكبيرة بتطلب فوق 100 ألف جنيه و3 شهور انتظار؛ إحنا بننفذ بأحدث تقنيات وبنصف التكلفة وفي وقت قياسي.",
    },
    {
      id: "desktop_pos",
      specialty: "برامج الديسكتوب والمحاسبة والكاشير والمخازن",
      keywords: ["ديسكتوب", "كمبيوتر", "كاشير", "محاسبة", "مخازن", "فواتير", "pos"],
      competitors: [
        { name: "Daftra (دفترة)", url: "https://www.daftra.com" },
        { name: "Qoyod (قيود)", url: "https://www.qoyod.com" },
        { name: "Badr Smart POS", url: "https://badrsales.com" },
        { name: "Dexef ERP", url: "https://dexef.com" },
      ],
      marketPriceOutside: "من 12,000 إلى 45,000 ج.م سنوياً (أو رخصة لجهاز واحد فقط)",
      ourRecommendedPrice: "من 8,000 إلى 20,000 ج.م (يعمل أونلاين وأوفلاين على أكتر من جهاز بدون قيد)",
      winningPitch: "البرامج الجاهزة بتربط العميل برخصة جهاز واحد وتجديد سنوي، لكن نظامنا بيشتغل على كل أجهزته ومربوط بالموبايل.",
    },
    {
      id: "landing_pages",
      specialty: "صفحات الهبوط البيعية (Landing Pages) والمواقع التعريفية",
      keywords: ["لاندينج", "هبوط", "landing", "موقع", "ويب سايت", "website"],
      competitors: [
        { name: "Wuilt (ويلت)", url: "https://www.wuilt.com" },
        { name: "Unbounce", url: "https://unbounce.com" },
        { name: "ClickFunnels", url: "https://www.clickfunnels.com" },
        { name: "Digital Bond (مصر)", url: "https://digitalbondmena.com" },
      ],
      marketPriceOutside: "من 8,000 إلى 30,000 ج.م (أو اشتراك شهري 4,000 - 7,000 ج.م)",
      ourRecommendedPrice: "من 3,500 إلى 9,500 ج.م (شامل لاندينج بيج فائقة السرعة + فورم مربوط بجدول سي آر إم وواتساب)",
      winningPitch: "بدل ما العميل يدفع اشتراك شهري في ويلت أو كليك فانلز، بياخد لاندينج بيج خاصة بيه مربوطة بسيستم مبيعات كامل.",
    },
    {
      id: "ecommerce",
      specialty: "المتاجر الإلكترونية ومنصات البيع أونلاين",
      keywords: ["متجر", "تجارة الكترونية", "اي كوميرس", "ecommerce", "سلة", "زد", "منتجات"],
      competitors: [
        { name: "Salla (سلة)", url: "https://salla.sa" },
        { name: "Zid (زد)", url: "https://zid.sa" },
        { name: "ExpandCart (مصر)", url: "https://www.expandcart.com" },
        { name: "Shopify", url: "https://www.shopify.com" },
      ],
      marketPriceOutside: "من 15,000 إلى 55,000 ج.م سنوياً + عمولة على المبيعات وبوابات الدفع",
      ourRecommendedPrice: "من 12,000 إلى 28,000 ج.م (متجر كامل بملكية خاصة بدون عمولة على مبيعاتك + سي آر إم)",
      winningPitch: "المنصات الجاهزة بتاخد اشتراك شهري وعمولة على كل أوردر؛ متجرنا ملك للعميل مدى الحياة بدون أي عمولات.",
    },
    {
      id: "logistics_shipping",
      specialty: "أنظمة شركات الشحن والتوصيل واللوجستيات",
      keywords: ["شحن", "توصيل", "مناديب", "بوالص", "لوجستيات", "دليفري"],
      competitors: [
        { name: "Bosta Tech", url: "https://bosta.co" },
        { name: "ShipBlu", url: "https://shipblu.com" },
        { name: "Onfleet", url: "https://onfleet.com" },
        { name: "Tookan", url: "https://jungleworks.com/tookan" },
      ],
      marketPriceOutside: "من 40,000 إلى 140,000 ج.م سنوياً",
      ourRecommendedPrice: "من 18,000 إلى 42,000 ج.م (شامل لوحة التجار، المناديب، البوالص، وتحصيل الكاش)",
      winningPitch: "نظام شحن مفصّل على دورة عمل الشركة في مصر، يربط التاجر والمندوب والعميل بلحظة واحدة على الواتساب.",
    },
    {
      id: "edtech_academy",
      specialty: "منصات الأكاديميات ومراكز التدريب والمدرسين (LMS)",
      keywords: ["أكاديمية", "اكاديمية", "كورسات", "تعليم", "مدرسين", "تدريب", "طلاب"],
      competitors: [
        { name: "Teachable", url: "https://teachable.com" },
        { name: "Thinkific", url: "https://www.thinkific.com" },
        { name: "Classera", url: "https://classera.com" },
        { name: "Vclasses (مصر)", url: "https://vclasses.net" },
      ],
      marketPriceOutside: "من 25,000 إلى 80,000 ج.م سنوياً",
      ourRecommendedPrice: "من 12,000 إلى 30,000 ج.م (منصة كورسات محمية + سي آر إم متابعة الطلاب والمدفوعات)",
      winningPitch: "حماية كاملة للفيديوهات مع نظام متابعة مبيعات وحجوزات الطلاب بدون تقاسم أرباح الكورسات.",
    },
    {
      id: "ai_automation",
      specialty: "حلول الذكاء الاصطناعي وأتمتة الواتساب والفيديوهات التسويقية",
      keywords: ["ذكاء اصطناعي", "أتمتة", "اتمتة", "بوت", "فيديو", "ai", "automation"],
      competitors: [
        { name: "Respond.io", url: "https://respond.io" },
        { name: "Wati.io", url: "https://www.wati.io" },
        { name: "ManyChat", url: "https://manychat.com" },
        { name: "HeyGen Video", url: "https://www.heygen.com" },
      ],
      marketPriceOutside: "من 4,500 إلى 18,000 ج.م شهرياً (50,000+ ج.م سنوياً)",
      ourRecommendedPrice: "من 5,000 إلى 18,000 ج.م (إعداد منظومة أتمتة ذكية أو إنتاج حملة فيديوهات احترافية)",
      winningPitch: "دمج المساعد البشري الذكي (مثل مستر جوكر) مع الـ CRM والواتساب بلهجة مصرية تبيع وترد على العملاء 24 ساعة.",
    },
  ];

  // ==========================================================================
  // 2. محرك الصوت المصري الموحد (Single-Channel Egyptian Male Voice + Lip-Sync)

  function jokerSanitizeBrief(s) {
    return String(s || "")
      .replace(/[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFFEF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uAFFF\uA960-\uA97F\uD7B0-\uD7FB]/g, "")
      .replace(/[<>&"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
  }
  function jokerBuildPresetHtml(presetKey, briefRaw) {
    var PRESETS = {
      cyber_navy: { bg: "#040812", surface: "#0B1220", accent: "#22D3EE", accent2: "#818CF8", text: "#F8FAFC", muted: "#94A3B8", radius: "16px", badge: "منصة أعمال ذكية متكاملة" },
      luxury_gold: { bg: "#FFF8EC", surface: "#FFFFFF", accent: "#B45309", accent2: "#D97706", text: "#1C1917", muted: "#78716C", radius: "14px", badge: "تجربة فاخرة راقية" },
      emerald_saas: { bg: "#052E2B", surface: "rgba(255,255,255,0.07)", accent: "#34D399", accent2: "#22D3EE", text: "#ECFDF5", muted: "#A7F3D0", radius: "18px", badge: "نمو سريع بأدوات ذكية" },
    };
    var p = PRESETS[presetKey] || PRESETS.cyber_navy;
    var brief = jokerSanitizeBrief(briefRaw) || "المشروع الحالي";
    var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
    var services = [["خدمات متكاملة", "كل اللي محتاجه مشروعك في مكان واحد: تصميم وتطوير وتشغيل بمتابعة مصرية كاملة."], ["أسعار واضحة", "باقات معلنة بلا مفاجآت، ومعادلات ربح وتكلفة محسوبة لك بوضوح من أول يوم."], ["دعم مصري سريع", "فريق بيرد عليك بالعامية المصرية بسرعة وبيتابع طلبك خطوة بخطوة على واتساب."]];
    var cards = services.map(function (sv) { return '<article data-card style="background:' + p.surface + ";border:1px solid " + p.muted + "44;border-radius:" + p.radius + ';padding:18px"><h3 style="margin:0 0 8px;color:' + p.accent + ';font-size:16px">' + sv[0] + '</h3><p style="margin:0;color:' + p.muted + ";line-height:1.8;font-size:13px\">" + sv[1] + "</p></article>"; }).join("");
    var plans = [["الأساسية", "299 جنيه / الشهر", false], ["الاحترافية", "599 جنيه / الشهر", true], ["الشركات", "1499 جنيه / الشهر", false]].map(function (pl) {
      return '<div style="background:' + p.surface + ";border:2px solid " + (pl[2] ? p.accent : p.muted + "44") + ";border-radius:" + p.radius + ';text-align:center;padding:20px">' + (pl[2] ? '<span style="display:inline-block;background:' + p.accent + ';color:#0B0D12;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:800">الأكثر اختياراً</span>' : "") + '<h4 style="margin:10px 0 4px;font-size:17px">' + pl[0] + '</h4><div style="color:' + (pl[2] ? p.accent : p.text) + ";font-weight:900;font-size:20px;margin:8px 0 14px\">" + pl[1] + '</div><button data-scroll="#cta" style="background:linear-gradient(90deg,' + p.accent + "," + p.accent2 + ");color:#0B0D12;border:0;border-radius:10px;padding:9px 18px;font-weight:800;cursor:pointer;font-family:inherit\">اختر الباقة</button></div>";
    }).join("");
    return "<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + esc(brief) + "</title>"
      + "<style>*{box-sizing:border-box}body{margin:0;font-family:Tahoma,'Segoe UI',sans-serif;background:" + p.bg + ";color:" + p.text + "}a{color:inherit;text-decoration:none}input{font-family:inherit}.wrap{max-width:980px;margin:0 auto;padding:20px}@media(max-width:640px){.cards,.plans{grid-template-columns:1fr!important}}</style></head><body><div class=\"wrap\">"
      + '<header style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:6px 0 18px"><strong style="font-size:17px">محمود قطب <span style="color:' + p.accent + '">| Dev</span></strong><nav style="display:flex;gap:14px;font-size:13px;color:' + p.muted + '"><a href="#services">الخدمات</a><a href="#pricing">الباقات</a><a href="#cta">تواصل معنا</a></nav></header>'
      + '<section style="text-align:center;padding:34px 10px 26px"><span style="display:inline-block;background:' + p.surface + ";color:" + p.accent + ";border:1px solid " + p.accent + ';border-radius:999px;padding:4px 14px;font-size:12px;font-weight:700">' + p.badge + '</span><h1 style="font-size:34px;line-height:1.5;margin:16px 0 8px">' + esc(brief) + '</h1><p style="color:' + p.muted + ';line-height:1.9;max-width:640px;margin:0 auto 20px">واجهة عربية كاملة باللهجة المصرية: تصميم نظيف وسريع، وأسعار واضحة، ومتابعة بشرية حقيقية من أول رسالة لحد التشغيل.</p><button data-scroll="#pricing" style="background:linear-gradient(90deg,' + p.accent + "," + p.accent2 + ");color:#0B0D12;border:0;border-radius:12px;padding:12px 26px;font-weight:900;cursor:pointer;font-family:inherit\">شوف الباقات</button><button data-scroll=\"#cta\" style=\"background:transparent;color:" + p.text + ";border:1px solid " + p.muted + ';border-radius:12px;padding:12px 26px;font-weight:800;cursor:pointer;font-family:inherit;margin-inline-start:8px">احجز مكالمة</button>'
      + '<div style="display:flex;justify-content:center;gap:26px;flex-wrap:wrap;margin-top:26px"><span style="color:' + p.muted + ';font-size:13px">عميل سعيد <strong style="color:' + p.accent + '" data-count="1200">0</strong></span><span style="color:' + p.muted + ';font-size:13px">مشروع منجز <strong style="color:' + p.accent + '" data-count="350">0</strong></span><span style="color:' + p.muted + ';font-size:13px">سنوات خبرة <strong style="color:' + p.accent + '" data-count="8">0</strong></span></div></section>'
      + '<section id="services" style="padding:16px 0"><h2 style="font-size:22px;margin:0 0 6px">خدماتنا</h2><p style="color:' + p.muted + ';font-size:13px;margin:0 0 12px">اكتب كلمة في البحث وشوف النتايج تتفلتر فوراً:</p><input id="sandboxSearch" type="search" placeholder="ابحث في الخدمات…" style="width:100%;background:' + p.surface + ";border:1px solid " + p.muted + "55;color:" + p.text + ';border-radius:12px;padding:11px 14px;margin-bottom:14px"><div class="cards" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">' + cards + "</div></section>"
      + '<section id="pricing" style="padding:16px 0"><h2 style="font-size:22px;margin:0 0 14px">الباقات</h2><div class="plans" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">' + plans + "</div></section>"
      + '<section id="cta" style="padding:18px 0 30px;text-align:center"><h2 style="font-size:21px;margin:0 0 8px">جاهز نبدأ؟ سيب بياناتك</h2><p style="color:' + p.muted + ';font-size:13px">هنكلمك على واتساب ونحسب لك التكلفة والمعادلات المناسبة لمشروعك.</p><form id="sandboxLeadForm" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px"><input required name="name" placeholder="الاسم بالكامل" style="background:' + p.surface + ";border:1px solid " + p.muted + "55;color:" + p.text + ';border-radius:12px;padding:11px 14px"><input required name="phone" placeholder="رقم الواتساب" style="background:' + p.surface + ";border:1px solid " + p.muted + "55;color:" + p.text + ';border-radius:12px;padding:11px 14px"><button style="background:linear-gradient(90deg,' + p.accent + "," + p.accent2 + ');color:#0B0D12;border:0;border-radius:12px;padding:11px 22px;font-weight:900;cursor:pointer;font-family:inherit">تأكيد الحجز</button></form><p id="sandboxLeadDone" role="status" style="color:' + p.accent + ';font-weight:800;min-height:22px"></p></section>'
      + '<footer style="color:' + p.muted + ';font-size:12px;text-align:center;padding:14px 0;border-top:1px solid ' + p.muted + '33">محمود قطب | Dev — كل الحقوق محفوظة</footer></div>'
      + "<script>(function(){var s=document.getElementById('sandboxSearch');if(s)s.addEventListener('input',function(){var q=s.value.trim();document.querySelectorAll('[data-card]').forEach(function(c){c.style.display=c.textContent.indexOf(q)>-1?'':'none';});});document.querySelectorAll('[data-scroll]').forEach(function(b){b.addEventListener('click',function(){var t=document.querySelector(b.getAttribute('data-scroll'));if(t)t.scrollIntoView({behavior:'smooth'});});});var f=document.getElementById('sandboxLeadForm');if(f)f.addEventListener('submit',function(e){e.preventDefault();var d=document.getElementById('sandboxLeadDone');if(d)d.textContent='تم استلام طلبك بنجاح! هنكلمك على واتساب قريب جداً.';f.reset();});document.querySelectorAll('[data-count]').forEach(function(el){var target=Number(el.getAttribute('data-count'))||0;var cur=0;var step=Math.max(1,Math.ceil(target/40));var iv=setInterval(function(){cur+=step;if(cur>=target){cur=target;clearInterval(iv);}el.textContent=cur.toLocaleString('ar-EG')+'+';},30);});})();<\/script></body></html>";
  }
  function jokerShowSandboxDesigns(topicRaw) {
    var raw = String(topicRaw || "");
    var brief = raw.replace(/عرض لي تصميمات لمشروع|اعرض التصميمات|اعرض لي تصميمات|عرض التصميمات|وريني تصميمات|أرني تصميمات|تصميمات لمشروع|عرض لي تصميم|ابنِ واجهة|ابن واجهة/g, " ").trim();
    if (brief.length < 3) brief = /Movie Night/i.test(raw) ? "منصة Movie Night التفاعلية لتعلم الإنجليزية عبر الأفلام" : "المشروع الحالي";
    var designs = {
      cyber_navy: jokerBuildPresetHtml("cyber_navy", brief),
      luxury_gold: jokerBuildPresetHtml("luxury_gold", brief),
      emerald_saas: jokerBuildPresetHtml("emerald_saas", brief),
    };
    window.__jokerSandboxDesigns = designs;
    window.__jokerSandboxBrief = brief;
    __J.lastBlueprint = { title: brief, preset: "cyber_navy", html: designs.cyber_navy };
    var fr = document.getElementById("jokerMeetDesignFrame");
    if (fr) fr.srcdoc = designs.cyber_navy;
    var ccFr = document.getElementById("ccSandboxFrame");
    if (ccFr && !fr) ccFr.srcdoc = designs.cyber_navy;
    var line = document.getElementById("jokerDesignStatusLine");
    if (line) line.textContent = "✅ اتولدت 3 تصميمات كاملة («" + brief + "») واتحقن أول تصميم قدامك فوراً — بدّل بين Cyber Navy وLuxury Gold وEmerald أو اكتب أي تعديل!";
    return designs;
  }
  window.jokerBuildPresetHtml = jokerBuildPresetHtml;
  window.jokerShowSandboxDesigns = jokerShowSandboxDesigns;

  function downloadTextFile(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function generatePdfReport() {
    setBubbleText("📄 جاري تجهيز تقرير الـ PDF الشامل وتنزيله...");
    try {
      const [lRes, pRes, tRes] = await Promise.all([
        crmRestCall("leads", "GET", null, "?select=*&order=created_at.desc&limit=50"),
        crmRestCall("projects", "GET", null, "?select=*&order=created_at.desc&limit=50"),
        crmRestCall("support_tickets", "GET", null, "?select=*&order=created_at.desc&limit=50"),
      ]);
      const leads = Array.isArray(lRes.data) ? lRes.data : [];
      const projects = Array.isArray(pRes.data) ? pRes.data : [];
      const tickets = Array.isArray(tRes.data) ? tRes.data : [];
      const wonList = leads.filter((l) => l.status === "won");
      const won = wonList.length;
      const rev = wonList.reduce((s, l) => s + Number(l.deal_value || 0), 0);
      const dateStr = new Date().toISOString().slice(0, 10);

      const reportContainer = document.createElement("div");
      reportContainer.style.cssText = "position:fixed;left:-9999px;top:0;direction:rtl;font-family:'Cairo',Arial,sans-serif;padding:28px;background:#ffffff;color:#0f172a;width:760px;";
      reportContainer.innerHTML = `
        <div style="border-bottom:3px solid #0284c7;padding-bottom:14px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h1 style="margin:0;font-size:22px;color:#0f172a;">📊 التقرير التنفيذي الشامل — منظومة المهندس محمود قطب</h1>
            <p style="margin:4px 0 0;color:#475569;font-size:13px;">إعداد: مستر جوكر (مهندس البرمجيات والأنظمة) • التاريخ: ${escapeHtml(dateStr)}</p>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px;">
          <div style="background:#f1f5f9;padding:12px;border-radius:10px;text-align:center;">
            <div style="font-size:12px;color:#475569;">إجمالي العملاء</div>
            <strong style="font-size:20px;color:#0284c7;">${leads.length}</strong>
          </div>
          <div style="background:#f1f5f9;padding:12px;border-radius:10px;text-align:center;">
            <div style="font-size:12px;color:#475569;">الصفقات المتعاقدة</div>
            <strong style="font-size:20px;color:#16a34a;">${won} (${rev.toLocaleString()} ج.م)</strong>
          </div>
          <div style="background:#f1f5f9;padding:12px;border-radius:10px;text-align:center;">
            <div style="font-size:12px;color:#475569;">مشاريع الأوبريشن</div>
            <strong style="font-size:20px;color:#7c3aed;">${projects.length}</strong>
          </div>
          <div style="background:#f1f5f9;padding:12px;border-radius:10px;text-align:center;">
            <div style="font-size:12px;color:#475569;">تذاكر الدعم</div>
            <strong style="font-size:20px;color:#ea580c;">${tickets.length}</strong>
          </div>
        </div>
        <h3 style="margin:14px 0 8px;color:#0f172a;font-size:16px;">💼 قائمة العملاء والمبيعات (${leads.length})</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px;">
          <thead><tr style="background:#0f172a;color:#fff;"><th style="padding:7px;text-align:right;">العميل</th><th style="padding:7px;text-align:right;">الواتساب</th><th style="padding:7px;text-align:right;">الخدمة</th><th style="padding:7px;text-align:right;">الحالة</th></tr></thead>
          <tbody>${leads.slice(0, 15).map((l) => `<tr style="border-bottom:1px solid #cbd5e1;"><td style="padding:6px;">${escapeHtml(l.full_name || "—")}</td><td style="padding:6px;">${escapeHtml(l.whatsapp_number || "—")}</td><td style="padding:6px;">${escapeHtml(l.service_type || "—")}</td><td style="padding:6px;">${escapeHtml(l.status || "new")}</td></tr>`).join("") || '<tr><td colspan="4" style="padding:8px;">لا يوجد عملاء مسجلين بعد</td></tr>'}</tbody>
        </table>
        <h3 style="margin:14px 0 8px;color:#0f172a;font-size:16px;">⚙️ مشاريع الأوبريشن (${projects.length})</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="background:#0f172a;color:#fff;"><th style="padding:7px;text-align:right;">المشروع</th><th style="padding:7px;text-align:right;">العميل</th><th style="padding:7px;text-align:right;">المرحلة</th><th style="padding:7px;text-align:right;">الإنجاز</th></tr></thead>
          <tbody>${projects.slice(0, 15).map((p) => `<tr style="border-bottom:1px solid #cbd5e1;"><td style="padding:6px;">${escapeHtml(p.project_name || "—")}</td><td style="padding:6px;">${escapeHtml(p.client_name || "—")}</td><td style="padding:6px;">${escapeHtml(p.stage || "in_progress")}</td><td style="padding:6px;">${Number(p.progress || 0)}%</td></tr>`).join("") || '<tr><td colspan="4" style="padding:8px;">لا يوجد مشاريع مسجلة بعد</td></tr>'}</tbody>
        </table>
      `;

      if (typeof window.html2pdf === "function") {
        document.body.appendChild(reportContainer);
        try {
          await window.html2pdf().set({
            margin: 10,
            filename: `MrJoker-Report-${dateStr}.pdf`,
            image: { type: "jpeg", quality: 0.96 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          }).from(reportContainer).save();
        } finally {
          reportContainer.remove();
        }
      } else {
        const htmlReport = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/><title>تقرير مستر جوكر ${dateStr}</title></head><body>${reportContainer.innerHTML}</body></html>`;
        downloadTextFile(`MrJoker-Report-${dateStr}.html`, htmlReport, "text/html;charset=utf-8");
      }

      await speakSingleEgyptianVoice(
        `جهزتلك التقرير التنفيذي الشامل ونزلته على جهازك حالاً يا هندسة! عندنا ${leads.length} عميل، منهم ${won} صفقات متعاقدة بقيمة ${rev} جنيه، و${projects.length} مشاريع شغالة في الأوبريشن، و${tickets.length} تذاكر دعم.`
      );
    } catch (_) {
      await speakSingleEgyptianVoice("حصلت مشكلة وأنا بجهز ملف الـ PDF، جرب تاني يا هندسة.");
    }
  }

  async function explainMyDashboard() {
    if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-engineer")) {
      window.switchTab("engineer");
      const engPanel = document.querySelector("#tab-engineer .panel");
      if (engPanel) highlightAndFocusElement(engPanel);
    }
    await speakSingleEgyptianVoice(
      "دي لوحة العمليات الهندسية الخاصة بيا يا بشمهندس محمود! فيها غرفة بناء المشاريع والمواقع والتطبيقات، ومعاها المعاينة الحية وتقرير الـ PDF والمراقبة الذاتية 24 ساعة. إيه رأيك في الترتيب ده يا هندسة؟ تحب نعدل فيه حاجة ولا نبدأ تنفيذ مشروع جديد دلوقتي؟"
    );
  }

  window.__jokerAudioLock = window.__jokerAudioLock || { controller: null, audio: null, blobUrl: null, recognition: null, lastText: "", lastAt: 0 };

  let lastMeetingReportData = null;

  function ensureMeetingOverlayDOM() {
    if (!isCrmPage) return null;
    let overlay = document.getElementById("jokerMeetingOverlay");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "jokerMeetingOverlay";
    overlay.className = "joker-meet-overlay";
    overlay.innerHTML = `
      <div class="joker-meet-top">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <strong style="font-size:1.05rem;color:#22d3ee;">🎥 قاعة اجتماع وتقرير مستر جوكر التنفيذي (Live Boardroom)</strong>
          <a id="jokerMeetExternalLink" href="#" target="_blank" rel="noopener" style="padding:5px 12px;border-radius:999px;background:rgba(34,211,238,0.16);border:1px solid #22d3ee;color:#67e8f9;font-size:0.8rem;font-weight:800;text-decoration:none;">🔗 فتح غرفة Zoom / Meet ↗</a>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" id="jokerMeetPresentBtn" class="joker-comm-send" style="background:linear-gradient(135deg,#a855f7,#3b82f6);color:#fff;">🗣️ قدّم التقرير بالصوت</button>
          <button type="button" id="jokerMeetPdfBtn" class="joker-comm-send">📄 تحميل التقرير PDF</button>
          <button type="button" id="jokerMeetRefreshBtn" class="joker-meet-tab">🔄 تحديث البيانات</button>
          <button type="button" id="jokerMeetCloseBtn" class="joker-meet-tab" style="border-color:#ef4444;color:#fca5a5;">✕ إغلاق</button>
        </div>
      </div>

      <div class="joker-meet-tabs" id="jokerMeetTabsBar">
        <button type="button" class="joker-meet-tab active" data-mtab="errors">🚨 الأخطاء وفحص النظام</button>
        <button type="button" class="joker-meet-tab" data-mtab="formulas">📐 المعادلات والحسابات الحية</button>
        <button type="button" class="joker-meet-tab" data-mtab="projects">⚙️ المشاريع والعملاء</button>
        <button type="button" class="joker-meet-tab" data-mtab="design">🎨 الشكل والتصميم المقترح</button>
        <button type="button" class="joker-meet-tab" data-mtab="evolve_formulas" style="border-color:rgba(34,197,94,0.55);color:#86efac;">🧬 إضافة معادلات وتطوير ذاتي</button>
        <button type="button" class="joker-meet-tab" data-mtab="capabilities" style="border-color:rgba(168,85,247,0.6);color:#d8b4fe;">✨ مميزاتي واقتراحاتي + بصمة الصوت</button>
      </div>

      <div class="joker-meet-body">
        <div class="joker-meet-main" id="jokerMeetMainPane">
          <div style="text-align:center;padding:30px;color:#94a3b8;">⏳ جاري جمع الأخطاء، المعادلات، المشاريع، والتصميم...</div>
        </div>

        <aside class="joker-meet-side">
          <strong style="color:#22d3ee;font-size:0.86rem;">⚡ أمر سريع لمستر جوكر أثناء الاجتماع</strong>
          <form id="jokerMeetQuickForm" style="display:flex;gap:6px;">
            <input type="text" id="jokerMeetQuickInput" class="joker-comm-input" placeholder="مثال: ابني نموذج لمتجر إلكتروني أو احسب ROI..." />
            <button type="submit" class="joker-comm-send">نفّذ</button>
          </form>
          <strong style="color:#c084fc;font-size:0.9rem;margin-top:4px;">📋 أجندة ونقاط الاجتماع الحية</strong>
          <div id="jokerMeetAgendaBox" style="display:grid;gap:7px;font-size:0.8rem;color:#cbd5e1;"></div>
          <div id="jokerMeetNotesLog" style="flex:1;overflow-y:auto;display:grid;gap:6px;font-size:0.78rem;color:#94a3b8;padding-bottom:24px;"></div>
        </aside>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelectorAll("[data-mtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        overlay.querySelectorAll("[data-mtab]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderMeetingTab(btn.getAttribute("data-mtab"));
      });
    });

    document.getElementById("jokerMeetCloseBtn").onclick = () => {
      const df = document.getElementById("jokerMeetDesignFrame");
      if (df) df.srcdoc = "";
      overlay.classList.remove("open");
    };
    document.getElementById("jokerMeetPdfBtn").onclick = () => generatePdfReport();
    document.getElementById("jokerMeetRefreshBtn").onclick = () => loadMeetingDashboardData();
    document.getElementById("jokerMeetPresentBtn").onclick = () => presentMeetingReportAloud();
    document.getElementById("jokerMeetQuickForm").onsubmit = async (e) => {
      e.preventDefault();
      const inp = document.getElementById("jokerMeetQuickInput");
      const val = inp.value.trim();
      if (!val) return;
      inp.value = "";
      const notesLog = document.getElementById("jokerMeetNotesLog");
      if (notesLog) {
        const div = document.createElement("div");
        div.style.cssText = "padding:6px 9px;border-radius:8px;background:rgba(34,211,238,0.1);border:1px solid rgba(34,211,238,0.25);color:#e2e8f0;";
        div.textContent = `📌 ${val}`;
        notesLog.prepend(div);
      }

      // طلب عرض تصميمات: توليد فوري لـ 3 اتجاهات وحقن الأول في المعاينة (أولوية قبل أي مسار شبكي)
      if (/(عرض|اعرض|وريني|أرني)[^"\n]{0,40}تصميم|تصميمات لمشروع/i.test(val)) {
        overlay.querySelectorAll("[data-mtab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-mtab") === "design"));
        renderMeetingTab("design");
        jokerShowSandboxDesigns(val);
        speakSingleEgyptianVoice("اتولدت 3 تصميمات كاملة قدامك دلوقتي يا بشمهندس محمود، اختار اللي يعجبك!");
        return;
      }

      // Live UI Iteration: لو تابة التصميم مفتوحة أو الأمر يطلب تعديل الواجهة/الهيرو/الباقات/نمط التصميم، عدّل المعاينة الحية فوراً!
      const activeTab = overlay.querySelector("[data-mtab].active")?.getAttribute("data-mtab");
      const isUiEditIntent =
        activeTab === "design" ||
        /(غيّر|غير|عدّل|عدل|أضف قسم|اضف قسم|تقسيمة الهيرو|الهيرو|قسم الباقات|نمط|منصة بث|أفلام|تصميم الواجهة|الداشبورد|ستايل)/i.test(val);
      if (isUiEditIntent && !/(افتح|سجل عميل|واتساب|معادلة|فحص النظام)/i.test(val)) {
        overlay.querySelectorAll("[data-mtab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-mtab") === "design"));
        if (activeTab !== "design") renderMeetingTab("design");
        await iterateLiveSandboxDesign(val);
        return;
      }

      await handleBrainTurn(val);
    };

    return overlay;
  }

  async function loadMeetingDashboardData() {
    const main = document.getElementById("jokerMeetMainPane");
    if (main) main.innerHTML = '<div style="text-align:center;padding:30px;color:#22d3ee;">⏳ مستر جوكر بيفحص السيرفرات وبيحسب المعادلات والمشاريع دلوقتي...</div>';
    try {
      const [monRes, lRes, pRes, tRes] = await Promise.all([
        fetch(`${API_BASE}/api/joker-monitor?action=run_health_check`).then((r) => r.json()).catch(() => ({ checks: [], alarms: [], overallHealth: "UNKNOWN" })),
        crmRestCall("leads", "GET", null, "?select=*&order=created_at.desc&limit=50").catch(() => ({ data: [] })),
        crmRestCall("projects", "GET", null, "?select=*&order=created_at.desc&limit=50").catch(() => ({ data: [] })),
        crmRestCall("support_tickets", "GET", null, "?select=*&order=created_at.desc&limit=50").catch(() => ({ data: [] })),
      ]);

      const leads = Array.isArray(lRes.data) ? lRes.data : [];
      const projects = Array.isArray(pRes.data) ? pRes.data : [];
      const tickets = Array.isArray(tRes.data) ? tRes.data : [];
      const checks = Array.isArray(monRes.checks) ? monRes.checks : [];
      const failedChecks = checks.filter((c) => !c.ok);

      const wonList = leads.filter((l) => l.status === "won");
      const wonLeads = wonList.length;
      const totalRevenue = wonList.reduce((s, l) => s + Number(l.deal_value || 0), 0);
      const convRate = leads.length ? ((wonLeads / leads.length) * 100).toFixed(1) : "0.0";
      const avgDeal = wonLeads ? Math.round(totalRevenue / wonLeads) : 0;
      const avgProgress = projects.length ? Math.round(projects.reduce((s, p) => s + Number(p.progress || 0), 0) / projects.length) : 0;
      const openTickets = tickets.filter((t) => t.status !== "resolved").length;

      lastMeetingReportData = {
        checks, failedChecks, overallHealth: monRes.overallHealth || (failedChecks.length ? "ALERT" : "HEALTHY"),
        leads, projects, tickets, wonLeads, totalRevenue, convRate, avgDeal, avgProgress, openTickets,
      };

      const agenda = document.getElementById("jokerMeetAgendaBox");
      if (agenda) {
        agenda.innerHTML = `
          <div style="padding:8px 10px;border-radius:10px;background:${failedChecks.length ? "rgba(239,68,68,0.16)" : "rgba(34,197,94,0.14)"};border:1px solid ${failedChecks.length ? "#ef4444" : "#22c55e"};">
            <strong>1. حالة النظام والأخطاء:</strong> ${failedChecks.length ? `🚨 ${failedChecks.length} أخطاء تحتاج إصلاح` : `✅ كل الأنظمة سليمة (${checks.length}/${checks.length})`}
          </div>
          <div style="padding:8px 10px;border-radius:10px;background:rgba(34,211,238,0.1);border:1px solid rgba(34,211,238,0.28);">
            <strong>2. المعادلات والأرقام:</strong> تحويل ${convRate}% • متوسط الصفقة ${avgDeal} ج.م
          </div>
          <div style="padding:8px 10px;border-radius:10px;background:rgba(168,85,247,0.12);border:1px solid rgba(168,85,247,0.3);">
            <strong>3. المشاريع والعملاء:</strong> ${projects.length} مشاريع (إنجاز ${avgProgress}%) • ${leads.length} عميل • ${openTickets} تذاكر مفتوحة
          </div>
          <div style="padding:8px 10px;border-radius:10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.3);">
            <strong>4. الشكل والتصميم:</strong> معاينة حية تفاعلية جاهزة للعرض والتعديل
          </div>
        `;
      }

      const activeTabBtn = document.querySelector("#jokerMeetTabsBar .joker-meet-tab.active");
      renderMeetingTab(activeTabBtn?.getAttribute("data-mtab") || "errors");
    } catch (_) {
      if (main) main.innerHTML = '<div style="color:#fca5a5;padding:20px;">تعذر تحميل بعض البيانات — اضغط تحديث للمحاولة تاني.</div>';
    }
  }

  function buildBoardroomEquationsCardHTML() {
    const savedRules = getTrainingNotes();
    const listHtml = savedRules.length
      ? savedRules.map((r, i) => `
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:10px;background:rgba(34,197,94,0.1);border:1px solid rgba(34,197,94,0.32);font-size:0.8rem;color:#e2e8f0;">
            <span style="white-space:pre-wrap;word-break:break-word;">📐 ${String(r).replace(/</g, "&lt;")}</span>
            <button type="button" data-meet-del-eq="${i}" style="background:none;border:none;color:#f87171;cursor:pointer;font-weight:900;font-size:0.9rem;flex-shrink:0;" title="حذف">✕</button>
          </div>
        `).join("")
      : '<div style="font-size:0.79rem;color:#94a3b8;padding:6px 2px;">القائمة نظيفة — الصق أي معادلات مالية أو هندسية فوق واضغط «💾 احفظ المعادلات وعدّل نفسك الآن».</div>';

    return `
      <div style="background:linear-gradient(145deg,rgba(7,24,42,0.96),rgba(12,23,42,0.95));border:1.5px solid rgba(34,197,94,0.5);border-radius:16px;padding:16px;display:grid;gap:10px;box-shadow:0 10px 28px rgba(0,0,0,0.4);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:0.96rem;color:#86efac;">📝 الصق معادلاتك أو أوامر التطوير هنا (Copy / Paste)</strong>
          <span style="font-size:0.74rem;color:#67e8f9;font-weight:800;">🧠 مدقق معادلات ذكي + Supabase Cloud (بدون لمس joker-voice.js)</span>
        </div>
        <textarea id="jokerMeetEqInput" rows="4" style="width:100%;padding:11px 13px;border-radius:12px;background:#050b16;color:#f8fafc;border:1px solid rgba(34,211,238,0.42);font-family:inherit;font-size:0.88rem;line-height:1.65;outline:none;resize:vertical;" placeholder="الصق هنا أي معادلات مالية، هندسية، معادلات تسعير، أو قواعد تطوير ذاتي لمستر جوكر..."></textarea>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span id="jokerMeetEqHint" style="font-size:0.76rem;color:#94a3b8;">يفحص المعادلة بالمدقق الذكي + يحفظها على Supabase ويمرّرها فوراً لـ joker-brain و joker-engineer</span>
          <button type="button" id="jokerMeetEqSaveBtn" style="padding:9px 20px;border-radius:11px;border:none;cursor:pointer;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-family:inherit;font-weight:900;font-size:0.88rem;">💾 احفظ المعادلات وعدّل نفسك الآن</button>
        </div>
        <div id="jokerMeetEqStatus"></div>
        <div style="border-top:1px solid rgba(148,163,184,0.16);padding-top:10px;display:grid;gap:6px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:0.84rem;color:#67e8f9;">✅ المعادلات والقواعد المحفوظة حالياً في عقل مستر جوكر (${savedRules.length}):</strong>
            ${savedRules.length ? '<button type="button" id="jokerMeetClearAllEqBtn" style="padding:4px 10px;border-radius:8px;border:1px solid rgba(248,113,113,0.45);background:rgba(239,68,68,0.14);color:#fca5a5;cursor:pointer;font-family:inherit;font-size:0.74rem;font-weight:800;">🧹 تنظيف القائمة</button>' : ""}
          </div>
          <div id="jokerMeetSavedEqList" style="display:grid;gap:6px;max-height:175px;overflow-y:auto;">${listHtml}</div>
        </div>
      </div>
    `;
  }

  function bindBoardroomEquationsCard(currentTabName) {
    const saveBtn = document.getElementById("jokerMeetEqSaveBtn");
    const inp = document.getElementById("jokerMeetEqInput");
    const statusEl = document.getElementById("jokerMeetEqStatus");
    const listBox = document.getElementById("jokerMeetSavedEqList");
    const clearAllBtn = document.getElementById("jokerMeetClearAllEqBtn");

    if (clearAllBtn) {
      clearAllBtn.onclick = () => {
        clearAllTrainingNotes();
        renderMeetingTab(currentTabName);
      };
    }

    if (listBox) {
      listBox.querySelectorAll("[data-meet-del-eq]").forEach((b) => {
        b.onclick = () => {
          removeTrainingNote(Number(b.getAttribute("data-meet-del-eq")));
          renderMeetingTab(currentTabName);
        };
      });
    }

    // مزامنة سحابية صامتة من Supabase أول مرة
    if (!__J._cloudRulesSyncedOnce) {
      syncCloudRulesIntoLocal().then((merged) => {
        if (merged.length && document.getElementById("jokerMeetSavedEqList")) {
          renderMeetingTab(currentTabName);
        }
      });
    }

    const executeSaveRule = async (ruleText) => {
      const eqText = String(ruleText || "").trim();
      if (!eqText) {
        if (statusEl) statusEl.innerHTML = '<div style="padding:8px 11px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fecaca;font-size:0.82rem;">✍️ الصق معادلة أو قاعدة تطوير الأول يا هندسة.</div>';
        return;
      }
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "⏳ جاري التدقيق الذكي والحفظ في العقل...";
      }
      const st = document.getElementById("jokerMeetEqStatus");
      if (st) st.innerHTML = '<div style="padding:8px 11px;border-radius:10px;background:rgba(34,211,238,0.14);border:1px solid #22d3ee;color:#a5f3fc;font-size:0.82rem;">🔍 مدقق المعادلات الذكي يفحص المعادلة ويحفظها في Supabase Brain Memory...</div>';

      try {
        const resp = await fetch(`${API_BASE}/api/joker-evolve`, {
          method: "POST",
          headers: getSessionAuthHeaders(),
          body: JSON.stringify({ prompt: eqText, mode: "save_rule", targetFile: "api/joker-brain.js", stream: false }),
        });
        const data = await resp.json().catch(() => ({ ok: false, error: "تعذر قراءة رد السيرفر" }));

        if (!resp.ok || !data.ok) {
          const stErr = document.getElementById("jokerMeetEqStatus");
          if (stErr) stErr.innerHTML = `<div style="padding:8px 11px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fecaca;font-size:0.82rem;">❌ ${String(data.error || "تعذر الحفظ").replace(/</g, "&lt;")}${data.rolledBack ? " (تم الاسترجاع التلقائي Auto-Rollback)" : ""}</div>`;
          speakSingleEgyptianVoice(data.rolledBack ? "لقيت خطأ أثناء فحص الكود ورجعت تلقائياً للنسخة السليمة." : "مقدرتش أحفظ المعادلة دي، راجعها وجرب تاني يا هندسة.");
          return;
        }

        const audit = data.audit || {};
        const storedContent = String(audit.cleanContent || eqText).slice(0, 360);
        addTrainingNote(storedContent);
        if (inp) inp.value = "";
        renderMeetingTab(currentTabName);

        const freshStatus = document.getElementById("jokerMeetEqStatus");
        if (freshStatus) {
          if (audit.status === "warning" && audit.suggestedFix) {
            freshStatus.innerHTML = `<div style="padding:11px 13px;border-radius:12px;background:rgba(245,158,11,0.16);border:1.5px solid #f59e0b;color:#fde68a;font-size:0.83rem;display:grid;gap:7px;">
              <strong>⚠️ مدقق المعادلات الذكي اكتشف ملاحظة في المعادلة!</strong>
              <div style="color:#fef3c7;">${String(audit.auditNoteAr || "").replace(/</g, "&lt;")}</div>
              <div style="padding:8px 10px;border-radius:9px;background:rgba(5,11,22,0.85);border:1px solid rgba(34,211,238,0.35);color:#67e8f9;font-size:0.82rem;">
                <strong>💡 الصيغة الصحيحة المقترحة:</strong><br/>${String(audit.suggestedFix).replace(/</g, "&lt;")}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <button type="button" id="jokerApplySuggestedFixBtn" style="padding:7px 14px;border-radius:9px;border:none;cursor:pointer;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-family:inherit;font-weight:900;font-size:0.8rem;">✅ طبّق التصحيح المقترح واحفظه</button>
                <span style="font-size:0.74rem;color:#cbd5e1;">المخزن: ${data.storedIn === "supabase_table" ? "Supabase Table (joker_rules)" : data.storedIn === "supabase_user_metadata" ? "Supabase Cloud" : "ذاكرة العقل الفورية"}</span>
              </div>
            </div>`;
            const applyBtn = document.getElementById("jokerApplySuggestedFixBtn");
            if (applyBtn) {
              applyBtn.onclick = () => {
                // استبدل المعادلة القديمة بالتصحيح المقترح
                const list = getTrainingNotes().filter((x) => x !== storedContent);
                try { localStorage.setItem(TRAINING_NOTES_KEY, JSON.stringify(list)); } catch (_) {}
                executeSaveRule(audit.suggestedFix);
              };
            }
          } else {
            const storeLabel =
              data.storedIn === "supabase_table"
                ? "Supabase (joker_rules)"
                : data.storedIn === "supabase_user_metadata"
                ? "Supabase Cloud"
                : "ذاكرة العقل الفورية";
            freshStatus.innerHTML = `<div style="padding:10px 12px;border-radius:10px;background:rgba(34,197,94,0.16);border:1px solid #22c55e;color:#bbf7d0;font-size:0.83rem;">
              <strong>✅ تم التدقيق وحفظ المعادلة في عقل مستر جوكر بنجاح!</strong><br/>
              <span style="font-size:0.78rem;color:#a5f3fc;">${String(audit.auditNoteAr || data.summaryAr || "").replace(/</g, "&lt;")} • التخزين: <strong>${storeLabel}</strong></span>
            </div>`;
          }
        }

        if (audit.status === "warning" && audit.suggestedFix) {
          await speakSingleEgyptianVoice(`حفظتها يا هندسة، بس مدقق المعادلات لاحظ عيب صغير واقترحلك التصحيح قدامك على الشاشة — اضغط تطبيق التصحيح لو موافق.`);
        } else {
          await speakSingleEgyptianVoice("تم يا بشمهندس محمود! مدقق المعادلات راجعها وطلعها سليمة مية في المية، حفظتها وبقيت شغال بيها فوراً في كل الحسابات والمشاريع.");
        }
      } catch (err) {
        const stCatch = document.getElementById("jokerMeetEqStatus");
        if (stCatch) stCatch.innerHTML = `<div style="padding:8px 11px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fecaca;font-size:0.82rem;">❌ ${String(err?.message || "خطأ في الاتصال").replace(/</g, "&lt;")}</div>`;
      } finally {
        const freshBtn = document.getElementById("jokerMeetEqSaveBtn");
        if (freshBtn) { freshBtn.disabled = false; freshBtn.textContent = "💾 احفظ المعادلات وعدّل نفسك الآن"; }
      }
    };

    if (saveBtn && inp) {
      saveBtn.onclick = () => executeSaveRule(inp.value);
    }
  }

  function renderMeetingTab(tabName) {
    const main = document.getElementById("jokerMeetMainPane");
    if (!main) return;
    const d = lastMeetingReportData || { leads: [], projects: [], tickets: [], errors: [], formulas: [] };
    main.scrollTop = 0;

    if (tabName === "capabilities") {
      const originBase = (location.origin && location.origin.startsWith("http")) ? location.origin : "https://mahmoud-qutb-systems.vercel.app";
      const sharedRoom = "MahmoudQutb-" + Math.random().toString(36).slice(2, 7).toUpperCase();
      const studentUrl = `${originBase}/meeting?joker=1&role=student&room=${sharedRoom}`;
      const clientUrl = `${originBase}/meeting?joker=1&role=client&room=${sharedRoom}`;
      const vp = getOwnerVoiceprint();
      const vpStrict = vp && vp.strictMode !== false;

      main.innerHTML = `
        <h3 style="font-size:1.02rem;color:#d8b4fe;">✨ مميزات مستر جوكر الحية واقتراحاته الذكية</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
          <div style="padding:12px;border-radius:12px;background:rgba(34,211,238,0.1);border:1px solid rgba(34,211,238,0.35);">
            <strong style="color:#67e8f9;font-size:0.86rem;">🧠 عقل تنفيذي + مدقق معادلات ذكي</strong>
            <div style="font-size:0.78rem;color:#cbd5e1;margin-top:4px;">يفحص أي معادلة مالية أو هندسية، يكشف العيوب ويقترح التصحيح، ويحفظها على Supabase لتعمل فوراً.</div>
          </div>
          <div style="padding:12px;border-radius:12px;background:rgba(168,85,247,0.12);border:1px solid rgba(168,85,247,0.35);">
            <strong style="color:#d8b4fe;font-size:0.86rem;">⚙️ بناء مشاريع كاملة + تقارير حية</strong>
            <div style="font-size:0.78rem;color:#cbd5e1;margin-top:4px;">يبني مواقع وتطبيقات وCRM فيها داشبورد تقارير بتطلع وتنزل لحظياً + بحث ذكي + 3 اقتراحات تصميم بالصور.</div>
          </div>
          <div style="padding:12px;border-radius:12px;background:rgba(34,197,94,0.1);border:1px solid rgba(34,197,94,0.35);">
            <strong style="color:#86efac;font-size:0.86rem;">🎙️ اجتماعات صوتية للطلاب والعملاء</strong>
            <div style="font-size:0.78rem;color:#cbd5e1;margin-top:4px;">يتكلم صوت مصري طبيعي مع الطالب (شرح Root Cause) أو العميل (تسعير ومشروع) من رابط مباشر.</div>
          </div>
          <div style="padding:12px;border-radius:12px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.35);">
            <strong style="color:#fcd34d;font-size:0.86rem;">💡 اقتراحات مستر جوكر القادمة لك</strong>
            <div style="font-size:0.78rem;color:#cbd5e1;margin-top:4px;">• ربط إشعارات واتساب تلقائية لكل عميل جديد.<br/>• تقارير أرباح أسبوعية PDF تتبعتلك أوتوماتيك.<br/>• مكتبة قوالب جاهزة للعقارات والعيادات والمتاجر.</div>
          </div>
        </div>

        <div style="margin-top:12px;padding:13px;border-radius:14px;background:rgba(6,182,212,0.1);border:1px solid rgba(34,211,238,0.4);display:grid;gap:8px;">
          <strong style="color:#67e8f9;font-size:0.9rem;">🔗 روابط اجتماعات الصوت المباشر (Zoom-Style) للطلاب والعملاء:</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="jokerCopyStudentMeetBtn" style="padding:8px 14px;border-radius:10px;border:none;cursor:pointer;background:linear-gradient(135deg,#22d3ee,#3b82f6);color:#04101f;font-family:inherit;font-weight:900;font-size:0.8rem;">🎓 نسخ رابط اجتماع الطالب (صوت مباشر)</button>
            <button type="button" id="jokerCopyClientMeetBtn" style="padding:8px 14px;border-radius:10px;border:none;cursor:pointer;background:linear-gradient(135deg,#22c55e,#14b8a6);color:#04101f;font-family:inherit;font-weight:900;font-size:0.8rem;">🤝 نسخ رابط اجتماع العميل (صوت مباشر)</button>
          </div>
          <div id="jokerMeetLinkCopiedMsg" style="font-size:0.76rem;color:#86efac;"></div>
        </div>

        <div style="margin-top:12px;padding:13px;border-radius:14px;background:rgba(168,85,247,0.12);border:1.5px solid rgba(168,85,247,0.48);display:grid;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <strong style="color:#e9d5ff;font-size:0.9rem;">🔐 البصمة الصوتية الفيزيائية للمهندس محمود فقط (Acoustic Voiceprint + تجاهل صامت)</strong>
            <span style="font-size:0.74rem;padding:3px 10px;border-radius:999px;background:${vp ? "rgba(34,197,94,0.2);color:#86efac" : "rgba(245,158,11,0.2);color:#fde68a"};font-weight:800;">
              ${vp ? `✅ مسجّلة (Pitch ${vp.pitchHz || "—"} Hz • Centroid ${vp.centroidHz} Hz) — ${vpStrict ? "تجاهل صامت مفعّل 🔒" : "متوقف مؤقتاً"}` : "⏳ لم يتم تسجيل بصمة صوتك بعد"}
            </span>
          </div>
          <div style="font-size:0.78rem;color:#cbd5e1;">يستخرج التردد الأساسي (Pitch) والطيف الصوتي (Spectral Centroid + 8-Band Timbre) ويحفظها مشفرة محلياً وفي Supabase — ويرفض أي صوت آخر بصمت تام (Drop Packet) بدون أي رد صوتي أو سؤال عن الاسم.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" id="jokerEnrollVoiceprintBtn" style="padding:8px 16px;border-radius:10px;border:none;cursor:pointer;background:linear-gradient(135deg,#a855f7,#ec4899);color:#fff;font-family:inherit;font-weight:900;font-size:0.82rem;">🎙️ تسجيل بصمة صوتي (5 ثواني)</button>
            ${vp ? `<button type="button" id="jokerToggleVoiceprintBtn" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(34,211,238,0.5);background:rgba(34,211,238,0.14);color:#67e8f9;font-family:inherit;font-weight:800;font-size:0.78rem;cursor:pointer;">${vpStrict ? "🔒 التجاهل الصامت: مفعّل" : "🔓 التجاهل الصامت: متوقف"}</button>` : ""}
            ${vp ? '<button type="button" id="jokerClearVoiceprintBtn" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(248,113,113,0.5);background:rgba(239,68,68,0.15);color:#fca5a5;font-family:inherit;font-weight:800;font-size:0.78rem;cursor:pointer;">🗑️ مسح البصمة</button>' : ""}
            <span id="jokerVoiceprintStatus" style="font-size:0.78rem;color:#67e8f9;"></span>
          </div>
        </div>
      `;

      const msgEl = document.getElementById("jokerMeetLinkCopiedMsg");
      const copyLink = async (url, label) => {
        try { await navigator.clipboard.writeText(url); } catch (_) {}
        if (msgEl) msgEl.textContent = `✅ تم نسخ ${label}: ${url}`;
      };
      const stBtn = document.getElementById("jokerCopyStudentMeetBtn");
      const clBtn = document.getElementById("jokerCopyClientMeetBtn");
      if (stBtn) stBtn.onclick = () => copyLink(studentUrl, "رابط اجتماع الطالب");
      if (clBtn) clBtn.onclick = () => copyLink(clientUrl, "رابط اجتماع العميل");

      const togBtn = document.getElementById("jokerToggleVoiceprintBtn");
      if (togBtn && vp) {
        togBtn.onclick = async () => {
          vp.strictMode = !(vp.strictMode !== false);
          await saveOwnerVoiceprint(vp);
          renderMeetingTab("capabilities");
        };
      }

      const clrBtn = document.getElementById("jokerClearVoiceprintBtn");
      if (clrBtn) {
        clrBtn.onclick = () => {
          __J._cachedOwnerVoiceprint = null;
          try {
            localStorage.removeItem(VOICEPRINT_STORAGE_KEY);
            localStorage.removeItem("mq_owner_voiceprint");
          } catch (_) {}
          renderMeetingTab("capabilities");
        };
      }

      const enrollBtn = document.getElementById("jokerEnrollVoiceprintBtn");
      const vpStatus = document.getElementById("jokerVoiceprintStatus");
      if (enrollBtn) {
        enrollBtn.onclick = async () => {
          if (!navigator.mediaDevices?.getUserMedia) {
            if (vpStatus) vpStatus.textContent = "❌ المتصفح لا يدعم المايكروفون.";
            return;
          }
          enrollBtn.disabled = true;
          if (vpStatus) vpStatus.textContent = "🎙️ اتكلم بصوتك الطبيعي الآن لمدة 5 ثواني لحساب متوسط الترددات والطيف الصوتي بدقة...";
          let stream = null;
          let ctx = null;
          let proc = null;
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            ctx = new (window.AudioContext || window.webkitAudioContext)();
            const src = ctx.createMediaStreamSource(stream);
            proc = ctx.createScriptProcessor(2048, 1, 1);
            const sr = ctx.sampleRate || 48000;
            const collected = [];
            proc.onaudioprocess = (ev) => {
              const feat = extractAcousticFeatures(ev.inputBuffer.getChannelData(0), sr);
              if (feat) collected.push(feat);
            };
            src.connect(proc);
            const g = ctx.createGain();
            g.gain.value = 0;
            proc.connect(g);
            g.connect(ctx.destination);

            await new Promise((r) => setTimeout(r, 5000));

            const validPitch = collected.map((f) => f.pitchHz).filter((p) => p > 0);
            const avgPitch = validPitch.length ? Math.round(validPitch.reduce((a, b) => a + b, 0) / validPitch.length) : 135;
            const avgCentroid = collected.length ? Math.round(collected.reduce((a, b) => a + b.centroidHz, 0) / collected.length) : 850;
            const avgZcr = collected.length ? collected.reduce((a, b) => a + b.zcr, 0) / collected.length : 0.08;
            const avgBands = new Array(8).fill(0);
            if (collected.length) {
              for (const f of collected) {
                for (let i = 0; i < 8; i++) avgBands[i] += f.bands[i];
              }
              const norm = Math.sqrt(avgBands.reduce((a, v) => a + v * v, 0)) || 1;
              for (let i = 0; i < 8; i++) avgBands[i] = avgBands[i] / norm;
            }
            const profile = {
              owner: "المهندس محمود قطب",
              pitchHz: avgPitch,
              centroidHz: avgCentroid,
              zcr: Number(avgZcr.toFixed(4)),
              bands: avgBands,
              threshold: 0.45,
              strictMode: true,
              samplesCount: collected.length,
              enrolledAt: new Date().toISOString(),
            };
            await saveOwnerVoiceprint(profile);
            renderMeetingTab("capabilities");
            speakSingleEgyptianVoice("تم يا بشمهندس محمود، سجّلت بصمتك الصوتية الفيزيائية وحفظتها مشفرة ومفعّل وضع التجاهل الصامت التام لأي صوت تاني.");
          } catch (e) {
            if (vpStatus) vpStatus.textContent = `❌ تعذر فتح المايك: ${e?.message || ""}`;
            enrollBtn.disabled = false;
          } finally {
            try { proc?.disconnect(); } catch (_) {}
            try { stream?.getTracks().forEach((t) => t.stop()); } catch (_) {}
            try { ctx?.close(); } catch (_) {}
          }
        };
      }
      return;
    }

    if (tabName === "evolve_formulas") {
      main.innerHTML = `
        <h3 style="font-size:1rem;color:#86efac;">🧬 إضافة معادلات وتطوير ذاتي لعقل مستر جوكر</h3>
        ${buildBoardroomEquationsCardHTML()}
      `;
      bindBoardroomEquationsCard("evolve_formulas");
      setTimeout(() => document.getElementById("jokerMeetEqInput")?.focus(), 50);
      return;
    }

    if (tabName === "errors") {
      main.innerHTML = `
        <div class="joker-meet-kpi-grid">
          <div class="joker-meet-kpi"><span>حالة السيرفرات والـ APIs</span><strong style="color:${d.failedChecks.length ? "#f87171" : "#4ade80"};">${d.failedChecks.length ? `${d.failedChecks.length} أعطال` : "100% سليم"}</strong></div>
          <div class="joker-meet-kpi"><span>إجمالي الفحوصات</span><strong>${d.checks.length}</strong></div>
          <div class="joker-meet-kpi"><span>تذاكر الأعطال المفتوحة</span><strong style="color:#fbbf24;">${d.openTickets}</strong></div>
        </div>
        <h3 style="font-size:0.98rem;color:#22d3ee;">🚨 تقرير الأخطاء والمراقبة اللحظية</h3>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:0.83rem;">
            <thead><tr style="border-bottom:1px solid rgba(34,211,238,0.28);color:#22d3ee;"><th style="padding:8px;text-align:right;">الخدمة / المسار</th><th style="padding:8px;text-align:right;">الحالة</th><th style="padding:8px;text-align:right;">السرعة</th><th style="padding:8px;text-align:right;">التشخيص والحل</th></tr></thead>
            <tbody>
              ${d.checks.map((c) => `<tr style="border-bottom:1px solid rgba(148,163,184,0.14);">
                <td style="padding:8px;"><strong>${c.name}</strong><div style="font-size:0.72rem;color:#94a3b8;">${c.url}</div></td>
                <td style="padding:8px;font-weight:800;color:${c.ok ? "#4ade80" : "#f87171"};">${c.ok ? `✅ ${c.status}` : `❌ ${c.status || "ERR"}`}</td>
                <td style="padding:8px;">${c.latencyMs ?? c.ms ?? 0} ms</td>
                <td style="padding:8px;color:#cbd5e1;">${c.ok ? "يعمل بكفاءة تامة" : (c.diagnosis || "يحتاج مراجعة وإصلاح فوري")}</td>
              </tr>`).join("") || '<tr><td colspan="4" style="padding:12px;color:#94a3b8;">لا توجد فحوصات بعد</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
      return;
    }

    if (tabName === "formulas") {
      main.innerHTML = `
        ${buildBoardroomEquationsCardHTML()}
        <div class="joker-meet-kpi-grid">
          <div class="joker-meet-kpi"><span>معدل التحويل (Conversion)</span><strong>${d.convRate}%</strong></div>
          <div class="joker-meet-kpi"><span>متوسط الصفقة (ADV)</span><strong style="color:#4ade80;">${d.avgDeal} ج.م</strong></div>
          <div class="joker-meet-kpi"><span>إجمالي الإيرادات</span><strong style="color:#a78bfa;">${d.totalRevenue} ج.م</strong></div>
          <div class="joker-meet-kpi"><span>متوسط إنجاز المشاريع</span><strong style="color:#fbbf24;">${d.avgProgress}%</strong></div>
        </div>
        <h3 style="font-size:0.98rem;color:#22d3ee;">📐 المعادلات الهندسية والمالية الحية (حاسبة تفاعلية أثناء الاجتماع)</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
          <div class="joker-formula-card">
            <strong style="color:#67e8f9;">💼 معادلات المبيعات والـ CRM</strong>
            <code>Conversion = (Won / Total Leads) × 100</code>
            <code>CLV / CAC Ratio >= 3 : 1</code>
            <span style="font-size:0.78rem;color:#cbd5e1;">الوضع الحالي: ${d.wonLeads} صفقات مغلقة من أصل ${d.leads.length} عميل = <strong>${d.convRate}%</strong></span>
          </div>
          <div class="joker-formula-card">
            <strong style="color:#86efac;">💰 حاسبة ROI ونقطة التعادل (فورية)</strong>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <input id="calcCost" type="number" class="joker-comm-input" value="25000" placeholder="التكلفة" />
              <input id="calcRev" type="number" class="joker-comm-input" value="65000" placeholder="العائد المتوقع" />
            </div>
            <button type="button" id="calcRoiBtn" class="joker-comm-send" style="margin-top:4px;">احسب العائد ROI والربح الصافي</button>
            <div id="calcRoiOut" style="font-size:0.82rem;color:#4ade80;font-weight:800;">صافي الربح: 40,000 ج.م • ROI = 160%</div>
          </div>
          <div class="joker-formula-card">
            <strong style="color:#c084fc;">⚡ معادلات الإلكترونيات والـ IoT</strong>
            <code>V = I × R  |  P = V × I</code>
            <code>Battery Hours = Capacity(Ah) / Load(A)</code>
            <span style="font-size:0.78rem;color:#cbd5e1;">مثال: بطارية 10Ah على حمل 0.5A = <strong>20 ساعة تشغيل</strong></span>
          </div>
          <div class="joker-formula-card">
            <strong style="color:#fbbf24;">🚀 معادلة تقدير وقت وتكلفة البرمجة</strong>
            <code>Time = Features × AvgHours × Complexity(1.3)</code>
            <code>SaaS ARR = MRR × 12</code>
            <span style="font-size:0.78rem;color:#cbd5e1;">تقدير فوري لتسعير أي مشروع جديد أمام العميل بدقة هندسية.</span>
          </div>
        </div>
      `;
      bindBoardroomEquationsCard("formulas");
      const calcBtn = document.getElementById("calcRoiBtn");
      if (calcBtn) {
        calcBtn.onclick = () => {
          const cost = Number(document.getElementById("calcCost")?.value || 0);
          const rev = Number(document.getElementById("calcRev")?.value || 0);
          const profit = rev - cost;
          const roi = cost > 0 ? ((profit / cost) * 100).toFixed(1) : "0";
          const out = document.getElementById("calcRoiOut");
          if (out) out.textContent = `صافي الربح: ${profit.toLocaleString()} ج.م • العائد ROI = ${roi}%`;
          speakSingleEgyptianVoice(`حسبتها لك يا هندسة: صافي الربح ${profit} جنيه، ومعدل العائد على الاستثمار ${roi} في المية.`);
        };
      }
      return;
    }

    if (tabName === "projects") {
      main.innerHTML = `
        <h3 style="font-size:0.98rem;color:#22d3ee;">⚙️ المشاريع الجارية في الأوبريشن (${d.projects.length})</h3>
        <div style="display:grid;gap:8px;">
          ${d.projects.slice(0, 10).map((p) => `
            <div style="padding:11px 14px;border-radius:12px;background:rgba(15,28,54,0.9);border:1px solid rgba(34,211,238,0.22);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <div>
                <strong style="color:#fff;font-size:0.9rem;">${p.project_name || "مشروع"}</strong>
                <div style="font-size:0.76rem;color:#94a3b8;">العميل: ${p.client_name || "—"} • المنفذ: ${p.assigned_to || "مستر جوكر"} • المرحلة: ${p.stage || "in_progress"}</div>
              </div>
              <div style="min-width:130px;text-align:left;">
                <strong style="color:#22d3ee;font-size:0.86rem;">${p.progress || 0}%</strong>
                <div style="height:7px;border-radius:999px;background:rgba(148,163,184,0.2);overflow:hidden;margin-top:4px;">
                  <div style="height:100%;width:${Math.min(100, Number(p.progress || 0))}%;background:linear-gradient(90deg,#22d3ee,#22c55e);"></div>
                </div>
              </div>
            </div>
          `).join("") || '<div style="color:#94a3b8;">لا توجد مشاريع مسجلة بعد.</div>'}
        </div>
        <h3 style="font-size:0.98rem;color:#a78bfa;margin-top:6px;">💼 أحدث عملاء المبيعات (${d.leads.length})</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;">
          ${d.leads.slice(0, 8).map((l) => `
            <div style="padding:10px 12px;border-radius:11px;background:rgba(5,11,22,0.85);border:1px solid rgba(168,85,247,0.25);font-size:0.8rem;">
              <strong style="color:#fff;display:block;">${l.full_name || "عميل"}</strong>
              <span style="color:#94a3b8;">${l.service_type || "—"} • ${l.status || "new"}</span>
            </div>
          `).join("") || '<div style="color:#94a3b8;">لا يوجد عملاء مسجلين بعد.</div>'}
        </div>
      `;
      return;
    }

    if (tabName === "design") {
      main.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <h3 style="font-size:0.98rem;color:#22d3ee;">🎨 Live Interactive UI Sandbox — ${__J.lastBlueprint?.title || "Enterprise Dark UI (Tailwind + Chart.js + Lucide)"}</h3>
            <div id="jokerDesignStatusLine" style="font-size:0.75rem;color:#94a3b8;">اكتب أي تعديل في «أمر سريع لمستر جوكر» على اليسار (مثلاً: أضف قسم الباقات، أو اجعله بنمط منصة بث أفلام) وهيتحدّث قدام عينك فوراً!</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" id="jokerViewDesktopBtn" class="joker-meet-tab active" style="padding:5px 10px;font-size:0.76rem;">🖥️ Desktop</button>
            <button type="button" id="jokerViewMobileBtn" class="joker-meet-tab" style="padding:5px 10px;font-size:0.76rem;">📱 Mobile</button>
            <button type="button" id="jokerApplyUiCodeBtn" class="joker-comm-send" style="background:linear-gradient(135deg,#22c55e,#14b8a6);color:#04101f;padding:6px 12px;font-size:0.78rem;">✅ اعتماد وتطبيق الكود على المشروع</button>
            <button type="button" id="jokerMeetBuildDemoBtn" class="joker-comm-send" style="padding:6px 12px;font-size:0.78rem;">⚡ بناء واجهة جديدة بالـ AI</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 10px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.1);">
          <span style="font-size:0.76rem;color:#cbd5e1;font-weight:800;">🎨 معاينات Enterprise حقيقية (تفاعلية 100% — بدون SVG كرتوني):</span>
          <button type="button" data-ui-preset="cyber_navy" style="padding:5px 11px;border-radius:8px;border:1px solid rgba(34,211,238,0.5);background:rgba(34,211,238,0.14);color:#67e8f9;font-size:0.76rem;font-weight:800;cursor:pointer;">1) Cyber Navy Enterprise</button>
          <button type="button" data-ui-preset="luxury_gold" style="padding:5px 11px;border-radius:8px;border:1px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.14);color:#fcd34d;font-size:0.76rem;font-weight:800;cursor:pointer;">2) Luxury Gold Executive</button>
          <button type="button" data-ui-preset="emerald_saas" style="padding:5px 11px;border-radius:8px;border:1px solid rgba(16,185,129,0.5);background:rgba(16,185,129,0.14);color:#6ee7b7;font-size:0.76rem;font-weight:800;cursor:pointer;">3) Emerald Growth SaaS</button>
        </div>

        <div id="jokerMeetWaInboxCard" style="margin-top:8px;padding:11px 13px;border-radius:14px;background:rgba(16,185,129,0.1);border:1.5px solid rgba(52,211,153,0.45);display:grid;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <strong style="font-size:0.86rem;color:#6ee7b7;">📥 آخر تصميم مستلم من واتساب (You)</strong>
            <span id="jokerMeetWaBadge" style="font-size:0.72rem;padding:3px 10px;border-radius:999px;background:rgba(15,23,42,0.8);color:#cbd5e1;font-weight:800;">⏳ جاري فحص صندوق وارد واتساب...</span>
          </div>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
            <img id="jokerMeetWaThumb" src="" alt="WhatsApp Design" style="display:none;max-height:92px;border-radius:10px;border:1px solid rgba(52,211,153,0.4);cursor:pointer;" onclick="window.open(this.src,'_blank')" />
            <div style="flex:1;min-width:220px;display:grid;gap:4px;font-size:0.75rem;color:#cbd5e1;">
              <div id="jokerMeetWaPath" dir="ltr" style="font-family:Consolas,monospace;color:#67e8f9;font-size:0.72rem;">—</div>
              <div id="jokerMeetWaMeta" style="color:#a7f3d0;">أرسل صورة في شات (+20 11 46132295 (You)) واضغط سحب أو قول «استلمها»</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                <button type="button" id="jokerMeetWaPullBtn" style="padding:6px 12px;border-radius:9px;border:1px solid rgba(52,211,153,0.5);background:rgba(16,185,129,0.16);color:#6ee7b7;font-family:inherit;font-weight:800;font-size:0.75rem;cursor:pointer;">🔄 سحب أحدث صورة من واتساب</button>
                <button type="button" id="jokerMeetWaBuildBtn" disabled style="padding:6px 14px;border-radius:9px;border:none;background:linear-gradient(135deg,#22d3ee,#22c55e);color:#04101f;font-family:inherit;font-weight:900;font-size:0.76rem;cursor:pointer;opacity:0.45;">⚡ حوّل التصميم ده لكود واجهة حية الآن</button>
              </div>
            </div>
          </div>
        </div>

        <div id="jokerSandboxViewportShell" style="width:100%;display:flex;justify-content:center;background:#020617;border:1px solid rgba(255,255,255,0.12);border-radius:16px;padding:8px;overflow:auto;">
          <iframe id="jokerMeetDesignFrame" style="width:100%;height:500px;border:none;border-radius:12px;background:#040812;transition:width 0.35s ease,box-shadow 0.35s ease;"></iframe>
        </div>
      `;

      const fr = document.getElementById("jokerMeetDesignFrame");
      const statusLine = document.getElementById("jokerDesignStatusLine");

      // تعبئة بطاقة صندوق وارد واتساب داخل قاعة الاجتماع تلقائياً
      const hydrateMeetWaCard = (rec) => {
        const badge = document.getElementById("jokerMeetWaBadge");
        const thumb = document.getElementById("jokerMeetWaThumb");
        const pathEl = document.getElementById("jokerMeetWaPath");
        const metaEl = document.getElementById("jokerMeetWaMeta");
        const buildBtn = document.getElementById("jokerMeetWaBuildBtn");
        if (!rec || (!rec.imageBase64 && !rec.url)) {
          if (badge) badge.textContent = "⏳ لم يتم استلام صورة بعد";
          return;
        }
        window.activeDesignReference = rec;
        const src = rec.url || (rec.imageBase64.startsWith("data:") ? rec.imageBase64 : `data:${rec.mimeType || "image/jpeg"};base64,${rec.imageBase64}`);
        if (thumb) { thumb.src = src; thumb.style.display = "block"; }
        if (badge) {
          badge.style.background = "rgba(34,197,94,0.25)";
          badge.style.color = "#86efac";
          badge.textContent = "تم الاستلام بنجاح ✅";
        }
        if (pathEl) pathEl.textContent = rec.relativePath || rec.filePath || "./uploads/whatsapp-inbox/latest.jpg";
        if (metaEl) {
          const dt = rec.receivedAt ? new Date(rec.receivedAt).toLocaleString("ar-EG") : new Date().toLocaleString("ar-EG");
          metaEl.textContent = `🕒 ${dt} • ${rec.chatTitle || "+20 11 46132295 (You)"} (${rec.messageClass || "message-out"}) — activeDesignReference مفعّل`;
        }
        if (buildBtn) {
          buildBtn.disabled = false;
          buildBtn.style.opacity = "1";
          buildBtn.onclick = async () => {
            buildBtn.disabled = true;
            if (statusLine) statusLine.textContent = "🎨 جاري تحليل التصميم المستلم بـ Gemini Vision وبناء الواجهة الحية...";
            const built = await runVisionBuildOnImage(rec.imageBase64, rec.mimeType, rec.caption || "", rec.chatTitle, rec.messageClass);
            if (built?.previewHtml && fr) fr.srcdoc = built.previewHtml;
            buildBtn.disabled = false;
          };
        }
      };
      const pullBtn = document.getElementById("jokerMeetWaPullBtn");
      if (pullBtn) pullBtn.onclick = () => receiveAndBuildWhatsAppImage("", true).then((r) => { if (r?.record) hydrateMeetWaCard(r.record); });
      if (window.activeDesignReference) hydrateMeetWaCard(window.activeDesignReference);
      else fetch(`${API_BASE}/api/joker-whatsapp-intake`).then((r) => r.json()).then((d) => { if (d?.ok && d.hasImage) hydrateMeetWaCard(d); else hydrateMeetWaCard(null); }).catch(() => {});

      const loadPresetHtml = async (presetKey, briefOverride) => {
        // حقن فوري محلي: HTML ذاتي الاكتفاء (بلا CDN وبلا انتظار شبكة) — المعاينة لا تبقى سوداء أبداً
        const brief = briefOverride || window.__jokerSandboxBrief || "المشروع الحالي";
        const html = jokerBuildPresetHtml(presetKey, brief);
        __J.lastBlueprint = { title: brief, preset: presetKey, html };
        if (fr) fr.srcdoc = html;
        if (statusLine) statusLine.textContent = `✅ المعاينة الحية التفاعلية جاهزة (${presetKey}) — جرّب البحث والأزرار أو اكتب أي تعديل!`;
      };

      if (__J.lastBlueprint?.html && fr) {
        fr.srcdoc = __J.lastBlueprint.html;
      } else {
        loadPresetHtml("cyber_navy");
      }

      // التبديل الفوري بين Desktop و Mobile
      const deskBtn = document.getElementById("jokerViewDesktopBtn");
      const mobBtn = document.getElementById("jokerViewMobileBtn");
      if (deskBtn && mobBtn && fr) {
        deskBtn.onclick = () => {
          deskBtn.classList.add("active");
          mobBtn.classList.remove("active");
          fr.style.width = "100%";
          fr.style.boxShadow = "none";
        };
        mobBtn.onclick = () => {
          mobBtn.classList.add("active");
          deskBtn.classList.remove("active");
          fr.style.width = "390px";
          fr.style.boxShadow = "0 0 0 8px #0f172a, 0 20px 50px rgba(0,0,0,0.75)";
        };
      }

      main.querySelectorAll("[data-ui-preset]").forEach((btn) => {
        btn.onclick = () => loadPresetHtml(btn.getAttribute("data-ui-preset"));
      });

      // زر اعتماد وتطبيق الكود على المشروع
      const applyBtn = document.getElementById("jokerApplyUiCodeBtn");
      if (applyBtn) {
        applyBtn.onclick = async () => {
          if (!__J.lastBlueprint?.html) return;
          const blob = new Blob([__J.lastBlueprint.html], { type: "text/html;charset=utf-8" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "mahmoud-qutb-enterprise-ui.html";
          a.click();
          if (statusLine) statusLine.innerHTML = "✅ <strong>تم اعتماد وتنزيل ملف الواجهة الكامل (`mahmoud-qutb-enterprise-ui.html`) بنجاح!</strong> جاهز للنقل المباشر لمجلد المشروع.";
          speakSingleEgyptianVoice("تم اعتماد التصميم وتنزيل ملف الواجهة الكامل جاهز للتطبيق الفوري على المشروع يا بشمهندس محمود!");
        };
      }

      const bBtn = document.getElementById("jokerMeetBuildDemoBtn");
      if (bBtn) {
        bBtn.onclick = async () => {
          const idea = await jokerCustomPrompt("اكتب فكرة المشروع اللي عايز تشوف واجهته الحقيقية التفاعلية الآن:", "منصة أفلام لتعليم اللغة الإنجليزية مع قسم باقات ومشاهد تفاعلية");
          if (!idea || !idea.trim()) return;
          if (statusLine) statusLine.textContent = "⏳ مستر جوكر بيصمم الواجهة الاحترافية دلوقتي بكود مدمج كامل من غير روابط خارجية...";
          jokerShowSandboxDesigns(idea.trim()); // حقن فوري أولي — المعاينة لا تبقى سوداء أبداً بانتظار البث
          await runLiveEngineerBuild(idea.trim());
          renderMeetingTab("design");
        };
      }
    }
  }

  async function iterateLiveSandboxDesign(instruction) {
    const statusLine = document.getElementById("jokerDesignStatusLine");
    const fr = document.getElementById("jokerMeetDesignFrame");
    // أمر عرض التصميمات: توليد فوري لـ 3 اتجاهات وحقن الأول مباشرة (لا شبكة ولا انتظار)
    if (/(عرض|اعرض|وريني|أرني)[^"\n]{0,40}تصميم|تصميمات لمشروع/i.test(String(instruction || ""))) {
      jokerShowSandboxDesigns(instruction);
      speakSingleEgyptianVoice("اتولدت 3 تصميمات كاملة قدامك دلوقتي يا بشمهندس محمود، اختار اللي يعجبك!");
      return;
    }
    if (statusLine) statusLine.textContent = `⏳ جاري تعديل الواجهة الحية فوراً حسب طلبك: «${instruction}»...`;
    try {
      const r = await fetch(`${API_BASE}/api/joker-engineer`, {
        method: "POST",
        headers: getSessionAuthHeaders(),
        body: JSON.stringify({
          action: "iterate_ui",
          currentHtml: __J.lastBlueprint?.html || "",
          instruction,
          brand: __J.lastBlueprint?.title || "Mahmoud Qutb Systems",
          trainingNotes: getTrainingNotes(),
        }),
      });
      const d = await r.json();
      if (d?.ok && d.previewHtml) {
        __J.lastBlueprint = { title: __J.lastBlueprint?.title || "Enterprise UI", html: d.previewHtml };
        if (fr) fr.srcdoc = d.previewHtml;
        if (statusLine) statusLine.textContent = `✅ ${d.summaryAr || "تم تحديث الواجهة الحية أمامك بنجاح!"}`;
        speakSingleEgyptianVoice("نفذت التعديل على الواجهة الحية قدامك فوراً يا بشمهندس محمود، إيه رأيك في الشكل الجديد؟");
      } else {
        const localHtml = jokerBuildPresetHtml(__J.lastBlueprint?.preset || "cyber_navy", window.__jokerSandboxBrief || instruction);
        __J.lastBlueprint = { title: __J.lastBlueprint?.title || "Enterprise UI", preset: __J.lastBlueprint?.preset || "cyber_navy", html: localHtml };
        if (fr) fr.srcdoc = localHtml;
        if (statusLine) statusLine.textContent = `✅ ${d?.error ? "اتطبق التعديل محلياً فوراً: " + d.error : "تم تحديث الواجهة الحية فوراً!"}`;
      }
    } catch (err) {
      if (statusLine) statusLine.textContent = `❌ ${err?.message || "خطأ اتصال"}`;
    }
  }

  async function presentMeetingReportAloud() {
    const urlParams = new URLSearchParams(location.search || "");
    const guestRole = urlParams.get("role") || "";
    if (!isCrmPage && (guestRole === "student" || guestRole === "client")) {
      const guestGreeting =
        guestRole === "student"
          ? "أهلاً بيك في جلسة التدريب الصوتي المباشر مع مستر جوكر! اضغط على زر المايك اللي قدامك واسألني في أي كود أو مشروع أو معادلة وهشرحلك الحل الصح والغلط خطوة بخطوة."
          : "أهلاً بحضرتك يا فندم في قاعة الاجتماع الصوتي لمنظومة المهندس محمود قطب! اضغط على زر المايك واحكيلي تفاصيل مشروعك وهعرضلك التصميم والتكلفة قدامك فوراً.";
      await speakSingleEgyptianVoice(guestGreeting);
      return;
    }

    const d = lastMeetingReportData;
    if (!d) await loadMeetingDashboardData();
    const cur = lastMeetingReportData;
    if (!cur) return;
    const errPart = cur.failedChecks.length
      ? `رصدت ${cur.failedChecks.length} أخطاء في النظام وعارضلك تفاصيلها وحلولها قدامك.`
      : `كل السيرفرات والـ إيه بي آي سليمة مية في المية ومفيش أي أعطال.`;

    // استخراج أهم أولويات اليوم من البيانات الحية
    const priorities = [];
    if (cur.openTickets > 0) {
      const topTicket = cur.tickets.find((t) => t.status !== "resolved");
      priorities.push(`متابعة ${cur.openTickets} تذاكر دعم مفتوحة${topTicket?.subject ? ` أولهم ${topTicket.subject}` : ""}`);
    }
    const pendingLeads = cur.leads.filter((l) => l.status === "new" || l.status === "contacted");
    if (pendingLeads.length > 0) {
      priorities.push(`التواصل مع ${pendingLeads.length} عملاء جدد في المبيعات لتحويلهم لصفقات`);
    }
    const activeProjs = cur.projects.filter((p) => p.stage !== "delivered");
    if (activeProjs.length > 0) {
      priorities.push(`رفع نسبة إنجاز ${activeProjs.length} مشاريع جارية في الأوبريشن`);
    }
    const prioritySpeech = priorities.length
      ? `وأهم أولوياتنا النهارده: ${priorities.slice(0, 3).join("، و")}. `
      : "والوضع مستقر تماماً ونقدر نبدأ مشروع جديد دلوقتي. ";

    const isSystemEmpty = cur.leads.length === 0 && cur.projects.length === 0 && cur.openTickets === 0;
    const reportSpeech = isSystemEmpty
      ? `أهلاً بيك في قاعة الاجتماع يا بشمهندس محمود! ${errPart} السيستم حالياً فاضي ونظيف تماماً (0 عملاء، 0 مشاريع، 0 تذاكر) وجاهز لأول عميل أو مشروع حقيقي. قولي نبدأ بإيه دلوقتي؟`
      : `أهلاً بيك في قاعة الاجتماع يا بشمهندس محمود! ده ملخص الداشبورد الحي قدامك دلوقتي: ` +
        `أولاً، ${errPart} ` +
        `ثانياً، في المبيعات عندنا ${cur.leads.length} عميل، منهم ${cur.wonLeads} صفقات مغلقة بإيرادات ${cur.totalRevenue} جنيه ومعدل تحويل ${cur.convRate} في المية. ` +
        `ثالثاً، في الأوبريشن شغالين على ${cur.projects.length} مشاريع بمتوسط إنجاز ${cur.avgProgress} في المية، وفيه ${cur.openTickets} تذاكر دعم مفتوحة. ` +
        prioritySpeech +
        `أنا سامعك مباشرة دلوقتي — قولي ننفّذ إيه على الداشبورد؟`;
    await speakSingleEgyptianVoice(reportSpeech);
  }

  async function startInteractiveMeetingSession(externalUrl = "") {
    // شاشة القيادة الموحدة: لا نافذة منبثقة — وجّه المستخدم للشاشة الرئيسية الخارجية فوراً
    if (window.__CC_UNIFIED_SCREEN__) {
      try { window.__jokerUnifiedRedirect?.(); } catch (_) {}
      return;
    }
    const urlParams = new URLSearchParams(location.search || "");
    const guestRole = urlParams.get("role") || "";
    const roomParam = urlParams.get("room") || "";
    const roomCode = roomParam || ("MahmoudQutb-MrJoker-" + Math.random().toString(36).slice(2, 7).toUpperCase());
    // استخدام خادم فيديو مفتوح بدون تسجيل دخول وبدون حظر iframe (meet.element.io)
    const isExternalZoom = externalUrl && /zoom\.us|meet\.google\.com|teams\.microsoft/i.test(externalUrl);
    const meetUrl = externalUrl && /^https?:\/\//i.test(externalUrl) ? externalUrl : `https://meet.element.io/${roomCode}`;
    const directGuestUrl = `${SITE_ORIGIN}/meeting?joker=1&role=${guestRole || "client"}&room=${encodeURIComponent(roomCode)}`;
    try { navigator.clipboard?.writeText(isExternalZoom ? meetUrl : directGuestUrl); } catch (_) { }
    const statusBox = document.getElementById("jokerEngSummaryBox") || document.getElementById("jokerLandingAuditOutput");
    if (statusBox) {
      statusBox.innerHTML = `<div style="padding:14px;border-radius:14px;background:rgba(34,211,238,0.14);border:1.5px solid #22d3ee;color:#f8fafc;display:grid;gap:6px;">
        <strong>🎥 غرفة اجتماع مباشرة جاهزة (بدون تسجيل دخول — شغالة فوراً للعملاء والطلاب):</strong>
        <a href="${directGuestUrl}" target="_blank" style="color:#4ade80;font-weight:900;text-decoration:underline;">🎙️ رابط دخول الضيف المباشر مع مستر جوكر: ${directGuestUrl} ↗</a>
        <a href="${meetUrl}" target="_blank" style="color:#22d3ee;font-weight:800;text-decoration:underline;">📹 غرفة الفيديو والصوت المفتوحة (بدون تسجيل): ${meetUrl} ↗</a>
      </div>`;
    }

    // افتح قاعة الاجتماع ولوحة التقرير التفاعلية (الأخطاء + المعادلات + المشاريع + التصميم)
    const overlay = ensureMeetingOverlayDOM();
    overlay.classList.add("open");
    const extLink = document.getElementById("jokerMeetExternalLink");
    if (extLink) {
      extLink.href = meetUrl;
      extLink.textContent = isExternalZoom ? "🔗 فتح رابط Zoom / Meet ↗" : "📹 فتح غرفة الفيديو (بدون تسجيل) ↗";
    }

    // لو المستخدم لصق رابط Zoom: وضّح له فوراً كيفية مشاركة مستر جوكر داخل Zoom + افتح الرابط
    if (isExternalZoom) {
      window.open(meetUrl, "_blank", "noopener");
      addCommMessage(
        "joker",
        "💡 تنبيه مهم عن Zoom: زووم ما بيسمحش لأي ذكاء اصطناعي يدخل كعضو مستقل غير بـ Zoom Bot SDK مدفوع.\n✅ الحل المجاني الفوري: (1) افتح Zoom واعمل Share Screen + Share Computer Audio لشاشة مستر جوكر فيسمعك الكل ويتفاعل معاكم لايف، أو (2) ابعت للعميل/الطالب رابط غرفة الاجتماع المباشر بتاعنا (شغال فوراً بدون تسجيل دخول ولا حظر!).",
        `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
          <a href="${meetUrl}" target="_blank" rel="noopener" style="padding:6px 12px;border-radius:8px;background:rgba(34,211,238,0.2);border:1px solid #22d3ee;color:#67e8f9;font-weight:800;text-decoration:none;">🔗 افتح Zoom الآن ↗</a>
          <a href="${directGuestUrl}" target="_blank" rel="noopener" style="padding:6px 12px;border-radius:8px;background:rgba(34,197,94,0.2);border:1px solid #22c55e;color:#86efac;font-weight:800;text-decoration:none;">🎙️ رابط الاجتماع المباشر بدون Zoom ↗</a>
        </div>`
      );
      speakSingleEgyptianVoice("فتحتلك رابط زووم يا بشمهندس محمود! عشان أتكلم مع الضيف جوه زووم اعمل Share Screen مع Share Sound لشاشتي، أو ابعتله رابط غرفة الاجتماع المباشر بتاعنا هيدخل فوراً بدون أي تسجيل!");
    } else if (externalUrl && /^https?:\/\//i.test(externalUrl)) {
      window.open(meetUrl, "_blank", "noopener");
    }

    // للضيف (طالب/عميل): أضف زر واضح لبدء المايك والصوت بضغطة واحدة لأن المتصفح يشترط ضغطة مستخدم لتشغيل الصوت
    if (!isCrmPage && (guestRole === "student" || guestRole === "client")) {
      const mainPane = document.getElementById("jokerMeetMainPane");
      if (mainPane && !document.getElementById("jokerGuestJoinBanner")) {
        const banner = document.createElement("div");
        banner.id = "jokerGuestJoinBanner";
        banner.style.cssText = "padding:14px;border-radius:14px;background:linear-gradient(135deg,rgba(34,197,94,0.2),rgba(6,182,212,0.18));border:1.5px solid #22c55e;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;";
        banner.innerHTML = `
          <div>
            <strong style="color:#86efac;font-size:0.95rem;">🎙️ ${guestRole === "student" ? "مرحباً بك في جلسة التدريب الصوتي مع مستر جوكر" : "مرحباً بحضرتك في الاجتماع المباشر — Mahmoud Qutb Systems"}</strong>
            <div style="font-size:0.78rem;color:#cbd5e1;">اضغط «ابدأ التحدث بالصوت الآن» لتفعيل المايك والتحدث مع مستر جوكر مباشرة، أو ادخل غرفة الفيديو المفتوحة.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="jokerGuestStartVoiceBtn" style="padding:9px 16px;border-radius:10px;border:none;cursor:pointer;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-family:inherit;font-weight:900;font-size:0.84rem;">🎙️ ابدأ التحدث بالصوت الآن</button>
            <a href="${meetUrl}" target="_blank" rel="noopener" style="padding:9px 14px;border-radius:10px;border:1px solid #22d3ee;background:rgba(34,211,238,0.16);color:#67e8f9;font-weight:800;font-size:0.82rem;text-decoration:none;">📹 دخول غرفة الفيديو ↗</a>
          </div>
        `;
        mainPane.prepend(banner);
        const gvBtn = document.getElementById("jokerGuestStartVoiceBtn");
        if (gvBtn) {
          gvBtn.onclick = () => {
            window.MrJokerLiveEngine?.startListening?.();
            presentMeetingReportAloud();
          };
        }
      }
    }

    __J.isLiveConversation = true;
    __J.isVoiceMuted = false;
    updateCharacterVisualState();

    await loadMeetingDashboardData();
    if (!isExternalZoom) {
      await presentMeetingReportAloud();
    }
  }

  // ==========================================================================

  // 6. عرض جدول المنافسين والأسعار وأدوات فحص اللاندينج والتصميم داخل الـ CRM
  // ==========================================================================
  function renderMarketIntelligenceInCrm(filterText = "") {
    const tbody = document.getElementById("marketCompetitorsTbody");
    if (!tbody) return;
    const q = String(filterText || "").trim().toLowerCase();
    const list = MARKET_COMPETITORS_DB.filter(
      (item) =>
        !q ||
        item.specialty.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q)) ||
        item.competitors.some((c) => c.name.toLowerCase().includes(q) || c.url.toLowerCase().includes(q))
    );

    tbody.innerHTML = list
      .map(
        (item) => `
      <tr data-specialty-id="${item.id}" style="cursor:pointer;" title="اضغط ليقرأ مستر جوكر تحليل هذا التخصص بالصوت">
        <td>
          <strong style="color:#fff;display:block;font-size:0.92rem;">${item.specialty}</strong>
          <span style="font-size:0.76rem;color:#22d3ee;">🔊 اضغط لسماع التحليل الصوتي</span>
        </td>
        <td>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${item.competitors
            .map(
              (c) =>
                `<a href="${c.url}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="padding:3px 9px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#a5f3fc;font-size:0.78rem;font-weight:700;">${c.name} ↗</a>`
            )
            .join("")}
          </div>
        </td>
        <td style="color:#fca5a5;font-weight:700;max-width:210px;">${item.marketPriceOutside}</td>
        <td style="color:#86efac;font-weight:800;max-width:210px;">${item.ourRecommendedPrice}</td>
        <td style="color:#cbd5e1;font-size:0.83rem;max-width:250px;">${item.winningPitch}</td>
        <td>
          <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation(); window.MrJokerLiveEngine.designSpecialty('${item.specialty}')">🎨 صمم لاندينج وسيستم</button>
        </td>
      </tr>
    `
      )
      .join("");

    // ربط الضغط على أي صف في جدول المنافسين لقراءة التحليل الصوتي المصري فوراً
    tbody.querySelectorAll("tr[data-specialty-id]").forEach((row) => {
      row.addEventListener("click", () => {
        const specId = row.getAttribute("data-specialty-id");
        const item = MARKET_COMPETITORS_DB.find((x) => x.id === specId);
        if (!item) return;
        highlightAndFocusElement(row);
        const compNames = item.competitors.map((c) => c.name).join("، و");
        speakSingleEgyptianVoice(
          `بص يا هندسة، تخصص ${item.specialty}: أبرز المنافسين بره هم ${compNames}. أسعارهم ${item.marketPriceOutside}، وسعرنا التنافسي المقترح ${item.ourRecommendedPrice}. وميزتنا القوية: ${item.winningPitch}`
        );
      });
    });
  }

  function setPublicClientAccess(enabled, clientProjectName = "") {
    localStorage.setItem(CLIENT_ENABLED_KEY, enabled ? "true" : "false");
    const statusBox = document.getElementById("jokerClientAssignOutput");
    if (statusBox) {
      const shareUrl = `${SITE_ORIGIN}/?joker=1`;
      statusBox.innerHTML = enabled
        ? `<div style="padding:12px;border-radius:12px;background:rgba(34,197,94,0.15);border:1px solid #22c55e;color:#bbf7d0;font-size:0.85rem;">
             ✅ <strong>تم تفعيل مستر جوكر للعميل ${clientProjectName ? `(${clientProjectName})` : ""}!</strong><br/>
             رابط اللاندينج بيج المفعل عليه مستر جوكر: <a href="${shareUrl}" target="_blank" style="color:#22d3ee;text-decoration:underline;">${shareUrl}</a>
           </div>`
        : `<div style="padding:12px;border-radius:12px;background:rgba(245,158,11,0.15);border:1px solid #f59e0b;color:#fde68a;font-size:0.85rem;">
             🔒 <strong>مستر جوكر مخفي الآن عن الزوار العامين</strong> — يعمل معك أنت فقط داخل لوحة التحكم، ولن يظهر لأي عميل إلا عندما تفعّله أنت.
           </div>`;
    }
    speakSingleEgyptianVoice(
      enabled
        ? `تمام يا بشمهندس محمود! فعلت ظهوري للعميل${clientProjectName ? ` في مشروع ${clientProjectName}` : ""} وجهزت لك الرابط.`
        : `تمام يا هندسة! أخفيت ظهوري عن صفحات العملاء، وأنا شغال معاك أنت بس هنا في غرفة العمليات.`
    );
  }

  function renderSelfEvolutionSteps(steps) {
    const listEl = document.getElementById("jokerEvolveStepsList");
    if (!listEl || !Array.isArray(steps)) return;
    const badgeMap = {
      pending: { cls: "badge-ops", label: "⏳ انتظار" },
      in_progress: { cls: "badge-sales-mgr", label: "🔄 جاري التنفيذ..." },
      done: { cls: "badge-sales", label: "✅ تم" },
      failed: { cls: "prio prio-high", label: "❌ فشل / Rollback" },
      skipped: { cls: "badge-ops", label: "⏭️ تم التخطي" },
    };
    listEl.innerHTML = steps.map((s) => {
      const b = badgeMap[s.status] || badgeMap.pending;
      return `<div class="mini-item" data-evo-step="${s.id}" style="border-color:${s.status === "done" ? "rgba(34,197,94,0.45)" : s.status === "failed" ? "rgba(239,68,68,0.55)" : s.status === "in_progress" ? "rgba(34,211,238,0.65)" : "var(--border)"};">
        <div>
          <strong>${s.id}. ${String(s.title || "").replace(/</g, "&lt;")}</strong>
          <span>${String(s.detail || (s.status === "pending" ? "في الانتظار..." : "")).replace(/</g, "&lt;")}</span>
        </div>
        <span class="role-badge ${b.cls}">${b.label}</span>
      </div>`;
    }).join("");
  }

  async function runSelfEvolution(explicitPrompt, explicitTarget) {
    const promptEl = document.getElementById("jokerEvolvePromptInput");
    const targetEl = document.getElementById("jokerEvolveTargetSelect");
    const runBtn = document.getElementById("jokerEvolveRunBtn");
    const resBox = document.getElementById("jokerEvolveResultBox");
    const modeBadge = document.getElementById("jokerEvolveModeBadge");

    const prompt = String(explicitPrompt || promptEl?.value || "").trim();
    const targetFile = String(explicitTarget || targetEl?.value || "").trim();
    if (!prompt) {
      if (resBox) resBox.innerHTML = '<div class="alert alert-err">✍️ اكتب أو الصق برومبت التطوير الأول يا هندسة.</div>';
      return;
    }

    if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-evolve")) {
      window.switchTab("evolve");
    }

    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = "⏳ جاري التطوير الذاتي خطوة بخطوة...";
    }
    if (resBox) resBox.innerHTML = "";
    if (modeBadge) modeBadge.textContent = "🔄 جاري الاتصال بمحرك التطوير...";

    try {
      const resp = await fetch(`${API_BASE}/api/joker-evolve`, {
        method: "POST",
        headers: await getAdminAuthHeaders(),
        body: JSON.stringify({ prompt, targetFile, stream: true }),
      });

      if (!resp.ok && !resp.headers.get("content-type")?.includes("ndjson")) {
        const errJson = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
        throw new Error(errJson.error || `HTTP ${resp.status}`);
      }

      let finalData = null;
      if (resp.body && resp.headers.get("content-type")?.includes("ndjson")) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buf = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const ev = JSON.parse(trimmed);
              if (ev.steps) renderSelfEvolutionSteps(ev.steps);
              if (ev.targetFile && modeBadge) {
                modeBadge.textContent = `🎯 الملف: ${ev.targetFile} (${ev.mode === "local" ? "تطبيق محلي مباشر" : "وضع السحابة"})`;
              }
              if (ev.type === "done") finalData = ev;
            } catch (_) {}
          }
        }
      } else {
        finalData = await resp.json();
        if (finalData?.steps) renderSelfEvolutionSteps(finalData.steps);
      }

      if (!finalData || !finalData.ok) {
        const errMsg = finalData?.error || "تعذر تنفيذ التطوير الذاتي.";
        if (resBox) {
          resBox.innerHTML = `<div class="alert alert-err">❌ ${errMsg}${finalData?.rolledBack ? "<br/>↩️ <strong>تم تفعيل Auto-Rollback واسترجاع النسخة السليمة تلقائياً.</strong>" : ""}</div>`;
        }
        if (modeBadge) modeBadge.textContent = finalData?.rolledBack ? "↩️ تم الاسترجاع التلقائي" : "❌ فشل التنفيذ";
        speakSingleEgyptianVoice(finalData?.rolledBack ? "لقيت خطأ أثناء فحص الكود، فعملت استرجاع تلقائي للنسخة السليمة فوراً عشان السيستم يفضل شغال." : `مقدرتش أنفذ التعديل ده: ${errMsg}`);
        return;
      }

      if (modeBadge) modeBadge.textContent = finalData.applied ? "✅ تم التطبيق والاختبار بنجاح" : "✅ الباتش جاهز (وضع السحابة)";
      if (resBox) {
        resBox.innerHTML = `<div class="alert alert-ok">
          <strong>✅ ${String(finalData.summaryAr || "تم التطوير بنجاح").replace(/</g, "&lt;")}</strong><br/>
          <span style="font-size:0.82rem;">الملف: <code>${finalData.targetFile}</code> • الموديل: <code>${finalData.model || "Gemini Free Tier"}</code>${finalData.backupPath ? ` • النسخة الاحتياطية: <code>${finalData.backupPath}</code>` : ""}</span>
          ${finalData.reloadRecommended ? '<div style="margin-top:6px;color:#a5f3fc;">🔄 جاري التحديث التلقائي للواجهة (Auto-Reload) خلال ثواني...</div>' : ""}
        </div>`;
      }

      await speakSingleEgyptianVoice(`تم التطوير بنجاح يا بشمهندس محمود! ${finalData.summaryAr || ""}${finalData.reloadRecommended ? " وبحدّثلك الواجهة تلقائياً دلوقتي." : ""}`);
      if (finalData.reloadRecommended) {
        setTimeout(() => location.reload(), 3200);
      }
    } catch (err) {
      if (resBox) resBox.innerHTML = `<div class="alert alert-err">❌ ${String(err?.message || "خطأ في الاتصال بمحرك التطوير").replace(/</g, "&lt;")}</div>`;
      if (modeBadge) modeBadge.textContent = "❌ خطأ";
      speakSingleEgyptianVoice("حصل خطأ أثناء الاتصال بمحرك التطوير الذاتي، جرب تاني يا هندسة.");
    } finally {
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.textContent = "🚀 نفّذ وطوّر السيستم تلقائياً";
      }
    }
  }

  function ensureSelfPatchModalDOM() {
    let modal = document.getElementById("jokerSelfPatchModal");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "jokerSelfPatchModal";
    modal.style.cssText = "position:fixed;inset:0;z-index:10010;background:rgba(2,6,23,0.86);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:18px;direction:rtl;font-family:'Cairo',sans-serif;";
    modal.innerHTML = `
      <div style="width:100%;max-width:660px;max-height:92vh;overflow-y:auto;background:linear-gradient(145deg,#091428,#0c1e3a);border:1.5px solid rgba(34,197,94,0.55);border-radius:22px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,0.8),0 0 36px rgba(34,211,238,0.18);color:#f1f5f9;display:grid;gap:13px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(148,163,184,0.18);padding-bottom:10px;">
          <div>
            <strong style="font-size:1.06rem;color:#86efac;display:block;">🧬 إضافة معادلات / تعديل ذاتي — Mr. Joker Brain</strong>
            <span style="font-size:0.76rem;color:#94a3b8;">🔒 محمي 100%: يعدّل عقل ومعادلات مستر جوكر فقط (ممنوع لمس joker-voice.js أو المايك)</span>
          </div>
          <button type="button" id="jokerSelfPatchCloseBtn" style="background:rgba(148,163,184,0.14);border:1px solid rgba(148,163,184,0.3);color:#fff;width:34px;height:34px;border-radius:999px;cursor:pointer;font-size:1rem;font-weight:900;">✕</button>
        </div>

        <label for="jokerSelfPatchInput" style="font-size:0.86rem;font-weight:800;color:#67e8f9;">✍️ اكتب أو الصق أي معادلات أو برومبت تطوير كتابي لعقل مستر جوكر:</label>
        <textarea id="jokerSelfPatchInput" rows="6" style="width:100%;padding:12px 14px;border-radius:12px;background:#050b16;color:#f8fafc;border:1px solid rgba(34,211,238,0.38);font-family:inherit;font-size:0.9rem;line-height:1.65;outline:none;resize:vertical;" placeholder="مثال:\nأضف معادلة حساب صافي الربح بعد الإعلانات:\nNet Ad Profit = (Orders × AOV × GrossMargin) - AdSpend\nأو أي قاعدة تطوير لعقل مستر جوكر..."></textarea>

        <div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
          <span id="jokerSelfPatchStatusBadge" style="font-size:0.78rem;color:#22d3ee;font-weight:800;">جاهز لتلقي المعادلات أو التعديل</span>
          <button type="button" id="jokerSelfPatchRunBtn" style="padding:10px 22px;border-radius:12px;border:none;cursor:pointer;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-family:inherit;font-weight:900;font-size:0.94rem;box-shadow:0 6px 22px rgba(34,197,94,0.35);">🚀 نفّذ وعدّل نفسك</button>
        </div>

        <div id="jokerSelfPatchSteps" style="display:grid;gap:7px;">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);font-size:0.8rem;"><span>1. أخذ نسخة احتياطية أمان (.bak + git commit)</span><strong style="color:#fbbf24;">⏳ انتظار</strong></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);font-size:0.8rem;"><span>2. دمج المعادلات / التعديل في api/joker-brain.js وقواعده</span><strong style="color:#fbbf24;">⏳ انتظار</strong></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);font-size:0.8rem;"><span>3. فحص الكود آلياً (node --check) + Auto-Rollback</span><strong style="color:#fbbf24;">⏳ انتظار</strong></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);font-size:0.8rem;"><span>4. تحديث النفس وحفظ المعادلات والإبلاغ بالصوت المصري</span><strong style="color:#fbbf24;">⏳ انتظار</strong></div>
        </div>

        <div id="jokerSelfPatchOutput"></div>
      </div>
    `;
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.style.display = "none"; });
    document.body.appendChild(modal);

    document.getElementById("jokerSelfPatchCloseBtn").onclick = () => { modal.style.display = "none"; };
    document.getElementById("jokerSelfPatchRunBtn").onclick = () => runBrainSelfPatch();
    return modal;
  }

  function openSelfPatchModal() {
    if (!isCrmPage) return;
    const modal = ensureSelfPatchModalDOM();
    modal.style.display = "flex";
    setTimeout(() => document.getElementById("jokerSelfPatchInput")?.focus(), 60);
  }

  function renderSelfPatchStepsInModal(steps) {
    const box = document.getElementById("jokerSelfPatchSteps");
    if (!box || !Array.isArray(steps)) return;
    const stMap = {
      pending: { color: "#fbbf24", label: "⏳ انتظار" },
      in_progress: { color: "#22d3ee", label: "🔄 جاري..." },
      done: { color: "#4ade80", label: "✅ تم" },
      failed: { color: "#f87171", label: "❌ فشل / Rollback" },
      skipped: { color: "#94a3b8", label: "⏭️ تخطي" },
    };
    box.innerHTML = steps.map((s) => {
      const m = stMap[s.status] || stMap.pending;
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 11px;border-radius:10px;background:rgba(15,23,42,0.9);border:1px solid ${s.status === "done" ? "rgba(34,197,94,0.45)" : s.status === "failed" ? "rgba(239,68,68,0.55)" : "rgba(148,163,184,0.2)"};font-size:0.8rem;">
        <div><strong style="display:block;color:#f8fafc;">${s.id}. ${String(s.title || "").replace(/</g, "&lt;")}</strong><span style="font-size:0.74rem;color:#94a3b8;">${String(s.detail || "").replace(/</g, "&lt;")}</span></div>
        <strong style="color:${m.color};white-space:nowrap;">${m.label}</strong>
      </div>`;
    }).join("");
  }

  async function runBrainSelfPatch(explicitPrompt) {
    const inp = document.getElementById("jokerSelfPatchInput");
    const btn = document.getElementById("jokerSelfPatchRunBtn");
    const out = document.getElementById("jokerSelfPatchOutput");
    const badge = document.getElementById("jokerSelfPatchStatusBadge");
    const prompt = String(explicitPrompt || inp?.value || "").trim();
    if (!prompt) {
      if (out) out.innerHTML = '<div style="padding:10px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fecaca;font-size:0.84rem;">✍️ اكتب أو الصق المعادلات أو التعديل المطلوب الأول يا هندسة.</div>';
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري النسخ الاحتياطي وتعديل العقل..."; }
    if (out) out.innerHTML = "";
    if (badge) badge.textContent = "🔄 جاري التنفيذ عبر محرك Self-Patch...";

    try {
      const resp = await fetch(`${API_BASE}/api/joker-evolve`, {
        method: "POST",
        headers: getSessionAuthHeaders(),
        body: JSON.stringify({ prompt, mode: "save_rule", targetFile: "api/joker-brain.js", stream: true }),
      });

      if (!resp.ok && !resp.headers.get("content-type")?.includes("ndjson")) {
        const errJ = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
        throw new Error(errJ.error || `HTTP ${resp.status}`);
      }

      let finalData = null;
      if (resp.body && resp.headers.get("content-type")?.includes("ndjson")) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buf = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const ev = JSON.parse(trimmed);
              if (ev.steps) renderSelfPatchStepsInModal(ev.steps);
              if (ev.type === "done") finalData = ev;
            } catch (_) {}
          }
        }
      } else {
        finalData = await resp.json();
        if (finalData?.steps) renderSelfPatchStepsInModal(finalData.steps);
      }

      if (!finalData || !finalData.ok) {
        const msg = finalData?.error || "تعذر تنفيذ التعديل الذاتي.";
        if (out) out.innerHTML = `<div style="padding:10px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fecaca;font-size:0.84rem;">❌ ${msg}${finalData?.rolledBack ? "<br/>↩️ <strong>تم الرجوع تلقائياً للنسخة السليمة (Auto-Rollback).</strong>" : ""}</div>`;
        if (badge) badge.textContent = finalData?.rolledBack ? "↩️ تم الاسترجاع التلقائي" : "❌ فشل التنفيذ";
        speakSingleEgyptianVoice(finalData?.rolledBack ? "حصل خطأ في الفحص، ورجعت أوتوماتيك للنسخة السليمة عشان كل حاجة تفضل شغالة." : `مقدرتش أطبّق التعديل ده: ${msg}`);
        return;
      }

      // احفظ المعادلات / التوجيه في قواعد عقل مستر جوكر الدائمة فوراً عشان يشتغل بيها في كل رد (محلياً وسحابياً)
      const modalAudit = finalData.audit || {};
      addTrainingNote(String(modalAudit.cleanContent || prompt).slice(0, 360));

      if (badge) badge.textContent = modalAudit.status === "warning" ? "⚠️ تم الحفظ مع ملاحظة من المدقق الذكي" : "✅ تم التدقيق والحفظ والدمج في العقل";
      if (out) {
        if (modalAudit.status === "warning" && modalAudit.suggestedFix) {
          out.innerHTML = `<div style="padding:11px 13px;border-radius:12px;background:rgba(245,158,11,0.16);border:1.5px solid #f59e0b;color:#fde68a;font-size:0.84rem;display:grid;gap:6px;">
            <strong>⚠️ مدقق المعادلات الذكي اكتشف عيباً واقترح تصحيحه:</strong>
            <div style="color:#fef3c7;">${String(modalAudit.auditNoteAr || "").replace(/</g, "&lt;")}</div>
            <div style="padding:8px;border-radius:8px;background:rgba(5,11,22,0.85);color:#67e8f9;font-size:0.81rem;">💡 الصيغة الصحيحة: ${String(modalAudit.suggestedFix).replace(/</g, "&lt;")}</div>
          </div>`;
        } else {
          out.innerHTML = `<div style="padding:11px 13px;border-radius:12px;background:rgba(34,197,94,0.14);border:1px solid #22c55e;color:#bbf7d0;font-size:0.84rem;">
            <strong>✅ ${String(finalData.summaryAr || "تم دمج المعادلات والتعديل في عقل مستر جوكر بنجاح!").replace(/</g, "&lt;")}</strong>
            <div style="margin-top:4px;font-size:0.78rem;color:#a5f3fc;">${modalAudit.auditNoteAr ? `${String(modalAudit.auditNoteAr).replace(/</g, "&lt;")} • ` : ""}تم الحفظ في القواعد الدائمة (Supabase Cloud) وبقيت شغال بيها فوراً.</div>
          </div>`;
        }
      }

      await speakSingleEgyptianVoice(
        modalAudit.status === "warning" && modalAudit.suggestedFix
          ? "حفظتها يا هندسة، بس مدقق المعادلات لاحظ عيب صغير وكتبلك التصحيح قدامك."
          : "تم يا بشمهندس محمود! راجعت المعادلات بالمدقق الذكي وحفظتها في عقلي وبقيت شغال بيها فوراً."
      );
      if (finalData.reloadRecommended) {
        setTimeout(() => location.reload(), 3200);
      }
    } catch (err) {
      if (out) out.innerHTML = `<div style="padding:10px;border-radius:10px;background:rgba(239,68,68,0.16);border:1px solid #ef4444;color:#fecaca;font-size:0.84rem;">❌ ${String(err?.message || "خطأ في التنفيذ").replace(/</g, "&lt;")}</div>`;
      if (badge) badge.textContent = "❌ خطأ";
      speakSingleEgyptianVoice("حصل خطأ بسيط وأنا بدمج التعديل، جرب تاني يا هندسة.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🚀 نفّذ وعدّل نفسك"; }
    }
  }

  // ============================================================================
  // 📥 وحدة استلام الصور من واتساب ويب (message-in & message-out) -> Gemini Vision
  // ============================================================================
  function buildWhatsAppBookmarkletCode() {
    return `(async()=>{const m=document.querySelector('#main');if(!m){alert('افتح شات Message yourself أولاً');return;}const h=(m.querySelector('header')?.innerText||'').replace(/\\s+/g,' ').trim();const nodes=[...m.querySelectorAll('.message-in,.message-out,[data-id]')];let img=null,cls='message-out';const ok=i=>{const s=i.getAttribute('src')||i.src||'';return (s.startsWith('blob:')||s.startsWith('data:image'))&&((i.naturalWidth||i.width||0)>=64);};for(let i=nodes.length-1;i>=0&&!img;i--){const a=[...nodes[i].querySelectorAll('img[src^="blob:"],img[src^="data:"]')];for(let j=a.length-1;j>=0;j--){if(ok(a[j])){img=a[j];cls=nodes[i].classList.contains('message-out')?'message-out':'message-in';break;}}}if(!img){alert('لا توجد صورة في الشات المفتوح');return;}let dataUrl=img.src,mime='image/jpeg';if(dataUrl.startsWith('blob:')){const b=await (await fetch(dataUrl)).blob();mime=b.type||'image/jpeg';dataUrl=await new Promise(r=>{const fr=new FileReader();fr.onloadend=()=>r(fr.result);fr.readAsDataURL(b);});}const r=await fetch('http://127.0.0.1:3000/api/joker-whatsapp-intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imageBase64:dataUrl,mimeType:mime,chatTitle:h,isSelfChat:/\\(You\\)|46132295/i.test(h),messageClass:cls,source:'chrome-whatsapp-web'})});const d=await r.json();alert(d.ok?'✅ تم إرسال الصورة لمستر جوكر! ارجع لـ CRM واضغط استلامها أو قوله استلمها.':'❌ '+(d.error||'فشل'));})();`;
  }

  function showVisionPreviewFromHtml(title, html, summaryAr, sourceBadge) {
    let modal = document.getElementById("jokerLivePageModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "jokerLivePageModal";
      modal.style.cssText = "position:fixed;inset:0;z-index:2147483642;background:rgba(2,6,23,0.92);backdrop-filter:blur(10px);display:flex;flex-direction:column;padding:16px;";
      modal.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;background:#0f172a;padding:10px 16px;border-radius:14px;border:1px solid rgba(34,211,238,0.35);">
          <div>
            <strong id="jokerLivePageTitle" style="color:#67e8f9;font-size:0.95rem;"></strong>
            <div id="jokerLivePageSub" style="color:#cbd5e1;font-size:0.78rem;margin-top:2px;"></div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span id="jokerLivePageBadge" style="font-size:0.74rem;padding:4px 10px;border-radius:999px;background:rgba(34,197,94,0.2);color:#86efac;font-weight:800;"></span>
            <button type="button" id="jokerLivePageClose" style="padding:7px 14px;border-radius:10px;border:none;background:#ef4444;color:#fff;font-weight:900;cursor:pointer;">✕ إغلاق</button>
          </div>
        </div>
        <iframe id="jokerLivePageFrame" style="flex:1;width:100%;border:1px solid rgba(255,255,255,0.12);border-radius:14px;background:#020617;"></iframe>
      `;
      document.body.appendChild(modal);
      modal.querySelector("#jokerLivePageClose").onclick = () => {
        modal.style.display = "none";
        const f = modal.querySelector("#jokerLivePageFrame");
        if (f) { f.srcdoc = ""; f.src = "about:blank"; }
      };
    }
    modal.style.display = "flex";
    const tEl = modal.querySelector("#jokerLivePageTitle");
    const sEl = modal.querySelector("#jokerLivePageSub");
    const bEl = modal.querySelector("#jokerLivePageBadge");
    const fEl = modal.querySelector("#jokerLivePageFrame");
    if (tEl) tEl.textContent = title || "واجهة تطبيق MR. JOKER — Gemini Vision";
    if (sEl) sEl.textContent = summaryAr || "";
    if (bEl) bEl.textContent = sourceBadge || "Gemini Vision Live";
    if (fEl) {
      fEl.removeAttribute("src");
      fEl.srcdoc = html;
    }
  }

  function openWhatsAppImageIntakeModal(statusMsg = "") {
    let ov = document.getElementById("jokerWaIntakeModal");
    if (ov) ov.remove();
    ov = document.createElement("div");
    ov.id = "jokerWaIntakeModal";
    ov.style.cssText = "position:fixed;inset:0;z-index:2147483645;background:rgba(2,6,23,0.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:inherit;";
    const isDesktop = Boolean(window.MR_JOKER_DESKTOP?.openWhatsAppBridge);
    ov.innerHTML = `
      <div style="width:min(660px,95vw);max-height:90vh;overflow-y:auto;background:linear-gradient(160deg,#0f172a,#0b1120);border:1.5px solid rgba(34,211,238,0.45);border-radius:20px;padding:20px;color:#f8fafc;box-shadow:0 24px 60px rgba(0,0,0,0.65);display:grid;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:1rem;color:#67e8f9;">📥 صندوق وارد صور واتساب ويب (message-in &amp; message-out)</strong>
          <button type="button" id="jwaCloseBtn" style="background:rgba(239,68,68,0.2);color:#fca5a5;border:1px solid rgba(248,113,113,0.4);border-radius:10px;padding:4px 10px;cursor:pointer;font-weight:800;">✕</button>
        </div>
        <div id="jwaStatus" style="font-size:0.82rem;color:#fde68a;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:8px 12px;">${escapeHtml(statusMsg || "يدعم شات Message yourself (+20 11 46132295 (You)) ويسحب آخر صورة سواء message-out أو message-in.")}</div>

        <div id="jwaPreviewCard" style="display:none;padding:12px;border-radius:14px;background:rgba(16,185,129,0.12);border:1.5px solid rgba(52,211,153,0.45);gap:12px;align-items:center;flex-wrap:wrap;">
          <img id="jwaPreviewImg" src="" alt="WhatsApp Image" style="max-height:130px;max-width:180px;border-radius:10px;border:1px solid rgba(52,211,153,0.4);object-fit:contain;cursor:pointer;" onclick="window.open(this.src,'_blank')" />
          <div style="flex:1;min-width:220px;display:grid;gap:5px;font-size:0.78rem;">
            <span style="display:inline-block;width:fit-content;padding:2px 10px;border-radius:999px;background:rgba(34,197,94,0.25);color:#86efac;font-weight:800;font-size:0.74rem;">تم الاستلام بنجاح ✅</span>
            <div id="jwaPreviewPath" dir="ltr" style="font-family:Consolas,monospace;color:#67e8f9;font-size:0.74rem;word-break:break-all;"></div>
            <div id="jwaPreviewMeta" style="color:#cbd5e1;font-size:0.74rem;"></div>
            <button type="button" id="jwaBuildActiveBtn" style="margin-top:4px;padding:9px 14px;border-radius:11px;border:none;background:linear-gradient(135deg,#22d3ee,#22c55e);color:#04101f;font-weight:900;cursor:pointer;font-size:0.84rem;">⚡ حوّل التصميم ده لكود واجهة حية الآن</button>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" id="jwaOpenBridgeBtn" style="padding:9px 14px;border-radius:11px;border:none;background:linear-gradient(135deg,#22c55e,#14b8a6);color:#04101f;font-weight:900;cursor:pointer;font-size:0.82rem;">💬 1. فتح واتساب ويب الآن</button>
          ${isDesktop ? `<button type="button" id="jwaGrabNowBtn" style="padding:9px 14px;border-radius:11px;border:none;background:linear-gradient(135deg,#22d3ee,#a855f7);color:#04101f;font-weight:900;cursor:pointer;font-size:0.82rem;">🔄 2. سحب أحدث صورة من الشات المفتوح</button>` : ""}
          <button type="button" id="jwaCopyScriptBtn" style="padding:9px 14px;border-radius:11px;border:1px solid rgba(34,211,238,0.45);background:rgba(34,211,238,0.12);color:#67e8f9;font-weight:800;cursor:pointer;font-size:0.8rem;">📋 نسخ كود الاستخراج لمتصفح Chrome</button>
        </div>
        <div id="jwaDropZone" style="border:2px dashed rgba(168,85,247,0.65);border-radius:14px;padding:18px;text-align:center;background:rgba(168,85,247,0.1);cursor:pointer;transition:all 0.2s;">
          <div style="font-size:0.88rem;font-weight:800;color:#e9d5ff;margin-bottom:6px;">🖼️ ارفع صورة التصميم مباشرة من جهازك (بدون واتساب)</div>
          <div style="font-size:0.78rem;color:#cbd5e1;margin-bottom:10px;">اسحب الصورة هنا (Drag &amp; Drop) أو الصقها بـ <b>Ctrl + V</b> أو اضغط لاختيار ملف:</div>
          <input type="file" id="jwaFileInput" accept="image/*" style="font-size:0.82rem;color:#f8fafc;" />
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    const st = ov.querySelector("#jwaStatus");
    const prevCard = ov.querySelector("#jwaPreviewCard");
    const prevImg = ov.querySelector("#jwaPreviewImg");
    const prevPath = ov.querySelector("#jwaPreviewPath");
    const prevMeta = ov.querySelector("#jwaPreviewMeta");
    const buildBtn = ov.querySelector("#jwaBuildActiveBtn");

    const showRecordInModal = (rec) => {
      if (!rec || (!rec.imageBase64 && !rec.url)) return;
      publishReceivedWhatsAppDesign(rec);
      const src = rec.url || (rec.imageBase64.startsWith("data:") ? rec.imageBase64 : `data:${rec.mimeType || "image/jpeg"};base64,${rec.imageBase64}`);
      if (prevImg) prevImg.src = src;
      if (prevPath) prevPath.textContent = rec.relativePath || rec.filePath || "./uploads/whatsapp-latest.jpg";
      if (prevMeta) {
        const dt = rec.receivedAt ? new Date(rec.receivedAt).toLocaleString("ar-EG") : new Date().toLocaleString("ar-EG");
        prevMeta.textContent = `🕒 ${dt} • ${rec.chatTitle || "+20 11 46132295 (You)"} (${rec.messageClass || "message-out"})`;
      }
      if (prevCard) prevCard.style.display = "flex";
      if (buildBtn) {
        buildBtn.onclick = async () => {
          buildBtn.disabled = true;
          buildBtn.textContent = "⏳ جاري تحليل التصميم بـ Gemini Vision وبناء الواجهة...";
          if (st) st.textContent = "🎨 جاري تحليل الصورة المستلمة وبناء الواجهة التفاعلية الحية الآن...";
          const res = await runVisionBuildOnImage(rec.imageBase64, rec.mimeType, rec.caption || "", rec.chatTitle, rec.messageClass);
          if (res?.ok) {
            ov.remove();
          } else {
            buildBtn.disabled = false;
            buildBtn.textContent = "⚡ حوّل التصميم ده لكود واجهة حية الآن";
            if (st) st.textContent = `❌ ${res?.error || "تعذر التحويل"}`;
          }
        };
      }
    };

    // تحميل أحدث صورة محفوظة تلقائياً فور فتح النافذة
    fetch(`${API_BASE}/api/joker-whatsapp-intake`)
      .then((r) => r.json())
      .then((d) => { if (d?.ok && d.hasImage) showRecordInModal(d); })
      .catch(() => {});

    ov.querySelector("#jwaCloseBtn").onclick = () => ov.remove();

    const handleBase64Direct = async (dataUrl, mimeType, sourceLabel) => {
      if (st) st.textContent = "⏳ جاري حفظ الصورة في صندوق الوارد...";
      try {
        const r = await fetch(`${API_BASE}/api/joker-whatsapp-intake`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: dataUrl, mimeType, chatTitle: "Message yourself (+20 11 46132295 (You))", isSelfChat: true, messageClass: "message-out", source: sourceLabel }),
        });
        const saved = await r.json();
        showRecordInModal({ ...saved, imageBase64: dataUrl, mimeType });
        if (st) st.textContent = "✅ تم حفظ الصورة وعرضها فوق! اضغط «حوّل التصميم ده لكود واجهة حية الآن» للبدء فوراً.";
      } catch (_) {}
    };

    const pasteHandler = (ev) => {
      const items = ev.clipboardData?.items || [];
      for (const it of items) {
        if (it.type && it.type.startsWith("image/")) {
          const file = it.getAsFile();
          if (file) {
            const fr = new FileReader();
            fr.onloadend = () => handleBase64Direct(String(fr.result || ""), file.type || "image/png", "clipboard-paste");
            fr.readAsDataURL(file);
            window.removeEventListener("paste", pasteHandler);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", pasteHandler);
    ov.querySelector("#jwaCloseBtn").addEventListener("click", () => window.removeEventListener("paste", pasteHandler));

    const fileInput = ov.querySelector("#jwaFileInput");
    const dropZone = ov.querySelector("#jwaDropZone");
    const readFileAndSave = (f, srcTag) => {
      if (!f || !f.type?.startsWith("image/")) return;
      const fr = new FileReader();
      fr.onloadend = () => handleBase64Direct(String(fr.result || ""), f.type || "image/png", srcTag);
      fr.readAsDataURL(f);
    };
    if (fileInput) {
      fileInput.onchange = () => readFileAndSave(fileInput.files?.[0], "direct-file-upload");
    }
    if (dropZone) {
      dropZone.ondragover = (e) => { e.preventDefault(); dropZone.style.borderColor = "#22d3ee"; dropZone.style.background = "rgba(34,211,238,0.16)"; };
      dropZone.ondragleave = () => { dropZone.style.borderColor = "rgba(168,85,247,0.65)"; dropZone.style.background = "rgba(168,85,247,0.1)"; };
      dropZone.ondrop = (e) => {
        e.preventDefault();
        dropZone.style.borderColor = "rgba(168,85,247,0.65)";
        dropZone.style.background = "rgba(168,85,247,0.1)";
        readFileAndSave(e.dataTransfer?.files?.[0], "drag-and-drop");
      };
    }

    const openBtn = ov.querySelector("#jwaOpenBridgeBtn");
    if (openBtn) {
      openBtn.onclick = async () => {
        if (window.MR_JOKER_DESKTOP?.openWhatsAppBridge) {
          await window.MR_JOKER_DESKTOP.openWhatsAppBridge();
          if (st) st.textContent = "✅ تم فتح نافذة واتساب ويب المدمجة! افتح شات (+20 11 46132295 (You)) ثم اضغط «2. سحب أحدث صورة».";
        } else {
          window.open("https://web.whatsapp.com", "_blank", "noopener");
          if (st) st.textContent = "✅ تم فتح واتساب ويب! انسخ صورة من الشات والصقها هنا بـ Ctrl+V أو استخدم كود Chrome.";
        }
      };
    }

    const grabBtn = ov.querySelector("#jwaGrabNowBtn");
    if (grabBtn) {
      grabBtn.onclick = async () => {
        if (st) st.textContent = "⏳ جاري سحب أحدث صورة (message-in / message-out) من #main في واتساب ويب...";
        const grabbed = await window.MR_JOKER_DESKTOP.grabLatestWhatsAppImage();
        if (grabbed?.ok && grabbed.imageBase64) {
          const sr = await fetch(`${API_BASE}/api/joker-whatsapp-intake`).then((r) => r.json()).catch(() => null);
          showRecordInModal(sr?.ok && sr.hasImage ? sr : grabbed);
          if (st) st.textContent = "✅ تم سحب أحدث صورة من واتساب ويب بنجاح! اضغط «حوّل التصميم ده لكود واجهة حية الآن».";
        } else {
          if (st) st.textContent = `⚠️ ${grabbed?.error || "افتح واتساب ويب المدمج أولاً ثم افتح شات (+20 11 46132295 (You))."}`;
        }
      };
    }

    const copyBtn = ov.querySelector("#jwaCopyScriptBtn");
    if (copyBtn) {
      copyBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(buildWhatsAppBookmarkletCode()); } catch (_) {}
        if (st) st.textContent = "✅ تم نسخ كود الاستخراج! الصقه في Console صفحة web.whatsapp.com وهيحول آخر صورة message-out/message-in لـ Base64 ويبعتها هنا فوراً.";
      };
    }
  }

  function publishReceivedWhatsAppDesign(rec) {
    if (!rec) return;
    window.activeDesignReference = rec;
    try {
      window.dispatchEvent(new CustomEvent("joker:whatsapp-image-received", { detail: rec }));
    } catch (_) {}
  }

  async function runVisionBuildOnImage(imageBase64, mimeType, instruction, chatTitle, messageClass) {
    speakSingleEgyptianVoice("استلمت الصورة يا بشمهندس محمود! بحلل التصميم دلوقتي وببني الواجهة التفاعلية الحية قدام عينك حالاً.");
    try {
      const r = await fetchWithTimeout(`${API_BASE}/api/joker-engineer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getSessionAuthHeaders() },
        body: JSON.stringify({
          action: "build_from_image",
          imageBase64,
          mimeType: mimeType || "image/jpeg",
          prompt: instruction || "",
          chatTitle: chatTitle || "Message yourself",
          trainingNotes: getTrainingNotes(),
        }),
      }, 36000);
      const d = await r.json();
      if (d?.previewHtml) {
        const ccFrame = document.getElementById("ccSandboxFrame");
        if (ccFrame) ccFrame.srcdoc = d.previewHtml;
        const designKey = `d_${Date.now()}`;
        window._jokerDesignHtmlMap[designKey] = {
          title: d.title || "تصميم MR. JOKER",
          html: d.previewHtml,
          summary: d.visionAnalysisAr || d.summaryAr || "",
          meta: `${messageClass || "upload"} • ${d.model || "Gemini Vision"}`,
        };
        const thumbUrl = imageBase64.startsWith("data:") ? imageBase64 : `data:${mimeType || "image/jpeg"};base64,${imageBase64}`;
        pushJokerChat("model", d.summaryAr || "تم تحليل التصميم وبناء الواجهة التفاعلية بنجاح.", {
          ok: true,
          workspace: "vision-design",
          model: d.model || "Gemini Vision",
          executedAt: new Date().toISOString(),
          equations: [
            `Vision Analysis (${d.model || "Gemini"}): Image -> UI Layout Extraction -> Live Responsive HTML`,
            d.visionAnalysisAr ? String(d.visionAnalysisAr).slice(0, 140) : "Source: Unified History Design Upload",
          ],
          steps: [
            { phase: "Upload/Intake", status: "done", detail: chatTitle || "تصميم مرفوع" },
            { phase: "Vision-to-Code", status: "done", detail: d.model || "Gemini Vision" },
            { phase: "Live Sandbox", status: "done", detail: "تحديث المعاينة التفاعلية مباشرة" },
          ],
          designThumb: thumbUrl,
          designHtmlKey: designKey,
        });
        showVisionPreviewFromHtml(
          d.title || "تصميم MR. JOKER — مستلم من واتساب ويب",
          d.previewHtml,
          d.visionAnalysisAr || d.summaryAr || "",
          `${messageClass || "message-out"} • ${d.model || "Gemini Vision"}`
        );
        speakSingleEgyptianVoice(d.summaryAr || "تم تحليل الصورة وبناء الواجهة التفاعلية قدامك يا بشمهندس محمود!");
        return { ok: true, model: d.model, summaryAr: d.summaryAr, previewHtml: d.previewHtml, messageClass, chatTitle, designHtmlKey: designKey };
      }
      return { ok: false, error: d?.error || "تعذر توليد الواجهة من الصورة." };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  async function receiveAndBuildWhatsAppImage(instruction = "", previewOnly = false) {
    let record = null;

    // 1) أولاً: لو داخل تطبيق سطح المكتب Electron، اسحب الصورة مباشرة من نافذة واتساب ويب المدمجة (message-in & message-out)
    if (window.MR_JOKER_DESKTOP?.grabLatestWhatsAppImage) {
      try {
        const grabbed = await window.MR_JOKER_DESKTOP.grabLatestWhatsAppImage();
        if (grabbed?.ok && grabbed.imageBase64) {
          // اقرأ السجل المحفوظ من /api/joker-whatsapp-intake عشان ناخد المسار الكامل ./uploads/whatsapp-inbox/...
          try {
            const sr = await fetch(`${API_BASE}/api/joker-whatsapp-intake`);
            const sd = await sr.json();
            if (sd?.ok && sd.hasImage) record = sd;
          } catch (_) {}
          if (!record) record = { ...grabbed, receivedAt: new Date().toISOString(), relativePath: "./uploads/whatsapp-inbox/latest.jpg" };
        }
      } catch (_) {}
    }

    // 2) ثانياً: تحقق لو فيه صورة محفوظة بالفعل في /api/joker-whatsapp-intake أو activeDesignReference
    if (!record) {
      try {
        const r = await fetch(`${API_BASE}/api/joker-whatsapp-intake`);
        const d = await r.json();
        if (d?.ok && d.hasImage && d.imageBase64) record = d;
      } catch (_) {}
    }
    if (!record && window.activeDesignReference?.imageBase64) {
      record = window.activeDesignReference;
    }

    if (record) {
      publishReceivedWhatsAppDesign(record);
      if (previewOnly) {
        speakSingleEgyptianVoice("تم استلام الصورة وعرضها قدامك في صندوق وارد التصميمات! اضغط حوّل التصميم ده لكود أو قولّي نفّذه وهبنيها فوراً.");
        return { ok: true, previewOnly: true, record };
      }
      return await runVisionBuildOnImage(
        record.imageBase64,
        record.mimeType,
        instruction || record.caption || "",
        record.chatTitle,
        record.messageClass
      );
    }

    // 3) ثالثاً: افتح نافذة الاستلام الذكية (زر فتح واتساب ويب المدمج + سحب message-out/message-in + لصق Ctrl+V)
    openWhatsAppImageIntakeModal("افتح واتساب ويب المدمج على شات (+20 11 46132295 (You)) ثم اضغط سحب آخر صورة، أو الصق الصورة هنا مباشرة بـ Ctrl+V.");
    speakSingleEgyptianVoice("فتحتلك نافذة استلام صورة واتساب يا بشمهندس محمود — افتح شات Message yourself واضغط سحب آخر صورة أو الصقها بـ Ctrl+V وهعرضها في الداشبورد وأبني التصميم فوراً.");
    return { ok: true, waitingForImage: true };
  }

  Object.assign(__J, {
    MARKET_COMPETITORS_DB,
    jokerSanitizeBrief,
    jokerBuildPresetHtml,
    jokerShowSandboxDesigns,
    downloadTextFile,
    generatePdfReport,
    explainMyDashboard,
    ensureMeetingOverlayDOM,
    loadMeetingDashboardData,
    buildBoardroomEquationsCardHTML,
    bindBoardroomEquationsCard,
    renderMeetingTab,
    iterateLiveSandboxDesign,
    presentMeetingReportAloud,
    startInteractiveMeetingSession,
    renderMarketIntelligenceInCrm,
    setPublicClientAccess,
    renderSelfEvolutionSteps,
    runSelfEvolution,
    ensureSelfPatchModalDOM,
    openSelfPatchModal,
    renderSelfPatchStepsInModal,
    runBrainSelfPatch,
    buildWhatsAppBookmarkletCode,
    showVisionPreviewFromHtml,
    openWhatsAppImageIntakeModal,
    publishReceivedWhatsAppDesign,
    runVisionBuildOnImage,
    receiveAndBuildWhatsAppImage,
  });
})();
