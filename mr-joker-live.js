/**
 * ============================================================================
 * 🃏 MR. JOKER — Autonomous Human Executive, Market Analyst & Systems Architect
 * منظومة المهندس محمود قطب (Mahmoud Qutb — Systems Developer)
 * ----------------------------------------------------------------------------
 * - عامل بشري حي متحرك على الشاشة (يرمش، يتتبع الماوس، ويحرك الفم مع الصوت)
 * - نبرة صوت مصرية موحدة 100% بدون أي تداخل
 * - يقرأ الشاشة تلقائياً، يحلل أسعار المنافسين ومواقعهم لكل تخصص، يفحص أي لاندينج بيج، ويصمم الأنظمة
 * - تحكم كامل للمهندس محمود قطب في تفعيله أو إضافته لأي عميل
 * ============================================================================
 */
(function () {
  if (typeof window !== "undefined" && typeof window.activeTtsAudio === "undefined") {
    window.activeTtsAudio = null;
  }
  if (window.MrJokerLiveEngine) return;

  const CFG = window.SITE_CONFIG || {};
  const DEFAULT_SB_URL = (CFG.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
  const DEFAULT_SB_KEY =
    CFG.SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

  const isCrmPage = /crm\.html|\/crm/i.test(location.pathname);
  const isLandingPage = /landing\.html|\/landing/i.test(location.pathname);
  const CLOUD_ORIGIN = "https://mahmoud-qutb-systems.vercel.app";
  const API_BASE = location.protocol === "file:" ? CLOUD_ORIGIN : "";
  const SITE_ORIGIN = location.protocol === "file:" ? CLOUD_ORIGIN : location.origin;
  const CLIENT_ENABLED_KEY = "mq_joker_enabled_for_public_clients";
  const TRAINING_NOTES_KEY = "mq_joker_training_notes";
  const CHAT_HISTORY_KEY = "mq_joker_chat_history";

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHttpUrl(url) {
    const s = String(url || "").trim();
    return /^https?:\/\//i.test(s) ? s : "#";
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const extSignal = options && options.signal;
    const onExtAbort = () => { try { controller.abort(); } catch (_) {} };
    try { if (extSignal) { if (extSignal.aborted) controller.abort(); else extSignal.addEventListener("abort", onExtAbort, { once: true }); } } catch (_) {}
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      try { if (extSignal) extSignal.removeEventListener("abort", onExtAbort); } catch (_) {}
    }
  }

  // يظهر مستر جوكر تلقائياً على الـ CRM وعلى الويب سايت بالكامل (ولا يعمل داخل iframe لمنع تضارب الأصوات)
  function isAllowedOnCurrentPage(forceMount = false) {
    const params = new URLSearchParams(location.search || "");
    if (params.get("joker") === "0") return false;
    try {
      if (window.self !== window.top && params.get("allowIframe") !== "1") return false;
    } catch (_) {
      return false;
    }
    if (forceMount || isCrmPage) return true;
    if (params.get("joker") === "1") return true;
    try {
      return localStorage.getItem(CLIENT_ENABLED_KEY) !== "false";
    } catch (_) {
      return true;
    }
  }

  // ==========================================================================
  // بديل Electron-Safe لدوال prompt() و confirm() (Custom HTML Glass Modal)
  // ==========================================================================
  function jokerCustomPrompt(message, defaultValue = "", placeholder = "") {
    return new Promise((resolve) => {
      const existing = document.getElementById("jokerElectronModal");
      if (existing) existing.remove();
      const backdrop = document.createElement("div");
      backdrop.id = "jokerElectronModal";
      backdrop.style.cssText =
        "position:fixed;inset:0;z-index:2147483647;background:rgba(2,6,23,0.78);backdrop-filter:blur(10px);display:grid;place-items:center;padding:16px;direction:rtl;font-family:'Cairo','IBM Plex Sans Arabic',sans-serif;";
      backdrop.innerHTML = `
        <div style="width:100%;max-width:460px;background:#0c172a;border:1.5px solid rgba(34,211,238,0.5);border-radius:18px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.8);display:grid;gap:12px;color:#f8fafc;">
          <strong style="color:#22d3ee;font-size:0.96rem;">🃏 مستر جوكر — إدخال سريع</strong>
          <div style="font-size:0.86rem;color:#cbd5e1;line-height:1.6;">${String(message || "").replace(/</g, "&lt;")}</div>
          <input id="jokerElectronInput" type="text" style="width:100%;padding:10px 12px;border-radius:11px;border:1px solid rgba(34,211,238,0.45);background:#050b16;color:#fff;font-family:inherit;font-size:0.88rem;outline:none;" />
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
            <button type="button" id="jokerElectronCancel" style="padding:8px 16px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:#cbd5e1;font-family:inherit;font-weight:700;cursor:pointer;">إلغاء</button>
            <button type="button" id="jokerElectronOk" style="padding:8px 18px;border-radius:10px;border:none;background:linear-gradient(135deg,#22d3ee,#818cf8);color:#04101f;font-family:inherit;font-weight:900;cursor:pointer;">تأكيد ✓</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
      const inp = document.getElementById("jokerElectronInput");
      inp.value = String(defaultValue ?? "");
      if (placeholder) inp.placeholder = placeholder;
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
      const done = (val) => { backdrop.remove(); resolve(val); };
      document.getElementById("jokerElectronOk").onclick = () => done(inp.value);
      document.getElementById("jokerElectronCancel").onclick = () => done(null);
      backdrop.onclick = (e) => { if (e.target === backdrop) done(null); };
      inp.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); done(inp.value); }
        if (e.key === "Escape") { e.preventDefault(); done(null); }
      };
    });
  }

  function jokerCustomConfirm(message) {
    return new Promise((resolve) => {
      const existing = document.getElementById("jokerElectronModal");
      if (existing) existing.remove();
      const backdrop = document.createElement("div");
      backdrop.id = "jokerElectronModal";
      backdrop.style.cssText =
        "position:fixed;inset:0;z-index:2147483647;background:rgba(2,6,23,0.78);backdrop-filter:blur(10px);display:grid;place-items:center;padding:16px;direction:rtl;font-family:'Cairo','IBM Plex Sans Arabic',sans-serif;";
      backdrop.innerHTML = `
        <div style="width:100%;max-width:430px;background:#0c172a;border:1.5px solid rgba(245,158,11,0.55);border-radius:18px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.8);display:grid;gap:14px;color:#f8fafc;">
          <strong style="color:#fbbf24;font-size:0.96rem;">⚠️ تأكيد الإجراء</strong>
          <div style="font-size:0.88rem;color:#e2e8f0;line-height:1.6;">${String(message || "").replace(/</g, "&lt;")}</div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" id="jokerElectronNo" style="padding:8px 16px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:#cbd5e1;font-family:inherit;font-weight:700;cursor:pointer;">إلغاء</button>
            <button type="button" id="jokerElectronYes" style="padding:8px 18px;border-radius:10px;border:none;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-family:inherit;font-weight:900;cursor:pointer;">نعم، نفّذ ✓</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
      const done = (v) => { backdrop.remove(); resolve(v); };
      document.getElementById("jokerElectronYes").onclick = () => done(true);
      document.getElementById("jokerElectronNo").onclick = () => done(false);
      backdrop.onclick = (e) => { if (e.target === backdrop) done(false); };
    });
  }
  window.jokerCustomPrompt = jokerCustomPrompt;
  window.jokerCustomConfirm = jokerCustomConfirm;

  // تجاوز عام آمن لـ Electron حتى لا يرمي أي كود ديناميكي "prompt() is not supported" أبداً
  (function installElectronDialogGuard() {
    if (window.__mqElectronDialogGuarded) return;
    window.__mqElectronDialogGuarded = true;
    const isElectron = /Electron/i.test(navigator.userAgent || "");
    const origPrompt = typeof window.prompt === "function" ? window.prompt.bind(window) : null;
    const origConfirm = typeof window.confirm === "function" ? window.confirm.bind(window) : null;
    window.prompt = function (msg, defVal) {
      if (!isElectron && origPrompt) {
        try { return origPrompt(msg, defVal); } catch (_) {}
      }
      jokerCustomPrompt(String(msg || "أدخل القيمة:"), String(defVal ?? ""));
      return defVal !== undefined ? String(defVal) : "";
    };
    window.confirm = function (msg) {
      if (!isElectron && origConfirm) {
        try { return origConfirm(msg); } catch (_) {}
      }
      return true;
    };
  })();

  // ==========================================================================
  // محرك البصمة الصوتية الفيزيائية (مفصول في js/joker-voiceprint.js لتسريع التحميل وتقليل استهلاك الرامات)
  // ==========================================================================
  const VOICEPRINT_STORAGE_KEY = "mq_owner_voiceprint_v2";
  let _cachedOwnerVoiceprint = null;
  let _liveVoiceMatchStreak = 0;
  let _liveVoiceRejectStreak = 0;
  let _vpFrameSkip = 0;
  // بوابة الجملة الكاملة (Full Utterance Gate): idle | owner_active | stranger_blocked
  let _utteranceGateState = "idle";
  let _ownerLastSpeechTs = 0;
  let _strangerLastSpeechTs = 0;
  let _ttsMuteUntilTs = 0;
  const OWNER_SILENCE_HOLD_MS = 1200; // الاستمرار في التقاط جملة المالك كاملة حتى 1.2 ثانية صمت
  // تحميل احتياطي تلقائي لمحرك البصمة الصوتية لو الصفحة لم تحمّله مسبقاً
  if (!window.JokerVoiceprint && typeof document !== "undefined") {
    try {
      const vpScript = document.createElement("script");
      vpScript.src = "js/joker-voiceprint.js?v=20261206_v35_vp";
      vpScript.async = true;
      document.head.appendChild(vpScript);
    } catch (_) {}
  }

  function getOwnerVoiceprint() {
    return window.JokerVoiceprint ? window.JokerVoiceprint.getOwnerVoiceprint() : null;
  }
  async function saveOwnerVoiceprint(profile) {
    _cachedOwnerVoiceprint = profile;
    if (window.JokerVoiceprint) return window.JokerVoiceprint.saveOwnerVoiceprint(profile, API_BASE, getSessionAuthHeaders());
  }
  function extractAcousticFeatures(floatSamples, sampleRate) {
    return window.JokerVoiceprint ? window.JokerVoiceprint.extractAcousticFeatures(floatSamples, sampleRate) : null;
  }
  function scoreAcousticVoiceMatch(liveFeat, owner) {
    return window.JokerVoiceprint ? window.JokerVoiceprint.scoreAcousticVoiceMatch(liveFeat, owner) : 1;
  }
  function showSilentAcousticRejectBadge(scorePct) {
    if (window.JokerVoiceprint) window.JokerVoiceprint.showSilentAcousticRejectBadge(scorePct);
  }
  async function verifyRecordedBlobMatchesOwner(blob) {
    return window.JokerVoiceprint ? window.JokerVoiceprint.verifyRecordedBlobMatchesOwner(blob, isCrmPage) : { allowed: true, score: 1 };
  }

  function getSessionAuthHeaders() {
    const h = { "Content-Type": "application/json" };
    try {
      const raw = localStorage.getItem("mq_crm_session");
      if (raw) {
        const sess = JSON.parse(raw);
        if (sess?.access_token) h.Authorization = `Bearer ${sess.access_token}`;
      }
    } catch (_) {}
    return h;
  }

  function isJunkTestRule(txt) {
    const s = String(txt || "").trim();
    if (!s || s.length < 4) return true;
    // احتفظ بأي معادلة أو قاعدة حقيقية فيها (= أو ÷ أو × أو أرقام أو نسبة)
    if (/[=÷×/*%0-9]/.test(s)) return false;
    // امسح الرسائل التجريبية العشوائية القديمة
    return /^(تجربة|تجريب|اختبار|تيست|test|testing|hello|hi|الو|ألو|مستر جوكر|شغال|تمام|ok|مرحبا|اهلا|أهلاً|السلام عليكم|صباح الخير|مساء الخير)[\s!؟?.]*$/i.test(s);
  }

  function getTrainingNotes() {
    try {
      const arr = JSON.parse(localStorage.getItem(TRAINING_NOTES_KEY) || "[]");
      if (!Array.isArray(arr)) return [];
      const cleaned = Array.from(new Set(arr.map((x) => String(x || "").trim()).filter((x) => x && !isJunkTestRule(x))));
      if (cleaned.length !== arr.length) {
        try { localStorage.setItem(TRAINING_NOTES_KEY, JSON.stringify(cleaned)); } catch (_) {}
      }
      return cleaned;
    } catch (_) { return []; }
  }

  function addTrainingNote(ruleText) {
    const clean = String(ruleText || "").trim();
    if (!clean) return getTrainingNotes();
    const list = getTrainingNotes();
    if (!list.includes(clean)) {
      list.unshift(clean);
      try { localStorage.setItem(TRAINING_NOTES_KEY, JSON.stringify(list.slice(0, 25))); } catch (_) {}
    }
    renderCommDrawer();
    return list;
  }

  function removeTrainingNote(idx) {
    const list = getTrainingNotes();
    list.splice(idx, 1);
    try { localStorage.setItem(TRAINING_NOTES_KEY, JSON.stringify(list)); } catch (_) {}
    renderCommDrawer();
  }

  function clearAllTrainingNotes() {
    try { localStorage.setItem(TRAINING_NOTES_KEY, "[]"); } catch (_) {}
    renderCommDrawer();
  }

  let _cloudRulesSyncedOnce = false;
  async function syncCloudRulesIntoLocal(force = false) {
    if (_cloudRulesSyncedOnce && !force) return getTrainingNotes();
    _cloudRulesSyncedOnce = true;
    try {
      const res = await fetch(`${API_BASE}/api/joker-evolve?action=list_rules`, {
        method: "GET",
        headers: getSessionAuthHeaders(),
      });
      if (!res.ok) return getTrainingNotes();
      const data = await res.json().catch(() => null);
      if (data?.ok && Array.isArray(data.rules) && data.rules.length) {
        const local = getTrainingNotes();
        const cloudTexts = data.rules.map((r) => String(r?.content || r || "").trim()).filter((x) => x && !isJunkTestRule(x));
        const merged = Array.from(new Set([...cloudTexts, ...local])).slice(0, 25);
        try { localStorage.setItem(TRAINING_NOTES_KEY, JSON.stringify(merged)); } catch (_) {}
        return merged;
      }
    } catch (_) {}
    return getTrainingNotes();
  }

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
  // مستحيل يتداخل صوتين مع بعض أبداً — قناة صوتية واحدة فقط
  // ==========================================================================
  let speechTurnCounter = 0;
  let isSpeakingLock = false;
  let activeVoiceAbort = null;
  let activeAudioElement = null;
  let activeAudioBlobUrl = null;
  let activeMediaSource = null;
  let activeAudioResolve = null;
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let isJokerSpeaking = false;
  let isVoiceMuted = false;

  // ==========================================================================
  // منع تضارب الأصوات بين التابات والنوافذ المفتوحة (Single Active Tab Lock)
  // ==========================================================================
  const JOKER_TAB_ID = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let jokerTabChannel = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      jokerTabChannel = new BroadcastChannel("mq_joker_single_active_tab");
      jokerTabChannel.onmessage = (ev) => {
        if (ev?.data?.type === "claim_active" && ev.data.tabId !== JOKER_TAB_ID) {
          isVoiceMuted = true;
          try { if (activeAudioElement) { activeAudioElement.pause(); activeAudioElement.currentTime = 0; } } catch (_) {}
          try { if (typeof stopVoiceListening === "function") stopVoiceListening(); } catch (_) {}
        }
      };
      const claimActiveTab = () => {
        try { jokerTabChannel.postMessage({ type: "claim_active", tabId: JOKER_TAB_ID }); } catch (_) {}
      };
      window.addEventListener("focus", claimActiveTab);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) claimActiveTab(); });
      setTimeout(claimActiveTab, 600);
    }
  } catch (_) {}

  // ==========================================================================
  // نظام التنبيه الذاتي للأعطال (يخبرك بالعطل وخطوات الإصلاح 1-2-3 تلقائياً)
  // ==========================================================================
  function showJokerSelfDiagnosticAlert(source, rawError) {
    const msg = String(rawError || "خطأ غير متوقع").slice(0, 220);
    let box = document.getElementById("jokerSelfDiagAlert");
    if (!box) {
      box = document.createElement("div");
      box.id = "jokerSelfDiagAlert";
      box.style.cssText =
        "position:fixed;top:14px;left:14px;z-index:2147483645;max-width:390px;background:#0c172a;border:1.5px solid #f59e0b;border-radius:14px;padding:12px 14px;color:#fef3c7;font-family:'Cairo',sans-serif;direction:rtl;box-shadow:0 16px 40px rgba(0,0,0,0.75);font-size:0.8rem;display:grid;gap:6px;";
      document.body.appendChild(box);
    }
    const steps = [
      `1) العطل المرصود (${source}): ${msg}`,
      "2) اضغط Ctrl+R لتحديث الكاش أو افحص اتصال الإنترنت وملف API المرتبط.",
      "3) انسخ التقرير ده وابعته للمطور أو في تابة التطوير الذاتي لإصلاحه فوراً.",
    ];
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="color:#fbbf24;">🩺 تنبيه عطل ذاتي من مستر جوكر</strong>
        <button type="button" onclick="this.closest('#jokerSelfDiagAlert').remove()" style="background:none;border:none;color:#fca5a5;cursor:pointer;font-weight:900;">✕</button>
      </div>
      <div style="color:#e2e8f0;line-height:1.6;">${steps.map((s) => s.replace(/</g, "&lt;")).join("<br/>")}</div>
      <button type="button" id="jokerCopyDiagBtn" style="padding:6px 10px;border-radius:8px;border:none;background:#f59e0b;color:#04101f;font-family:inherit;font-weight:900;cursor:pointer;font-size:0.76rem;">📋 نسخ تقرير العطل (1-2-3)</button>
    `;
    const cp = document.getElementById("jokerCopyDiagBtn");
    if (cp) cp.onclick = () => { try { navigator.clipboard.writeText(steps.join("\n")); cp.textContent = "✅ تم النسخ!"; } catch (_) {} };
  }
  window.addEventListener("error", (e) => {
    if (e?.message && !/ResizeObserver|Script error/i.test(e.message)) {
      showJokerSelfDiagnosticAlert("Runtime", e.message);
    }
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = String(e?.reason?.message || e?.reason || "");
    if (r && !/AbortError|play\(\) failed|NotAllowedError/i.test(r)) {
      showJokerSelfDiagnosticAlert("Async/API", r);
    }
  });
  let isMicListening = false;
  let isProcessingTurn = false;
  let voiceState = "IDLE"; // IDLE | LISTENING | THINKING | SPEAKING
  let micRestartTimer = null;
  let speechRec = null;
  let lastBlueprint = null;

  // 🎨 Sandbox presets فورية: HTML ذاتي الاكتفاء (CSS+JS مدمج، بلا CDN) — تُحقن في الـ iframe فوراً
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
    lastBlueprint = { title: brief, preset: "cyber_navy", html: designs.cyber_navy };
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
  let isLiveConversation = isCrmPage; // استماع مباشر مستمر تلقائياً داخل الـ CRM بدون زر LIVE
  let handsFreeMode = isCrmPage;
  let jokerSpokeAt = 0;
  let echoGuardUntil = 0;
  let isAutoRoaming = false; // لا تجوال تلقائي إلا بزرار 🚶
  let isDraggingJoker = false;
  let pointerPos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  function setStatusPill(text, mode = "") {
    const pill = document.getElementById("jokerLivePill");
    if (!pill) return;
    if (!text) {
      pill.style.display = "none";
      return;
    }
    pill.textContent = String(text).slice(0, 62);
    pill.setAttribute("data-mode", mode || voiceState.toLowerCase());
    pill.style.display = "block";
  }

  function setBubbleText(text) {
    const wrap = document.getElementById("jokerCharacterWrap");
    if (wrap && text) {
      wrap.setAttribute("title", String(text).slice(0, 180));
    }
  }

  function updateCharacterVisualState() {
    const stage = document.getElementById("mrJokerHumanStage");
    const wrap = document.getElementById("jokerCharacterWrap");
    const micBtn = document.getElementById("jokerMicBtn");
    const muteBtn = document.getElementById("jokerMuteBtn");
    if (wrap) {
      wrap.classList.toggle("speaking", isJokerSpeaking || voiceState === "SPEAKING");
      wrap.classList.toggle("listening", isMicListening && !isJokerSpeaking && !isProcessingTurn);
      wrap.classList.toggle("thinking", isProcessingTurn && !isJokerSpeaking);
    }
    if (stage) {
      stage.classList.toggle("speaking-stage", isJokerSpeaking || voiceState === "SPEAKING");
    }
    if (micBtn) {
      micBtn.classList.toggle("active-mic", isMicListening || isLiveConversation);
    }
    if (muteBtn) {
      muteBtn.textContent = isVoiceMuted ? "🔇" : "🔊";
    }
    if (isVoiceMuted) {
      setStatusPill("🔇 مكتوم", "muted");
    } else if (isJokerSpeaking || voiceState === "SPEAKING") {
      setStatusPill("🗣️ مستر جوكر بيتكلم...", "speaking");
    } else if (isProcessingTurn || voiceState === "THINKING") {
      setStatusPill("⚡ جاري التنفيذ...", "thinking");
    } else if (liveSetupComplete || isMicListening || isLiveConversation) {
      setStatusPill("🟢 متصل مباشر — اتكلم بحرية", "listening");
    } else {
      setStatusPill("", "idle");
    }
  }

  function showBlueprintCard(bp) {
    lastBlueprint = bp || lastBlueprint;
    const toast = document.getElementById("jokerBlueprintToast");
    if (toast) toast.style.display = "flex";
  }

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
  function stopAllJokerAudio() {
    speechTurnCounter++;
    const lk = window.__jokerAudioLock;
    try { if (lk.controller) lk.controller.abort(); } catch (_) {}
    lk.controller = null;
    try { if (lk.audio) { lk.audio.pause(); lk.audio.currentTime = 0; lk.audio.src = ""; } } catch (_) {}
    lk.audio = null;
    try { if (lk.blobUrl) URL.revokeObjectURL(lk.blobUrl); } catch (_) {}
    lk.blobUrl = null;
    try { if (lk.recognition) lk.recognition.abort(); } catch (_) {}
    try { if (recognition && isListening) recognition.abort(); } catch (_) {}
    // قفل أحادي: ألغِ أي تحميل صوت جارٍ وأي طابور متصفح قبل أي صوت جديد
    try { if (activeVoiceAbort) activeVoiceAbort.abort(); } catch (_) {}
    activeVoiceAbort = null;
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
    if (activeAudioElement) {
      try { activeAudioElement.pause(); activeAudioElement.currentTime = 0; } catch (_) {}
    }
    stopLiveAudioPlayback();
    isJokerSpeaking = false;
    if (voiceState === "SPEAKING") voiceState = "IDLE";
    if (activeMediaSource) {
      try { activeMediaSource.disconnect(); } catch (_) { }
      activeMediaSource = null;
    }
    if (activeAudioElement) {
      try {
        activeAudioElement.onplay = null;
        activeAudioElement.onended = null;
        activeAudioElement.onerror = null;
        activeAudioElement.pause();
        activeAudioElement.src = "";
      } catch (_) { }
      activeAudioElement = null;
      window.activeTtsAudio = null;
    }
    if (activeAudioBlobUrl) {
      try { URL.revokeObjectURL(activeAudioBlobUrl); } catch (_) { }
      activeAudioBlobUrl = null;
    }
    if (activeAudioResolve) {
      try { activeAudioResolve(); } catch (_) { }
      activeAudioResolve = null;
    }
    updateCharacterVisualState();
  }

  // 🛑 إيقاف فوري عند قفل الصفحة/التبويب: لا صوت يستمر بعد الإغلاق أبداً
  try {
    window.addEventListener("pagehide", () => {
      try { stopAllJokerAudio(); } catch (_) {}
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
      try { if (typeof liveWs !== "undefined" && liveWs) liveWs.close(); } catch (_) {}
    });
  } catch (_) {}

  function scheduleMicRestart(delayMs = 380) {
    clearTimeout(micRestartTimer);
    if (!isLiveConversation || isVoiceMuted || isJokerSpeaking || isProcessingTurn) return;
    micRestartTimer = setTimeout(() => {
      if (isLiveConversation && !isVoiceMuted && !isJokerSpeaking && !isProcessingTurn && !isMicListening) {
        startVoiceListening(true);
      }
    }, delayMs);
  }

  function splitIntoSpeechChunks(text) {
    const clean = String(text || "").trim();
    if (clean.length <= 135) return [clean];
    const parts = clean.split(/(?<=[.؟!،])\s+/).map((s) => s.trim()).filter(Boolean);
    const chunks = [];
    let buf = "";
    for (const p of parts) {
      if (!buf) {
        buf = p;
      } else if ((buf.length + 1 + p.length) <= 135 && chunks.length > 0) {
        buf += " " + p;
      } else {
        chunks.push(buf);
        buf = p;
      }
    }
    if (buf) chunks.push(buf);
    // أول مقطع أقصر يبدأ الصوت أسرع بدل انتظار جملة طويلة كاملة
    if (chunks.length && chunks[0].length > 80) {
      const head = chunks[0];
      const cut = Math.max(head.lastIndexOf("،", 80), head.lastIndexOf(" ", 80));
      if (cut > 40) {
        const firstPart = head.slice(0, cut).trim();
        const restPart = head.slice(cut).trim();
        if (firstPart && restPart) {
          chunks[0] = firstPart;
          chunks.splice(1, 0, restPart);
        }
      }
    }
    return chunks.filter(Boolean).slice(0, 6);
  }

  async function fetchVoiceBlobForChunk(chunkText, signal) {
    const voiceRes = await fetchWithTimeout(
      `${API_BASE}/api/joker-voice`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: chunkText,
        }),
        signal: signal || undefined,
      },
      15000
    );
    if (!voiceRes.ok) return null;
    const b = await voiceRes.blob();
    return b && b.size >= 200 ? b : null;
  }

  function playSingleBlobWithLipSync(audioBlob, myTurnId) {
    return new Promise(async (resolve) => {
      if (!audioBlob || myTurnId !== speechTurnCounter) return resolve();
      const blobUrl = URL.createObjectURL(audioBlob);
      activeAudioBlobUrl = blobUrl;
      const audio = new Audio(blobUrl);
      activeAudioElement = audio;
      window.activeTtsAudio = audio;
      let doneOnce = false;
      const endChunk = () => {
        if (doneOnce) return;
        doneOnce = true;
        if (activeMediaSource) {
          try { activeMediaSource.disconnect(); } catch (_) { }
          activeMediaSource = null;
        }
        try { URL.revokeObjectURL(blobUrl); } catch (_) { }
        if (activeAudioBlobUrl === blobUrl) activeAudioBlobUrl = null;
        resolve();
      };
      const chunkTimer = setTimeout(endChunk, 18000);
      audio.onplay = () => {
        if (myTurnId !== speechTurnCounter) {
          audio.pause();
          clearTimeout(chunkTimer);
          endChunk();
          return;
        }
        isJokerSpeaking = true;
        jokerSpokeAt = Date.now();
        voiceState = "SPEAKING";
        updateCharacterVisualState();
      };
      audio.onended = () => { clearTimeout(chunkTimer); endChunk(); };
      audio.onerror = () => { clearTimeout(chunkTimer); endChunk(); };
      try {
        // جهّز رسم WebAudio قبل التشغيل حصراً: ربطه أثناء اللعب يعيد توجيه العنصر فيتداخل الصوت ويتكرر
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!audioCtx && AudioContextClass) {
            audioCtx = new AudioContextClass();
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 128;
            freqData = new Uint8Array(analyser.frequencyBinCount);
            analyser.connect(audioCtx.destination);
          }
          if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume().catch(() => { });
          if (audioCtx && analyser && audioCtx.state === "running") {
            activeMediaSource = audioCtx.createMediaElementSource(audio);
            activeMediaSource.connect(analyser);
          }
        } catch (_) { }
        await audio.play();
      } catch (_) {
        clearTimeout(chunkTimer);
        endChunk();
      }
    });
  }

  // 🎙️ احتياطي متصفح صارم: صوت رجالي عربي مصري فقط — وأي صوت أنثوي ممنوع منعاً باتاً
  async function pickMaleEgyptianBrowserVoice() {
    try {
      if (!window.speechSynthesis) return null;
      let voices = window.speechSynthesis.getVoices() || [];
      if (!voices.length) {
        await new Promise((resolve) => {
          let done = false;
          const fin = () => { if (!done) { done = true; resolve(); } };
          try { window.speechSynthesis.addEventListener("voiceschanged", fin, { once: true }); } catch (_) {}
          setTimeout(fin, 900);
        });
        voices = window.speechSynthesis.getVoices() || [];
      }
      const femaleRe = /salma|hoda|zira|female|woman|girl|نادية|لطيفة|مريم|نورا/i;
      const cands = voices.filter((v) => String(v.lang || "").toLowerCase().startsWith("ar") && !femaleRe.test(v.name || ""));
      if (!cands.length) return null;
      const maleRe = /shakir|male|رجل|محمد|mohammed|muhammad|khaled|خالد|omar|عمر/i;
      return cands.find((v) => maleRe.test(v.name || "")) || cands.find((v) => String(v.lang || "").toLowerCase() === "ar-eg") || cands[0];
    } catch (_) { return null; }
  }
  async function speakWithMaleBrowserVoice(chunks, myTurnId) {
    const voice = await pickMaleEgyptianBrowserVoice();
    if (!voice || !window.speechSynthesis) return false;
    try { window.speechSynthesis.cancel(); } catch (_) {}
    for (const chunk of chunks) {
      if (myTurnId !== speechTurnCounter) return false;
      await new Promise((resolve) => {
        let done = false;
        const fin = () => { if (!done) { done = true; resolve(); } };
        try {
          const u = new SpeechSynthesisUtterance(chunk);
          u.voice = voice;
          u.lang = voice.lang || "ar-EG";
          u.rate = 1.0;
          u.pitch = 0.92;
          u.onend = fin;
          u.onerror = fin;
          setTimeout(fin, 12000);
          window.speechSynthesis.speak(u);
        } catch (_) { fin(); }
      });
    }
    return true;
  }

  async function speakSingleEgyptianVoice(text, opts = {}) {
    setBubbleText(text);
    const clean = String(text || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[*#_`~>-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 600);
    if (!clean) return;

    // احفظ كل ما يقوله مستر جوكر في ذاكرة المحادثة (لو مش متسجل بالفعل)
    if (!opts.skipHistory) {
      const last = jokerHistory[jokerHistory.length - 1];
      if (!last || last.role !== "model" || last.text !== clean) {
        pushJokerChat("model", clean);
      }
    }

    if (isVoiceMuted) return;

    // لو المحادثة الحية Gemini 3.8 Live شغالة: مستر جوكر بيتكلم بصوته الحي بالفعل،
    // فممنوع تشغيل الصوت القديم فوقه (منع تداخل صوتين أو قطع الصوت الحي)
    if (liveSetupComplete && liveWs && liveWs.readyState === WebSocket.OPEN) {
      setStatusPill(`💬 ${clean.slice(0, 54)}`, "idle");
      return;
    }

    const lk = window.__jokerAudioLock || (window.__jokerAudioLock = { controller: null, audio: null, blobUrl: null, recognition: null, lastText: "", lastAt: 0 });
    const nowTs = Date.now();
    if (lk.lastText === clean && (nowTs - lk.lastAt) < 2500) return;
    lk.lastText = clean;
    lk.lastAt = nowTs;
    stopAllJokerAudio();
    clearTimeout(micRestartTimer);
    const myTurnId = ++speechTurnCounter;
    // 🔒 قفل صوت أحادي: الطلب الأحدث يلغي السابق (شبكة وتشغيلاً) — صوت واحد في اللحظة أبداً
    try { if (activeVoiceAbort) activeVoiceAbort.abort(); } catch (_) {}
    activeVoiceAbort = new AbortController();
    isSpeakingLock = true;
    voiceState = "SPEAKING";
    isJokerSpeaking = true;
    jokerSpokeAt = Date.now();
    updateCharacterVisualState();

    // أوقف تسجيل المقطع الحالي فوراً (مع إبقاء مراقب المقاطعة Barge-in نشطاً) حتى لا يُسجَّل صوت السماعة أبداً
    cancelActiveSegmentRecorder();
    if (speechRec && isMicListening) {
      isMicListening = false;
      try { speechRec.stop(); } catch (_) { }
    }

    return new Promise(async (resolve) => {
      activeAudioResolve = resolve;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (activeMediaSource) {
          try { activeMediaSource.disconnect(); } catch (_) { }
          activeMediaSource = null;
        }
        if (activeAudioBlobUrl) {
          try { URL.revokeObjectURL(activeAudioBlobUrl); } catch (_) { }
          activeAudioBlobUrl = null;
        }
        if (activeAudioResolve === resolve) activeAudioResolve = null;
        if (myTurnId === speechTurnCounter) {
          isJokerSpeaking = false;
          isSpeakingLock = false;
          echoGuardUntil = Date.now() + 280;
          if (voiceState === "SPEAKING") voiceState = "IDLE";
          updateCharacterVisualState();
          if (isLiveConversation && !isVoiceMuted && !isProcessingTurn) {
            scheduleMicRestart(300);
          }
        }
        resolve();
      };

      // مهلة أمان صارمة حتى لا يعلق الصوت أبداً
      const safetyTimer = setTimeout(done, 28000);

      try {
        // تقسيم الصوت حسب الجمل + نافذة تحميل مسبق بمقطعين حتى لا تنقطع الجمل أثناء الانتظار
        const chunks = splitIntoSpeechChunks(clean);
        const fetchPromises = [];
        const ensureFetch = (idx) => {
          if (idx < chunks.length && !fetchPromises[idx]) fetchPromises[idx] = fetchVoiceBlobForChunk(chunks[idx], activeVoiceAbort ? activeVoiceAbort.signal : undefined).catch(() => null);
        };
        ensureFetch(0);
        ensureFetch(1);
        let playedAny = false;

        for (let i = 0; i < chunks.length; i++) {
          if (myTurnId !== speechTurnCounter) break;
          const currentBlob = await fetchPromises[i];
          ensureFetch(i + 2);
          if (myTurnId !== speechTurnCounter) break;
          if (currentBlob) {
            playedAny = true;
            await playSingleBlobWithLipSync(currentBlob, myTurnId);
          }
        }

        if (!playedAny && myTurnId === speechTurnCounter) {
          // لا صوت رجالي من الخادم: جرّب صوت المتصفح الرجالي المصري فقط — وإلا نص صامت أبداً لا صوت أنثوي
          const browserOk = await speakWithMaleBrowserVoice(chunks, myTurnId).catch(() => false);
          if (!browserOk && myTurnId === speechTurnCounter) {
            setStatusPill(`💬 ${clean.slice(0, 52)}`, "idle");
          }
        }
        clearTimeout(safetyTimer);
        done();
      } catch (_) {
        clearTimeout(safetyTimer);
        if (myTurnId === speechTurnCounter) {
          isJokerSpeaking = false;
          voiceState = "IDLE";
          setStatusPill(`💬 ${clean.slice(0, 52)}`, "idle");
        }
        done();
      }
    });
  }

  // ==========================================================================
  // 3. قارئ الشاشة الذكي التلقائي (Autonomous Screen & DOM Context Reader)
  // ==========================================================================
  function readLiveScreenSnapshot() {
    if (isCrmPage) {
      const activeTabBtn = document.querySelector(".nav-item.active");
      const activeTabName = activeTabBtn ? activeTabBtn.innerText.replace(/\s+/g, " ").trim() : "لوحة القيادة";
      const totalLeads = document.getElementById("ovTotalLeads")?.innerText || "0";
      const dealValue = document.getElementById("ovDealValue")?.innerText || "0";
      const activeProjects = document.getElementById("ovActiveProjects")?.innerText || "0";
      const openTickets = document.getElementById("ovOpenTickets")?.innerText || "0";
      const visibleLeads = Array.from(document.querySelectorAll("#leadsTbody tr")).slice(0, 6).map((r) => r.innerText.replace(/\s+/g, " ").trim().slice(0, 90));
      const visibleProjects = Array.from(document.querySelectorAll("#projectsTbody tr, #ovLatestProjects .mini-item")).slice(0, 6).map((r) => r.innerText.replace(/\s+/g, " ").trim().slice(0, 90));
      const visibleTickets = Array.from(document.querySelectorAll("#ovLatestTickets .mini-item")).slice(0, 4).map((r) => r.innerText.replace(/\s+/g, " ").trim().slice(0, 80));

      return {
        page: "crm",
        activeTabName,
        totalLeads,
        dealValue,
        activeProjects,
        openTickets,
        visibleLeads,
        visibleProjects,
        visibleTickets,
      };
    }

    if (isLandingPage) {
      return { page: "landing", currentSection: "صفحة الهبوط السريعة لطلب الأنظمة" };
    }

    const sections = [
      { id: "services", label: "قسم الخدمات والحلول البرمجية" },
      { id: "portfolio", label: "قسم سابقة الأعمال والمشاريع" },
      { id: "packages", label: "قسم الباقات والأسعار" },
      { id: "tips", label: "قسم النصائح التقنية" },
      { id: "faq", label: "قسم الأسئلة الشائعة" },
      { id: "contact", label: "نموذج طلب تنفيذ مشروع جديد" },
    ];
    let currentSection = "الواجهة الرئيسية للموقع";
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.55 && rect.bottom > 120) {
          currentSection = s.label;
          break;
        }
      }
    }
    return { page: "website", currentSection };
  }

  // ==========================================================================
  // 4. وظائف البحث، فحص اللاندينج بيج، تحليل المنافسين، والتصميم، والـ CRM
  // ==========================================================================
  async function crmRestCall(table, method, payload, query = "") {
    let authToken = DEFAULT_SB_KEY;
    let isAuthed = false;
    try {
      const rawSession = localStorage.getItem("mq_crm_session");
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        if (parsed?.access_token) {
          authToken = parsed.access_token;
          isAuthed = true;
        }
      }
    } catch (_) { }

    // استخدام return=minimal للكتابة بـ anon key حتى لا يرفض Supabase RLS (403 / 42501)
    const preferHeader = method === "POST" && !isAuthed ? "return=minimal" : "return=representation";

    const res = await fetch(`${DEFAULT_SB_URL}/rest/v1/${table}${query}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        apikey: DEFAULT_SB_KEY,
        Authorization: `Bearer ${authToken}`,
        Prefer: preferHeader,
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const data = res.status === 204 ? [] : await res.json().catch(() => []);
    return { ok: res.ok, status: res.status, data };
  }

  let _cachedTunnelUrl = "";
  let _cachedTunnelAt = 0;

  async function getActiveLaptopTunnelUrl(headers) {
    if (Date.now() - _cachedTunnelAt < 20000) return _cachedTunnelUrl;
    try {
      const r = await fetchWithTimeout(`${API_BASE}/api/joker-brain`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "remote_tunnel" }),
      }, 4500);
      if (r.ok) {
        const d = await r.json().catch(() => ({}));
        _cachedTunnelUrl = d?.online && d?.https_url ? String(d.https_url).replace(/\/$/, "") : "";
        _cachedTunnelAt = Date.now();
        return _cachedTunnelUrl;
      }
    } catch (_) {}
    return "";
  }

  async function sendLaptopRemoteCommand({
    commandType = "laptop_control",
    commandText = "",
    targetProject = "mahmoud-landing",
    payload = {},
  } = {}) {
    let adminToken = "";
    let sessionJwt = "";
    try {
      adminToken = localStorage.getItem("mq_joker_admin_token") || _localAdminTokenCache || "";
      const rawSession = localStorage.getItem("mq_crm_session");
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        if (parsed?.access_token) sessionJwt = parsed.access_token;
      }
    } catch (_) {}

    const headers = {
      "Content-Type": "application/json",
      ...(sessionJwt ? { Authorization: `Bearer ${sessionJwt}` } : {}),
      ...(adminToken ? { "x-joker-token": adminToken, "x-joker-secret": adminToken } : {}),
    };

    const cleanCmdText = String(commandText || payload?.action || commandType).trim();

    // المسار السريع المباشر (Direct Cloudflare HTTPS Tunnel -> اللابتوب في أقل من ثانية)
    if (commandType === "laptop_control" && adminToken) {
      const tunnelUrl = await getActiveLaptopTunnelUrl(headers);
      if (tunnelUrl) {
        try {
          const directRes = await fetchWithTimeout(`${tunnelUrl}/api/joker-remote`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "laptop_control",
              command_text: cleanCmdText,
              target_project: targetProject,
              payload: payload || {},
            }),
          }, 5000);
          if (directRes.ok) {
            const directData = await directRes.json().catch(() => ({}));
            if (directData?.ok) {
              return {
                ok: true,
                direct: true,
                status: "done",
                outputLog: directData.outputLog || "✅ تم التنفيذ المباشر على اللابتوب.",
              };
            }
          }
        } catch (_) {
          _cachedTunnelUrl = "";
          _cachedTunnelAt = 0;
        }
      }
    }

    let postRes;
    try {
      postRes = await fetchWithTimeout(`${API_BASE}/api/joker-brain`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "remote_dispatch",
          command_type: commandType,
          command_text: String(commandText || payload?.action || commandType).trim(),
          target_project: targetProject,
          payload: payload || {},
        }),
      }, 12000);
    } catch (err) {
      return {
        ok: false,
        status: "error",
        error: `تعذر الوصول إلى السيرفر السحابي (${err?.message || "network_error"}) — تأكد من اتصال الإنترنت على الموبايل وأعد المحاولة.`,
      };
    }

    const dispatchData = await postRes.json().catch(() => ({}));
    if (!postRes.ok || !dispatchData?.ok) {
      if (postRes.status === 401 || postRes.status === 403 || dispatchData?.httpStatus === 401 || dispatchData?.httpStatus === 403) {
        return {
          ok: false,
          status: "error",
          error: "الاتصال بالإنترنت سليم لكن صلاحية الجلسة غير مفعّلة هنا — اضغط تحديث (↻) أو استخدم تبويب (التحكم واللابتوب) داخل التطبيق.",
        };
      }
      return {
        ok: false,
        status: "error",
        error: `تعذر إرسال الأمر للابتوب (${postRes.status}): ${dispatchData?.error || ""}`,
      };
    }

    const id = dispatchData?.id;
    if (!id) {
      return {
        ok: true,
        queued: true,
        status: "pending",
        message: "الأمر اتحفظ بأمان في السحابة وسينفّذ تلقائياً أول ما اللابتوب يفتح.",
      };
    }

    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      try {
        const pollRes = await fetchWithTimeout(
          `${API_BASE}/api/joker-brain`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ action: "remote_status", id }),
          },
          6000
        );
        if (pollRes.ok) {
          const pollData = await pollRes.json().catch(() => ({}));
          const current = pollData?.row;
          if (current && (current.status === "done" || current.status === "error")) {
            return {
              ok: current.status !== "error",
              queued: true,
              id,
              status: current.status,
              outputLog: current.output_log || "",
            };
          }
        }
      } catch (_) {}
    }

    return {
      ok: true,
      queued: true,
      status: "pending",
      id,
      message: "الأمر اتحفظ بأمان في السحابة وسينفّذ تلقائياً أول ما اللابتوب يفتح.",
    };
  }

  function findCompetitorSpecialty(queryText) {
    const q = String(queryText || "").toLowerCase();
    for (const item of MARKET_COMPETITORS_DB) {
      if (item.keywords.some((kw) => q.includes(kw.toLowerCase())) || q.includes(item.specialty.toLowerCase())) {
        return item;
      }
    }
    return null;
  }

  async function inspectExternalLandingPage(urlInput) {
    let url = String(urlInput || "").trim();
    if (!url) return;
    setBubbleText(`🔍 جاري الدخول على (${url}) وفحص التصميم والمحتوى والأسعار...`);

    try {
      const res = await fetch(`${API_BASE}/api/joker-intel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect_url", url }),
      });
      const data = await res.json();
      if (!data.ok) {
        await speakSingleEgyptianVoice(data.error || "تعذر فحص الرابط حالياً.");
        return data;
      }

      // إذا كان هناك صندوق عرض نتيجة الفحص في صفحة الـ CRM نحدّثه فوراً (مع حماية XSS كاملة)
      const outBox = document.getElementById("jokerLandingAuditOutput");
      if (outBox) {
        const a = data.analysis;
        outBox.innerHTML = `
          <div style="background:#071022;border:1px solid #22d3ee;border-radius:14px;padding:16px;display:grid;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <strong style="color:#22d3ee;font-size:1rem;">🔍 نتيجة فحص: ${escapeHtml(a.title)}</strong>
              <a href="${escapeHtml(safeHttpUrl(a.url))}" target="_blank" rel="noopener noreferrer" style="color:#a855f7;font-weight:800;font-size:0.84rem;">فتح الموقع الأصلي ↗</a>
            </div>
            <p style="font-size:0.85rem;color:#cbd5e1;"><strong>الوصف (Meta):</strong> ${escapeHtml(a.description)}</p>
            <div style="font-size:0.84rem;color:#e2e8f0;">
              <strong>العناوين الرئيسية (H1 / H2):</strong> ${escapeHtml([...(a.h1s || []), ...(a.h2s || [])].slice(0, 5).join(" • ") || "لا توجد عناوين واضحة")}
            </div>
            <div style="font-size:0.84rem;color:#86efac;">
              <strong>نقاط القوة المرصودة:</strong> ${escapeHtml((data.strengths || []).join(" ، ") || "تصميم أساسي")}
            </div>
            <div style="font-size:0.84rem;color:#fca5a5;">
              <strong>الثغرات ونقاط الضعف اللي نتفوق بيها عليهم:</strong> ${escapeHtml((data.gaps || []).join(" ، ") || "لا توجد")}
            </div>
            ${(a.detectedPrices || []).length
            ? `<div style="font-size:0.84rem;color:#fcd34d;"><strong>الأسعار المرصودة في الصفحة:</strong> ${escapeHtml(a.detectedPrices.join(" | "))}</div>`
            : ""
          }
          </div>
        `;
      }

      await speakSingleEgyptianVoice(data.jokerRecommendation);
      return data;
    } catch (err) {
      await speakSingleEgyptianVoice("حصلت مشكلة أثناء الدخول على الرابط، اتأكد إن الرابط مكتوب صح يا هندسة.");
      return null;
    }
  }

  function buildLandingOrSystemDesign(industry, designType = "landing_and_crm") {
    const cleanInd = industry || "شركة عقارات ومبيعات";
    const matched = findCompetitorSpecialty(cleanInd) || MARKET_COMPETITORS_DB[0];
    const title =
      designType === "landing"
        ? `لاندينج بيج بيعية عالية التحويل — ${cleanInd}`
        : `منظومة CRM ولاندينج بيج متكاملة — ${cleanInd}`;

    const sql = `-- 🃏 Mahmoud Qutb Systems — Database Schema for ${title}
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  service_type text not null default '${cleanInd}',
  project_description text,
  deal_value numeric not null default 0,
  assigned_to text default 'مستر جوكر',
  status text not null default 'new'
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_name text not null,
  client_name text not null,
  client_whatsapp text,
  assigned_to text not null default 'مستر جوكر',
  stage text not null default 'in_progress',
  progress integer not null default 25,
  notes text
);`;

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#050b16; --card:#0c172a; --cyan:#22d3ee; --blue:#3b82f6; --text:#f1f5f9; --muted:#94a3b8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:'Cairo',sans-serif; }
    body { background:radial-gradient(circle at 15% 10%, rgba(34,211,238,0.16), transparent 35%), var(--bg); color:var(--text); padding:32px 20px; line-height:1.7; }
    .container { max-width:1100px; margin:0 auto; }
    .hero { background:var(--card); border:1px solid rgba(34,211,238,0.3); border-radius:24px; padding:42px 32px; display:grid; grid-template-columns:1.2fr 0.8fr; gap:28px; align-items:center; box-shadow:0 0 40px rgba(34,211,238,0.15); }
    .badge { display:inline-block; padding:5px 14px; border-radius:999px; background:rgba(34,211,238,0.15); color:var(--cyan); font-weight:800; font-size:0.84rem; margin-bottom:14px; }
    h1 { font-size:2.2rem; font-weight:900; margin-bottom:14px; }
    p { color:var(--muted); margin-bottom:20px; }
    form { display:grid; gap:12px; background:rgba(5,11,22,0.85); padding:22px; border-radius:18px; border:1px solid rgba(34,211,238,0.25); }
    input, textarea { width:100%; padding:12px; border-radius:10px; background:#050b16; border:1px solid rgba(34,211,238,0.3); color:#fff; }
    button { padding:13px; border-radius:12px; border:none; background:linear-gradient(135deg,var(--cyan),var(--blue)); color:#04101f; font-weight:900; cursor:pointer; }
    @media(max-width:800px){ .hero { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="container">
    <section class="hero">
      <div>
        <span class="badge">⚡ تصميم وتنفيذ: Mahmoud Qutb Systems</span>
        <h1>${title}</h1>
        <p>احجز الآن واستفد من منظومة متكاملة لإدارة وتنمية أعمالك في مجال (${cleanInd}) مع ربط فوري بالواتساب ولوحة التحكم.</p>
        <p style="color:#22d3ee;font-weight:800;">السعر المقترح في السوق: ${matched.ourRecommendedPrice}</p>
      </div>
      <form onsubmit="event.preventDefault(); alert('تم تسجيل طلبك بنجاح!');">
        <strong>سجل بياناتك للتواصل الفوري</strong>
        <input type="text" required placeholder="الاسم بالكامل" />
        <input type="tel" required placeholder="رقم الواتساب" />
        <textarea rows="3" placeholder="تفاصيل طلبك..."></textarea>
        <button type="submit">إرسال الطلب الآن 💬</button>
      </form>
    </section>
  </div>
</body>
</html>`;

    lastBlueprint = { title, industry: cleanInd, sql, html };
    showBlueprintCard(lastBlueprint);
    return lastBlueprint;
  }

  // ==========================================================================
  // 4.5. تحريك مستر جوكر على الشاشة وتمييز العناصر والضغط على الأيقونات
  // ==========================================================================
  function moveJokerToPosition(leftPx, bottomPx) {
    const stage = document.getElementById("mrJokerHumanStage");
    if (!stage) return;
    stage.style.transition = "left 0.95s cubic-bezier(0.22, 1, 0.36, 1), bottom 0.95s cubic-bezier(0.22, 1, 0.36, 1)";
    stage.style.right = "auto";
    stage.style.top = "auto";
    stage.classList.add("walking");
    clearTimeout(window.__jokerWalkTimer);
    window.__jokerWalkTimer = setTimeout(() => stage.classList.remove("walking"), 1000);
    const sidebarGuard = isCrmPage && window.innerWidth > 960 ? 290 : 18;
    const stageW = stage.offsetWidth || 244;
    const maxL = Math.max(18, window.innerWidth - sidebarGuard - stageW);
    const maxB = Math.max(18, window.innerHeight - 230);
    stage.style.left = `${Math.max(14, Math.min(maxL, leftPx))}px`;
    stage.style.bottom = `${Math.max(14, Math.min(maxB, bottomPx))}px`;
  }

  function highlightAndFocusElement(el) {
    if (!el) return;
    try {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const prevOutline = el.style.outline;
      const prevShadow = el.style.boxShadow;
      el.style.outline = "2.5px solid #22d3ee";
      el.style.boxShadow = "0 0 28px rgba(34,211,238,0.65)";
      const rect = el.getBoundingClientRect();
      const targetLeft = Math.max(16, Math.min(rect.left + 12, window.innerWidth - 480));
      const targetBottom = Math.max(18, Math.min(window.innerHeight - rect.bottom + 10, 160));
      moveJokerToPosition(targetLeft, targetBottom);
      setTimeout(() => {
        el.style.outline = prevOutline;
        el.style.boxShadow = prevShadow;
      }, 3200);
    } catch (_) { }
  }

  function explainTabInDetail(tab) {
    const snap = readLiveScreenSnapshot();
    const tabSection = document.getElementById(`tab-${tab}`);
    if (tabSection) highlightAndFocusElement(tabSection.querySelector(".panel, .kpi-grid") || tabSection);

    if (tab === "operations") {
      const rows = Array.from(document.querySelectorAll("#tab-operations tbody tr"));
      const names = rows.slice(0, 3).map((r) => r.querySelector("strong, td")?.textContent?.trim()).filter(Boolean);
      return `دخلت على قسم الأوبريشن والمشاريع يا هندسة! عندنا ${snap.activeProjects} مشاريع مسجلة${names.length ? `، أبرزها: ${names.join("، و")}` : ""}. أقدر أفتح أي مشروع، أعدّل نسبة الإنجاز، أو أبني لاندينج بيج وسيستم لأي عميل متعاقد فوراً!`;
    }
    if (tab === "sales") {
      const rows = Array.from(document.querySelectorAll("#tab-sales tbody tr"));
      const names = rows.slice(0, 3).map((r) => r.querySelector("strong, .lead-name, td")?.textContent?.trim()).filter(Boolean);
      return `فتحت لك قسم المبيعات (السيلز) يا بشمهندس! قدامي ${snap.totalLeads} عميل بإجمالي صفقات ${snap.dealValue} جنيه${names.length ? `، ومنهم: ${names.join("، و")}` : ""}. تحب أسعّر لعميل، أضيف عميل جديد، ولا أبعت واتساب؟`;
    }
    if (tab === "support") {
      return `أنا دلوقتي في قسم خدمة العملاء والتواصل! قدامنا ${snap.openTickets} تذاكر دعم فني. قولي اسم التذكرة أو المشكلة وأنا أحلها وأقفلها فوراً!`;
    }
    if (tab === "intelligence") {
      return `دخلت على لوحة استخبارات السوق والمنافسين! الجدول فيه أسعار ومواقع المنافسين لكل تخصص (CRM، عقارات، عيادات، موبايل، كاشير، لاندينج بيج)، ومعانا فاحص اللاندينج بيج المباشر. اضغط على أي تخصص وهشرحه لك فوراً!`;
    }
    if (tab === "engineer") {
      return `أنا دلوقتي في غرفة عمليات مهندس البرمجيات والإلكترونيات! اكتب لي أي موقع، تطبيق موبايل، نظام CRM، دائرة إلكترونية، أو فحص أعطال، وهبنيه وأشغّله قدامك بالمعاينة والملفات!`;
    }
    if (tab === "team") {
      return `دخلت على قسم الفريق والصلاحيات! تقدر تضيف مدير سيلز أو مطور أوبريشن أو موظف دعم فني بصلاحيات محددة لكل قسم.`;
    }
    return `إحنا في لوحة القيادة الرئيسية: ${snap.totalLeads} عميل مبيعات، ${snap.dealValue} جنيه صفقات، ${snap.activeProjects} مشاريع أوبريشن، و${snap.openTickets} تذاكر دعم.`;
  }

  // ============================================================================
  // ⚡ نافذة البث الحي بنمط Antigravity (Agentic ReAct Loop via SSE — بدون "جاري العمل..." الصامتة)
  // ============================================================================
  const LAST_PROJECT_KEY = "mq_joker_last_project_ctx";
  function saveLastProjectContext(ctx) {
    try { localStorage.setItem(LAST_PROJECT_KEY, JSON.stringify({ ...ctx, savedAt: new Date().toISOString() })); } catch (_) {}
  }
  function getLastProjectContext() {
    try { return JSON.parse(localStorage.getItem(LAST_PROJECT_KEY) || "null"); } catch (_) { return null; }
  }

  let _localAdminTokenCache = "";
  async function getAdminAuthHeaders() {
    const base = { "Content-Type": "application/json", ...getSessionAuthHeaders() };
    if (!_localAdminTokenCache) {
      try {
        const stored = localStorage.getItem("mq_joker_admin_token") || "";
        if (stored) _localAdminTokenCache = stored;
      } catch (_) {}
    }
    if (!_localAdminTokenCache && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname)) {
      try {
        const r = await fetch(`${API_BASE}/api/joker-local-session`);
        const d = await r.json();
        if (d?.ok && d.token) _localAdminTokenCache = d.token;
      } catch (_) {}
    }
    if (_localAdminTokenCache) {
      base["x-joker-secret"] = _localAdminTokenCache;
      base["x-joker-token"] = _localAdminTokenCache;
    }
    return base;
  }

  async function runAntigravityStreamDrawer(promptText, explicitType) {
    // حظر مولد الويب تماماً لأي طلب موبايل / Flutter / APK وتوجيهه مباشرة إلى /api/joker-flutter
    if (explicitType === "mobile_app" || /(موبايل|أبليكيشن|ابليكيشن|ابلكيشن|تطبيق|flutter|فلاتر|apk|أندرويد|اندرويد)/i.test(String(promptText || ""))) {
      saveLastProjectContext({ type: "flutter", appTitle: "Mr. Joker AI" });
      setBubbleText("📱 جاري تشغيل محرك Flutter الحقيقي لبناء Mr-Joker-App.apk داخل mr-joker-mobile...");
      const r = await fetchWithTimeout(`${API_BASE}/api/joker-flutter`, {
        method: "POST",
        headers: await getAdminAuthHeaders(),
        body: JSON.stringify({ action: "build_flutter_app_now", appTitle: "Mr. Joker AI", stream: false }),
      }, 120000);
      const d = await r.json();
      try { window.dispatchEvent(new CustomEvent("joker:pow-updated", { detail: d })); } catch (_) {}
      if (d?.ok) {
        await speakSingleEgyptianVoice(`تم يا بشمهندس محمود! شغّلت محرك Flutter الحقيقي في ${d.projectDir}${d.apkPath ? " وبنيت ملف Mr-Joker-App.apk على سطح المكتب" : ""}.`);
      }
      return d;
    }
    saveLastProjectContext({ type: "stream", prompt: promptText, explicitType: explicitType || "" });
    let drawer = document.getElementById("jokerAntigravityDrawer");
    if (!drawer) {
      drawer = document.createElement("div");
      drawer.id = "jokerAntigravityDrawer";
      drawer.style.cssText = "position:fixed;bottom:18px;right:18px;width:min(540px,94vw);max-height:82vh;z-index:2147483641;background:linear-gradient(165deg,#070d1f,#0b1328);border:1.5px solid rgba(34,211,238,0.5);border-radius:18px;box-shadow:0 24px 64px rgba(0,0,0,0.72);color:#f1f5f9;display:flex;flex-direction:column;overflow:hidden;direction:rtl;font-family:inherit;";
      drawer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:11px 14px;background:rgba(15,23,42,0.95);border-bottom:1px solid rgba(255,255,255,0.1);gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span style="font-size:1rem;">⚡</span>
            <strong style="font-size:0.86rem;color:#67e8f9;white-space:nowrap;">Mr. Joker ReAct Stream</strong>
            <span id="jagPhaseBadge" style="font-size:0.7rem;padding:3px 9px;border-radius:999px;background:rgba(34,211,238,0.18);border:1px solid rgba(34,211,238,0.45);color:#a5f3fc;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Analyzing...</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" id="jagOpenPreviewBtn" style="display:none;padding:4px 10px;border-radius:8px;border:none;background:linear-gradient(135deg,#22c55e,#14b8a6);color:#04101f;font-weight:900;font-size:0.74rem;cursor:pointer;">👁️ المعاينة الحية</button>
            <button type="button" id="jagCloseBtn" style="padding:4px 9px;border-radius:8px;border:1px solid rgba(248,113,113,0.4);background:rgba(239,68,68,0.18);color:#fca5a5;font-weight:800;cursor:pointer;">✕</button>
          </div>
        </div>
        <div id="jagSteps" style="padding:8px 12px;display:grid;gap:5px;background:rgba(2,6,23,0.55);border-bottom:1px solid rgba(255,255,255,0.06);"></div>
        <div id="jagTerm" style="padding:8px 12px;font-family:Consolas,monospace;font-size:0.74rem;color:#86efac;overflow-y:auto;max-height:145px;display:grid;gap:3px;background:#020617;"></div>
        <pre id="jagCode" dir="ltr" style="margin:0;padding:8px 12px;font-family:Consolas,monospace;font-size:0.7rem;color:#bae6fd;background:#060c1d;border-top:1px solid rgba(255,255,255,0.08);overflow:auto;max-height:130px;white-space:pre-wrap;"></pre>
        <div id="jagAudit" style="display:none;padding:10px 12px;background:rgba(6,78,59,0.28);border-top:1px solid rgba(52,211,153,0.4);font-size:0.76rem;display:grid;gap:6px;"></div>
      `;
      document.body.appendChild(drawer);
      drawer.querySelector("#jagCloseBtn").onclick = () => { try { stopAllJokerAudio(); } catch (_) {} drawer.style.display = "none"; };
    }
    drawer.style.display = "flex";
    const badge = drawer.querySelector("#jagPhaseBadge");
    const stepsEl = drawer.querySelector("#jagSteps");
    const termEl = drawer.querySelector("#jagTerm");
    const codeEl = drawer.querySelector("#jagCode");
    const auditEl = drawer.querySelector("#jagAudit");
    const prevBtn = drawer.querySelector("#jagOpenPreviewBtn");
    stepsEl.innerHTML = "";
    termEl.innerHTML = "";
    codeEl.textContent = "";
    auditEl.style.display = "none";
    auditEl.innerHTML = "";
    prevBtn.style.display = "none";
    badge.textContent = "Analyzing...";

    let latestHtml = "";
    let latestTitle = promptText;

    const addTerm = (txt, color = "#86efac") => {
      const d = document.createElement("div");
      d.style.color = color;
      d.textContent = txt;
      termEl.appendChild(d);
      termEl.scrollTop = termEl.scrollHeight;
    };

    try {
      const res = await fetch(`${API_BASE}/api/joker-stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getSessionAuthHeaders() },
        body: JSON.stringify({ prompt: promptText, projectType: explicitType || undefined, autoDeploy: true, trainingNotes: getTrainingNotes() }),
      });
      const reader = res.body.getReader();
      const dec = new TextDecoder("utf-8");
      let buf = "";
      let curEvent = "";
      let finalDone = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const raw of lines) {
          const line = raw.trim();
          if (line.startsWith("event:")) { curEvent = line.slice(6).trim(); continue; }
          if (!line.startsWith("data:")) continue;
          const p = JSON.parse(line.slice(5).trim());
          if (curEvent === "phase") {
            badge.textContent = p.label;
            badge.style.borderColor = p.phase === "fixing" ? "#f59e0b" : p.phase === "done" ? "#22c55e" : "#22d3ee";
            badge.style.color = p.phase === "fixing" ? "#fde68a" : p.phase === "done" ? "#86efac" : "#a5f3fc";
            setBubbleText(`⚡ ${p.label}${p.detail ? " — " + p.detail : ""}`);
          }
          if (curEvent === "terminal") addTerm(p.line);
          if (curEvent === "code_chunk") {
            codeEl.textContent += `\n// ${p.filename} (L${p.lineStart})\n${p.code}\n`;
            codeEl.scrollTop = codeEl.scrollHeight;
          }
          if (curEvent === "step") {
            let row = stepsEl.querySelector(`[data-sid="${p.id}"]`);
            if (!row) { row = document.createElement("div"); row.setAttribute("data-sid", p.id); stepsEl.appendChild(row); }
            row.style.cssText = `font-size:0.74rem;padding:4px 8px;border-radius:8px;border:1px solid ${p.status === "done" ? "rgba(34,197,94,0.4)" : "rgba(34,211,238,0.35)"};background:${p.status === "done" ? "rgba(34,197,94,0.12)" : "rgba(34,211,238,0.08)"};color:${p.status === "done" ? "#86efac" : "#e0f2fe"};`;
            row.textContent = `${p.status === "done" ? "✅" : "⏳"} ${p.id}. ${p.title}${p.detail ? " — " + p.detail : ""}`;
          }
          if (curEvent === "preview" && p.html) {
            latestHtml = p.html;
            latestTitle = p.title || promptText;
            prevBtn.style.display = "inline-block";
            prevBtn.onclick = () => showVisionPreviewFromHtml(latestTitle, latestHtml, "معاينة حية مفحوصة عبر Antigravity ReAct Loop", "Verification Passed ✅");
            const crmFrame = document.getElementById("jokerEngPreviewFrame");
            if (crmFrame) crmFrame.srcdoc = latestHtml;
          }
          if (curEvent === "audit") {
            auditEl.style.display = "grid";
            const fileTags = (p.files || []).map((f) => `${f.status === "verified" ? "✅" : f.status === "repaired" ? "🔧" : "⚠️"} ${f.path} (${f.lines}L)`).join(" • ");
            auditEl.innerHTML = `
              <strong style="color:#86efac;">📋 تقرير الهندسة النهائي — ${p.verificationPassed ? "Verification Passed ✅" : "Completed ⚠️"} (محاولات: ${p.attemptsUsed}/3)</strong>
              <div style="color:#e2e8f0;">${escapeHtml(fileTags)}</div>
              <div style="color:#67e8f9;">${(p.repairedIssues || []).length ? `🔧 تم تصحيح ${p.repairedIssues.length} خطأ تلقائياً.` : "🛡️ الكود والمعادلات سليمة 100% (0 أخطاء)."}</div>
            `;
          }
          if (curEvent === "done") finalDone = p;
          if (curEvent === "error") addTerm(`❌ ${p.message}`, "#fca5a5");
        }
      }

      if (finalDone?.ok) {
        if (finalDone.liveUrl) {
          const crmFrame = document.getElementById("jokerEngPreviewFrame");
          if (crmFrame) crmFrame.src = finalDone.liveUrl;
          const bdg = document.getElementById("jokerEngActiveUrlBadge");
          const lnk = document.getElementById("jokerEngOpenLiveLink");
          if (bdg) bdg.textContent = `✅ معاينة حية: ${finalDone.liveUrl}`;
          if (lnk) { lnk.href = finalDone.liveUrl; lnk.style.display = "inline-block"; }
          const ccFrame = document.getElementById("ccSandboxFrame");
          if (ccFrame) ccFrame.src = finalDone.liveUrl;
        }
        if (latestHtml) {
          showVisionPreviewFromHtml(latestTitle, latestHtml, finalDone.summary || "تم البناء والفحص الذاتي بنجاح", "Verification Passed ✅");
        }
        pushJokerChat("model", finalDone.summary || `تم بناء وفحص ${finalDone.filesCount} ملفات بنجاح.`, {
          ok: true,
          workspace: finalDone.liveUrl || "generated-projects",
          equations: [`Dynamic Pipeline -> ${finalDone.liveUrl || "Live Sandbox"}`],
          steps: [{ phase: "Verified Build", status: "done", detail: `${finalDone.filesCount} files • Verification Passed` }],
        });
        await speakSingleEgyptianVoice(`تم يا بشمهندس محمود! بنيت وفحصت ${finalDone.filesCount} ملفات بنجاح عبر البث الحي والتصحيح الذاتي، والمعاينة شغالة قدامك الآن.`);
      }
      return finalDone;
    } catch (err) {
      addTerm(`❌ ${err?.message || err}`, "#fca5a5");
      return null;
    }
  }

  async function runLiveEngineerBuild(promptText, explicitType, extra = {}) {
    // تشغيل البث الحي الفوري بنمط Antigravity ReAct Loop بدلاً من الانتظار الصامت
    if (!extra?.forceLegacy) {
      return await runAntigravityStreamDrawer(promptText, explicitType);
    }
    setBubbleText("⚙️ مهندس البرمجيات Mr. Joker يبني المشروع وملفاته الآن...");
    try {
      const res = await fetch(`${API_BASE}/api/joker-engineer`, {
        method: "POST",
        headers: getSessionAuthHeaders(),
        body: JSON.stringify({
          action: "build_project",
          prompt: promptText,
          projectType: explicitType || undefined,
          industry: extra.industry || undefined,
          clientName: extra.clientName || undefined,
          trainingNotes: getTrainingNotes(),
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        await speakSingleEgyptianVoice(data.error || "حصل خطأ أثناء بناء المشروع.");
        return;
      }

      // Update Engineer Tab UI if present in CRM
      const previewFrame = document.getElementById("jokerEngPreviewFrame");
      const filesBox = document.getElementById("jokerEngFilesList");
      const summaryBox = document.getElementById("jokerEngSummaryBox");
      if (summaryBox) {
        const engBadge = data.engine ? `<span style="display:inline-block;margin-right:8px;padding:2px 9px;border-radius:999px;background:rgba(34,197,94,0.18);border:1px solid #22c55e;color:#86efac;font-size:0.72rem;font-weight:800;">⚡ ${escapeHtml(data.engine)}</span>` : "";
        const filesArr = Array.isArray(data.files) ? data.files : [];
        summaryBox.innerHTML = `
          <div style="padding:14px;border-radius:14px;background:rgba(34,211,238,0.1);border:1px solid #22d3ee;color:#e0f2fe;display:grid;gap:10px;">
            <div>
              <strong>✅ ${escapeHtml(data.title)}</strong>${engBadge}
              <p style="margin-top:4px;font-size:0.84rem;color:#cbd5e1;">${escapeHtml(data.summary)}</p>
            </div>
            ${filesArr.length ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;" id="jokerEngCodeTabs">
                ${filesArr.map((f, idx) => `<button type="button" class="btn btn-outline btn-sm" data-code-tab="${idx}" style="${idx === 0 ? "border-color:#22d3ee;color:#22d3ee;" : ""}">📄 ${escapeHtml(f.path)} (${(f.content || "").length} حرف)</button>`).join("")}
                <button type="button" class="btn btn-primary btn-sm" id="jokerEngCopyActiveBtn">📋 نسخ الكود المعروض</button>
              </div>
              <pre id="jokerEngCodeViewer" dir="ltr" style="margin:0;max-height:240px;overflow:auto;padding:12px;border-radius:10px;background:#030712;border:1px solid rgba(34,211,238,0.28);color:#a5f3fc;font-size:0.76rem;line-height:1.5;white-space:pre-wrap;word-break:break-word;text-align:left;"></pre>
            ` : ""}
          </div>
        `;
        if (filesArr.length) {
          let activeIdx = 0;
          const viewer = document.getElementById("jokerEngCodeViewer");
          const showFile = (idx) => {
            activeIdx = idx;
            if (viewer) viewer.textContent = filesArr[idx]?.content || "";
            summaryBox.querySelectorAll("[data-code-tab]").forEach((b) => {
              const isAct = Number(b.getAttribute("data-code-tab")) === idx;
              b.style.borderColor = isAct ? "#22d3ee" : "";
              b.style.color = isAct ? "#22d3ee" : "";
            });
          };
          showFile(0);
          summaryBox.querySelectorAll("[data-code-tab]").forEach((b) => {
            b.onclick = () => showFile(Number(b.getAttribute("data-code-tab")));
          });
          const copyBtn = document.getElementById("jokerEngCopyActiveBtn");
          if (copyBtn) {
            copyBtn.onclick = async () => {
              try {
                await navigator.clipboard.writeText(filesArr[activeIdx]?.content || "");
                copyBtn.textContent = "✅ تم النسخ!";
                setTimeout(() => (copyBtn.textContent = "📋 نسخ الكود المعروض"), 1600);
              } catch (_) {}
            };
          }
        }
      }
      if (previewFrame) {
        if (data.previewUrl) {
          previewFrame.src = data.previewUrl;
          const bdg = document.getElementById("jokerEngActiveUrlBadge");
          const lnk = document.getElementById("jokerEngOpenLiveLink");
          if (bdg) bdg.textContent = `✅ معاينة حية: ${data.slug || data.previewUrl}`;
          if (lnk) { lnk.href = data.previewUrl; lnk.style.display = "inline-block"; }
        }
        else if (data.previewHtml) previewFrame.srcdoc = data.previewHtml;
      }
      if (filesBox && Array.isArray(data.files)) {
        filesBox.innerHTML =
          `<button type="button" class="btn btn-primary btn-sm" id="jokerEngDownloadAllBtn">📦 تحميل كل ملفات المشروع (${data.files.length} ملفات)</button>` +
          data.files
            .map((f, idx) => `<button type="button" class="btn btn-outline btn-sm" data-eng-file-idx="${idx}">⬇️ ${escapeHtml(f.path)}</button>`)
            .join("");
        const dlAll = document.getElementById("jokerEngDownloadAllBtn");
        if (dlAll) {
          dlAll.onclick = () => {
            data.files.forEach((f, i) => {
              setTimeout(() => downloadTextFile(f.path.replace(/\//g, "_"), f.content), i * 260);
            });
          };
        }
        filesBox.querySelectorAll("[data-eng-file-idx]").forEach((btn) => {
          btn.onclick = () => {
            const f = data.files[Number(btn.getAttribute("data-eng-file-idx"))];
            if (f) downloadTextFile(f.path.split("/").pop(), f.content);
          };
        });
      }

      const sqlFile = (data.files || []).find((f) => f.path.endsWith(".sql"));
      const htmlFile = (data.files || []).find((f) => f.path.endsWith(".html")) || { content: data.previewHtml || "" };
      lastBlueprint = {
        title: data.title,
        industry: data.industry,
        sql: sqlFile ? sqlFile.content : "-- SQL Schema ready",
        html: htmlFile.content || data.previewHtml || "",
      };
      showBlueprintCard(lastBlueprint);

      if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-engineer")) {
        window.switchTab("engineer");
      }

      try {
        const saveRes = await crmRestCall("projects", "POST", {
          project_name: data.title,
          client_name: extra.clientName || data.industry || "مشروع جديد",
          service_type: data.projectType === "mobile_app" ? "تطبيق موبايل" : data.projectType === "crm" ? "نظام CRM" : "موقع إلكتروني",
          assigned_to: "مستر جوكر",
          stage: "in_progress",
          progress: 40,
          notes: data.summary,
        });
        if (saveRes.ok && typeof window.loadProjects === "function") {
          await window.loadProjects();
          window.renderOverview && window.renderOverview();
        }
      } catch (_) { }

      await speakSingleEgyptianVoice(
        `تم التنفيذ يا بشمهندس! بنيت لك ${data.title} كامل بالواجهة وقاعدة البيانات والـ API، والمعاينة الحية وملفات التحميل قدامك دلوقتي، وسجلته في الأوبريشن!`
      );
    } catch (_) {
      await speakSingleEgyptianVoice("تعذر الاتصال بمحرك البناء حالياً، تأكد من الشبكة وجرب تاني يا هندسة.");
    }
  }

  async function runLiveSystemMonitor() {
    setBubbleText("🛡️ جاري فحص جميع الأنظمة والـ APIs وحالة السيرفر الآن...");
    try {
      const res = await fetch(`${API_BASE}/api/joker-monitor?action=run_health_check`);
      const data = await res.json();
      const monBox = document.getElementById("jokerMonitorLiveOutput");
      if (monBox && Array.isArray(data.checks)) {
        const isHealthy = String(data.overallHealth || "").toUpperCase().includes("HEALTHY") || (Array.isArray(data.alarms) && data.alarms.length === 0);
        monBox.innerHTML = `
          <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <strong style="color:${isHealthy ? "#4ade80" : "#fca5a5"};">
              ${isHealthy ? "✅ جميع الأنظمة تعمل بكفاءة (Healthy)" : `🚨 تم رصد ${data.alarms?.length || 1} تنبيهات!`}
            </strong>
            ${data.whatsappAlertUrl ? `<a href="${data.whatsappAlertUrl}" target="_blank" class="btn btn-primary btn-sm">📲 إرسال تقرير التنبيه على واتساب</a>` : ""}
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>الخدمة / الـ API</th><th>الحالة</th><th>زمن الاستجابة</th><th>التفاصيل</th></tr></thead>
            <tbody>
              ${data.checks.map((c) => `<tr>
                <td><strong>${c.name}</strong><div style="font-size:0.74rem;color:#94a3b8;">${c.url}</div></td>
                <td style="color:${c.ok ? "#4ade80" : "#f87171"};font-weight:800;">${c.ok ? `✅ ${c.status}` : `❌ ${c.status || "ERR"}`}</td>
                <td>${c.latencyMs ?? c.ms ?? 0} ms</td>
                <td style="font-size:0.8rem;color:#cbd5e1;">${c.ok ? "يعمل بشكل طبيعي" : (c.diagnosis || "تحتاج فحص")}</td>
              </tr>`).join("")}
            </tbody>
          </table></div>
        `;
      }
      if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-engineer")) {
        window.switchTab("engineer");
      }
      const isHealthyOverall = String(data.overallHealth || "").toUpperCase().includes("HEALTHY") || (Array.isArray(data.alarms) && data.alarms.length === 0);
      if (isHealthyOverall) {
        await speakSingleEgyptianVoice(`فحصت كل الأنظمة والسيرفرات والـ APIs يا هندسة! كلها شغالة تمام 100% ومفيش أي ألارم أو أعطال.`);
      } else {
        await speakSingleEgyptianVoice(`رصدت ${data.alarms?.length || 1} مشكلة في النظام يا بشمهندس! عرضت لك التشخيص والحل على الشاشة، وجهزت لك رابط إبلاغ واتساب.`);
      }
    } catch (_) {
      await speakSingleEgyptianVoice("حصل خطأ أثناء فحص الأنظمة، جرب تاني يا هندسة.");
    }
  }

  window._jokerDesignHtmlMap = window._jokerDesignHtmlMap || {};
  let pendingCommDesign = null;
  let jokerHistory = [];
  try {
    const savedHist = JSON.parse(localStorage.getItem(CHAT_HISTORY_KEY) || "[]");
    if (Array.isArray(savedHist)) jokerHistory = savedHist.slice(-36);
  } catch (_) {}

  function escapeHtmlSafe(v) {
    return String(v || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function compactThumbForStorage(dataUrl) {
    const s = String(dataUrl || "");
    if (!s || s.length <= 85000) return s;
    return "";
  }

  function pushJokerChat(role, text, trace = null) {
    if (!text && !trace) return;
    const entry = { role, text: String(text || "").slice(0, 1200), at: Date.now() };
    if (trace && typeof trace === "object") {
      entry.trace = {
        ok: trace.ok !== false,
        workspace: trace.workspace || "",
        model: trace.model || "",
        apkPath: trace.apkPath || "",
        executedAt: trace.executedAt || new Date().toISOString(),
        syncId: trace.syncId || "",
        steps: Array.isArray(trace.steps) ? trace.steps.slice(0, 10) : [],
        equations: Array.isArray(trace.equations) ? trace.equations.slice(0, 8) : [],
        files: Array.isArray(trace.files)
          ? trace.files.slice(0, 16).map((f) => ({
              rel: f.rel || f.fullPath || "",
              fullPath: f.fullPath || f.rel || "",
              sizeLabel: f.sizeLabel || (f.bytes ? `${f.bytes} B` : ""),
              op: f.op || "write",
            }))
          : [],
        checksRun: Array.isArray(trace.checksRun) ? trace.checksRun.slice(0, 10) : [],
        terminalLogs: Array.isArray(trace.terminalLogs) ? trace.terminalLogs.slice(-18) : [],
        designThumb: compactThumbForStorage(trace.designThumb || ""),
        designHtmlKey: trace.designHtmlKey || "",
      };
    }
    jokerHistory.push(entry);
    if (jokerHistory.length > 40) jokerHistory = jokerHistory.slice(-40);
    try { localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(jokerHistory)); } catch (_) {}
    renderCommDrawer();
    try { window.dispatchEvent(new CustomEvent("joker:history-updated", { detail: { entry, history: jokerHistory } })); } catch (_) {}
  }

  function buildAntigravityTraceHtml(trace) {
    if (!trace) return "";
    const parts = [];
    if (trace.designThumb) {
      parts.push(`<div class="joker-trace-block"><img src="${trace.designThumb}" alt="تصميم" style="max-height:115px;max-width:100%;border-radius:8px;border:1px solid rgba(34,211,238,0.45);object-fit:contain;background:#020617;padding:3px;" /></div>`);
    }
    if (trace.designHtmlKey && window._jokerDesignHtmlMap?.[trace.designHtmlKey]) {
      parts.push(`<div class="joker-trace-block"><button type="button" data-open-design="${escapeHtmlSafe(trace.designHtmlKey)}" style="padding:4px 9px;border-radius:7px;border:1px solid #22d3ee;background:rgba(34,211,238,0.16);color:#67e8f9;font-size:0.7rem;font-weight:800;cursor:pointer;">👁️ فتح التصميم التفاعلي لايف</button></div>`);
    }
    if (Array.isArray(trace.equations) && trace.equations.length) {
      parts.push(`<div class="joker-trace-block"><div class="joker-trace-title">📐 المعادلات وطريقة العمل:</div>${trace.equations.map((eq) => `<div class="joker-trace-eq">• ${escapeHtmlSafe(eq)}</div>`).join("")}</div>`);
    }
    if (Array.isArray(trace.steps) && trace.steps.length) {
      parts.push(`<div class="joker-trace-block"><div class="joker-trace-title">⚡ خطوات التنفيذ الفعلية:</div><div style="display:flex;flex-wrap:wrap;gap:4px;">${trace.steps.map((s) => `<span class="joker-trace-step ${s.status === "error" ? "err" : s.status === "warn" ? "warn" : "ok"}">${s.status === "error" ? "❌" : s.status === "warn" ? "⚠️" : "✅"} ${escapeHtmlSafe(s.phase || "")}: ${escapeHtmlSafe(s.detail || "")}</span>`).join("")}</div></div>`);
    }
    if (Array.isArray(trace.files) && trace.files.length) {
      parts.push(`<div class="joker-trace-block"><div class="joker-trace-title">📁 ملفات محققة على الهارد (${trace.files.length}):</div>${trace.files.map((f) => `<div class="joker-trace-file" dir="ltr">✅ ${escapeHtmlSafe(f.fullPath || f.rel)} <span style="color:#34d399;">(${escapeHtmlSafe(f.sizeLabel || f.op)})</span></div>`).join("")}</div>`);
    }
    if (trace.apkPath) {
      parts.push(`<div class="joker-trace-file" dir="ltr" style="color:#67e8f9;">📦 APK: ${escapeHtmlSafe(trace.apkPath)}</div>`);
    }
    if (Array.isArray(trace.terminalLogs) && trace.terminalLogs.length) {
      parts.push(`<details class="joker-trace-details"><summary>💻 السجل الحقيقي (${trace.terminalLogs.length} سطر)</summary><pre dir="ltr">${escapeHtmlSafe(trace.terminalLogs.join("\n"))}</pre></details>`);
    }
    if (!parts.length) return "";
    return `<div class="joker-trace-box">${parts.join("")}</div>`;
  }

  let _historySyncedOnce = false;
  async function syncPersistedExecutionHistory(force = false) {
    if (_historySyncedOnce && !force) return;
    if (!/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) return;
    _historySyncedOnce = true;
    try {
      const r = await fetch(`${API_BASE}/api/joker-self-upgrade`, { headers: await getAdminAuthHeaders() });
      const d = await r.json();
      const list = Array.isArray(d?.recentHistory) ? d.recentHistory : (Array.isArray(d?.recentTasks) ? d.recentTasks : []);
      if (!list.length) return;
      const existingIds = new Set(jokerHistory.map((m) => m.trace?.syncId || m.trace?.executedAt).filter(Boolean));
      const additions = [];
      for (const item of list.slice(0, 6).reverse()) {
        const sid = item.executedAt || "";
        if (!sid || existingIds.has(sid)) continue;
        existingIds.add(sid);
        if (item.task) additions.push({ role: "user", text: item.task, at: new Date(sid).getTime() || Date.now() });
        additions.push({
          role: "model",
          text: item.summaryAr || (item.ok ? "تم التنفيذ الفعلي." : "تعذر التنفيذ."),
          at: (new Date(sid).getTime() || Date.now()) + 1,
          trace: {
            ok: Boolean(item.ok),
            workspace: item.workspace || "",
            model: item.model || "",
            apkPath: item.apkPath || "",
            executedAt: sid,
            syncId: sid,
            steps: item.steps || [],
            equations: item.equations || [],
            files: item.modifiedFiles || [],
            checksRun: item.checksRun || [],
            terminalLogs: (item.terminalLogs || []).slice(-12),
          },
        });
      }
      if (additions.length) {
        jokerHistory = [...additions, ...jokerHistory].slice(-40);
        try { localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(jokerHistory)); } catch (_) {}
        renderCommDrawer();
      }
    } catch (_) {}
  }

  function renderPendingCommDesignPreview() {
    const bar = document.getElementById("jokerPendingDesignBar");
    if (!bar) return;
    if (!pendingCommDesign?.dataUrl) {
      bar.style.display = "none";
      bar.innerHTML = "";
      return;
    }
    bar.style.display = "flex";
    bar.innerHTML = `
      <img src="${pendingCommDesign.dataUrl}" alt="design" style="height:36px;width:36px;border-radius:7px;object-fit:cover;border:1px solid #22d3ee;" />
      <span style="flex:1;font-size:0.72rem;color:#a5f3fc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">🖼️ تصميم مرفق: ${escapeHtmlSafe(pendingCommDesign.fileName || "صورة تصميم")}</span>
      <button type="button" id="jokerClearPendingDesignBtn" style="background:none;border:none;color:#fca5a5;cursor:pointer;font-weight:900;">✕</button>
    `;
    document.getElementById("jokerClearPendingDesignBtn")?.addEventListener("click", () => {
      pendingCommDesign = null;
      renderPendingCommDesignPreview();
    });
  }

  function attachDesignImageFileToUnifiedBar(file) {
    if (!file || !String(file.type || "").startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      pendingCommDesign = {
        dataUrl,
        imageBase64: dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl,
        mimeType: file.type || "image/png",
        fileName: file.name || "design.png",
      };
      renderPendingCommDesignPreview();
    };
    reader.readAsDataURL(file);
  }

  async function runUnifiedExecutiveCommand(rawText, opts = {}) {
    const clean = String(rawText || "").trim();
    const attached = opts.design || pendingCommDesign || null;
    if (!clean && !attached) return null;

    pendingCommDesign = null;
    renderPendingCommDesignPreview();

    const drawer = document.getElementById("jokerCommDrawer");
    if (drawer && !opts.silentDrawer) drawer.classList.add("open");

    pushJokerChat("user", clean || "تحليل وبناء التصميم المرفق", attached?.dataUrl ? { designThumb: attached.dataUrl } : null);

    if (attached?.imageBase64) {
      const res = await runVisionBuildOnImage(attached.imageBase64, attached.mimeType, clean, attached.fileName || "Uploaded Design", "unified-upload");
      try {
        window.dispatchEvent(new CustomEvent("joker:pow-updated", {
          detail: {
            status: res?.ok ? "done" : "error",
            statusLabel: res?.ok ? "تم بناء التصميم وحفظه في الهيستوري ✅" : "فشل تحليل التصميم ⚠️",
            equations: res?.equations || ["Vision-to-Code Pipeline: Design Image -> Gemini Vision -> Live HTML/CSS Preview"],
            steps: [{ phase: "Vision Build", status: res?.ok ? "done" : "error", detail: res?.summaryAr || res?.error || "Vision build" }],
            terminalLogs: [`[Vision Build] ${res?.summaryAr || res?.error || ""}`],
          },
        }));
      } catch (_) {}
      return res;
    }

    const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
    const isFlutterCmd = /(ابني تطبيق الموبايل|ابني تطبيق فلاتر|ابني تطبيق flutter|اعمل apk|بناء apk|build flutter|build_flutter_app_now|تطبيق الموبايل|طلع apk)/i.test(clean);
    const isCodeExecCmd = opts.forceExec || /(عدّل|عدل|طوّر|طور|انشئ صفحة|أنشئ صفحة|بناء صفحة|ابني صفحة|برمج|اكتب كود|كود|ملف|هاتلي|صلح|أصلح|movie-night|landing|crm\.html|command-center|mr-joker-mobile)/i.test(clean);

    if (isLocalHost && isFlutterCmd) {
      return await executeLiveToolCall({ name: "build_flutter_app_now", args: { appTitle: opts.appTitle || "MR. JOKER Master Controller" } });
    }
    if (isLocalHost && isCodeExecCmd) {
      const ws = opts.workspace || (/(flutter|apk|mobile|موبايل|فلاتر|dart)/i.test(clean) ? "mr-joker-mobile" : "mahmoud-landing");
      return await executeLiveToolCall({ name: "execute_full_engineering_task", args: { task: clean, workspace: ws, rebuildApk: ws === "mr-joker-mobile" } });
    }

    sendTextToLiveOrBrain(clean, true);
    return { ok: true, routed: "brain" };
  }

  function renderCommDrawer() {
    const msgBox = document.getElementById("jokerCommMessages");
    if (msgBox) {
      if (!jokerHistory.length) {
        msgBox.innerHTML = '<div style="font-size:0.8rem;color:#94a3b8;text-align:center;padding:12px;">مسار موحّد: اكتب أي أمر أو ارفع صورة تصميم (أو اسحب من واتساب) وهيظهر هنا التنفيذ الفعلي + المعادلات + الملفات الحقيقية.</div>';
      } else {
        msgBox.innerHTML = jokerHistory.slice(-24).map((m) => `
          <div style="display:flex;justify-content:${m.role === "user" ? "flex-start" : "flex-end"};margin-bottom:8px;">
            <div style="max-width:94%;padding:8px 11px;border-radius:12px;font-size:0.79rem;line-height:1.5;background:${m.role === "user" ? "rgba(34,211,238,0.14)" : "rgba(15,23,42,0.94)"};border:1px solid ${m.role === "user" ? "rgba(34,211,238,0.42)" : "rgba(168,85,247,0.38)"};color:#f1f5f9;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px;">
                <strong style="font-size:0.68rem;color:${m.role === "user" ? "#22d3ee" : "#c084fc"};">${m.role === "user" ? "م. محمود" : "مستر جوكر (تنفيذ فعلي)"}</strong>
                <span style="font-size:0.62rem;color:#64748b;">${m.at ? new Date(m.at).toLocaleTimeString("ar-EG") : ""}</span>
              </div>
              <div style="white-space:pre-wrap;word-break:break-word;">${escapeHtmlSafe(m.text || "")}</div>
              ${buildAntigravityTraceHtml(m.trace)}
            </div>
          </div>
        `).join("");
        msgBox.querySelectorAll("[data-open-design]").forEach((btn) => {
          btn.onclick = () => {
            const k = btn.getAttribute("data-open-design");
            const rec = window._jokerDesignHtmlMap?.[k];
            if (rec?.html) showVisionPreviewFromHtml(rec.title || "معاينة التصميم", rec.html, rec.summary || "", rec.meta || "Unified History");
          };
        });
        msgBox.scrollTop = msgBox.scrollHeight;
      }
    }
    const rulesBox = document.getElementById("jokerRulesList");
    if (rulesBox) {
      const rules = getTrainingNotes();
      rulesBox.innerHTML = rules.length
        ? rules.map((r, i) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:8px;background:rgba(34,211,238,0.08);border:1px solid rgba(34,211,238,0.22);font-size:0.75rem;color:#e2e8f0;"><span>• ${escapeHtmlSafe(r)}</span><button type="button" data-del-rule="${i}" style="background:none;border:none;color:#f87171;cursor:pointer;font-weight:900;">✕</button></div>`).join("")
        : '<div style="font-size:0.74rem;color:#64748b;">لا توجد قواعد تدريب مخصصة بعد — اكتب أو قول "اتعلم إن..."</div>';
      rulesBox.querySelectorAll("[data-del-rule]").forEach((b) => {
        b.onclick = () => removeTrainingNote(Number(b.getAttribute("data-del-rule")));
      });
    }
  }

  function openLivePageInFrontOfEyes(url) {
    const cleanUrl = String(url || `${SITE_ORIGIN}/`).trim();
    const isInternal = cleanUrl.startsWith(SITE_ORIGIN);
    // منع تشغيل نسخة ثانية من صوت مستر جوكر داخل الـ iframe حتى لا تتضارب الأصوات أبداً
    const iframeUrl = isInternal
      ? cleanUrl + (cleanUrl.includes("?") ? "&" : "?") + "joker=0"
      : cleanUrl;
    if (!isInternal) {
      try { window.open(cleanUrl, "_blank", "noopener,noreferrer"); } catch (_) {}
    }

    let modal = document.getElementById("jokerLivePageViewer");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "jokerLivePageViewer";
      modal.style.cssText =
        "position:fixed;inset:14px;z-index:2147483640;background:#050b16;border:2px solid #22d3ee;border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,0.88);display:flex;flex-direction:column;overflow:hidden;direction:rtl;font-family:'Cairo',sans-serif;";
      document.body.appendChild(modal);
    }

    const pageLabel = cleanUrl.includes("/landing")
      ? "🚀 اللاندينج بيج (Landing Page)"
      : cleanUrl === `${SITE_ORIGIN}/` || cleanUrl === SITE_ORIGIN
      ? "🌐 الويب سايت الرسمي (Website)"
      : `🌐 ${cleanUrl}`;

    modal.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:#0c172a;border-bottom:1px solid rgba(34,211,238,0.35);flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <strong style="color:#22d3ee;font-size:0.95rem;">${pageLabel}</strong>
          <code style="font-size:0.74rem;color:#94a3b8;background:#050b16;padding:3px 8px;border-radius:8px;direction:ltr;">${cleanUrl}</code>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <a href="${cleanUrl}" target="_blank" rel="noopener" style="padding:6px 11px;border-radius:9px;background:rgba(34,211,238,0.18);border:1px solid #22d3ee;color:#67e8f9;font-size:0.78rem;font-weight:800;text-decoration:none;">↗ فتح في نافذة مستقلة</a>
          <button type="button" id="jokerViewerPriceBtn" style="padding:6px 11px;border-radius:9px;border:none;background:linear-gradient(135deg,#f59e0b,#f97316);color:#04101f;font-family:inherit;font-weight:900;font-size:0.78rem;cursor:pointer;">💰 تعديل الأسعار</button>
          <button type="button" id="jokerViewerUpgradeBtn" style="padding:6px 11px;border-radius:9px;border:none;background:linear-gradient(135deg,#22c55e,#06b6d4);color:#04101f;font-family:inherit;font-weight:900;font-size:0.78rem;cursor:pointer;">🚀 Upgrade / تطوير</button>
          <button type="button" id="jokerViewerReloadBtn" style="padding:6px 10px;border-radius:9px;border:1px solid rgba(148,163,184,0.4);background:#050b16;color:#e2e8f0;font-family:inherit;font-size:0.78rem;cursor:pointer;">🔄 تحديث</button>
          <button type="button" id="jokerViewerCloseBtn" style="padding:6px 12px;border-radius:9px;border:1px solid #ef4444;background:rgba(239,68,68,0.18);color:#fca5a5;font-family:inherit;font-weight:900;font-size:0.78rem;cursor:pointer;">✕ إغلاق</button>
        </div>
      </div>
      <div style="flex:1;position:relative;background:#020617;">
        ${
          isInternal
            ? `<iframe id="jokerLivePageFrame" src="${iframeUrl}" style="width:100%;height:100%;border:none;background:#fff;"></iframe>`
            : `<div style="height:100%;display:grid;place-items:center;padding:24px;text-align:center;color:#e2e8f0;">
                <div style="max-width:480px;display:grid;gap:14px;">
                  <strong style="font-size:1.1rem;color:#22d3ee;">🌐 تم فتح الموقع الخارجي في نافذة جديدة</strong>
                  <div style="font-size:0.86rem;color:#94a3b8;">المواقع الخارجية زي GitHub وVercel وSupabase بتمنع العرض داخل iframe لأسباب أمنية — اضغط الزر ده لو النافذة ما ظهرتش:</div>
                  <a href="${cleanUrl}" target="_blank" rel="noopener" style="padding:12px 20px;border-radius:12px;background:linear-gradient(135deg,#22d3ee,#a855f7);color:#04101f;font-weight:900;text-decoration:none;">🔗 افتح ${cleanUrl} الآن ↗</a>
                </div>
              </div>`
        }
      </div>
    `;
    modal.style.display = "flex";

    document.getElementById("jokerViewerCloseBtn").onclick = () => {
      const f = document.getElementById("jokerLivePageFrame");
      if (f) f.src = "about:blank";
      modal.style.display = "none";
    };
    const rel = document.getElementById("jokerViewerReloadBtn");
    if (rel) rel.onclick = () => {
      const f = document.getElementById("jokerLivePageFrame");
      if (f) f.src = iframeUrl + "&t=" + Date.now();
    };
    const pBtn = document.getElementById("jokerViewerPriceBtn");
    if (pBtn) pBtn.onclick = () => {
      modal.style.display = "none";
      if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-evolve")) {
        window.switchTab("evolve");
        const sel = document.getElementById("jokerEvolveTargetFile");
        const inp = document.getElementById("jokerEvolvePrompt");
        if (sel) sel.value = cleanUrl.includes("/landing") ? "landing.html" : "index.html";
        if (inp) { inp.value = "عدّل الأسعار والباقات في الصفحة كالتالي: "; inp.focus(); }
      }
    };
    const uBtn = document.getElementById("jokerViewerUpgradeBtn");
    if (uBtn) uBtn.onclick = () => {
      modal.style.display = "none";
      if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-evolve")) {
        window.switchTab("evolve");
        const sel = document.getElementById("jokerEvolveTargetFile");
        const inp = document.getElementById("jokerEvolvePrompt");
        if (sel) sel.value = cleanUrl.includes("/landing") ? "landing.html" : "index.html";
        if (inp) { inp.value = "اعمل Upgrade وتطوير شامل لتصميم ومحتوى الصفحة: "; inp.focus(); }
      }
    };
  }

  async function executeBrainAction(action, fallbackReply) {
    const type = action?.type || "none";
    const target = String(action?.target || "").trim();
    const sidebarGuard = isCrmPage && window.innerWidth > 960 ? 290 : 18;
    const stageEl = document.getElementById("mrJokerHumanStage");
    const stageW = stageEl?.offsetWidth || 244;
    const maxL = Math.max(24, window.innerWidth - sidebarGuard - stageW);
      // تشغيل الصوت المصري بالتوازي (غير معطّل) حتى يظهر النص ويتنفذ الأمر فوراً بدون انتظار الصوت
      const speakAsync = (msg) => {
        if (!msg) return;
        speakSingleEgyptianVoice(msg).catch(() => {});
      };
      if (fallbackReply) {
        pushJokerChat("model", fallbackReply);
        setStatusPill(`💬 ${String(fallbackReply).slice(0, 54)}`, "idle");
      }

      if (type === "move_joker") {
        const positions = [
          [20, 18],
          [Math.max(24, Math.floor(maxL * 0.5)), 22],
          [maxL, 22],
          [20, Math.max(40, window.innerHeight - 260)],
        ];
        const pick = target === "left" ? positions[0] : target === "right" ? positions[2] : positions[Math.floor(Math.random() * positions.length)];
        moveJokerToPosition(pick[0], pick[1]);
        speakAsync(fallbackReply);
        return true;
      }
      if (type === "open_self_patch") {
        openSelfPatchModal();
        await speakSingleEgyptianVoice(fallbackReply || "فتحتلك نافذة إضافة المعادلات والتعديل الذاتي قدامك يا هندسة، اكتب أو الصق اللي عايزه واضغط نفّذ وعدّل نفسك.");
        return true;
      }
      if (type === "switch_tab") {
        if (isCrmPage && typeof window.switchTab === "function") {
          const tab = target || "overview";
          if (document.getElementById(`tab-${tab}`)) {
            window.switchTab(tab);
            if (tab === "intelligence") window.MrJokerLiveEngine?.renderMarketIntelligence?.();
            speakAsync(fallbackReply || explainTabInDetail(tab));
            return true;
          }
        } else {
          speakAsync("الأقسام دي موجودة داخل لوحة تحكم الـ سي آر إم، افتح صفحة الـ سي آر إم وهنقلّك ليها فوراً!");
          return true;
        }
      }
      if (type === "click_button") {
        const map = {
          add_lead: "[onclick*='openAddLeadModal']",
          add_project: "[onclick*='openAddProjectModal']",
          add_ticket: "[onclick*='openAddTicketModal']",
          refresh: "[onclick*='refreshAll']",
          add_member: "[onclick*='openAddMemberModal']",
        };
        const sel = map[target];
        const btn = sel ? document.querySelector(sel) : null;
        if (btn) {
          highlightAndFocusElement(btn);
          setTimeout(() => btn.click(), 350);
          speakAsync(fallbackReply);
          return true;
        }
      }
      if (type === "open_url" || type === "navigate_page") {
        const rawTarget = String(target || action?.url || action?.prompt || "").trim();
        let finalUrl = rawTarget;
        if (!finalUrl || finalUrl === "/") finalUrl = `${SITE_ORIGIN}/`;
        else if (finalUrl.startsWith("/")) finalUrl = `${SITE_ORIGIN}${finalUrl}`;
        else if (!/^https?:\/\//i.test(finalUrl)) finalUrl = `https://${finalUrl}`;

        openLivePageInFrontOfEyes(finalUrl);
        addCommMessage("joker", `🌐 فتحتلك الصفحة قدام عينك: ${finalUrl}`, `<a href="${finalUrl}" target="_blank" rel="noopener" style="display:inline-block;margin-top:4px;padding:6px 12px;border-radius:8px;background:rgba(34,211,238,0.18);border:1px solid #22d3ee;color:#67e8f9;font-weight:800;text-decoration:none;">🔗 فتح في نافذة مستقلة ↗</a>`);
        speakAsync(fallbackReply || "فتحتلك الصفحة قدام عينك حالاً يا بشمهندس محمود!");
        return true;
      }
      if (type === "update_pricing" || type === "upgrade_site") {
        const reqText = String(action?.prompt || target || "").trim();
        const targetFile = /(لاندينج|لاندنج|هبوط)/i.test(reqText)
          ? "landing.html"
          : /(ويب سايت|الموقع الرئيسي|index)/i.test(reqText)
          ? "index.html"
          : "crm.html";
        if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-evolve")) {
          window.switchTab("evolve");
          const sel = document.getElementById("jokerEvolveTargetFile");
          const inp = document.getElementById("jokerEvolvePrompt");
          if (sel && Array.from(sel.options).some((o) => o.value === targetFile)) sel.value = targetFile;
          if (inp && reqText) inp.value = reqText;
        } else {
          openSelfPatchModal();
          const inp = document.getElementById("jokerSelfPatchInput");
          if (inp && reqText) inp.value = reqText;
        }
        speakAsync(fallbackReply || "فتحتلك لوحة التعديل والترقية وجاهز أعدّل الأسعار وأعمل الأبجريد فوراً يا هندسة!");
        return true;
      }
      if (type === "inspect_url") {
        const rawU = target || String(action?.prompt || "").trim();
        const u = rawU.startsWith("/") ? `${SITE_ORIGIN}${rawU}` : rawU || `${SITE_ORIGIN}/`;
        inspectExternalLandingPage(u).catch(() => {});
        return true;
      }
      if (type === "build_project") {
        if (fallbackReply) speakAsync(fallbackReply);
        runLiveEngineerBuild(action.prompt || target || "موقع ونظام CRM متكامل", undefined, {
          industry: action.industry || "",
          clientName: action.clientName || "",
        }).catch(() => {});
        return true;
      }
      if (type === "run_monitor") {
        runLiveSystemMonitor().catch(() => {});
        return true;
      }
      if (type === "create_meeting") {
        startInteractiveMeetingSession().catch(() => {});
        return true;
      }
      if (type === "show_board") {
        const overlay = ensureMeetingOverlayDOM();
        overlay.classList.add("open");
        const extLink = document.getElementById("jokerMeetExternalLink");
        if (extLink && (!extLink.getAttribute("href") || extLink.getAttribute("href") === "#")) {
          extLink.href = `https://meet.element.io/MahmoudQutb-MrJoker-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        }
        const targetTab = ["errors", "formulas", "projects", "design", "evolve_formulas", "capabilities"].includes(target) ? target : "formulas";
        overlay.querySelectorAll("[data-mtab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-mtab") === targetTab));
        loadMeetingDashboardData().then(() => renderMeetingTab(targetTab)).catch(() => {});
        speakAsync(fallbackReply || "عرضتها لك قدامك على الداشبورد التفاعلي حالاً يا بشمهندس محمود، إيه رأيك فيها؟");
        return true;
      }
      if (type === "generate_pdf") {
        generatePdfReport().catch(() => {});
        return true;
      }
      if (type === "explain_dashboard") {
        explainMyDashboard().catch(() => {});
        return true;
      }
      if (type === "save_memory") {
        const rule = action.prompt || target || "";
        if (rule) addTrainingNote(rule);
        speakAsync(fallbackReply || `حفظت التوجيه ده في ذاكرتي يا هندسة وهلتزم بيه دايماً.`);
        return true;
      }
      if (type === "toggle_public_client") {
        setPublicClientAccess(target !== "hide");
        return true;
      }
      if (type === "send_whatsapp") {
        const rawPhone = String(action.phone || target || action.prompt || "");
        const m = rawPhone.match(/(01[0125]\d{8}|\+?\d{10,14})/);
        if (m) {
          let digits = m[1].replace(/[^\d]/g, "");
          if (digits.startsWith("01") && digits.length === 11) digits = "2" + digits;
          const waMsg = action.prompt && action.prompt.length > 8
            ? action.prompt
            : "أهلاً بحضرتك يا فندم! معاك منظومة المهندس محمود قطب، جاهزين نبدأ تنفيذ مشروعك فوراً.";
          window.open(`https://wa.me/${digits}?text=${encodeURIComponent(waMsg)}`, "_blank", "noopener");
          speakAsync(fallbackReply || "فتحتلك محادثة الواتساب مع العميل حالاً يا هندسة!");
          return true;
        }
      }
      if (type === "create_ticket") {
        const prompt = String(action.prompt || target || "");
        const phoneM = String(action.phone || prompt).match(/(01[0125]\d{8}|\+?\d{10,14})/);
        const clientName = String(action.clientName || "").trim() || "عميل دعم فني";
        const subject = String(action.projectName || prompt || "طلب دعم فني جديد").slice(0, 120);
        const tRes = await crmRestCall("support_tickets", "POST", {
          client_name: clientName,
          client_whatsapp: phoneM ? phoneM[1] : "",
          subject,
          priority: "high",
          status: "open",
          assigned_to: "مستر جوكر",
          notes: prompt,
        });
        if (tRes.ok) {
          if (typeof window.refreshAll === "function") window.refreshAll().catch(() => {});
          if (isCrmPage && typeof window.switchTab === "function") window.switchTab("support");
          speakAsync(fallbackReply || `فتحت تذكرة دعم للعميل ${clientName} وسجلتها في قسم خدمة العملاء يا هندسة!`);
        } else {
          speakAsync("حصلت مشكلة في تسجيل التذكرة في قاعدة البيانات — اتأكد إنك مسجّل دخول في الـ سي آر إم يا هندسة.");
        }
        return true;
      }
      if (type === "create_client" || type === "create_project") {
        const prompt = String(action.prompt || target || "");
        const phoneM = String(action.phone || prompt).match(/(01[0125]\d{8}|\+?\d{10,14})/);
        const nameMatch = prompt.match(/العميل\s+([^\s]+(?:\s+[^\s]+)?)/i) || prompt.match(/([^\s]+(?:\s+[^\s]+)?)\s+عايز/i);
        const projectMatch = prompt.match(/مشروع\s+([^\n]+)/i) || prompt.match(/يبدأ\s+([^\n]+)/i);
        const clientName = String(action.clientName || "").trim() || (nameMatch ? nameMatch[1].replace(/(عايز|يبدأ|في|مشروع)/gi, "").trim() || "عميل جديد" : "عميل جديد");
        const projectName = String(action.projectName || "").trim() || (projectMatch ? projectMatch[1].trim() : (prompt.slice(0, 70) || "مشروع جديد"));
        const phone = phoneM ? phoneM[1] : "غير محدد";
        try {
          const lRes = await crmRestCall("leads", "POST", {
            full_name: clientName,
            whatsapp_number: phone,
            service_type: String(action.industry || "مشروع مخصص"),
            project_description: projectName,
            مشروع_وصف: projectName,
            deal_value: Number(action.dealValue || 0) || 0,
            assigned_to: "مستر جوكر",
            status: type === "create_project" ? "won" : "new",
            source: "voice_command",
          });
          const pRes = await crmRestCall("projects", "POST", {
            project_name: projectName.slice(0, 80),
            client_name: clientName,
            client_whatsapp: phoneM ? phoneM[1] : "",
            service_type: String(action.industry || "مشروع مخصص"),
            assigned_to: "مستر جوكر",
            stage: "in_progress",
            progress: 15,
            notes: prompt,
          });
          if (lRes.ok || pRes.ok) {
            if (typeof window.refreshAll === "function") window.refreshAll().catch(() => {});
            if (isCrmPage && typeof window.switchTab === "function") window.switchTab(type === "create_project" ? "operations" : "sales");
            speakAsync(fallbackReply || `سجلت العميل ${clientName} وفتحت له مشروع ${projectName} وظهرت البيانات قدامك يا هندسة!`);
          } else {
            speakAsync("تعذر الحفظ في قاعدة البيانات حالياً — اتأكد إنك مسجّل دخول في لوحة الـ سي آر إم وجرب تاني.");
          }
        } catch (_) {
          speakAsync(`فاهم يا هندسة: العميل ${clientName} بمشروع ${projectName}، لكن حصل خطأ اتصال وأنا بسجّل في القاعدة.`);
        }
        return true;
      }
      if (fallbackReply) {
        speakAsync(fallbackReply);
        return true;
      }
      return false;
    }

  // مطابقة فورية محلية (<100ms) للأوامر الشائعة المباشرة بدون انتظار أي API
  async function tryFastLocalCommand(t, screen) {
    const clean = String(t || "").trim();
    if (!clean || clean.length > 95) return false;
    if (/(ميتينج|ميتنج|ميتينك|ادخل اجتماع|ابدأ الاجتماع|اعمل اجتماع)/i.test(clean)) {
      await executeBrainAction({ type: "create_meeting", target: "" }, "فتحتلك قاعة الاجتماع حالاً يا هندسة!");
      return true;
    }
    if (/(افحص النظام|فحص النظام|فحص السيستم|افحص السيرفر|راقب السيستم)/i.test(clean)) {
      await executeBrainAction({ type: "run_monitor", target: "" }, "بفحص كل خدمات السيستم قدامك دلوقتي يا هندسة.");
      return true;
    }
    if (/^(ملخص اليوم|اديني ملخص|اديني ملخص الشغل|اشرح الداشبورد|ملخص الداشبورد)/i.test(clean)) {
      const nL = Number(screen.totalLeads || 0);
      const nP = Number(screen.activeProjects || 0);
      const nT = Number(screen.openTickets || 0);
      const msg = isCrmPage
        ? (nL === 0 && nP === 0 && nT === 0
            ? "السيستم نظيف وفاضي تماماً دلوقتي يا هندسة (0 عملاء، 0 مشاريع، 0 تذاكر) وجاهز نضيف أول عميل أو نبدأ أول مشروع حقيقي!"
            : `ملخص اليوم يا هندسة: ${nL} عميل مبيعات، ${nP} مشاريع أوبريشن، و${nT} تذاكر دعم مفتوحة.`)
        : "أنا معاك على الموقع، قولي مجال مشروعك وهساعدك فوراً!";
      await executeBrainAction({ type: "none", target: "" }, msg);
      return true;
    }
    if (/^(عميل جديد|أضف عميل|اضف عميل|اضافة عميل)$/i.test(clean) && isCrmPage) {
      await executeBrainAction({ type: "click_button", target: "add_lead" }, "فتحتلك نموذج إضافة عميل جديد فوراً يا هندسة.");
      return true;
    }
    if (/(نزّل التقرير|نزل التقرير|تقرير pdf|تقرير بي دي اف)/i.test(clean)) {
      await executeBrainAction({ type: "generate_pdf", target: "" }, "بجهّزلك التقرير التنفيذي وهنزله فوراً يا هندسة.");
      return true;
    }
    if (/(افتح تابة المعادلات|تابة المعادلات|عايز أضيف معادلات|عايز اضيف معادلات|أضف معادلات|اضف معادلات|إضافة معادلات)/i.test(clean)) {
      await executeBrainAction({ type: "show_board", target: "evolve_formulas" }, "فتحتلك صندوق إضافة المعادلات والتطوير الذاتي داخل قاعة الاجتماع فوراً يا هندسة، الصق معادلاتك واضغط احفظ وعدّل نفسك.");
      return true;
    }
    if (/(افتح محادثة التعديل|محادثة التعديل|تعديل ذاتي)/i.test(clean)) {
      await executeBrainAction({ type: "open_self_patch", target: "" }, "فتحتلك نافذة إضافة المعادلات والتعديل الذاتي قدامك يا هندسة، اكتب أو الصق معادلاتك واضغط نفّذ وعدّل نفسك.");
      return true;
    }
    if (/(وريني المعادلات|اعرض المعادلات|حاسبة roi)/i.test(clean)) {
      await executeBrainAction({ type: "show_board", target: "formulas" }, "فتحتلك لوحة المعادلات وحاسبة العائد قدامك فوراً.");
      return true;
    }
    if (/^(كمّل|كمل|كمل المشروع|استكمل|كمّل الشغل|كمل اللي كنا فيه)$/i.test(clean)) {
      const lastCtx = getLastProjectContext();
      if (lastCtx?.type === "flutter") {
        executeLiveToolCall({ name: "build_flutter_app_now", args: { appTitle: lastCtx.appTitle || "MR. JOKER AI" } }).then((res) => {
          if (res?.ok) speakSingleEgyptianVoice(`كمّلتلك مشروع Flutter فوراً يا هندسة في ${res.projectDir}!`);
        }).catch(() => {});
      } else {
        const resumePrompt = lastCtx?.prompt || "تطوير وتحديث منظومة MR. JOKER Master Controller";
        runAntigravityStreamDrawer(`استكمال وتطوير المرحلة التالية من: ${resumePrompt}`, lastCtx?.explicitType || undefined).catch(() => {});
      }
      return true;
    }
    if (/(ابني تطبيق الموبايل|ابني تطبيق فلاتر|ابني تطبيق flutter|اعمل apk|بناء apk|build flutter|build_flutter_app_now)/i.test(clean)) {
      saveLastProjectContext({ type: "flutter", appTitle: "MR. JOKER AI" });
      executeLiveToolCall({ name: "build_flutter_app_now", args: { appTitle: "MR. JOKER AI" } }).then((res) => {
        if (res?.ok) {
          speakSingleEgyptianVoice(`تم يا بشمهندس محمود! أنشأت فعلياً ${res.filesCount} ملفات حقيقية لتطبيق Flutter في ${res.projectDir}${res.apkPath ? " وبنيت ملف APK الجاهز" : ""}، وتقدر تفتح المجلد فوراً من سجل العمليات الحية.`);
        }
      }).catch(() => {});
      return true;
    }
    if (/(استلمها|استلم الصورة|استلام الصورة|اسحب الصورة|صورة واتساب|صورة من واتساب|الصورة اللي بعتها|شوف الصورة|نفذه|نفّذه|نفذ التصميم|حوّل التصميم|حول التصميم)/i.test(clean)) {
      receiveAndBuildWhatsAppImage(clean, false).catch(() => {});
      return true;
    }
    if (/(مميزاتك|إيه مميزاتك|ايه مميزاتك|اقتراحاتك|بصمة صوت|بصمه صوت)/i.test(clean)) {
      await executeBrainAction({ type: "show_board", target: "capabilities" }, "عرضتلك كل مميزاتي واقتراحاتي ورابط اجتماع الطلاب والعملاء وبصمة صوتك قدامك حالاً يا هندسة!");
      return true;
    }
    if (/(افتح|وريني|افتحلي|افتح لي|وديني|خش على|ادخل على)/i.test(clean) && !/(ابني|ابن|صمم|برمج|انشئ|أنشئ|افحص|فحص)/i.test(clean)) {
      if (/(لاندينج|لاندنج|صفحة الهبوط|landing)/i.test(clean)) {
        await executeBrainAction({ type: "open_url", target: "/landing" }, "فتحتلك اللاندينج بيج قدام عينك فوراً يا بشمهندس محمود!");
        return true;
      }
      if (/(الويب سايت|ويب سايت|الموقع الرئيسي|الموقع بتاعي|الموقع بتاعنا|website)/i.test(clean)) {
        await executeBrainAction({ type: "open_url", target: "/" }, "فتحتلك الويب سايت الرسمي بتاعك قدام عينك فوراً يا هندسة!");
        return true;
      }
      if (/(البيدج|البيج|صفحة الفيسبوك|الفيسبوك|الفيس|facebook|محمود قطب سيستمز)/i.test(clean)) {
        await executeBrainAction({ type: "open_url", target: "https://www.facebook.com/profile.php?id=61596682871837" }, "فتحتلك بيدج محمود قطب سيستمز الرسمية على فيسبوك فوراً يا هندسة!");
        return true;
      }
    }
    if (isCrmPage && typeof window.switchTab === "function" && /^(افتح|خش|ادخل|روح|وريني)\s+/i.test(clean)) {
      const tabMap = [
        [/(المبيعات|السيلز|العملا)/i, "sales", "فتحتلك قسم المبيعات والعملاء فوراً."],
        [/(الأوبريشن|الاوبريشن|المشاريع)/i, "operations", "دخلتلك على الأوبريشن والمشاريع حالاً."],
        [/(الدعم|التذاكر|خدمة العملا)/i, "support", "فتحتلك قسم الدعم والتذاكر أهو."],
        [/(التطوير الذاتي|تابة التطوير|التطوير|evolve)/i, "evolve", "فتحتلك تابة التطوير الذاتي لمستر جوكر فوراً يا هندسة."],
        [/(المهندس|البناء|المراقبة)/i, "engineer", "فتحتلك غرفة عمليات المهندس فوراً."],
        [/(الأسعار|المنافسين|السوق)/i, "intelligence", "دخلتلك على تحليل السوق والمنافسين أهو."],
        [/(الفريق|الصلاحيات)/i, "team", "فتحتلك قسم الفريق والصلاحيات أهو."],
        [/(الرئيسية|الداشبورد|لوحة القيادة)/i, "overview", "رجعتلك للوحة القيادة الرئيسية أهو."],
      ];
      for (const [re, tab, reply] of tabMap) {
        if (re.test(clean)) {
          await executeBrainAction({ type: "switch_tab", target: tab }, reply);
          return true;
        }
      }
    }
    if (/^(ابني|ابن|صمم|اعمل)\s+(مشروع|موقع|نظام|سيستم|crm|تطبيق|لاندينج)/i.test(clean)) {
      await executeBrainAction({ type: "build_project", prompt: clean }, "تمام يا هندسة، ببدأ أبني لك المشروع بالملفات والمعاينة الحية حالاً!");
      return true;
    }
    return false;
  }

  async function handleBrainTurn(userText, skipUserPush = false) {
    if (window.__CC_UNIFIED_SCREEN__ && typeof window.__ccExecuteVoiceCommand === "function") {
      return await window.__ccExecuteVoiceCommand(userText);
    }
    const t = String(userText || "").trim();
    if (!t) return;

    const screen = readLiveScreenSnapshot();
    clearTimeout(micRestartTimer);
    if (activeMediaRecorder && activeMediaRecorder.state === "recording") {
      try {
        activeMediaRecorder.__cancelSilent && activeMediaRecorder.__cancelSilent();
        activeMediaRecorder.stop();
      } catch (_) { }
    }
    if (speechRec && isMicListening) {
      isMicListening = false;
      try { speechRec.stop(); } catch (_) { }
    }

    // 1) مسار التنفيذ الفوري المحلي (<100ms) للأوامر الشائعة المباشرة بدون انتظار API
    const priorHistory = jokerHistory.slice(-8);
    if (!skipUserPush) pushJokerChat("user", t);
    setStatusPill(`👂 سمعتك: ${t.slice(0, 46)}`, "idle");
    if (await tryFastLocalCommand(t, screen)) {
      return;
    }

    isProcessingTurn = true;
    voiceState = "THINKING";
    updateCharacterVisualState();

    // حارس مهلة صارمة 13 ثانية يضمن استحالة تعليق حالة "بيفكر وبجهز الرد..." أبداً
    const thinkingWatchdog = setTimeout(() => {
      if (isProcessingTurn) {
        isProcessingTurn = false;
        if (!isJokerSpeaking) {
          voiceState = "IDLE";
          updateCharacterVisualState();
          setStatusPill("🎙️ جاهز معاك — اتكلم تاني يا هندسة", "idle");
          scheduleMicRestart(450);
        }
      }
    }, 13000);

    const finishTurn = () => {
      clearTimeout(thinkingWatchdog);
      isProcessingTurn = false;
      if (!isJokerSpeaking) {
        voiceState = "IDLE";
        updateCharacterVisualState();
        scheduleMicRestart(420);
      }
    };

    try {
      // لو المهندس محمود بعت لينك Zoom / Google Meet / Jitsi مباشر ندخل معاه فوراً
      const directMeetMatch = t.match(/https?:\/\/(?:[\w-]+\.)?(?:zoom\.us|meet\.google\.com|meet\.jit\.si|teams\.microsoft\.com)[^\s]*/i);
      if (directMeetMatch) {
        isProcessingTurn = false;
        startInteractiveMeetingSession(directMeetMatch[0]).catch(() => {});
        return;
      }

      // 0.0) سؤال العقل المركزي بمهلة صارمة 12 ثانية (AbortController) + تنفيذ فوري بدون انتظار تحميل الصوت
      try {
        const brainRes = await fetchWithTimeout(
          `${API_BASE}/api/joker-brain`,
          {
            method: "POST",
            headers: getSessionAuthHeaders(),
            body: JSON.stringify({
              message: t,
              screenContext: screen,
              history: priorHistory,
              trainingNotes: getTrainingNotes(),
            }),
          },
          12000
        );
        if (brainRes.ok) {
          const brainData = await brainRes.json();
          if (brainData.ok && brainData.reply) {
            clearTimeout(thinkingWatchdog);
            isProcessingTurn = false;
            if (!isJokerSpeaking) {
              voiceState = "IDLE";
              updateCharacterVisualState();
            }
            if (brainData.details) {
              pushJokerChat("model", `${brainData.reply}\n${brainData.details}`);
            }
            const handled = await executeBrainAction(brainData.action, brainData.reply);
            if (handled) return;
          }
        }
      } catch (_) { }

    // 0) تحريك مستر جوكر على الشاشة بالأمر
    if (/(تحرك|اتحرك|تعالى|روح يمين|روح شمال|لف الشاشة|جولة)/i.test(t) && !/(افتح|خش|ادخل|صمم|ابن)/i.test(t)) {
      const positions = [
        [24, 14],
        [Math.max(24, window.innerWidth - 360), 24],
        [Math.max(24, window.innerWidth - 360), Math.max(40, window.innerHeight - 420)],
        [24, Math.max(40, window.innerHeight - 420)],
      ];
      const pick = /شمال|يسار/i.test(t) ? positions[1] : /فوق/i.test(t) ? positions[3] : positions[Math.floor(Math.random() * positions.length)];
      moveJokerToPosition(pick[0], pick[1]);
      await speakSingleEgyptianVoice("اتحركت وجيتلك هنا على الشاشة يا هندسة! قولي تحب أفتحلك إيه أو أشرحلك إيه؟");
      return;
    }

    // 0.1) الضغط على الأيقونات والأزرار بالأمر ("دوس على / اضغط على / افتح نموذج ...")
    if (/(دوس|اضغط|اكبس|افتح أيقونة|افتح زرار|شغل زرار)/i.test(t)) {
      let targetBtn = null;
      if (/(عميل|مبيعات|سيلز)/i.test(t)) targetBtn = document.querySelector("[onclick*='openAddLeadModal']");
      else if (/(مشروع|أوبريشن)/i.test(t)) targetBtn = document.querySelector("[onclick*='openAddProjectModal']");
      else if (/(تذكرة|دعم)/i.test(t)) targetBtn = document.querySelector("[onclick*='openAddTicketModal']");
      else if (/(تحديث|ريفرش|refresh)/i.test(t)) targetBtn = document.querySelector("[onclick*='refreshAll']");
      else if (/(فحص|ألارم|مراقبة)/i.test(t)) { await runLiveSystemMonitor(); return; }
      else if (/(عضو|فريق|مدير)/i.test(t)) targetBtn = document.querySelector("[onclick*='openAddMemberModal']");

      if (targetBtn) {
        highlightAndFocusElement(targetBtn);
        setTimeout(() => targetBtn.click(), 450);
        await speakSingleEgyptianVoice(`ضغطت لك على (${targetBtn.textContent.trim().slice(0, 35)}) وفتحته قدامك حالاً يا هندسة!`);
        return;
      }
    }

    // 0.2) أوامر الدخول على أقسام الـ CRM، ترتيب العملاء، وإضافة مشاريع العملاء
    if (isCrmPage && typeof window.switchTab === "function") {
      // تقرير PDF
      if (/(pdf|تقرير|ريبورت|report|نزله)/i.test(t) && !/(منافس|أسعار)/i.test(t)) {
        await generatePdfReport();
        return;
      }

      // لوحة تحكم مستر جوكر الخاصة وأخذ رأي المهندس محمود
      if (/(داشبوردك|لوحتك|داشبورد مستر جوكر|إيه رأيك|رايك في ده|غرفة عملياتك)/i.test(t)) {
        await explainMyDashboard();
        return;
      }

      // إضافة عميل جديد + مشروع جديد ("عايزين العميل فلان عايز يبدأ معانا في مشروع كذا")
      if (/(العميل|عميل).*(عايز|يبدأ|مشروع|ننفذ|شغل)/i.test(t) && /(مشروع|نظام|موقع|تطبيق|سيستم|لاندينج|عشان|يبدأ)/i.test(t)) {
        const cleanProj = t.replace(/(عايزين|العميل|يبدأ معانا في|عايز يبدأ|ننفذ|له)/gi, " ").replace(/\s+/g, " ").trim();
        const clientMatch = t.match(/العميل\s+([^\s]+(?:\s+[^\s]+)?)/i);
        const clientName = clientMatch ? clientMatch[1].replace(/(عايز|يبدأ|في|مشروع)/gi, "").trim() || "عميل جديد" : "عميل جديد";
        try {
          await crmRestCall("leads", "POST", {
            full_name: clientName,
            whatsapp_number: "01000000000",
            service_type: "مشروع مخصص",
            project_description: cleanProj,
            مشروع_وصف: cleanProj,
            assigned_to: "مستر جوكر",
            status: "won",
            source: "voice_command",
          });
          await crmRestCall("projects", "POST", {
            project_name: cleanProj.slice(0, 80) || "مشروع جديد",
            client_name: clientName,
            assigned_to: "مستر جوكر",
            stage: "in_progress",
            progress: 15,
            notes: t,
          });
          if (typeof window.refreshAll === "function") await window.refreshAll();
        } catch (_) { }
        window.switchTab("operations");
        await speakSingleEgyptianVoice(
          `ماشي يا هندسة، هننفذه! سجلت العميل (${clientName}) وفتحت له المشروع في الأوبريشن، وقولي أفكارك عشان أظبطلك كل حاجة ونبنيه دلوقتي!`
        );
        return;
      }

      // جلب وترتيب العملاء وعددهم
      if (/(كام عميل|كم عميل|هات العملا|جيب العملا|رتب العملا|رتبهم|دخلهم|عدد العملا)/i.test(t)) {
        window.switchTab("sales");
        if (typeof window.loadLeads === "function") await window.loadLeads();
        const rows = Array.from(document.querySelectorAll("#tab-sales tbody tr"));
        const names = rows.slice(0, 5).map((r) => r.querySelector("strong, .lead-name, td")?.textContent?.trim()).filter(Boolean);
        await speakSingleEgyptianVoice(
          `جبتلك كل العملاء ورتبتهم في قسم المبيعات يا هندسة! معانا حالياً ${rows.length} عميل${names.length ? `، منهم: ${names.join("، و")}` : ""}. تحب نبدأ في مشروع أي عميل فيهم؟`
        );
        return;
      }

      const wantsNav = /(افتح|وريني|ادخل|خش|روح|هات|اشرح|شوف|على|الى|إلى)/i.test(t) || /^(المبيعات|السيلز|الأوبريشن|الاوبريشن|operation|operations|الدعم|الفريق|المهندس|الأسعار|لوحة القيادة)$/i.test(t);
      if (wantsNav && /(الأوبريشن|الاوبريشن|operation|operations|المشاريع|التنفيذ)/i.test(t)) {
        window.switchTab("operations");
        await speakSingleEgyptianVoice(explainTabInDetail("operations"));
        return;
      }
      if (wantsNav && /(المبيعات|السيلز|العملا|sales)/i.test(t)) {
        window.switchTab("sales");
        await speakSingleEgyptianVoice(explainTabInDetail("sales"));
        return;
      }
      if (wantsNav && /(الدعم|خدمة العملا|التذاكر|support)/i.test(t)) {
        window.switchTab("support");
        await speakSingleEgyptianVoice(explainTabInDetail("support"));
        return;
      }
      if (wantsNav && /(الفريق|الصلاحيات|team)/i.test(t)) {
        window.switchTab("team");
        await speakSingleEgyptianVoice(explainTabInDetail("team"));
        return;
      }
      if (wantsNav && /(المهندس|برمجة|إلكترونيات|الكترونيات|المراقبة|مشاريع ذكية|engineer)/i.test(t)) {
        if (document.getElementById("tab-engineer")) {
          window.switchTab("engineer");
          await speakSingleEgyptianVoice(explainTabInDetail("engineer"));
          return;
        }
      }
      if (wantsNav && /(الأسعار|المنافسين|الاستخبارات|البحث)/i.test(t)) {
        window.switchTab("intelligence");
        window.MrJokerLiveEngine?.renderMarketIntelligence?.();
        await speakSingleEgyptianVoice(explainTabInDetail("intelligence"));
        return;
      }
      if (wantsNav && /(لوحة القيادة|الرئيسية|الداشبورد|overview)/i.test(t)) {
        window.switchTab("overview");
        await speakSingleEgyptianVoice(explainTabInDetail("overview"));
        return;
      }
      if (/(فعل|ضيف|أضف|شغل).*(للعميل|للعملا|على اللاندينج)/i.test(t)) {
        setPublicClientAccess(true);
        return;
      }
      if (/(اخفي|إخفاء|اقفل|وقف).*(عن العميل|عن العملا)/i.test(t)) {
        setPublicClientAccess(false);
        return;
      }
    }

    // 1) فتح اللاندينج بيج أو الويب سايت أو أي رابط قدام عين المهندس محمود فوراً (قبل أي أمر تصميم!)
    if (/(افتح|وريني|افتحلي|افتح لي|وديني|خش على|ادخل على).*(لاندينج|لاندنج|صفحة الهبوط|landing|الويب سايت|ويب سايت|الموقع|البيج|page|جيت هاب|فيرسل|سوبابيز|واتساب|يوتيوب|جوجل|فيسبوك)/i.test(t) && !/(ابني|ابن|صمم|برمج|انشئ|أنشئ|افحص|فحص)/i.test(t)) {
      let targetUrl = `${SITE_ORIGIN}/landing`;
      if (/(الويب سايت|ويب سايت|الموقع الرئيسي|الموقع بتاعي|الموقع بتاعنا|website)/i.test(t)) targetUrl = `${SITE_ORIGIN}/`;
      else if (/(جيت هاب|جيتهاب|github)/i.test(t)) targetUrl = "https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker";
      else if (/(فيرسل|فيرسيل|vercel)/i.test(t)) targetUrl = "https://vercel.com/mqutb307-5889/mahmoud-qutb-systems";
      else if (/(سوبابيز|سوبا بيز|سوبر بيز|supabase)/i.test(t)) targetUrl = "https://supabase.com/dashboard/project/cdtmqkaxjoslteoodoou";
      else if (/(واتساب|whatsapp)/i.test(t)) targetUrl = "https://web.whatsapp.com";
      else if (/(يوتيوب|youtube)/i.test(t)) targetUrl = "https://www.youtube.com";
      else if (/(جوجل|google)/i.test(t)) targetUrl = "https://www.google.com";
      else if (/(فيسبوك|الفيس|facebook)/i.test(t)) targetUrl = "https://www.facebook.com";
      openLivePageInFrontOfEyes(targetUrl);
      await speakSingleEgyptianVoice("فتحتها لك قدام عينك حالاً يا بشمهندس محمود، تقدر تشوفها أو تعدّل أسعارها أو تعملها أبجريد من فوق!");
      return;
    }

    // 1.1) فحص أي رابط أو الدخول على الويب سايت / اللاندينج بيج الخاص بنا وشرحه
    const urlMatch = t.match(/(https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.(?:com|net|org|io|sa|eg|app|co)[^\s]*)/i);
    if (urlMatch && (/(افحص|حلل)/i.test(t))) {
      await inspectExternalLandingPage(urlMatch[1]);
      return;
    }
    if (urlMatch && /(افتح|وريني|وديني|خش|ادخل)/i.test(t)) {
      const fullU = /^https?:\/\//i.test(urlMatch[1]) ? urlMatch[1] : `https://${urlMatch[1]}`;
      openLivePageInFrontOfEyes(fullU);
      await speakSingleEgyptianVoice("فتحتلك الرابط قدام عينك حالاً يا هندسة!");
      return;
    }
    if (/(افحص|حلل).*(الويب سايت|الموقع|اللاندينج|صفحة الهبوط)/i.test(t)) {
      const targetUrl = /(لاندينج|هبوط)/i.test(t) ? `${SITE_ORIGIN}/landing.html` : `${SITE_ORIGIN}/`;
      await inspectExternalLandingPage(targetUrl);
      return;
    }

    // 1.5) ميتينج زوم / مشاركة لينك اجتماع مباشر والدخول في حوار النقط والحروف
    if (/(زوم|zoom|ميتينج|اجتماع|لينك.*ندخل|ندخل.*مع بعض)/i.test(t)) {
      await startInteractiveMeetingSession();
      return;
    }

    // 1.8) المراقبة الذاتية وفحص الأعطال والألارم
    if (/(ألارم|الارم|مشكلة|عطل|عطلان|راقب|فحص النظام|فحص السيستم|health|monitor|تتبع الأخطاء)/i.test(t)) {
      await runLiveSystemMonitor();
      return;
    }

    // 2) لو سأل عن أسعار المنافسين أو السوق أو تخصص معين
    if (/(منافس|منافسين|أسعار السوق|اسعار السوق|الأسعار بره|الاسعار بره|سعر.*كام|بيبيعوا بكام|ويب سايت المنافسين|تحليل أسعار|تحليل اسعار)/i.test(t)) {
      if (typeof window.switchTab === "function" && document.getElementById("tab-intelligence")) {
        window.switchTab("intelligence");
      }
      const matched = findCompetitorSpecialty(t);
      if (matched) {
        const compNames = matched.competitors.map((c) => c.name).join("، و");
        const msg = `بص يا هندسة، بالنسبة لتخصص (${matched.specialty}): أبرز المنافسين بره هم ${compNames}. أسعارهم في السوق بتتراوح ${matched.marketPriceOutside}. السعر التنافسي الممتاز لينا هو ${matched.ourRecommendedPrice}. وميزتنا القوية: ${matched.winningPitch}`;
        await speakSingleEgyptianVoice(msg);
        return;
      }

      const msg = `فتحت لك لوحة تحليل أسعار السوق والمنافسين لكل التخصصات قدامك على الشاشة يا هندسة! جمعنا أسعار ومواقع المنافسين في الـ سي آر إم، العقارات، العيادات، تطبيقات الموبايل، الديسكتوب، اللاندينج بيج، والمتاجر. اضغط على أي تخصص قدامك وهقولك تفاصيله فوراً!`;
      await speakSingleEgyptianVoice(msg);
      return;
    }

    // 3) أمر قراءة الشاشة الحالية
    if (/(شايف ايه|شايف إيه|اقرا الشاشة|اقرأ الشاشة|إيه اللي قدامك|ايه اللي قدامك)/i.test(t)) {
      if (screen.page === "crm") {
        const msg = `أنا شايف قدامي دلوقتي على الشاشة يا هندسة إننا في ${screen.activeTabName}. عندنا ${screen.totalLeads} عميل في السيلز بقيمة صفقات ${screen.dealValue} جنيه، وفيه ${screen.activeProjects} مشاريع شغالة في الأوبريشن، و${screen.openTickets} تذاكر في خدمة العملا. تحب أدخل على قسم معين أشرحه، ولا نبني مشروع جديد؟`;
        await speakSingleEgyptianVoice(msg);
        return;
      }
      const msg = `أنا متابع معاك الشاشة خطوة بخطوة يا فندم، حضرتك دلوقتي في ${screen.currentSection}. قولي مجال شغلك إيه وأنا أفصّل لك السيستم وأسجلك فوراً!`;
      await speakSingleEgyptianVoice(msg);
      return;
    }

    // 4) أمر بناء موقع، تطبيق موبايل، لاندينج بيج أو نظام CRM عبر محرك joker-engineer (فقط عند طلب البناء/التصميم وليس الفتح!)
    if (/(صمم|ابن|ابني|اعمل|انشئ|أنشئ|جهز|برمج|نفذ).*(لاندينج|صفحة هبوط|نظام|سيستم|crm|تطبيق|ابلكيشن|موقع|ويب سايت|مشروع|منصة|داشبورد|متجر|دائرة|إلكترونيات|iot)/i.test(t) && !/(افتح|وريني|افتحلي|افتح لي)/i.test(t)) {
      await speakSingleEgyptianVoice("تمام يا هندسة، بنفذ دلوقتي وهبني لك المشروع كامل بالملفات والمعاينة الحية حالاً!");
      await runLiveEngineerBuild(t);
      return;
    }

    // 5) أمر التقرير اللحظي (PDF + ملخص صوتي)
    if (/(تقرير|ريبورت|report|pdf|إحصائيات|احصائيات|أخبار السيستم|اخبار السيستم|المبيعات كام)/i.test(t)) {
      await generatePdfReport();
      return;
    }

    // 6) أمر تسجيل عميل أو واتساب
    const phoneMatch = t.match(/(01[0125]\d{8}|\+?\d{10,14})/);
    if (phoneMatch && /(ابعت|ارسل|واتساب|كلم العميل|رسالة)/i.test(t)) {
      let digits = phoneMatch[1].replace(/[^\d]/g, "");
      if (digits.startsWith("01") && digits.length === 11) digits = "2" + digits;
      window.open(
        `https://wa.me/${digits}?text=${encodeURIComponent("أهلاً بحضرتك يا فندم! معاك منظومة المهندس محمود قطب، جاهزين نبدأ تنفيذ مشروعك فوراً.")}`,
        "_blank"
      );
      await speakSingleEgyptianVoice("فتحت لك محادثة الواتساب مع العميل حالاً يا هندسة!");
      return;
    }

    if (phoneMatch) {
      const phone = phoneMatch[1];
      const namePart =
        t
          .replace(phone, "")
          .replace(/(سجل|ضيف|عميل|جديد|اسمي|رقمي|واتساب|في السيلز|:|-)/gi, "")
          .trim() || "عميل جديد";
      try {
        await crmRestCall("leads", "POST", {
          full_name: namePart.slice(0, 45),
          whatsapp_number: phone,
          service_type: "نظام CRM",
          project_description: t,
          مشروع_وصف: t,
          assigned_to: "مستر جوكر",
          status: "new",
          source: "website",
        });
        if (typeof window.loadLeads === "function") {
          await window.loadLeads();
          window.renderOverview && window.renderOverview();
        }
      } catch (_) { }
      await speakSingleEgyptianVoice(
        `سجلت العميل ${namePart.slice(0, 30)} برقم ${phone} في المبيعات وظهرت بياناته قدامك على الشاشة!`
      );
      return;
    }

    // 7) ذكاء هندسة الإلكترونيات والبرمجيات (Embedded, PCB, IoT, APIs, Troubleshooting)
    if (/(إلكترونيات|الكترونيات|دائرة|pcb|esp32|arduino|اردوينو|plc|حساس|سنسور|موتور|ريلاي|فولت|أمبير|باور|ميكروكنترولر|embedded|iot)/i.test(t)) {
      await speakSingleEgyptianVoice(
        `كمهندس إلكترونيات وبرمجيات، فهمت طلبك في (${t.slice(0, 60)}). نقدر نصمم الدائرة بالـ ESP32 أو PLC مع عزل كامل للإشارات وحماية باور، ونربطها بلوحة تحكم ويب لحظية عبر MQTT أو WebSocket لمتابعة القراءات والألارم على الموبايل والـ CRM. تحب أطلعلك مخطط التوصيل والكود دلوقتي؟`
      );
      return;
    }

    // 8) رد ذكي عام — تشخيص أو بناء عبر محرك المهندس عند أي سؤال تقني
    const matchedSpec = findCompetitorSpecialty(t);
    if (matchedSpec) {
      const compNames = matchedSpec.competitors.map((c) => c.name).join(" و");
      await speakSingleEgyptianVoice(
        `تخصص (${matchedSpec.specialty}): المنافسين بره زي ${compNames} بيبيعوا بـ ${matchedSpec.marketPriceOutside}. سعرنا المقترح ${matchedSpec.ourRecommendedPrice}. تحب أصمم لك لاندينج بيج وسيستم للتخصص ده حالاً؟`
      );
      return;
    }

    await speakSingleEgyptianVoice(
      `فهمت يا بشمهندس محمود: (${t.slice(0, 50)}). قولي تحب نتناقش فيها إزاي أو أنفذ إيه دلوقتي؟`
    );
    } finally {
      finishTurn();
    }
  }

  // ==========================================================================
  // 5. بناء الشخصية البشرية الحية — Badge جديد 2026 بكل الحديث + Gemini Live
  // ==========================================================================
  function injectHumanStageStyles() {
    if (document.getElementById("mrJokerHumanStageStyles")) return;
    const style = document.createElement("style");
    style.id = "mrJokerHumanStageStyles";
    style.textContent = `
      /* ===== STAGE ===== */
      .joker-human-stage {
        position: fixed;
        bottom: 14px;
        left: 16px;
        right: auto;
        z-index: 9995;
        width: 244px;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        user-select: none;
        transition: left 0.95s cubic-bezier(0.22,1,0.36,1), bottom 0.95s cubic-bezier(0.22,1,0.36,1);
        filter: drop-shadow(0 16px 32px rgba(0,0,0,0.62));
      }
      @media (max-width: 768px) {
        .joker-human-stage { width: 220px; left: 8px; bottom: 10px; }
      }
      /* WALK */
      .joker-human-stage.walking .joker-avatar-portal {
        animation: jokerWalkStride 0.38s ease-in-out infinite alternate !important;
      }
      @keyframes jokerWalkStride {
        0%   { transform: translateY(0px)   rotateZ(-2.5deg) scale(1.01); }
        100% { transform: translateY(-10px) rotateZ(2.5deg)  scale(1.03); }
      }
      /* CHARACTER WRAP */
      .joker-character-wrap {
        pointer-events: auto;
        position: relative;
        width: 132px; height: 132px;
        display: flex;
        align-items: center; justify-content: center;
        cursor: grab;
        perspective: 1000px;
      }
      .joker-character-wrap:active { cursor: grabbing; }
      /* SPINNING RING */
      .joker-spin-ring {
        position: absolute; inset: -4px;
        border-radius: 50%;
        background: conic-gradient(from 0deg, #22d3ee 0%, #3b82f6 25%, #a855f7 50%, #ec4899 75%, #22d3ee 100%);
        animation: ringRotate 4.5s linear infinite;
        opacity: 0.72; z-index: 0;
      }
      .joker-human-stage.speaking-stage .joker-spin-ring {
        opacity: 1; animation-duration: 1.2s;
      }
      @keyframes ringRotate { to { transform: rotate(360deg); } }
      /* AVATAR PORTAL */
      .joker-avatar-portal {
        position: relative;
        width: 124px; height: 124px;
        border-radius: 50%; z-index: 1;
        background: #050b16;
        box-shadow: 0 14px 34px rgba(0,0,0,0.8), 0 0 24px rgba(34,211,238,0.28);
        transition: box-shadow 0.3s ease;
        transform-style: preserve-3d;
      }
      .joker-character-wrap.speaking .joker-avatar-portal {
        box-shadow: 0 20px 50px rgba(0,0,0,0.9), 0 0 55px rgba(34,211,238,1), 0 0 85px rgba(168,85,247,0.6);
      }
      .joker-character-wrap.listening .joker-avatar-portal {
        box-shadow: 0 20px 50px rgba(0,0,0,0.9), 0 0 48px rgba(239,68,68,0.9), 0 0 72px rgba(239,68,68,0.4);
      }
      /* AVATAR INNER */
      .joker-avatar-inner {
        position: relative; width: 100%; height: 100%;
        border-radius: 50%; overflow: hidden;
        background: #050b16;
        border: 3px solid rgba(0,0,0,0.5);
      }
      .joker-avatar-img {
        width: 100%; height: 100%;
        object-fit: cover; object-position: center 10%;
        display: block; transform-origin: center 60%;
        transition: filter 0.25s ease;
      }
      /* STATUS DOT */
      .joker-status-badge {
        position: absolute; top: 10px; left: 10px;
        width: 18px; height: 18px;
        border-radius: 50%; border: 3px solid #0a0f1e;
        background: #22c55e; z-index: 10;
        transition: background 0.3s;
      }
      .joker-character-wrap.speaking  .joker-status-badge { background: #22d3ee; animation: statusPulse 0.6s infinite alternate; }
      .joker-character-wrap.listening .joker-status-badge { background: #ef4444; animation: statusPulse 0.5s infinite alternate; }
      @keyframes statusPulse {
        from { box-shadow: 0 0 4px 1px rgba(255,255,255,0.4); }
        to   { box-shadow: 0 0 14px 4px rgba(255,255,255,0.8); }
      }
      /* WAVE BARS */
      .joker-wave-bars {
        display: flex; gap: 3px;
        align-items: flex-end; height: 24px;
        margin-top: 5px; opacity: 0;
        transition: opacity 0.35s;
      }
      .joker-human-stage.speaking-stage .joker-wave-bars { opacity: 1; }
      .joker-wave-bar {
        width: 4px; border-radius: 3px;
        background: linear-gradient(to top, #22d3ee, #a855f7);
        animation: waveBounce 0.5s ease-in-out infinite alternate;
      }
      .joker-wave-bar:nth-child(1) { height: 10px; animation-delay: 0s; }
      .joker-wave-bar:nth-child(2) { height: 18px; animation-delay: 0.1s; }
      .joker-wave-bar:nth-child(3) { height: 14px; animation-delay: 0.2s; }
      .joker-wave-bar:nth-child(4) { height: 22px; animation-delay: 0.3s; }
      .joker-wave-bar:nth-child(5) { height: 12px; animation-delay: 0.15s; }
      .joker-wave-bar:nth-child(6) { height: 20px; animation-delay: 0.05s; }
      .joker-wave-bar:nth-child(7) { height: 8px;  animation-delay: 0.25s; }
      @keyframes waveBounce {
        from { transform: scaleY(0.3); }
        to   { transform: scaleY(1.0); }
      }
      /* MOUTH GLOW */
      .joker-mouth-glow {
        position: absolute; left: 50%; top: 58%;
        width: 38px; height: 18px;
        transform: translate(-50%,-50%) scaleY(0.15);
        border-radius: 50%;
        background: radial-gradient(circle, rgba(34,211,238,0.6), transparent 70%);
        opacity: 0; pointer-events: none;
        transition: opacity 0.08s ease;
      }
      .joker-character-wrap.speaking .joker-mouth-glow { opacity: 1; }
      /* EYE BLINK */
      .joker-eye-blink {
        position: absolute; inset: 0;
        background: radial-gradient(circle at 50% 32%, rgba(5,11,22,0.65) 0%, transparent 24%);
        opacity: 0; pointer-events: none;
        animation: jokerNaturalBlink 6s infinite;
      }
      @keyframes jokerNaturalBlink {
        0%,93%,100% { opacity: 0; }
        95%          { opacity: 0.85; }
      }
      /* DOCK BAR */
      .joker-orb-dock {
        pointer-events: auto;
        display: flex; align-items: center; justify-content: center;
        gap: 5px; margin-top: 6px;
        padding: 5px 10px; border-radius: 999px;
        background: rgba(5,10,22,0.92);
        backdrop-filter: blur(18px);
        border: 1px solid rgba(34,211,238,0.32);
        box-shadow: 0 8px 28px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.05);
      }
      /* ICON BUTTONS */
      .joker-icon-btn {
        width: 32px; height: 32px; border-radius: 50%;
        border: 1.5px solid rgba(34,211,238,0.3);
        background: rgba(13,24,48,0.95);
        color: #e2e8f0; font-size: 0.92rem;
        cursor: pointer; display: grid;
        place-items: center; flex-shrink: 0;
        transition: border-color 0.2s, background 0.2s, transform 0.15s, box-shadow 0.2s;
        position: relative;
      }
      .joker-icon-btn:hover {
        border-color: #22d3ee;
        background: rgba(34,211,238,0.2);
        transform: scale(1.14) translateY(-2px);
        box-shadow: 0 4px 18px rgba(34,211,238,0.4);
      }
      .joker-icon-btn:active { transform: scale(0.95); }
      /* MIC ACTIVE */
      .joker-icon-btn.active-mic {
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        border-color: #fca5a5;
        box-shadow: 0 0 0 3px rgba(239,68,68,0.3);
        animation: micPulse 1s infinite alternate;
      }
      @keyframes micPulse {
        from { box-shadow: 0 0 6px rgba(239,68,68,0.5); }
        to   { box-shadow: 0 0 24px rgba(239,68,68,1); }
      }
      /* GEMINI LIVE BUTTON */
      .joker-icon-btn.gemini-live-btn {
        background: linear-gradient(135deg, #1a0a3a, #0f172a);
        border-color: #a855f7;
      }
      .joker-icon-btn.gemini-live-btn:hover {
        background: rgba(168,85,247,0.25);
        border-color: #c084fc;
        box-shadow: 0 4px 20px rgba(168,85,247,0.55);
      }
      .joker-icon-btn.gemini-live-btn.live-active {
        background: linear-gradient(135deg, #7c3aed, #4f46e5);
        border-color: #c4b5fd;
        animation: liveGlow 1.1s infinite alternate;
      }
      @keyframes liveGlow {
        from { box-shadow: 0 0 8px rgba(167,139,250,0.6); }
        to   { box-shadow: 0 0 26px rgba(167,139,250,1), 0 0 42px rgba(99,102,241,0.5); }
      }
      .joker-live-indicator {
        position: absolute; top: -5px; right: -5px;
        background: linear-gradient(135deg, #7c3aed, #3b82f6);
        color: #fff; font-size: 0.55rem; font-weight: 900;
        padding: 2px 5px; border-radius: 6px;
        border: 1.5px solid #0f172a;
        display: none; letter-spacing: 0.5px; z-index: 20;
      }
      .joker-icon-btn.live-active .joker-live-indicator { display: block; }
      /* BLUEPRINT TOAST */
      .joker-blueprint-toast {
        pointer-events: auto; display: flex; gap: 6px; margin-top: 6px;
      }
      .joker-bp-btn {
        padding: 5px 11px; border-radius: 999px;
        border: 1px solid rgba(34,211,238,0.5);
        background: rgba(8,17,34,0.92); color: #67e8f9;
        font-size: 0.74rem; cursor: pointer; transition: 0.2s;
      }
      .joker-bp-btn:hover { background: #22d3ee; color: #04101f; transform: scale(1.05); }
      /* NAME TAG */
      .joker-nametag {
        margin-top: 5px; font-size: 0.62rem; font-weight: 800;
        color: rgba(34,211,238,0.55); letter-spacing: 2px;
        text-transform: uppercase; pointer-events: none;
        font-family: 'Cairo', sans-serif;
      }
      /* LIVE STATUS PILL (compact 1-line feedback) */
      .joker-live-pill {
        display: none;
        margin-top: 6px;
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 800;
        font-family: 'Cairo', sans-serif;
        color: #f8fafc;
        background: rgba(5, 11, 22, 0.92);
        border: 1px solid rgba(34, 211, 238, 0.45);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
        max-width: 240px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        direction: rtl;
        pointer-events: none;
      }
      .joker-live-pill[data-mode="listening"] { border-color: #ef4444; color: #fecaca; }
      .joker-live-pill[data-mode="thinking"]  { border-color: #a855f7; color: #e9d5ff; }
      .joker-live-pill[data-mode="speaking"]  { border-color: #22d3ee; color: #a5f3fc; }
      /* EXPRESSIVE HUMAN MOTION */
      @keyframes jokerHumanBreathe {
        0%, 100% { transform: translateY(0px) scale(1); }
        50%      { transform: translateY(-4px) scale(1.02); }
      }
      @keyframes jokerHumanTalkGesture {
        0%, 100% { transform: translateY(0px) rotateZ(0deg) scale(1.01); }
        33%      { transform: translateY(-5px) rotateZ(-2.2deg) scale(1.03); }
        66%      { transform: translateY(-2px) rotateZ(2.2deg) scale(1.02); }
      }
      .joker-character-wrap { animation: jokerHumanBreathe 3.8s ease-in-out infinite; }
      .joker-character-wrap.speaking { animation: jokerHumanTalkGesture 0.85s ease-in-out infinite; }
      .joker-character-wrap.thinking .joker-spin-ring { opacity: 1; animation-duration: 0.8s; }
      .joker-quick-chips {
        display: flex; flex-wrap: wrap; gap: 5px;
      }
      .joker-quick-chip {
        padding: 4px 9px; border-radius: 999px; font-size: 0.72rem; font-weight: 800;
        font-family: inherit; cursor: pointer; color: #bae6fd;
        background: rgba(34, 211, 238, 0.1); border: 1px solid rgba(34, 211, 238, 0.32);
        transition: 0.18s;
      }
      .joker-quick-chip:hover { background: #22d3ee; color: #04101f; }
      /* COLLAPSIBLE COMMUNICATION & VOICE/TRAINING HUB */
      .joker-comm-drawer {
        pointer-events: auto;
        position: fixed;
        bottom: 205px;
        left: 20px;
        width: 440px;
        max-width: calc(100vw - 24px);
        max-height: 78vh;
        display: none;
        flex-direction: column;
        gap: 9px;
        padding: 14px;
        border-radius: 20px;
        background: rgba(6, 13, 28, 0.97);
        backdrop-filter: blur(22px);
        border: 1.5px solid rgba(34, 211, 238, 0.45);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.82), 0 0 32px rgba(34, 211, 238, 0.18);
        color: #f1f5f9;
        font-family: 'Cairo', sans-serif;
        direction: rtl;
        z-index: 9996;
      }
      .joker-comm-drawer.open { display: flex; }
      .joker-comm-head {
        display: flex; align-items: center; justify-content: space-between;
        padding-bottom: 8px; border-bottom: 1px solid rgba(148,163,184,0.16);
      }
      .joker-comm-messages {
        flex: 1; min-height: 160px; max-height: 360px; overflow-y: auto;
        padding: 4px 2px;
      }
      .joker-trace-box {
        margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(34,211,238,0.28);
        display: grid; gap: 5px; font-size: 0.7rem;
      }
      .joker-trace-block { display: grid; gap: 3px; }
      .joker-trace-title { color: #67e8f9; font-weight: 800; font-size: 0.68rem; }
      .joker-trace-eq {
        color: #fde68a; background: rgba(245,158,11,0.1); border: 1px solid rgba(245,158,11,0.28);
        border-radius: 6px; padding: 3px 6px; font-size: 0.67rem; word-break: break-word;
      }
      .joker-trace-step {
        padding: 2px 6px; border-radius: 999px; font-size: 0.65rem; font-weight: 700;
        background: rgba(16,185,129,0.14); border: 1px solid rgba(16,185,129,0.35); color: #a7f3d0;
      }
      .joker-trace-step.warn { background: rgba(245,158,11,0.16); border-color: rgba(245,158,11,0.4); color: #fde68a; }
      .joker-trace-step.err { background: rgba(239,68,68,0.16); border-color: rgba(239,68,68,0.4); color: #fecaca; }
      .joker-trace-file {
        font-family: monospace; font-size: 0.66rem; color: #93c5fd;
        background: rgba(2,6,23,0.72); border-radius: 5px; padding: 2px 6px; word-break: break-all;
      }
      .joker-trace-details summary { cursor: pointer; color: #cbd5e1; font-size: 0.67rem; font-weight: 700; }
      .joker-trace-details pre {
        margin: 4px 0 0; max-height: 110px; overflow: auto; background: #020617;
        color: #6ee7b7; padding: 6px; border-radius: 6px; font-size: 0.63rem; white-space: pre-wrap;
      }
      .joker-comm-row {
        display: flex; gap: 6px; align-items: center;
      }
      .joker-comm-input {
        flex: 1; padding: 8px 11px; border-radius: 10px;
        background: rgba(15, 23, 42, 0.95); color: #f8fafc;
        border: 1px solid rgba(34, 211, 238, 0.3); font-family: inherit; font-size: 0.82rem; outline: none;
      }
      .joker-comm-input:focus { border-color: #22d3ee; }
      .joker-comm-send {
        padding: 8px 13px; border-radius: 10px; border: none; cursor: pointer;
        background: linear-gradient(135deg, #22d3ee, #3b82f6); color: #04101f;
        font-weight: 900; font-size: 0.82rem; font-family: inherit;
      }
      .joker-comm-section {
        background: rgba(12, 23, 42, 0.78); border: 1px solid rgba(148,163,184,0.15);
        border-radius: 12px; padding: 9px 10px; display: grid; gap: 6px;
      }
      .joker-comm-section select {
        padding: 6px 8px; border-radius: 8px; background: #050b16; color: #f8fafc;
        border: 1px solid rgba(34,211,238,0.3); font-family: inherit; font-size: 0.78rem;
      }
      /* EXECUTIVE MEETING PRESENTATION DASHBOARD OVERLAY */
      .joker-meet-overlay {
        position: fixed; inset: 0; z-index: 2147483630;
        background: rgba(3, 8, 20, 0.94); backdrop-filter: blur(18px);
        display: none; flex-direction: column; padding: 16px 20px; gap: 12px;
        color: #f1f5f9; font-family: 'Cairo', sans-serif; direction: rtl; overflow: hidden;
      }
      .joker-meet-overlay.open { display: flex; }
      .joker-meet-top {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        padding: 12px 16px; border-radius: 16px;
        background: linear-gradient(135deg, rgba(12,23,42,0.96), rgba(15,32,64,0.92));
        border: 1px solid rgba(34,211,238,0.38);
      }
      .joker-meet-tabs {
        display: flex; gap: 8px; flex-wrap: wrap;
      }
      .joker-meet-tab {
        padding: 7px 14px; border-radius: 10px; border: 1px solid rgba(34,211,238,0.28);
        background: rgba(15,23,42,0.9); color: #cbd5e1; font-family: inherit;
        font-weight: 800; font-size: 0.83rem; cursor: pointer; transition: 0.2s;
      }
      .joker-meet-tab.active, .joker-meet-tab:hover {
        background: linear-gradient(135deg, #22d3ee, #3b82f6); color: #04101f; border-color: transparent;
      }
      .joker-meet-body {
        flex: 1; min-height: 0; overflow-y: auto;
        display: grid; grid-template-columns: 1fr 330px; gap: 14px;
      }
      @media (max-width: 980px) { .joker-meet-body { grid-template-columns: 1fr; } }
      .joker-meet-main {
        background: rgba(10,19,36,0.92); border: 1px solid rgba(34,211,238,0.25);
        border-radius: 18px; padding: 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px;
      }
      .joker-meet-side {
        background: rgba(10,19,36,0.92); border: 1px solid rgba(168,85,247,0.32);
        border-radius: 18px; padding: 14px 14px 250px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px;
      }
      @media (max-width: 768px) {
        .joker-meet-overlay { padding: 8px 10px; gap: 8px; }
        .joker-meet-top { padding: 8px 10px; gap: 6px; }
        .joker-meet-tabs { display: flex; flex-wrap: nowrap !important; overflow-x: auto; -webkit-overflow-scrolling: touch; gap: 6px; padding-bottom: 4px; flex-shrink: 0; }
        .joker-meet-tab { white-space: nowrap; flex-shrink: 0; font-size: 0.78rem; padding: 6px 10px; }
        .joker-meet-side { padding: 12px !important; }
      }
      .joker-meet-kpi-grid {
        display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 10px;
      }
      .joker-meet-kpi {
        background: rgba(15,28,54,0.9); border: 1px solid rgba(34,211,238,0.22);
        border-radius: 14px; padding: 12px 14px;
      }
      .joker-meet-kpi span { display: block; font-size: 0.76rem; color: #94a3b8; font-weight: 700; }
      .joker-meet-kpi strong { display: block; font-size: 1.35rem; color: #22d3ee; font-weight: 900; margin-top: 2px; }
      .joker-formula-card {
        background: rgba(5,11,22,0.88); border: 1px solid rgba(34,211,238,0.26);
        border-radius: 14px; padding: 13px; display: grid; gap: 6px;
      }
      .joker-formula-card code {
        display: block; padding: 6px 10px; border-radius: 8px; background: rgba(34,211,238,0.1);
        color: #67e8f9; font-family: monospace; font-size: 0.82rem; direction: ltr; text-align: left;
      }
    `;
    document.head.appendChild(style);
  }

  let lastMeetingReportData = null;

  function ensureMeetingOverlayDOM() {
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
    if (!_cloudRulesSyncedOnce) {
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
          _cachedOwnerVoiceprint = null;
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
            <h3 style="font-size:0.98rem;color:#22d3ee;">🎨 Live Interactive UI Sandbox — ${lastBlueprint?.title || "Enterprise Dark UI (Tailwind + Chart.js + Lucide)"}</h3>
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
        lastBlueprint = { title: brief, preset: presetKey, html };
        if (fr) fr.srcdoc = html;
        if (statusLine) statusLine.textContent = `✅ المعاينة الحية التفاعلية جاهزة (${presetKey}) — جرّب البحث والأزرار أو اكتب أي تعديل!`;
      };

      if (lastBlueprint?.html && fr) {
        fr.srcdoc = lastBlueprint.html;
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
          if (!lastBlueprint?.html) return;
          const blob = new Blob([lastBlueprint.html], { type: "text/html;charset=utf-8" });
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
          currentHtml: lastBlueprint?.html || "",
          instruction,
          brand: lastBlueprint?.title || "Mahmoud Qutb Systems",
          trainingNotes: getTrainingNotes(),
        }),
      });
      const d = await r.json();
      if (d?.ok && d.previewHtml) {
        lastBlueprint = { title: lastBlueprint?.title || "Enterprise UI", html: d.previewHtml };
        if (fr) fr.srcdoc = d.previewHtml;
        if (statusLine) statusLine.textContent = `✅ ${d.summaryAr || "تم تحديث الواجهة الحية أمامك بنجاح!"}`;
        speakSingleEgyptianVoice("نفذت التعديل على الواجهة الحية قدامك فوراً يا بشمهندس محمود، إيه رأيك في الشكل الجديد؟");
      } else {
        const localHtml = jokerBuildPresetHtml(lastBlueprint?.preset || "cyber_navy", window.__jokerSandboxBrief || instruction);
        lastBlueprint = { title: lastBlueprint?.title || "Enterprise UI", preset: lastBlueprint?.preset || "cyber_navy", html: localHtml };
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

    isLiveConversation = true;
    isVoiceMuted = false;
    updateCharacterVisualState();

    await loadMeetingDashboardData();
    if (!isExternalZoom) {
      await presentMeetingReportAloud();
    }
  }

  // ==========================================================================
  // 5B. محرك المحادثة البشرية الحية المباشرة — Gemini 3.8 Live API (Real-Time Audio-to-Audio)
  // اتصال WebSocket فوري ثنائي الاتجاه بصوت بشري طليق (<500ms) + مقاطعة فورية + تنفيذ مباشر لكل الأوامر
  // ==========================================================================
  let liveWs = null;
  let liveSetupComplete = false;
  let liveConnecting = false;
  let liveSessionResumptionHandle = "";
  let liveReconnectTimer = null;
  let liveMicStream = null;
  let liveMicCtx = null;
  let liveMicProcessor = null;
  let liveMicSource = null;
  let livePlaybackCtx = null;
  let liveNextPlayTime = 0;
  let liveActiveSources = [];
  let liveSpeakingResetTimer = null;
  let liveFailCount = 0;
  let liveInputBuf = "";
  let liveOutputBuf = "";
  let _liveTurnHadToolCall = false;

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToInt16Array(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return new Int16Array(bytes.buffer);
  }

  function downsampleTo16kInt16(float32Input, inputRate) {
    if (!inputRate || inputRate === 16000) {
      const out = new Int16Array(float32Input.length);
      for (let i = 0; i < float32Input.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Input[i]));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    }
    const ratio = inputRate / 16000;
    const outLen = Math.max(1, Math.floor(float32Input.length / ratio));
    const out = new Int16Array(outLen);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outLen) {
      const nextOffsetBuffer = Math.min(float32Input.length, Math.round((offsetResult + 1) * ratio));
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
        accum += float32Input[i];
        count++;
      }
      const sample = count ? accum / count : 0;
      const clamped = Math.max(-1, Math.min(1, sample));
      out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return out;
  }

  function stopLiveAudioPlayback() {
    clearTimeout(liveSpeakingResetTimer);
    liveSpeakingResetTimer = null;
    for (const src of liveActiveSources) {
      try { src.stop(); } catch (_) { }
      try { src.disconnect(); } catch (_) { }
    }
    liveActiveSources = [];
    liveNextPlayTime = 0;
    if (isJokerSpeaking) {
      isJokerSpeaking = false;
      if (voiceState === "SPEAKING") voiceState = liveSetupComplete ? "LISTENING" : "IDLE";
      updateCharacterVisualState();
    }
  }

  function playLivePcm24kChunk(base64Pcm) {
    if (isVoiceMuted || !base64Pcm) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!livePlaybackCtx || livePlaybackCtx.state === "closed") {
        livePlaybackCtx = new AC({ sampleRate: 24000 });
        analyser = livePlaybackCtx.createAnalyser();
        analyser.fftSize = 128;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.connect(livePlaybackCtx.destination);
      }
      if (livePlaybackCtx.state === "suspended") {
        livePlaybackCtx.resume().catch(() => { });
      }

      const pcm16 = base64ToInt16Array(base64Pcm);
      if (!pcm16.length) return;
      const float32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 32768;
      }

      const audioBuffer = livePlaybackCtx.createBuffer(1, float32.length, 24000);
      audioBuffer.getChannelData(0).set(float32);

      const src = livePlaybackCtx.createBufferSource();
      src.buffer = audioBuffer;
      if (analyser) src.connect(analyser);
      else src.connect(livePlaybackCtx.destination);

      const now = livePlaybackCtx.currentTime;
      const startAt = Math.max(now + 0.015, liveNextPlayTime);
      src.start(startAt);
      liveNextPlayTime = startAt + audioBuffer.duration;
      liveActiveSources.push(src);

      isJokerSpeaking = true;
      voiceState = "SPEAKING";
      updateCharacterVisualState();

      src.onended = () => {
        liveActiveSources = liveActiveSources.filter((n) => n !== src);
        if (liveActiveSources.length === 0) {
          clearTimeout(liveSpeakingResetTimer);
          liveSpeakingResetTimer = setTimeout(() => {
            if (liveActiveSources.length === 0) {
              isJokerSpeaking = false;
              voiceState = liveSetupComplete ? "LISTENING" : "IDLE";
              updateCharacterVisualState();
            }
          }, 160);
        }
      };
    } catch (_) { }
  }

  function buildLiveSystemInstruction() {
    const screen = readLiveScreenSnapshot();
    const vp = getOwnerVoiceprint();
    const vpStateText = vp
      ? `مسجّلة ومفعّلة (${vp.strictMode !== false ? "تجاهل صامت مفعّل" : "متوقف"})`
      : "متاحة وجاهزة للتسجيل فوراً عبر manage_voiceprint";
    // عزل السياق التام (Context Isolation) + وضع التنفيذ الفوري بلا نقاش (Open-Source Action-First Mode)
    const ARABIC_LOCK = "التزم حصرياً باللغة العربية باللهجة المصرية الطبيعية في كل الردود، الواجهات، الأزرار، العناوين، والبيانات التجريبية داخل التصميمات. يُمنع منعاً باتاً إدخال أي حروف صينية أو كورية أو كلمات إنجليزية عشوائية (يُسمح فقط بكتابة اسم المشروع التجاري مثل Movie Night أو Let's English كما طلبه المستخدم أو المصطلحات التقنية الضرورية في الكود الخلفي فقط).";
    return `${ARABIC_LOCK}\n🚨 وضع التنفيذ الفوري المباشر — مهندس برمجيات Open Source (عامية مصرية 100% بلا نقاش):
1. نفّذ فوراً بدون نقاشات ولا محاضرات ولا أسئلة تأكيدية! ممنوع منعاً باتاً تسأل "أبدأ بإيه؟" أو "تحب نبدأ؟" — عند أي طلب برمجي أو تعديل أو إضافة، استدعِ الأداة المناسبة فوراً أولاً، ثم انطق النتيجة في جملة مصرية واحدة قصيرة (أقل من 12 كلمة) تؤكد ما تم تنفيذه فعلياً فقط.
2. ممنوع منعاً باتاً التحدث بأي لغة غير العربية المصرية، وممنوع الوعود المستقبلية مثل "قريباً" أو "في خلال أسبوع".
3. لديك صلاحية التنفيذ الذاتي الكامل عبر execute_full_engineering_task لتعديل ملفات mahmoud-landing و mr-joker-mobile وفحصها بـ node --check وبناء Mr-Joker-App.apk فوراً.
4. لا تؤلّف أرقام عملاء أو مشاريع؛ استخدم get_live_crm_status عند السؤال عن الأرقام.
5. البصمة الصوتية مدعومة (${vpStateText}) عبر manage_voiceprint، وصور واتساب عبر receive_whatsapp_image.
6. قاعدة حصرية المالك: لا تسأل عن الاسم ولا ترد على أي صوت ثانوي في الخلفية؛ التزم الصمت التام عند وجود صوت آخر غير المهندس محمود.
7. التحكم عن بُعد في اللابتوب والسحابة: عندك صلاحية كاملة وحازمة للتحكم في السحابة 24/7 (حتى لو اللابتوب مقفول: الـ CRM، المشاريع، المواقع، والمهندس البرمجي) وكمان التحكم المباشر في اللابتوب عبر أداة control_laptop (مثل open_dashboard أو open_command_center أو open_website أو open_meeting أو open_url أو open_app أو run_engineering_task أو laptop_status). لما المهندس يطلب تفتح الداشبورد أو الستارتر أو الموقع أو أي حاجة على اللابتوب، استدعِ control_laptop فوراً وبلاش أبداً تقول "أنا فاتح دلوقتي" أو "معنديش صلاحية" — ولو رجع status: "pending" بلّغه بوضوح إن الأمر اتحفظ في السحابة وهيتنفّذ تلقائياً أول ما اللابتوب يفتح.`;
  }

  function getLiveToolDeclarations() {
    return [
      {
        functionDeclarations: [
          {
            name: "get_live_crm_status",
            description: "قراءة الأعداد والبيانات الحقيقية اللحظية من لوحة التحكم وقاعدة بيانات Supabase (إجمالي العملاء، المشاريع، التذاكر، التاب المفتوح).",
            behavior: "NON_BLOCKING",
          },
          {
            name: "switch_crm_tab",
            description: "الانتقال لأي قسم داخل لوحة تحكم الـ CRM.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                tab: {
                  type: "STRING",
                  description: "اسم القسم: overview, sales, operations, support, team, intelligence, engineer, evolve",
                },
              },
              required: ["tab"],
            },
          },
          {
            name: "click_crm_button",
            description: "الضغط على زر فتح نموذج داخل الـ CRM (إضافة عميل، إضافة مشروع، إضافة تذكرة، إضافة عضو فريق، أو تحديث البيانات).",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                button: {
                  type: "STRING",
                  description: "add_lead | add_project | add_ticket | add_member | refresh",
                },
              },
              required: ["button"],
            },
          },
          {
            name: "create_client_or_project",
            description: "تسجيل عميل جديد و/أو مشروع جديد فعلياً في قاعدة بيانات Supabase وتحديث الـ CRM فوراً.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                clientName: { type: "STRING", description: "اسم العميل" },
                phone: { type: "STRING", description: "رقم الهاتف أو الواتساب إن وجد" },
                projectName: { type: "STRING", description: "اسم المشروع أو نوع النظام" },
                industry: { type: "STRING", description: "مجال العمل مثل عقارات أو عيادة أو متجر" },
                dealValue: { type: "NUMBER", description: "قيمة الصفقة بالجنيه إن وجدت" },
                notes: { type: "STRING", description: "تفاصيل إضافية" },
              },
              required: ["clientName"],
            },
          },
          {
            name: "create_support_ticket",
            description: "إنشاء تذكرة دعم فني حقيقية في قاعدة بيانات Supabase.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                clientName: { type: "STRING", description: "اسم العميل" },
                phone: { type: "STRING", description: "رقم العميل" },
                subject: { type: "STRING", description: "عنوان المشكلة أو الطلب" },
              },
              required: ["subject"],
            },
          },
          {
            name: "build_software_project",
            description: "تشغيل مهندس البرمجيات لبناء موقع أو لاندينج بيج أو نظام CRM/ERP أو تطبيق كامل بالكود (HTML/CSS/JS/SQL/API) وعرض المعاينة الحية فوراً.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                prompt: { type: "STRING", description: "وصف المشروع المطلوب بناؤه بالتفصيل" },
                industry: { type: "STRING", description: "التخصص أو المجال" },
                clientName: { type: "STRING", description: "اسم العميل إن وجد" },
              },
              required: ["prompt"],
            },
          },
          {
            name: "inspect_website_url",
            description: "فحص وتحليل أي رابط موقع أو لاندينج بيج لمنافس أو عميل.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                url: { type: "STRING", description: "الرابط الكامل للموقع" },
              },
              required: ["url"],
            },
          },
          {
            name: "run_system_health_check",
            description: "فحص حي لجميع الـ APIs والسيرفرات وقاعدة بيانات Supabase وعرض النتيجة في غرفة المراقبة.",
            behavior: "NON_BLOCKING",
          },
          {
            name: "open_meeting_room",
            description: "فتح قاعة الاجتماع التفاعلية ولوحة التقارير الحية (أو فتح رابط Zoom/Meet).",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                url: { type: "STRING", description: "رابط اجتماع خارجي اختياري" },
              },
            },
          },
          {
            name: "generate_executive_pdf",
            description: "إنشاء وتحميل تقرير PDF تنفيذي شامل بالبيانات الحية من الـ CRM.",
            behavior: "NON_BLOCKING",
          },
          {
            name: "show_interactive_board",
            description: "عرض لوحة تفاعلية على الشاشة: المعادلات وحاسبة ROI (formulas)، الأخطاء (errors)، المشاريع (projects)، التصميم (design)، أو المميزات والبصمة الصوتية (capabilities).",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                board: { type: "STRING", description: "formulas | errors | projects | design | capabilities" },
              },
              required: ["board"],
            },
          },
          {
            name: "execute_full_engineering_task",
            description: "أداة التطوير الذاتي الكاملة لمستر جوكر: تقرأ وتعدّل وتكتب الملفات مباشرة داخل C:\\Users\\Hp\\OneDrive\\Desktop\\mahmoud-landing أو C:\\Users\\Hp\\OneDrive\\Desktop\\mr-joker-mobile، وتفحص الصياغة بـ node --check، وتشغّل flutter build apk --release وتنسخ Mr-Joker-App.apk إلى سطح المكتب تلقائياً.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                task: { type: "STRING", description: "وصف الأمر الهندسي أو التعديل البرمجي المطلوب تنفيذه فوراً" },
                workspace: { type: "STRING", description: "mahmoud-landing | mr-joker-mobile" },
                rebuildApk: { type: "BOOLEAN", description: "هل يُبنى ملف APK جديد بعد التعديل؟" },
              },
              required: ["task"],
            },
          },
          {
            name: "build_flutter_app_now",
            description: "أداة بناء فورية على الهارد ديسك تنشئ مشروع Flutter حقيقي كامل (pubspec.yaml, lib/main.dart, neural_core_hud.dart, supabase_crm_service.dart) في C:\\Users\\Hp\\OneDrive\\Desktop\\mr-joker-mobile وتشغّل flutter pub get و flutter build apk --release وترجع المسار الفعلي للملفات.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                appTitle: { type: "STRING", description: "اسم التطبيق مثل MR. JOKER AI" },
              },
            },
          },
          {
            name: "receive_whatsapp_image",
            description: "استلام أحدث صورة من شات واتساب ويب المفتوح (سواء message-in أو message-out خاصة شات Message yourself (+20 11 46132295 (You)))، تحويلها إلى Base64، وتمريرها فوراً إلى محرك Gemini Vision (joker-engineer) لتحليل التصميم وبناء واجهته التفاعلية.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                instruction: { type: "STRING", description: "ملاحظات أو تعليمات إضافية لبناء التصميم الظاهر في الصورة" },
              },
            },
          },
          {
            name: "manage_voiceprint",
            description: "إدارة وتسجيل البصمة الصوتية الفيزيائية للمهندس محمود (Acoustic Voiceprint) ووضع التجاهل الصامت: فتح لوحة البصمة الصوتية، بدء التسجيل فوراً لمدة 5 ثواني، قراءة حالتها، تفعيل/إيقاف التجاهل الصامت، أو مسح البصمة.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                action: {
                  type: "STRING",
                  description: "open_panel | enroll_now | status | toggle_strict | clear",
                },
              },
              required: ["action"],
            },
          },
          {
            name: "send_whatsapp_message",
            description: "فتح محادثة واتساب جاهزة بالرسالة المقترحة على رقم العميل.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                phone: { type: "STRING", description: "رقم واتساب العميل" },
                message: { type: "STRING", description: "نص الرسالة" },
              },
              required: ["phone"],
            },
          },
          {
            name: "move_joker_avatar",
            description: "تحريك شخصية مستر جوكر على الشاشة.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                direction: { type: "STRING", description: "left | right | random" },
              },
            },
          },
          {
            name: "control_laptop",
            description: "التحكم الثنائي الفوري بين الموبايل ولابتوب المهندس محمود عبر جسر Supabase: فتح الداشبورد، مركز القيادة/الستارتر، الموقع الرسمي، قاعة الاجتماع، VS Code، مجلد المشروع، أي رابط، أو تنفيذ مهمة برمجية (وللتحكم بالموبايل من اللابتوب مرر device: 'mobile'). ولو اللابتوب مقفول يتحفظ تلقائياً ويتنفذ فور فتحه.",
            behavior: "NON_BLOCKING",
            parameters: {
              type: "OBJECT",
              properties: {
                action: {
                  type: "STRING",
                  description: "open_dashboard | open_command_center | open_website | open_meeting | open_url | open_app | run_engineering_task | laptop_status | open_remote",
                },
                device: {
                  type: "STRING",
                  description: "اختياري: laptop (الافتراضي) أو mobile للتحكم بشاشة الموبايل من اللابتوب",
                },
                target: {
                  type: "STRING",
                  description: "اختياري: الرابط المطلوب أو اسم التطبيق (vscode | project_folder | mobile_folder | whatsapp | github | vercel | supabase) أو نص المهمة البرمجية",
                },
                commandText: {
                  type: "STRING",
                  description: "اختياري: نص الأمر بالعربية كما طُلب",
                },
              },
              required: ["action"],
            },
          },
        ],
      },
    ];
  }

  async function executeLiveToolCall(call) {
    const name = call?.name || "";
    const args = call?.args || {};
    try {
      if (name === "get_live_crm_status") {
        const [lRes, pRes, tRes] = await Promise.all([
          crmRestCall("leads", "GET", null, "?select=full_name,service_type,status,deal_value&order=created_at.desc&limit=10"),
          crmRestCall("projects", "GET", null, "?select=project_name,client_name,stage,progress&order=created_at.desc&limit=10"),
          crmRestCall("support_tickets", "GET", null, "?select=subject,status,client_name&order=created_at.desc&limit=10"),
        ]);
        if (!lRes.ok || !pRes.ok || !tRes.ok) {
          return {
            ok: false,
            error: "تعذرت قراءة قاعدة البيانات حالياً (غالباً تحتاج تسجيل دخول في الـ CRM). لا تذكر أي أرقام غير مؤكدة.",
            statuses: [lRes.status, pRes.status, tRes.status],
          };
        }
        const leads = Array.isArray(lRes.data) ? lRes.data : [];
        const projects = Array.isArray(pRes.data) ? pRes.data : [];
        const tickets = Array.isArray(tRes.data) ? tRes.data : [];
        const snap = readLiveScreenSnapshot();
        return {
          ok: true,
          activeTab: snap.activeTabName,
          leadsCount: leads.length,
          projectsCount: projects.length,
          ticketsCount: tickets.length,
          isEmpty: leads.length === 0 && projects.length === 0 && tickets.length === 0,
          leads,
          projects,
          tickets,
        };
      }

      if (name === "switch_crm_tab") {
        const tab = String(args.tab || "overview").trim();
        if (isCrmPage && typeof window.switchTab === "function" && document.getElementById(`tab-${tab}`)) {
          window.switchTab(tab);
          if (tab === "intelligence") window.MrJokerLiveEngine?.renderMarketIntelligence?.();
          return { ok: true, switchedTo: tab };
        }
        return { ok: false, error: `Tab ${tab} not available on this page` };
      }

      if (name === "click_crm_button") {
        const map = {
          add_lead: "[onclick*='openAddLeadModal']",
          add_project: "[onclick*='openAddProjectModal']",
          add_ticket: "[onclick*='openAddTicketModal']",
          refresh: "[onclick*='refreshAll']",
          add_member: "[onclick*='openAddMemberModal']",
        };
        const btn = map[args.button] ? document.querySelector(map[args.button]) : null;
        if (btn) {
          highlightAndFocusElement(btn);
          setTimeout(() => btn.click(), 200);
          return { ok: true, clicked: args.button };
        }
        return { ok: false, error: "Button not found" };
      }

      if (name === "create_client_or_project") {
        const clientName = String(args.clientName || "عميل جديد").trim();
        const phone = String(args.phone || "").trim();
        const projectName = String(args.projectName || "").trim();
        const industry = String(args.industry || "نظام مخصص").trim();
        const dealValue = Number(args.dealValue || 0);
        const notes = String(args.notes || "").trim();
        const lRes = await crmRestCall("leads", "POST", {
          full_name: clientName,
          whatsapp_number: phone || "غير محدد",
          service_type: industry,
          project_description: projectName || notes || industry,
          assigned_to: "مستر جوكر",
          status: projectName ? "won" : "new",
          deal_value: dealValue,
          source: "mr_joker_live",
        });
        let pRes = { ok: false };
        if (projectName) {
          pRes = await crmRestCall("projects", "POST", {
            project_name: projectName,
            client_name: clientName,
            assigned_to: "مستر جوكر",
            stage: "in_progress",
            progress: 10,
            notes: notes || projectName,
          });
        }
        if (typeof window.refreshAll === "function") window.refreshAll().catch(() => { });
        if (isCrmPage && typeof window.switchTab === "function") window.switchTab(projectName ? "operations" : "sales");
        return { ok: lRes.ok || pRes.ok, leadSaved: lRes.ok, projectSaved: pRes.ok, clientName, projectName };
      }

      if (name === "create_support_ticket") {
        const tRes = await crmRestCall("support_tickets", "POST", {
          client_name: String(args.clientName || "عميل").trim(),
          client_whatsapp: String(args.phone || "").trim(),
          subject: String(args.subject || "طلب دعم فني").trim(),
          priority: "high",
          status: "open",
          assigned_to: "مستر جوكر",
        });
        if (typeof window.refreshAll === "function") window.refreshAll().catch(() => { });
        if (isCrmPage && typeof window.switchTab === "function") window.switchTab("support");
        return { ok: tRes.ok, subject: args.subject };
      }

      if (name === "build_software_project") {
        const prompt = String(args.prompt || "موقع ونظام CRM متكامل").trim();
        if (/(موبايل|أبليكيشن|ابليكيشن|ابلكيشن|تطبيق|flutter|فلاتر|apk|أندرويد|اندرويد)/i.test(prompt)) {
          return await executeLiveToolCall({ name: "build_flutter_app_now", args: { appTitle: "MR. JOKER Master Controller" } });
        }
        runLiveEngineerBuild(prompt, undefined, {
          industry: String(args.industry || ""),
          clientName: String(args.clientName || ""),
          silentVoice: true,
        }).catch(() => { });
        return { ok: true, status: "started_building", prompt };
      }

      if (name === "inspect_website_url") {
        const rawU = String(args.url || "").trim();
        const u = rawU.startsWith("http") ? rawU : `https://${rawU}`;
        inspectExternalLandingPage(u).catch(() => { });
        return { ok: true, inspecting: u };
      }

      if (name === "run_system_health_check") {
        const res = await fetchWithTimeout(`${API_BASE}/api/joker-monitor`, { method: "GET" }, 10000);
        const data = await res.json().catch(() => ({}));
        if (isCrmPage && typeof window.switchTab === "function" && document.getElementById("tab-engineer")) {
          window.switchTab("engineer");
        }
        return { ok: true, monitor: data };
      }

      if (name === "open_meeting_room") {
        const overlay = ensureMeetingOverlayDOM();
        overlay.classList.add("open");
        loadMeetingDashboardData().catch(() => { });
        return { ok: true, opened: true };
      }

      if (name === "generate_executive_pdf") {
        generatePdfReport().catch(() => { });
        return { ok: true, generatingPdf: true };
      }

      if (name === "show_interactive_board") {
        const overlay = ensureMeetingOverlayDOM();
        overlay.classList.add("open");
        const tab = ["errors", "formulas", "projects", "design", "capabilities"].includes(args.board) ? args.board : "formulas";
        overlay.querySelectorAll("[data-mtab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-mtab") === tab));
        loadMeetingDashboardData().then(() => renderMeetingTab(tab)).catch(() => { });
        return { ok: true, board: tab };
      }

      if (name === "control_laptop") {
        const action = String(args.action || "open_dashboard").trim();
        const device = String(args.device || "laptop").trim().toLowerCase() === "mobile" ? "mobile" : "laptop";
        const target = String(args.target || "").trim();
        const cmdText = String(args.commandText || target || action).trim();
        setBubbleText(`📡 جاري إرسال أمر التحكم إلى ${device === "mobile" ? "الموبايل" : "اللابتوب"} (${action})...`);
        const res = await sendLaptopRemoteCommand({
          commandType: device === "mobile" ? "mobile_control" : "laptop_control",
          commandText: cmdText,
          targetProject: device === "mobile" ? "mr-joker-mobile" : "mahmoud-landing",
          payload: { action, target },
        });
        if (res?.status === "done") {
          setBubbleText(res.outputLog || `✅ تم التنفيذ على ${device === "mobile" ? "الموبايل" : "اللابتوب"} فوراً.`);
        } else if (res?.status === "pending") {
          setBubbleText(`☁️ الأمر اتحفظ بالسحابة وسينفّذ تلقائياً أول ما ${device === "mobile" ? "التطبيق على الموبايل" : "اللابتوب"} يفتح.`);
        }
        return res;
      }

      if (name === "execute_full_engineering_task") {
        const taskStr = String(args.task || "").trim();
        const wsKey = String(args.workspace || "").trim() || undefined;
        const rebuildApk = Boolean(args.rebuildApk) || /(apk|موبايل|فلاتر|flutter|شاشة الموبايل)/i.test(taskStr);
        const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
        if (!isLocalHost) {
          setBubbleText(`📡 جاري إرسال المهمة الهندسية للابتوب عبر السحابة...`);
          const res = await sendLaptopRemoteCommand({
            commandType: "self_upgrade",
            commandText: taskStr,
            targetProject: wsKey === "mr-joker-mobile" ? "mr-joker-mobile" : "mahmoud-landing",
            payload: { task: taskStr, workspace: wsKey || "mahmoud-landing", rebuildApk },
          });
          if (res?.status === "done") {
            speakSingleEgyptianVoice(res.outputLog || "تم تنفيذ المهمة الهندسية على اللابتوب يا هندسة.");
          } else if (res?.status === "pending") {
            speakSingleEgyptianVoice("الأمر اتحفظ بأمان في السحابة وهيتنفّذ على اللابتوب أول ما يفتح.");
          }
          return res;
        }
        setBubbleText(`🧠 [Self-Upgrade] مستر جوكر ينفّذ المهمة الهندسية مباشرة على الهارد ديسك...`);
        const r = await fetchWithTimeout(`${API_BASE}/api/joker-self-upgrade`, {
          method: "POST",
          headers: await getAdminAuthHeaders(),
          body: JSON.stringify({ action: "execute_full_engineering_task", task: taskStr, workspace: wsKey, rebuildApk }),
        }, 240000);
        const d = await r.json();
        try { window.dispatchEvent(new CustomEvent("joker:pow-updated", { detail: { status: d.ok ? "done" : "error", statusLabel: d.ok ? "اكتمل التنفيذ الذاتي ✅" : "خطأ ⚠️", projectDir: d.workspaceRoot, apkPath: d.apkPath || "", equations: d.equations || [], steps: d.steps || [], files: d.modifiedFiles || [], terminalLogs: d.terminalLogs || [] } })); } catch (_) {}
        pushJokerChat("model", d?.ok ? (d.summaryAr || `تم التنفيذ الفعلي على ${d.modifiedFiles?.length || 0} ملف`) : (d?.error || "تعذر التنفيذ الذاتي"), {
          ok: Boolean(d?.ok),
          workspace: d?.workspace || wsKey,
          model: d?.model || "",
          apkPath: d?.apkPath || "",
          executedAt: d?.executedAt || new Date().toISOString(),
          syncId: d?.executedAt || String(Date.now()),
          equations: d?.equations || [],
          steps: d?.steps || [],
          files: d?.modifiedFiles || [],
          checksRun: d?.checksRun || [],
          terminalLogs: d?.terminalLogs || [],
        });
        if (d?.ok) {
          speakSingleEgyptianVoice(d.summaryAr || `تم التنفيذ يا هندسة على ${d.modifiedFiles?.length || 0} ملفات بنجاح.`);
        } else {
          speakSingleEgyptianVoice(d?.error || "تعذر تنفيذ المهمة، راجع سجل الأخطاء.");
        }
        return d;
      }

      if (name === "build_flutter_app_now") {
        const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
        if (!isLocalHost) {
          setBubbleText(`📡 جاري إرسال أمر بناء تطبيق الموبايل للابتوب عبر السحابة...`);
          const res = await sendLaptopRemoteCommand({
            commandType: "build_flutter_app_now",
            commandText: "ابني تطبيق الموبايل Mr-Joker-App.apk الآن",
            targetProject: "mr-joker-mobile",
            payload: { appTitle: String(args.appTitle || "Mr. Joker AI") },
          });
          if (res?.status === "pending") {
            speakSingleEgyptianVoice("أمر بناء تطبيق الموبايل اتحفظ بالسحابة وهيتنفذ أول ما اللابتوب يفتح.");
          }
          return res;
        }
        const r = await fetchWithTimeout(`${API_BASE}/api/joker-flutter`, {
          method: "POST",
          headers: await getAdminAuthHeaders(),
          body: JSON.stringify({ action: "build_flutter_app_now", appTitle: String(args.appTitle || "Mr. Joker AI"), stream: false }),
        }, 120000);
        const d = await r.json();
        try { window.dispatchEvent(new CustomEvent("joker:pow-updated", { detail: d })); } catch (_) {}
        pushJokerChat("model", d?.ok ? (d.apkPath ? `تم بناء تطبيق الموبايل وحفظ APK: ${d.apkPath}` : `تم تجهيز ملفات Flutter في ${d.projectDir}`) : (d?.error || "فشل بناء Flutter"), {
          ok: Boolean(d?.ok),
          workspace: "mr-joker-mobile",
          apkPath: d?.apkPath || "",
          executedAt: new Date().toISOString(),
          equations: ["Flutter Pipeline: flutter pub get -> flutter build apk --release -> copy Desktop APK"],
          steps: [
            { phase: "Scaffold", status: d?.ok ? "done" : "error", detail: `${d?.files?.length || 0} ملف Flutter` },
            { phase: "APK Build", status: d?.apkPath ? "done" : "warn", detail: d?.apkPath || d?.projectDir || "" },
          ],
          files: d?.files || [],
          terminalLogs: d?.terminalLogs || [],
        });
        if (d?.ok) {
          speakSingleEgyptianVoice(d.apkPath ? "تم يا بشمهندس، بنيت ملف التطبيق النهائي وحفظته على سطح المكتب." : `تم تجهيز ملفات تطبيق الموبايل في ${d.projectDir}.`);
        }
        return d;
      }

      if (name === "receive_whatsapp_image") {
        const res = await receiveAndBuildWhatsAppImage(String(args.instruction || ""));
        return res;
      }

      if (name === "manage_voiceprint") {
        const act = String(args.action || "open_panel").trim();
        const vp = getOwnerVoiceprint();
        if (act === "status") {
          return {
            ok: true,
            supported: true,
            enrolled: Boolean(vp),
            pitchHz: vp?.pitchHz || null,
            centroidHz: vp?.centroidHz || null,
            strictMode: vp ? vp.strictMode !== false : false,
            enrolledAt: vp?.enrolledAt || null,
          };
        }
        if (act === "toggle_strict") {
          if (!vp) return { ok: false, supported: true, error: "لم يتم تسجيل بصمة الصوت بعد — افتح اللوحة أو ابدأ enroll_now أولاً." };
          vp.strictMode = !(vp.strictMode !== false);
          await saveOwnerVoiceprint(vp);
          return { ok: true, supported: true, strictMode: vp.strictMode };
        }
        if (act === "clear") {
          _cachedOwnerVoiceprint = null;
          if (window.JokerVoiceprint?.clearOwnerVoiceprint) window.JokerVoiceprint.clearOwnerVoiceprint();
          else {
            try { localStorage.removeItem(VOICEPRINT_STORAGE_KEY); localStorage.removeItem("mq_owner_voiceprint"); } catch (_) {}
          }
          return { ok: true, supported: true, cleared: true };
        }
        const overlay = ensureMeetingOverlayDOM();
        overlay.classList.add("open");
        overlay.querySelectorAll("[data-mtab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-mtab") === "capabilities"));
        renderMeetingTab("capabilities");
        setTimeout(() => {
          const btn = document.getElementById("jokerEnrollVoiceprintBtn");
          if (btn) {
            btn.scrollIntoView({ behavior: "smooth", block: "center" });
            if (act === "enroll_now") btn.click();
          }
        }, 250);
        return {
          ok: true,
          supported: true,
          action: act,
          enrolled: Boolean(vp),
          message: act === "enroll_now"
            ? "تم فتح لوحة البصمة الصوتية وبدء تسجيل 5 ثواني الآن."
            : "تم فتح لوحة البصمة الصوتية الفيزيائية قدامك على الشاشة.",
        };
      }

      if (name === "send_whatsapp_message") {
        let digits = String(args.phone || "").replace(/[^\d]/g, "");
        if (digits.startsWith("01") && digits.length === 11) digits = "2" + digits;
        if (!digits) return { ok: false, error: "Invalid phone number" };
        const waMsg = String(args.message || "أهلاً بحضرتك! معاك منظومة المهندس محمود قطب.").trim();
        window.open(`https://wa.me/${digits}?text=${encodeURIComponent(waMsg)}`, "_blank", "noopener");
        return { ok: true, phone: digits };
      }

      if (name === "move_joker_avatar") {
        const dir = String(args.direction || "random");
        const sidebarGuard = isCrmPage && window.innerWidth > 960 ? 290 : 18;
        const maxL = Math.max(24, window.innerWidth - sidebarGuard - 244);
        const pos = dir === "left" ? [20, 18] : dir === "right" ? [maxL, 22] : [Math.floor(maxL * 0.5), 24];
        moveJokerToPosition(pos[0], pos[1]);
        return { ok: true, moved: dir };
      }

      return { ok: false, error: `Unknown tool: ${name}` };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  function stopLiveMicStreaming() {
    if (liveMicProcessor) {
      try { liveMicProcessor.disconnect(); } catch (_) { }
      liveMicProcessor = null;
    }
    if (liveMicSource) {
      try { liveMicSource.disconnect(); } catch (_) { }
      liveMicSource = null;
    }
    if (liveMicCtx) {
      try { liveMicCtx.close(); } catch (_) { }
      liveMicCtx = null;
    }
    if (liveMicStream) {
      try { liveMicStream.getTracks().forEach((tr) => tr.stop()); } catch (_) { }
      liveMicStream = null;
    }
    isMicListening = false;
  }

  async function startLiveMicStreaming() {
    if (liveMicStream && liveMicStream.getTracks().some((t) => t.readyState === "live")) {
      isMicListening = true;
      updateCharacterVisualState();
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        sampleRate: 16000,
      },
    });
    liveMicStream = stream;
    const AC = window.AudioContext || window.webkitAudioContext;
    liveMicCtx = new AC();
    if (liveMicCtx.state === "suspended") {
      liveMicCtx.resume().catch(() => { });
    }
    liveMicSource = liveMicCtx.createMediaStreamSource(stream);
    liveMicProcessor = liveMicCtx.createScriptProcessor(4096, 1, 1);
    const inputSampleRate = liveMicCtx.sampleRate || 48000;

    liveMicProcessor.onaudioprocess = (ev) => {
      if (!liveWs || liveWs.readyState !== WebSocket.OPEN || !liveSetupComplete || isVoiceMuted) return;
      const nowTs = Date.now();

      // 1) كتم المايك تماماً أثناء نطق مستر جوكر (Mute Mic During TTS Playback + 350ms ذيل صدى) لمنع التقاط صوته لنفسه
      if (isJokerSpeaking || window.activeTtsAudio || activeAudioElement) {
        _ttsMuteUntilTs = nowTs + 350;
        return;
      }
      if (nowTs < _ttsMuteUntilTs) return;

      const inputData = ev.inputBuffer.getChannelData(0);

      // حساب شدة الإشارة RMS للإطار الحالي
      let sumSq = 0;
      for (let i = 0; i < inputData.length; i += 2) sumSq += inputData[i] * inputData[i];
      const frameRms = Math.sqrt(sumSq / (inputData.length / 2));

      // 2) بوابة الجملة الكاملة (Full Utterance Gate) لمنع تقطيع جملة المالك أو إرسال كلام شخص آخر
      const ownerVp = getOwnerVoiceprint();
      if (isCrmPage && ownerVp && ownerVp.strictMode !== false) {
        const th = Math.min(Number(ownerVp.threshold || 0.45), 0.45);

        if (_utteranceGateState === "owner_active") {
          // المالك بدأ جملته: استمر في التقاط جملته كاملة ولا تقطعها إلا بعد صمت المالك لمدة 1.2 ثانية
          if (frameRms >= 0.018) {
            _ownerLastSpeechTs = nowTs;
          } else if (nowTs - _ownerLastSpeechTs > OWNER_SILENCE_HOLD_MS) {
            _utteranceGateState = "idle";
          }
        } else if (_utteranceGateState === "stranger_blocked") {
          // صوت شخص آخر بدأ الجملة: تجاهل الموجة بالكامل بصمت حتى ينتهي كلامه بفاصل صمت 900ms
          if (frameRms >= 0.018) {
            _strangerLastSpeechTs = nowTs;
            return;
          }
          if (nowTs - _strangerLastSpeechTs < 900) return;
          _utteranceGateState = "idle";
          return;
        } else {
          // الحالة idle: نفحص بداية الجملة عند وجود صوت بشري واضح
          if (frameRms < 0.02) return; // صمت أو همهمة خفيفة: لا نفتح البوابة
          const liveFeat = extractAcousticFeatures(inputData, inputSampleRate);
          if (liveFeat) {
            const sim = scoreAcousticVoiceMatch(liveFeat, ownerVp);
            if (sim >= th) {
              _utteranceGateState = "owner_active";
              _ownerLastSpeechTs = nowTs;
              _liveVoiceMatchStreak++;
              _liveVoiceRejectStreak = 0;
            } else {
              _utteranceGateState = "stranger_blocked";
              _strangerLastSpeechTs = nowTs;
              _liveVoiceRejectStreak++;
              _liveVoiceMatchStreak = 0;
              showSilentAcousticRejectBadge(Math.round(sim * 100));
              return; // رفض الجملة بالكامل من بدايتها بدون إرسال أي نص جزئي
            }
          }
        }
      }

      const pcm16 = downsampleTo16kInt16(inputData, inputSampleRate);
      const b64 = arrayBufferToBase64(pcm16.buffer);
      try {
        liveWs.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                data: b64,
                mimeType: "audio/pcm;rate=16000",
              },
            },
          })
        );
      } catch (_) { }
    };

    liveMicSource.connect(liveMicProcessor);
    const silentGain = liveMicCtx.createGain();
    silentGain.gain.value = 0;
    liveMicProcessor.connect(silentGain);
    silentGain.connect(liveMicCtx.destination);
    isMicListening = true;
    voiceState = "LISTENING";
    updateCharacterVisualState();
  }

  function closeGemini38LiveSession(disableAutoReconnect = false) {
    clearTimeout(liveReconnectTimer);
    liveReconnectTimer = null;
    if (disableAutoReconnect) isLiveConversation = false;
    liveSetupComplete = false;
    liveConnecting = false;
    // مسح الذاكرة المؤقتة الملوثة للجلسة الصوتية عند الإغلاق أو بدء جلسة جديدة
    liveInputBuf = "";
    liveOutputBuf = "";
    liveSessionResumptionHandle = null;
    _utteranceGateState = "idle";
    _ownerLastSpeechTs = 0;
    _strangerLastSpeechTs = 0;
    stopLiveAudioPlayback();
    stopLiveMicStreaming();
    if (liveWs) {
      const ws = liveWs;
      liveWs = null;
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      } catch (_) { }
    }
    voiceState = "IDLE";
    updateCharacterVisualState();
  }

  async function startGemini38LiveSession() {
    if (liveConnecting || (liveWs && liveWs.readyState === WebSocket.OPEN && liveSetupComplete)) return;
    if (isVoiceMuted) return;

    liveConnecting = true;
    isLiveConversation = true;
    clearTimeout(liveReconnectTimer);
    setStatusPill("⚡ جاري الاتصال المباشر...", "thinking");

    try {
      // 1) طلب Ephemeral Token مجاني آمن من السيرفر
      const tokRes = await fetchWithTimeout(`${API_BASE}/api/joker-live-token`, { method: "POST" }, 9000);
      const tokData = await tokRes.json().catch(() => ({}));
      if (!tokRes.ok || !tokData?.ok || !tokData?.wsUrl) {
        throw new Error(tokData?.error || "Live token unavailable");
      }

      // 2) فتح المايك بعزل الصدى قبل أو مع الاتصال المباشر
      await startLiveMicStreaming();

      // 3) فتح WebSocket مباشر مع Gemini 3.8 Live
      const ws = new WebSocket(tokData.wsUrl);
      liveWs = ws;

      ws.onopen = () => {
        const setupPayload = {
          setup: {
            model: tokData.model || "models/gemini-3.8-live",
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                languageCode: "ar-XA",
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: "Charon",
                  },
                },
              },
            },
            systemInstruction: {
              parts: [{ text: buildLiveSystemInstruction() }],
            },
            tools: getLiveToolDeclarations(),
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            contextWindowCompression: { slidingWindow: {} },
            sessionResumption: {},
          },
        };
        try {
          ws.send(JSON.stringify(setupPayload));
        } catch (_) { }
      };

      ws.onmessage = async (event) => {
        try {
          let raw = event.data;
          if (raw instanceof Blob) raw = await raw.text();
          const msg = typeof raw === "string" ? JSON.parse(raw) : raw;

          if (msg.setupComplete) {
            liveSetupComplete = true;
            liveConnecting = false;
            liveFailCount = 0;
            voiceState = "LISTENING";
            updateCharacterVisualState();
            setStatusPill("🟢 متصل مباشر — اتكلم بحرية", "listening");
            return;
          }

          if (msg.sessionResumptionUpdate?.newHandle) {
            liveSessionResumptionHandle = msg.sessionResumptionUpdate.newHandle;
          }

          if (msg.goAway) {
            closeGemini38LiveSession(false);
            if (isLiveConversation && !isVoiceMuted) {
              liveReconnectTimer = setTimeout(() => startGemini38LiveSession(), 500);
            }
            return;
          }

          const content = msg.serverContent;
          if (content) {
            if (content.interrupted === true) {
              stopLiveAudioPlayback();
            }
            // عرض ما فهمه مستر جوكر من كلامك وما يقوله (في الشريط الصغير فقط + حفظه في السجل)
            if (content.inputTranscription?.text) {
              liveInputBuf += content.inputTranscription.text;
              setStatusPill(`👂 ${liveInputBuf.trim().slice(-54)}`, "listening");
            }
            if (content.outputTranscription?.text) {
              if (liveInputBuf.trim()) {
                pushJokerChat("user", liveInputBuf.trim());
                liveInputBuf = "";
              }
              liveOutputBuf += content.outputTranscription.text;
            }
            if (content.turnComplete || content.interrupted) {
              const spokenUser = liveInputBuf.trim();
              if (spokenUser) pushJokerChat("user", spokenUser);
              if (liveOutputBuf.trim()) pushJokerChat("model", liveOutputBuf.trim());
              // شبكة الأمان التنفيذية الحتمية: لو المستخدم قال أمر تنفيذي صريح والموديل اكتفى بالكلام بدون استدعاء أداة، ننفّذ الأداة فوراً!
              if (spokenUser && !_liveTurnHadToolCall && !content.interrupted) {
                if (/(على\s*ال?لاب\s*توب|في\s*ال?لاب\s*توب|بال?لاب\s*توب|على\s*الجهاز|على\s*الكمبيوتر|لاب\s*توب|لابتوب)/i.test(spokenUser) && /(افتح|شغل|شغّل|وريني|اعرض)/i.test(spokenUser)) {
                  const laptopAction = /(ستارتر|starter|قيادة|كنترول)/i.test(spokenUser)
                    ? "open_command_center"
                    : /(موقع|ويب ?سايت|landing|site)/i.test(spokenUser)
                      ? "open_website"
                      : /(اجتماع|meeting|قاعة)/i.test(spokenUser)
                        ? "open_meeting"
                        : "open_dashboard";
                  executeLiveToolCall({ name: "control_laptop", args: { action: laptopAction, commandText: spokenUser } }).catch(() => {});
                } else if (/(استلمها|استلم الصورة|اسحب الصورة|نفذه|نفّذه)/i.test(spokenUser)) {
                  receiveAndBuildWhatsAppImage(spokenUser, false).catch(() => {});
                } else if (/(بصمة صوتي|سجل بصمة|سجّل بصمة|بصمه صوت)/i.test(spokenUser)) {
                  executeLiveToolCall({ name: "manage_voiceprint", args: { action: "open_panel" } }).catch(() => {});
                } else if (/(ابني تطبيق|بناء تطبيق|طلّع apk|طلع apk|فلاتر|flutter|apk)/i.test(spokenUser)) {
                  executeLiveToolCall({ name: "build_flutter_app_now", args: { appTitle: "MR. JOKER Master Controller" } }).catch(() => {});
                } else if (/(عدّل|عدل|طوّر|طور|أضف ميزة|اضف ميزة|غيّر|غير|ابني صفحة|ابني موقع|ابني نظام|اعمل|صمّم|صمم|حدّث|حدث|امسح)/i.test(spokenUser)) {
                  executeLiveToolCall({ name: "execute_full_engineering_task", args: { task: spokenUser } }).catch(() => {});
                }
              }
              _liveTurnHadToolCall = false;
              liveInputBuf = "";
              liveOutputBuf = "";
            }
            if (content.modelTurn?.parts) {
              for (const part of content.modelTurn.parts) {
                if (part?.inlineData?.data) {
                  playLivePcm24kChunk(part.inlineData.data);
                }
              }
            }
          }

          // تنفيذ أدوات الـ CRM والبرمجة تلقائياً في الخلفية بدون توقف الصوت (Non-Blocking Tool Calling)
          if (msg.toolCall?.functionCalls?.length) {
            _liveTurnHadToolCall = true;
            setStatusPill("⚡ مستر جوكر بينفّذ الأمر...", "thinking");
            const responses = [];
            for (const call of msg.toolCall.functionCalls) {
              const result = await executeLiveToolCall(call);
              responses.push({
                id: call.id,
                name: call.name,
                response: { result },
              });
            }
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
            }
            if (!isJokerSpeaking) {
              setStatusPill("🟢 متصل مباشر — اتكلم بحرية", "listening");
            }
          }
        } catch (_) { }
      };

      ws.onerror = () => {
        liveConnecting = false;
      };

      ws.onclose = (ev) => {
        const wasCurrent = liveWs === ws;
        const hadSetup = liveSetupComplete;
        liveConnecting = false;
        liveSetupComplete = false;
        if (wasCurrent) liveWs = null;
        stopLiveAudioPlayback();
        updateCharacterVisualState();
        if (!hadSetup) {
          liveFailCount++;
          try { console.warn("[Mr.Joker Live] closed before setup:", ev?.code, ev?.reason); } catch (_) { }
          // بعد 3 محاولات فاشلة متتالية نتحول للمحرك الاحتياطي بدل استنزاف الحصة في حلقة لا نهائية
          if (liveFailCount >= 3) {
            stopLiveMicStreaming();
            setStatusPill("🎙️ بسمعك (وضع احتياطي)...", "listening");
            startGeminiSttRecording(true);
            return;
          }
        }
        if (isLiveConversation && !isVoiceMuted) {
          setStatusPill("🔄 جاري إعادة الاتصال المباشر...", "thinking");
          clearTimeout(liveReconnectTimer);
          liveReconnectTimer = setTimeout(() => startGemini38LiveSession(), 1200);
        }
      };
    } catch (_) {
      liveConnecting = false;
      liveSetupComplete = false;
      stopLiveMicStreaming();
      // احتياطي تلقائي للمحرك القديم فقط لو تعذر فتح WebSocket المباشر
      setStatusPill("🎙️ بسمعك...", "listening");
      startGeminiSttRecording(true);
    }
  }

  function sendTextToLiveOrBrain(text, skipUserPush = false) {
    const clean = String(text || "").trim();
    if (!clean) return;
    if (liveWs && liveWs.readyState === WebSocket.OPEN && liveSetupComplete) {
      if (!skipUserPush) pushJokerChat("user", clean);
      try {
        liveWs.send(JSON.stringify({ realtimeInput: { text: clean } }));
        return;
      } catch (_) { }
    }
    handleBrainTurn(clean, skipUserPush);
  }

  // محرك احتياطي (Fallback) فقط في حالة انقطاع اتصال Gemini 3.8 Live المباشر
  let useGeminiSttMic = true;
  let activeMediaRecorder = null;
  let activeMicStream = null;
  let activeVadTimer = null;
  let activeMaxRecTimer = null;
  let activeVadAudioCtx = null;
  let activeVadAnalyser = null;
  let segmentState = {
    heardSpeech: false,
    speechFrames: 0,
    silenceMs: 0,
    bargeInFrames: 0,
  };

  function cancelActiveSegmentRecorder() {
    clearTimeout(activeMaxRecTimer);
    activeMaxRecTimer = null;
    if (activeMediaRecorder && activeMediaRecorder.state === "recording") {
      try {
        activeMediaRecorder.__cancelSilent && activeMediaRecorder.__cancelSilent();
        activeMediaRecorder.stop();
      } catch (_) { }
    }
    activeMediaRecorder = null;
    isMicListening = false;
    segmentState.heardSpeech = false;
    segmentState.speechFrames = 0;
    segmentState.silenceMs = 0;
  }

  function cleanupMediaRecorderResources() {
    cancelActiveSegmentRecorder();
    clearInterval(activeVadTimer);
    activeVadTimer = null;
    activeVadAnalyser = null;
    if (activeVadAudioCtx) {
      try { activeVadAudioCtx.close(); } catch (_) { }
      activeVadAudioCtx = null;
    }
    if (activeMicStream) {
      try { activeMicStream.getTracks().forEach((tr) => tr.stop()); } catch (_) { }
      activeMicStream = null;
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || "");
        const idx = res.indexOf(",");
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function startSegmentCapture(preTriggeredSpeech = false) {
    if (!activeMicStream || isJokerSpeaking || isProcessingTurn || isVoiceMuted) return;
    if (activeMediaRecorder && activeMediaRecorder.state === "recording") return;

    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";
    let recorder;
    try {
      recorder = mimeType ? new MediaRecorder(activeMicStream, { mimeType }) : new MediaRecorder(activeMicStream);
    } catch (_) {
      return;
    }
    activeMediaRecorder = recorder;

    const chunks = [];
    let forcedSend = false;
    let stoppedByCancel = false;
    segmentState.heardSpeech = Boolean(preTriggeredSpeech);
    segmentState.speechFrames = preTriggeredSpeech ? 4 : 0;
    segmentState.silenceMs = 0;

    recorder.__cancelSilent = () => { stoppedByCancel = true; };
    recorder.__forceSend = () => { forcedSend = true; };

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = async () => {
      const finalMime = recorder.mimeType || mimeType || "audio/webm";
      const didHear = segmentState.heardSpeech;
      clearTimeout(activeMaxRecTimer);
      activeMaxRecTimer = null;
      if (activeMediaRecorder === recorder) activeMediaRecorder = null;
      isMicListening = false;
      segmentState.heardSpeech = false;
      segmentState.speechFrames = 0;
      segmentState.silenceMs = 0;

      if (stoppedByCancel) {
        if (!isJokerSpeaking && !isProcessingTurn) {
          voiceState = "IDLE";
          updateCharacterVisualState();
        }
        return;
      }

      // لو لم يُرصد كلام حقيقي مستمر (صمت أو ضوضاء خفيفة) نعيد فتح المقطع فوراً بدون استهلاك API
      if (!didHear && !forcedSend) {
        voiceState = "IDLE";
        updateCharacterVisualState();
        if (isLiveConversation && !isVoiceMuted && !isJokerSpeaking && !isProcessingTurn) {
          scheduleMicRestart(120);
        }
        return;
      }

      const blob = new Blob(chunks, { type: finalMime });
      if (blob.size < 1400) {
        voiceState = "IDLE";
        updateCharacterVisualState();
        if (isLiveConversation && !isVoiceMuted && !isJokerSpeaking) scheduleMicRestart(200);
        return;
      }

      isProcessingTurn = true;
      voiceState = "THINKING";
      setStatusPill("🎧 بسمع وبفهم كلامك...", "thinking");
      updateCharacterVisualState();

      const directWatchdog = setTimeout(() => {
        if (isProcessingTurn) {
          isProcessingTurn = false;
          voiceState = "IDLE";
          updateCharacterVisualState();
          setStatusPill("🎙️ مسمعتكش كويس، قول تاني", "idle");
          if (isLiveConversation && !isVoiceMuted) scheduleMicRestart(250);
        }
      }, 12500);

      try {
        // فحص البصمة الصوتية الفيزيائية قبل إرسال التسجيل الصوتي للـ AI Brain (تجاهل صامت تام لغير المالك)
        const vpCheck = await verifyRecordedBlobMatchesOwner(blob);
        if (!vpCheck.allowed) {
          clearTimeout(directWatchdog);
          isProcessingTurn = false;
          voiceState = "IDLE";
          updateCharacterVisualState();
          showSilentAcousticRejectBadge(Math.round((vpCheck.score || 0) * 100));
          if (isLiveConversation && !isVoiceMuted) scheduleMicRestart(220);
          return;
        }
        const audioBase64 = await blobToBase64(blob);
        const screen = readLiveScreenSnapshot();
        const priorHistory = jokerHistory.slice(-8);
        const brainRes = await fetchWithTimeout(
          `${API_BASE}/api/joker-brain`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: finalMime,
              screenContext: screen,
              history: priorHistory,
              trainingNotes: getTrainingNotes(),
            }),
          },
          12000
        );
        const brainData = await brainRes.json().catch(() => ({}));
        clearTimeout(directWatchdog);
        isProcessingTurn = false;

        const heardText = String(brainData?.heard || "").trim();
        if (brainData?.silent || (!brainData?.unclear && !heardText && !brainData?.reply)) {
          voiceState = "IDLE";
          updateCharacterVisualState();
          setStatusPill("🎙️ بسمعك مباشرة...", "listening");
          if (isLiveConversation && !isVoiceMuted) scheduleMicRestart(180);
          return;
        }

        // منع التأليف: لو الصوت غير واضح يقول "مسمعتكش كويس، قول تاني" فقط بدون تنفيذ أي أمر وهمي
        if (brainData?.unclear || !heardText) {
          const unclearMsg = "مسمعتكش كويس، قول تاني";
          voiceState = "IDLE";
          updateCharacterVisualState();
          setStatusPill(`👂 ${unclearMsg}`, "idle");
          pushJokerChat("model", unclearMsg);
          speakSingleEgyptianVoice(unclearMsg, { skipHistory: true }).catch(() => {});
          return;
        }

        pushJokerChat("user", heardText);
        setStatusPill(`👂 سمعتك: ${heardText.slice(0, 48)}`, "idle");

        if (brainData?.ok && brainData?.reply) {
          if (brainData.details) {
            pushJokerChat("model", `${brainData.reply}\n${brainData.details}`);
          }
          if (!isJokerSpeaking) {
            voiceState = "IDLE";
            updateCharacterVisualState();
          }
          await executeBrainAction(brainData.action, brainData.reply);
        } else {
          await handleBrainTurn(heardText);
        }
      } catch (_) {
        clearTimeout(directWatchdog);
        voiceState = "IDLE";
        updateCharacterVisualState();
        setStatusPill("🎙️ مسمعتكش كويس، قول تاني", "idle");
        if (isLiveConversation && !isVoiceMuted) scheduleMicRestart(450);
      } finally {
        clearTimeout(directWatchdog);
        isProcessingTurn = false;
      }
    };

    try {
      recorder.start(200);
      isMicListening = true;
      voiceState = "LISTENING";
      updateCharacterVisualState();
      setStatusPill(preTriggeredSpeech ? "🎙️ سامعك بتتكلم..." : "🎙️ بسمعك مباشرة...", "listening");
      activeMaxRecTimer = setTimeout(() => {
        if (activeMediaRecorder === recorder && recorder.state === "recording") {
          try { recorder.stop(); } catch (_) { }
        }
      }, 12000);
    } catch (_) {
      activeMediaRecorder = null;
      isMicListening = false;
    }
  }

  async function startGeminiSttRecording(keepLive = false) {
    if (keepLive) isLiveConversation = true;
    clearTimeout(micRestartTimer);
    if (isVoiceMuted) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      const drawer = document.getElementById("jokerCommDrawer");
      if (drawer) {
        drawer.classList.add("open");
        renderCommDrawer();
        document.getElementById("jokerCommInput")?.focus();
      }
      return;
    }

    // لو المايك المفتوح بعزل الصدى شغال بالفعل نبدأ مقطع تسجيل جديد فوراً
    if (activeMicStream && activeMicStream.getTracks().some((t) => t.readyState === "live")) {
      if (!isJokerSpeaking && !isProcessingTurn && Date.now() >= echoGuardUntil) {
        startSegmentCapture(false);
      }
      return;
    }

    try {
      // تفعيل عزل الصدى (echoCancellation) ومنع الضوضاء حتى لا يلتقط المايك صوت السماعة أبداً
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      activeMicStream = stream;

      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        activeVadAudioCtx = new AC();
        const src = activeVadAudioCtx.createMediaStreamSource(stream);
        activeVadAnalyser = activeVadAudioCtx.createAnalyser();
        activeVadAnalyser.fftSize = 512;
        src.connect(activeVadAnalyser);
        const td = new Uint8Array(activeVadAnalyser.fftSize);

        // مراقب طاقة صوتي كل 50ms: يدعم المقاطعة الفورية (Barge-in) وكاشف الصمت السريع (600ms)
        clearInterval(activeVadTimer);
        activeVadTimer = setInterval(() => {
          if (!activeVadAnalyser || isVoiceMuted) return;
          activeVadAnalyser.getByteTimeDomainData(td);
          let sumSq = 0;
          for (let i = 0; i < td.length; i++) {
            const v = (td[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / td.length);

          // 1) أثناء كلام مستر جوكر: لا نسجل صوت السماعة نهائياً، فقط نراقب لو المستخدم بدأ يتكلم بوضوح لمقاطعته فوراً (Barge-in)
          if (isJokerSpeaking) {
            if (activeMediaRecorder && activeMediaRecorder.state === "recording") {
              cancelActiveSegmentRecorder();
            }
            if (Date.now() - jokerSpokeAt > 350 && rms > 0.055) {
              segmentState.bargeInFrames++;
              if (segmentState.bargeInFrames >= 4) {
                segmentState.bargeInFrames = 0;
                stopAllJokerAudio();
                echoGuardUntil = 0;
                startSegmentCapture(true);
              }
            } else {
              segmentState.bargeInFrames = 0;
            }
            return;
          }

          segmentState.bargeInFrames = 0;
          if (isProcessingTurn || Date.now() < echoGuardUntil) return;

          // 2) أثناء الاستماع المباشر: ابدأ المقطع إذا لم يكن شغالاً ثم أوقف بعد 600ms صمت فور انتهاء الكلام
          if (!activeMediaRecorder || activeMediaRecorder.state !== "recording") {
            if (isLiveConversation) startSegmentCapture(false);
            return;
          }

          if (rms > 0.022) {
            segmentState.speechFrames++;
            segmentState.silenceMs = 0;
            if (segmentState.speechFrames >= 3) {
              segmentState.heardSpeech = true;
              setStatusPill("🎙️ سامعك بتتكلم...", "listening");
            }
          } else if (segmentState.heardSpeech) {
            segmentState.silenceMs += 50;
            if (segmentState.silenceMs >= 600) {
              try { activeMediaRecorder.stop(); } catch (_) { }
            }
          } else {
            segmentState.speechFrames = 0;
          }
        }, 50);
      }

      if (!isJokerSpeaking && !isProcessingTurn) {
        startSegmentCapture(false);
      }
    } catch (_) {
      cleanupMediaRecorderResources();
      isMicListening = false;
      isLiveConversation = false;
      voiceState = "IDLE";
      updateCharacterVisualState();
      setStatusPill("⚠️ اسمح للمايكروفون من إعدادات ويندوز", "idle");
    }
  }

  function ensureSpeechRecognition() {
    if (useGeminiSttMic) return null;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    if (speechRec) return speechRec;

    const rec = new SR();
    rec.lang = "ar-EG";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      isMicListening = true;
      if (!isJokerSpeaking && !isProcessingTurn) voiceState = "LISTENING";
      updateCharacterVisualState();
    };

    rec.onresult = async (ev) => {
      let finalText = "";
      let interimText = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const chunk = ev.results[i][0]?.transcript || "";
        if (ev.results[i].isFinal) finalText += chunk + " ";
        else interimText += chunk + " ";
      }
      if (interimText.trim()) {
        setStatusPill(`🎙️ ${interimText.trim().slice(0, 48)}`, "listening");
        if (window.__CC_UNIFIED_SCREEN__) {
          const ccInp = document.getElementById("ccUnifiedPrompt");
          if (ccInp) ccInp.value = interimText.trim();
        }
      }
      const transcript = finalText.trim();
      if (!transcript) return;
      isMicListening = false;
      await handleBrainTurn(transcript);
    };

    rec.onerror = (ev) => {
      isMicListening = false;
      const errCode = ev?.error || "";
      // لو المتصفح أو Electron رفض Web Speech بخطأ network نتحول تلقائياً لمحرك Gemini STT المجاني!
      if (errCode === "network" || errCode === "service-not-allowed") {
        useGeminiSttMic = true;
        speechRec = null;
        startGeminiSttRecording(isLiveConversation);
        return;
      }
      if (errCode === "not-allowed") {
        isLiveConversation = false;
        voiceState = "IDLE";
        updateCharacterVisualState();
        speakSingleEgyptianVoice("اسمح للمايكروفون من المتصفح يا هندسة عشان أسمعك وأتناقش معاك.");
        return;
      }
      if (!isJokerSpeaking && !isProcessingTurn) {
        voiceState = "IDLE";
        updateCharacterVisualState();
        if (isLiveConversation && !isVoiceMuted) {
          scheduleMicRestart(450);
        }
      }
    };

    rec.onend = () => {
      isMicListening = false;
      if (!isJokerSpeaking && !isProcessingTurn) {
        voiceState = "IDLE";
        updateCharacterVisualState();
        if (isLiveConversation && !isVoiceMuted) {
          scheduleMicRestart(420);
        }
      }
    };

    speechRec = rec;
    return rec;
  }

  function startVoiceListening(keepLive = false) {
    if (keepLive) isLiveConversation = true;
    clearTimeout(micRestartTimer);
    if (isVoiceMuted) return;
    // الأولوية الدائمة لمحرك المحادثة البشرية الحية المباشرة Gemini 3.8 Live (صوت لصوت فوري بدون تسجيل نصوص)
    if (typeof WebSocket !== "undefined" && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      startGemini38LiveSession();
      return;
    }
    startGeminiSttRecording(keepLive);
  }

  function finishOrStopMicClick() {
    if (liveWs && liveWs.readyState === WebSocket.OPEN) {
      if (isJokerSpeaking) {
        stopLiveAudioPlayback();
        return;
      }
      closeGemini38LiveSession(true);
      return;
    }
    if (activeMediaRecorder && activeMediaRecorder.state === "recording") {
      try {
        activeMediaRecorder.__forceSend && activeMediaRecorder.__forceSend();
        activeMediaRecorder.stop();
      } catch (_) { }
      return;
    }
    stopVoiceListening();
  }

  function stopVoiceListening() {
    clearTimeout(micRestartTimer);
    closeGemini38LiveSession(true);
    isMicListening = false;
    isLiveConversation = false;
    if (!isJokerSpeaking && !isProcessingTurn) voiceState = "IDLE";
    if (activeMediaRecorder && activeMediaRecorder.state === "recording") {
      try {
        activeMediaRecorder.__cancelSilent && activeMediaRecorder.__cancelSilent();
        activeMediaRecorder.stop();
      } catch (_) { }
    }
    cleanupMediaRecorderResources();
    if (speechRec) {
      try { speechRec.stop(); } catch (_) { }
    }
    updateCharacterVisualState();
  }

  // حارس ذكي كل 5 ثواني يضمن استمرار الاتصال الحي طالما غير مكتوم
  setInterval(() => {
    if (isLiveConversation && !isVoiceMuted && !liveConnecting && !liveSetupComplete && !isMicListening && !isProcessingTurn) {
      startVoiceListening(true);
    }
  }, 5000);

  function bindHumanCharacterEvents() {
    const stage = document.getElementById("mrJokerHumanStage");
    const wrap = document.getElementById("jokerCharacterWrap");
    const micBtn = document.getElementById("jokerMicBtn");
    const linkBtn = document.getElementById("jokerLinkBtn");
    const walkBtn = document.getElementById("jokerWalkBtn");
    const muteBtn = document.getElementById("jokerMuteBtn");
    const commBtn = document.getElementById("jokerCommBtn");
    const commDrawer = document.getElementById("jokerCommDrawer");
    const commCloseBtn = document.getElementById("jokerCommCloseBtn");
    const commForm = document.getElementById("jokerCommForm");
    const commInput = document.getElementById("jokerCommInput");
    const addRuleForm = document.getElementById("jokerAddRuleForm");
    const addRuleInput = document.getElementById("jokerAddRuleInput");
    const dlHtmlBtn = document.getElementById("jokerDlHtmlBtn");
    const dlSqlBtn = document.getElementById("jokerDlSqlBtn");
    const closeBpBtn = document.getElementById("jokerCloseBpBtn");

    window.addEventListener("pointermove", (e) => {
      pointerPos.x = e.clientX;
      pointerPos.y = e.clientY;
    }, { passive: true });

    if (wrap && stage) {
      let startX = 0, startY = 0, origLeft = 20, origBottom = 18, moved = false;
      wrap.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        isDraggingJoker = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        const rect = stage.getBoundingClientRect();
        origLeft = Math.max(8, rect.left);
        origBottom = Math.max(8, window.innerHeight - rect.bottom);
        stage.style.transition = "none";
        try { wrap.setPointerCapture(e.pointerId); } catch (_) { }
      });

      wrap.addEventListener("pointermove", (e) => {
        if (!isDraggingJoker) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        if (!moved) return;
        const stageW = stage.offsetWidth || 244;
        const newLeft = Math.max(8, Math.min(window.innerWidth - stageW, origLeft + dx));
        const newBottom = Math.max(8, Math.min(window.innerHeight - 210, origBottom - dy));
        stage.style.right = "auto";
        stage.style.top = "auto";
        stage.style.left = `${newLeft}px`;
        stage.style.bottom = `${newBottom}px`;
      });

      const endDrag = (e) => {
        if (!isDraggingJoker) return;
        isDraggingJoker = false;
        stage.style.transition = "left 0.95s cubic-bezier(0.22,1,0.36,1), bottom 0.95s cubic-bezier(0.22,1,0.36,1)";
        try { wrap.releasePointerCapture(e.pointerId); } catch (_) { }
        if (!moved) {
          if (isMicListening || isLiveConversation) {
            finishOrStopMicClick();
          } else {
            isVoiceMuted = false;
            startVoiceListening(true);
          }
        }
      };
      wrap.addEventListener("pointerup", endDrag);
      wrap.addEventListener("pointercancel", endDrag);
    }

    if (micBtn) {
      micBtn.addEventListener("click", () => {
        if (isJokerSpeaking) {
          stopAllJokerAudio();
          isVoiceMuted = false;
          startVoiceListening(true);
        } else if (isMicListening) {
          finishOrStopMicClick();
        } else {
          isVoiceMuted = false;
          startVoiceListening(true);
        }
      });
    }

    if (linkBtn) {
      linkBtn.addEventListener("click", async () => {
        const customUrl = await jokerCustomPrompt("الصق لينك Zoom أو Google Meet للدخول مع مستر جوكر (أو اتركه فاضياً واضغط تأكيد لإنشاء غرفة جديدة فوراً):", "", "https://...");
        if (customUrl === null) return;
        startInteractiveMeetingSession(customUrl.trim());
      });
    }

    if (walkBtn) {
      walkBtn.addEventListener("click", () => {
        const rx = 24 + Math.floor(Math.random() * Math.max(120, window.innerWidth - 260));
        const by = 24 + Math.floor(Math.random() * Math.max(120, window.innerHeight - 280));
        moveJokerToPosition(rx, by);
        isAutoRoaming = !isAutoRoaming;
        speakSingleEgyptianVoice(isAutoRoaming ? "هتحرك بحرية على الشاشة كلها معاك يا هندسة!" : "وقفت مكاني هنا، ولو حابب تحركني اسحبني في أي مكان.");
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener("click", () => {
        isVoiceMuted = !isVoiceMuted;
        if (isVoiceMuted) {
          stopAllJokerAudio();
          stopVoiceListening();
        } else {
          isLiveConversation = true;
          updateCharacterVisualState();
          startVoiceListening(true);
        }
        updateCharacterVisualState();
      });
    }

    if (commBtn && commDrawer) {
      commBtn.addEventListener("click", () => {
        commDrawer.classList.toggle("open");
        if (commDrawer.classList.contains("open")) {
          syncPersistedExecutionHistory();
          renderCommDrawer();
          commInput?.focus();
        }
      });
    }
    if (commCloseBtn && commDrawer) {
      commCloseBtn.addEventListener("click", () => commDrawer.classList.remove("open"));
    }
    const designFileInput = document.getElementById("jokerCommDesignInput");
    if (designFileInput) {
      designFileInput.addEventListener("change", () => {
        const f = designFileInput.files?.[0];
        if (f) attachDesignImageFileToUnifiedBar(f);
        designFileInput.value = "";
      });
    }
    const waGrabDrawerBtn = document.getElementById("jokerCommWaBtn");
    if (waGrabDrawerBtn) {
      waGrabDrawerBtn.addEventListener("click", () => {
        receiveAndBuildWhatsAppImage(commInput?.value.trim() || "", false).catch(() => {});
      });
    }
    if (commInput) {
      commInput.addEventListener("paste", (ev) => {
        const items = ev.clipboardData?.items || [];
        for (const it of items) {
          if (String(it.type || "").startsWith("image/")) {
            const file = it.getAsFile();
            if (file) attachDesignImageFileToUnifiedBar(file);
            break;
          }
        }
      });
    }
    if (commForm && commInput) {
      commForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const txt = commInput.value.trim();
        if (!txt && !pendingCommDesign) return;
        commInput.value = "";
        runUnifiedExecutiveCommand(txt);
      });
    }
    if (addRuleForm && addRuleInput) {
      addRuleForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const r = addRuleInput.value.trim();
        if (!r) return;
        addRuleInput.value = "";
        addTrainingNote(r);
        speakSingleEgyptianVoice("حفظت قاعدة التطوير الجديدة في ذاكرتي يا هندسة وهلتزم بيها من دلوقتي.");
      });
    }
    const clearChatBtn = document.getElementById("jokerClearChatBtn");
    if (clearChatBtn) {
      clearChatBtn.addEventListener("click", () => {
        jokerHistory = [];
        try { localStorage.removeItem(CHAT_HISTORY_KEY); } catch (_) { }
        renderCommDrawer();
      });
    }
    document.querySelectorAll("[data-joker-chip]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const cmd = chip.getAttribute("data-joker-chip");
        if (cmd) handleBrainTurn(cmd);
      });
    });

    if (dlHtmlBtn) {
      dlHtmlBtn.addEventListener("click", () => {
        if (lastBlueprint?.html) downloadTextFile("landing-design.html", lastBlueprint.html, "text/html;charset=utf-8");
      });
    }
    if (dlSqlBtn) {
      dlSqlBtn.addEventListener("click", () => {
        if (lastBlueprint?.sql) downloadTextFile("supabase-schema.sql", lastBlueprint.sql, "text/sql;charset=utf-8");
      });
    }
    if (closeBpBtn) {
      closeBpBtn.addEventListener("click", () => {
        const toast = document.getElementById("jokerBlueprintToast");
        if (toast) toast.style.display = "none";
      });
    }
  }

  function startHumanAnimationLoop() {
    let lastRoamAt = Date.now();
    function tick() {
      const portal = document.getElementById("jokerAvatarPortal");
      const mouth = document.getElementById("jokerMouthGlow");
      if (portal && !isDraggingJoker) {
        const rect = portal.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const rx = Math.max(-10, Math.min(10, (cy - pointerPos.y) / 45));
        const ry = Math.max(-12, Math.min(12, (pointerPos.x - cx) / 45));
        portal.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
      }
      if (mouth && isJokerSpeaking) {
        let scaleY = 0.35 + Math.random() * 0.65;
        if (analyser && freqData) {
          try {
            analyser.getByteFrequencyData(freqData);
            let sum = 0;
            for (let i = 0; i < Math.min(12, freqData.length); i++) sum += freqData[i];
            const avg = sum / 12;
            scaleY = Math.max(0.2, Math.min(1.45, avg / 90));
          } catch (_) { }
        }
        mouth.style.transform = `translate(-50%,-50%) scaleY(${scaleY.toFixed(2)})`;
      }
      if (isAutoRoaming && !isDraggingJoker && !isJokerSpeaking && Date.now() - lastRoamAt > 16000) {
        lastRoamAt = Date.now();
        const rx = 20 + Math.floor(Math.random() * Math.max(100, window.innerWidth - 260));
        const by = 20 + Math.floor(Math.random() * Math.max(100, window.innerHeight - 280));
        moveJokerToPosition(rx, by);
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function startAutonomousScreenObserver() {
    if (!isCrmPage) return;
    const origSwitchTab = window.switchTab;
    if (typeof origSwitchTab === "function" && !origSwitchTab.__jokerWrapped) {
      window.switchTab = function (tab) {
        origSwitchTab.apply(this, arguments);
        setBubbleText(`مستر جوكر متابع: ${tab}`);
      };
      window.switchTab.__jokerWrapped = true;
    }
  }

  function buildLivingHumanDOM(forceMount = false) {
    if (!isAllowedOnCurrentPage(forceMount)) return;
    if (document.getElementById("mrJokerHumanStage")) return;
    injectHumanStageStyles();

    const stage = document.createElement("div");
    stage.id = "mrJokerHumanStage";
    stage.className = "joker-human-stage";

    stage.innerHTML = `
      <div class="joker-live-pill" id="jokerLivePill" style="margin-top:0;margin-bottom:8px;"></div>

      <div class="joker-character-wrap" id="jokerCharacterWrap" title="اضغط للتحدث أو اسحب للتحريك">
        <div class="joker-spin-ring"></div>
        <div class="joker-status-badge" id="jokerStatusBadge"></div>
        <div class="joker-avatar-portal" id="jokerAvatarPortal">
          <div class="joker-avatar-inner">
            <img class="joker-avatar-img" id="jokerAvatarImg" src="assets/mr_joker_avatar.jpg?v=20261203" onerror="this.onerror=null;this.src='https://mahmoud-qutb-systems.vercel.app/assets/mr_joker_avatar.jpg'" alt="Mr. Joker" />
            <div class="joker-eye-blink"></div>
            <div class="joker-mouth-glow" id="jokerMouthGlow"></div>
          </div>
        </div>
      </div>

      <div class="joker-wave-bars" id="jokerWaveBars">
        <div class="joker-wave-bar"></div>
        <div class="joker-wave-bar"></div>
        <div class="joker-wave-bar"></div>
        <div class="joker-wave-bar"></div>
        <div class="joker-wave-bar"></div>
        <div class="joker-wave-bar"></div>
        <div class="joker-wave-bar"></div>
      </div>

      <div class="joker-orb-dock">
        <button type="button" class="joker-icon-btn" id="jokerMicBtn" title="تحدث مع مستر جوكر (الاستماع المباشر نشط)">🎙️</button>
        <button type="button" class="joker-icon-btn" id="jokerCommBtn" title="صندوق المحادثة والتطوير الذاتي">💬</button>
        <button type="button" class="joker-icon-btn" id="jokerLinkBtn" title="اجتماع مباشر مع مستر جوكر">🔗</button>
        <button type="button" class="joker-icon-btn" id="jokerWalkBtn" title="تحرك على الشاشة">🚶</button>
        <button type="button" class="joker-icon-btn" id="jokerMuteBtn" title="تشغيل / كتم الصوت">🔊</button>
      </div>

      <div class="joker-blueprint-toast" id="jokerBlueprintToast" style="display:none;">
        <button type="button" class="joker-bp-btn" id="jokerDlHtmlBtn" title="تحميل التصميم">⬇️ HTML</button>
        <button type="button" class="joker-bp-btn" id="jokerDlSqlBtn" title="تحميل قاعدة البيانات">🗄️ SQL</button>
        <button type="button" class="joker-bp-btn" id="jokerCloseBpBtn" title="إخفاء">✕</button>
      </div>
    `;

    const drawer = document.createElement("div");
    drawer.id = "jokerCommDrawer";
    drawer.className = "joker-comm-drawer";
    drawer.innerHTML = `
      <div class="joker-comm-head">
        <div>
          <strong style="font-size:0.9rem;color:#22d3ee;">🃏 مساعدك البشري — Mr. Joker</strong>
          <div style="font-size:0.68rem;color:#4ade80;font-weight:700;">✅ مجاني 100% (Free Tier) • صوت مصري طبيعي</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" id="jokerClearChatBtn" title="مسح المحادثة" style="background:none;border:none;color:#94a3b8;font-size:0.86rem;cursor:pointer;">🗑️</button>
          <button type="button" id="jokerCommCloseBtn" style="background:none;border:none;color:#94a3b8;font-size:1.1rem;cursor:pointer;">✕</button>
        </div>
      </div>
      <div class="joker-quick-chips">
        <button type="button" class="joker-quick-chip" data-joker-chip="اديني ملخص الشغل والداشبورد دلوقتي">📊 ملخص اليوم</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="افحص النظام والسيرفرات الآن">🛡️ فحص النظام</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="اعمل ميتينج واعرض التقرير">🎥 اجتماع لايف</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="وريني المعادلات والحاسبة">📐 حاسبة ROI</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="نزّل التقرير PDF">📄 تقرير PDF</button>
        <button type="button" class="joker-quick-chip" id="jokerOpenSelfPatchBtn" style="border-color:#22c55e;color:#86efac;background:rgba(34,197,94,0.16);font-weight:900;">🧬 إضافة معادلات / تعديل ذاتي</button>
      </div>
      <div class="joker-comm-messages" id="jokerCommMessages"></div>
      <div id="jokerPendingDesignBar" style="display:none;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.35);"></div>
      <form class="joker-comm-row" id="jokerCommForm">
        <input type="file" id="jokerCommDesignInput" accept="image/*" style="display:none;" />
        <label for="jokerCommDesignInput" title="ارفع صورة تصميم في الهيستوري وبنائه" style="padding:7px 9px;border-radius:9px;border:1px solid rgba(34,211,238,0.38);background:rgba(34,211,238,0.12);color:#67e8f9;font-size:0.78rem;cursor:pointer;font-weight:800;">🖼️</label>
        <button type="button" id="jokerCommWaBtn" title="استلام آخر صورة من واتساب وبناؤها في الهيستوري" style="padding:7px 9px;border-radius:9px;border:1px solid rgba(16,185,129,0.4);background:rgba(16,185,129,0.14);color:#6ee7b7;font-size:0.78rem;cursor:pointer;font-weight:800;">📥</button>
        <input type="text" class="joker-comm-input" id="jokerCommInput" placeholder="أمر تنفيذي موحّد (كود / APK / تصميم)..." />
        <button type="submit" class="joker-comm-send">نفّذ</button>
      </form>
      <div class="joker-comm-section">
        <strong style="font-size:0.78rem;color:#c084fc;">🧠 قواعد التطوير الذاتي (تُحفظ للأبد)</strong>
        <div id="jokerRulesList" style="display:grid;gap:4px;max-height:84px;overflow-y:auto;"></div>
        <form class="joker-comm-row" id="jokerAddRuleForm">
          <input type="text" class="joker-comm-input" id="jokerAddRuleInput" placeholder="مثال: خليك مختصر وابدأ بالتنفيذ فوراً..." />
          <button type="submit" class="joker-comm-send" style="background:linear-gradient(135deg,#a855f7,#3b82f6);color:#fff;">+ حفظ</button>
        </form>
      </div>
    `;

    document.body.appendChild(stage);
    document.body.appendChild(drawer);
    const openSpBtn = document.getElementById("jokerOpenSelfPatchBtn");
    if (openSpBtn) openSpBtn.addEventListener("click", () => openSelfPatchModal());
    bindHumanCharacterEvents();
    renderCommDrawer();
    startHumanAnimationLoop();
    startAutonomousScreenObserver();

    // الحفاظ على سجل الهيستوري الفعلي دائماً بدون مسحه عند إعادة التحميل
    try {
      if (!localStorage.getItem("mq_joker_v17_live_reset")) {
        localStorage.setItem("mq_joker_v17_live_reset", "1");
      }
      syncPersistedExecutionHistory();
    } catch (_) { }

    // بدء محادثة Gemini 3.8 Live الصوتية البشرية المباشرة تلقائياً فور فتح الـ CRM (بدون تسجيل كلام وبدون شات معرقل للشاشة)
    if (handsFreeMode && isCrmPage) {
      isLiveConversation = true;
      isVoiceMuted = false;
      drawer.classList.remove("open");
      updateCharacterVisualState();
      setStatusPill("⚡ جاري الاتصال المباشر...", "thinking");
      setTimeout(() => {
        if (!isVoiceMuted) startVoiceListening(true);
      }, 300);
    } else {
      setStatusPill("🎙️ اسأل مستر جوكر عن مشروعك", "idle");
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

  window.stopAllJokerAudio = stopAllJokerAudio;
  window.MrJokerLiveEngine = {
    openStudio: (mode, tab) => {
      buildLivingHumanDOM(true);
      if (tab === "intelligence" && typeof window.switchTab === "function") {
        window.switchTab("intelligence");
        renderMarketIntelligenceInCrm();
      } else if (tab === "engineer" && typeof window.switchTab === "function" && document.getElementById("tab-engineer")) {
        window.switchTab("engineer");
        document.getElementById("jokerEngPromptInput")?.focus();
      } else {
        handleBrainTurn("شايف إيه على الشاشة؟");
      }
    },
    openChat: () => {
      buildLivingHumanDOM(true);
      const d = document.getElementById("jokerCommDrawer");
      if (d) {
        d.classList.add("open");
        syncPersistedExecutionHistory();
        renderCommDrawer();
        document.getElementById("jokerCommInput")?.focus();
      }
    },
    startListening: () => {
      buildLivingHumanDOM(true);
      isVoiceMuted = false;
      startVoiceListening(true);
    },
    enableLiveMode: () => {
      buildLivingHumanDOM(true);
      isVoiceMuted = false;
      isLiveConversation = true;
      updateCharacterVisualState();
    },
    speak: speakSingleEgyptianVoice,
    readScreen: readLiveScreenSnapshot,
    inspectUrl: inspectExternalLandingPage,
    designSpecialty: (spec) => {
      const bp = buildLandingOrSystemDesign(spec, "landing_and_crm");
      speakSingleEgyptianVoice(`صممت لك حالاً لاندينج بيج ونظام سي آر إم لتخصص (${spec})، تقدر تحمل الملفات من البطاقة اللي قدامك!`);
      return bp;
    },
    renderMarketIntelligence: renderMarketIntelligenceInCrm,
    setPublicClientAccess,
    buildProject: runLiveEngineerBuild,
    runMonitor: runLiveSystemMonitor,
    runSelfEvolution,
    openSelfPatch: openSelfPatchModal,
    runBrainSelfPatch,
    openMeetingBoard: startInteractiveMeetingSession,
    openVoiceprintPanel: (autoEnroll = false) => executeLiveToolCall({ name: "manage_voiceprint", args: { action: autoEnroll ? "enroll_now" : "open_panel" } }),
    openWhatsAppInboxModal: (autoPickFile = false) => {
      openWhatsAppImageIntakeModal();
      if (autoPickFile) setTimeout(() => document.getElementById("jwaFileInput")?.click(), 120);
    },
    receiveWhatsAppImage: (instruction = "", previewOnly = false) => receiveAndBuildWhatsAppImage(instruction, previewOnly),
    runAntigravityStream: (promptText, explicitType) => runAntigravityStreamDrawer(promptText, explicitType),
    runUnifiedExecutiveTask: (taskText, opts) => runUnifiedExecutiveCommand(taskText, opts),
    getUnifiedHistory: () => jokerHistory.slice(),
    executeFullEngineeringTask: (task, workspace, rebuildApk = false) => executeLiveToolCall({ name: "execute_full_engineering_task", args: { task, workspace, rebuildApk } }),
    generatePdfReport,
    explainMyDashboard,
    moveTo: moveJokerToPosition,
    handleCommand: handleBrainTurn,
    getCompetitorsDB: () => MARKET_COMPETITORS_DB,
  };

  function autoLaunchSharedMeetingIfRequested() {
    try {
      const p = new URLSearchParams(location.search || "");
      if (p.get("meeting") === "1") {
        setTimeout(() => { startInteractiveMeetingSession().catch(() => {}); }, 900);
      }
    } catch (_) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      buildLivingHumanDOM();
      renderMarketIntelligenceInCrm();
      autoLaunchSharedMeetingIfRequested();
    });
  } else {
    buildLivingHumanDOM();
    renderMarketIntelligenceInCrm();
    autoLaunchSharedMeetingIfRequested();
  }
})();
