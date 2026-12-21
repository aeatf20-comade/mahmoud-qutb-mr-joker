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
  const isPublicCustomerSite = !isCrmPage;
  const isLandingPage = /landing\.html|\/landing/i.test(location.pathname);
  const CLOUD_ORIGIN = "https://mahmoud-qutb-systems.vercel.app";
  const SAVED_HF_BACKEND = (function () {
    try { return (localStorage.getItem("mq_joker_backend_url") || CFG.HF_BACKEND_URL || "").trim().replace(/\/$/, ""); } catch (_) { return (CFG.HF_BACKEND_URL || "").trim().replace(/\/$/, ""); }
  })();
  const IS_VERCEL_FRONT = /\.vercel\.app$/i.test(location.hostname || "");
  const API_BASE = location.protocol === "file:" ? (SAVED_HF_BACKEND || CLOUD_ORIGIN) : (IS_VERCEL_FRONT && SAVED_HF_BACKEND ? SAVED_HF_BACKEND : "");
  const SITE_ORIGIN = location.protocol === "file:" ? CLOUD_ORIGIN : location.origin;
  const CLIENT_ENABLED_KEY = "mq_joker_enabled_for_public_clients";
  const TRAINING_NOTES_KEY = "mq_joker_training_notes";
  const CHAT_HISTORY_KEY = isCrmPage ? "mq_joker_chat_history" : "mq_customer_sales_chat_v2";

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
      // Phase 0A: Never auto-approve destructive confirmations in Electron (fail-closed)
      return false;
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


  // Shared state for chat history & pending design image
  let pendingCommDesign = null;
  let jokerHistory = [];
  try {
    const savedHist = JSON.parse(localStorage.getItem(CHAT_HISTORY_KEY) || "[]");
    if (Array.isArray(savedHist)) jokerHistory = savedHist.slice(-36);
  } catch (_) {}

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

  // ==========================================================================
  // Modular Stage Styles + Lazy/Parallel Submodule Loader (js/joker-panels.js & js/joker-actions.js)
  // ==========================================================================
  function injectHumanStageStyles() {
    if (document.getElementById("mrJokerHumanStageStyles")) return;
    const link = document.createElement("link");
    link.id = "mrJokerHumanStageStyles";
    link.rel = "stylesheet";
    link.href = "assets/joker-stage.css?v=20261213_mod";
    document.head.appendChild(link);
  }

  const __J = (window.__JokerLiveScope = window.__JokerLiveScope || {});
  let _submodulesPromise = null;
  function ensureJokerSubmodules() {
    if (__J.__panelsLoaded && __J.__actionsLoaded) return Promise.resolve(__J);
    if (_submodulesPromise) return _submodulesPromise;
    if (typeof document === "undefined") return Promise.resolve(__J);
    const loadOne = (src) =>
      new Promise((resolve) => {
        const s = document.createElement("script");
        s.src = src;
        s.async = false;
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
      });
    _submodulesPromise = Promise.all([
      loadOne("js/joker-panels.js?v=20261221_clean3"),
      loadOne("js/joker-actions.js?v=20261221_clean3"),
    ]).then(() => __J);
    return _submodulesPromise;
  }

  // Transparent forwarding wrappers to modularized Panels & Actions
  const readLiveScreenSnapshot = (...a) => (__J.readLiveScreenSnapshot ? __J.readLiveScreenSnapshot(...a) : {});
  const inspectExternalLandingPage = async (...a) => { await ensureJokerSubmodules(); return __J.inspectExternalLandingPage?.(...a); };
  const buildLandingOrSystemDesign = (...a) => (__J.buildLandingOrSystemDesign ? __J.buildLandingOrSystemDesign(...a) : null);
  const moveJokerToPosition = (...a) => __J.moveJokerToPosition?.(...a);
  const runAntigravityStreamDrawer = async (...a) => { await ensureJokerSubmodules(); return __J.runAntigravityStreamDrawer?.(...a); };
  const runLiveEngineerBuild = async (...a) => { await ensureJokerSubmodules(); return __J.runLiveEngineerBuild?.(...a); };
  const runLiveSystemMonitor = async (...a) => { await ensureJokerSubmodules(); return __J.runLiveSystemMonitor?.(...a); };
  const pushJokerChat = (...a) => __J.pushJokerChat?.(...a);
  const syncPersistedExecutionHistory = async (...a) => { await ensureJokerSubmodules(); return __J.syncPersistedExecutionHistory?.(...a); };
  const attachDesignImageFileToUnifiedBar = (...a) => __J.attachDesignImageFileToUnifiedBar?.(...a);
  const runUnifiedExecutiveCommand = async (...a) => { await ensureJokerSubmodules(); return __J.runUnifiedExecutiveCommand?.(...a); };
  const renderCommDrawer = (...a) => __J.renderCommDrawer?.(...a);
  const executeBrainAction = async (...a) => { await ensureJokerSubmodules(); return __J.executeBrainAction?.(...a); };
  const handleBrainTurn = async (...a) => { await ensureJokerSubmodules(); return __J.handleBrainTurn?.(...a); };
  const getLiveToolDeclarations = () => (__J.getLiveToolDeclarations ? __J.getLiveToolDeclarations() : []);
  const executeLiveToolCall = async (...a) => { await ensureJokerSubmodules(); return __J.executeLiveToolCall?.(...a); };
  const downloadTextFile = (...a) => __J.downloadTextFile?.(...a);
  const generatePdfReport = async (...a) => { await ensureJokerSubmodules(); return __J.generatePdfReport?.(...a); };
  const explainMyDashboard = async (...a) => { await ensureJokerSubmodules(); return __J.explainMyDashboard?.(...a); };
  const startInteractiveMeetingSession = async (...a) => { await ensureJokerSubmodules(); return __J.startInteractiveMeetingSession?.(...a); };
  const renderMarketIntelligenceInCrm = (...a) => __J.renderMarketIntelligenceInCrm?.(...a);
  const setPublicClientAccess = (...a) => __J.setPublicClientAccess?.(...a);
  const runSelfEvolution = async (...a) => { await ensureJokerSubmodules(); return __J.runSelfEvolution?.(...a); };
  const openSelfPatchModal = async (...a) => { await ensureJokerSubmodules(); return __J.openSelfPatchModal?.(...a); };
  const runBrainSelfPatch = async (...a) => { await ensureJokerSubmodules(); return __J.runBrainSelfPatch?.(...a); };
  const openWhatsAppImageIntakeModal = async (...a) => { await ensureJokerSubmodules(); return __J.openWhatsAppImageIntakeModal?.(...a); };
  const receiveAndBuildWhatsAppImage = async (...a) => { await ensureJokerSubmodules(); return __J.receiveAndBuildWhatsAppImage?.(...a); };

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
    try { await ensureJokerSubmodules(); } catch (_) {}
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
      const POS_KEY = "mq_joker_widget_pos";
      const clampWidgetPos = (left, bottom) => {
        const stageW = stage.offsetWidth || 244;
        const stageH = stage.offsetHeight || 220;
        return {
          left: Math.max(8, Math.min(Math.max(8, window.innerWidth - stageW - 8), Number(left) || 16)),
          bottom: Math.max(8, Math.min(Math.max(8, window.innerHeight - stageH - 8), Number(bottom) || 16)),
        };
      };
      const applyWidgetPos = (left, bottom) => {
        const p = clampWidgetPos(left, bottom);
        stage.style.left = `${Math.round(p.left)}px`;
        stage.style.bottom = `${Math.round(p.bottom)}px`;
        stage.style.right = "auto";
        stage.style.top = "auto";
        stage.style.transform = "none";
        return p;
      };
      // Restore saved drag position (or default bottom-left 16px, 16px)
      try {
        const rawPos = localStorage.getItem(POS_KEY);
        if (rawPos) {
          const saved = JSON.parse(rawPos);
          if (!Number.isFinite(Number(saved?.left)) || !Number.isFinite(Number(saved?.bottom))) {
            localStorage.removeItem(POS_KEY);
            applyWidgetPos(16, 16);
          } else {
            applyWidgetPos(Number(saved.left), Number(saved.bottom));
          }
        } else {
          applyWidgetPos(16, 16);
        }
      } catch (_) {
        try { localStorage.removeItem(POS_KEY); } catch (_2) {}
        applyWidgetPos(16, 16);
      }

      let startX = 0, startY = 0, origLeft = 16, origBottom = 16, moved = false, lastPos = { left: 16, bottom: 16 };
      wrap.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        if (e.target && e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
        isDraggingJoker = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        const rect = stage.getBoundingClientRect();
        origLeft = Math.max(8, rect.left);
        origBottom = Math.max(8, window.innerHeight - rect.bottom);
        stage.classList.add("is-dragging");
        stage.style.transition = "none";
        try { wrap.setPointerCapture(e.pointerId); } catch (_) { }
      });

      wrap.addEventListener("pointermove", (e) => {
        if (!isDraggingJoker) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        if (!moved) return;
        lastPos = applyWidgetPos(origLeft + dx, origBottom - dy);
      });

      const endDrag = (e) => {
        if (!isDraggingJoker) return;
        isDraggingJoker = false;
        stage.classList.remove("is-dragging");
        stage.style.transition = "left 0.35s cubic-bezier(0.22,1,0.36,1), bottom 0.35s cubic-bezier(0.22,1,0.36,1)";
        try { wrap.releasePointerCapture(e.pointerId); } catch (_) { }
        if (moved) {
          try { localStorage.setItem(POS_KEY, JSON.stringify({ left: Math.round(lastPos.left), bottom: Math.round(lastPos.bottom) })); } catch (_) {}
        } else {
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
      window.addEventListener("resize", () => {
        const rect = stage.getBoundingClientRect();
        applyWidgetPos(rect.left, window.innerHeight - rect.bottom);
      }, { passive: true });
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
        <button type="button" class="joker-icon-btn" id="jokerCommBtn" title="${isPublicCustomerSite ? "استشارة ومبيعات" : "صندوق المحادثة والتطوير الذاتي"}">💬</button>
        ${isPublicCustomerSite ? "" : '<button type="button" class="joker-icon-btn" id="jokerLinkBtn" title="اجتماع مباشر مع مستر جوكر">🔗</button>'}
        ${isPublicCustomerSite ? "" : '<button type="button" class="joker-icon-btn" id="jokerWalkBtn" title="تحرك على الشاشة">🚶</button>'}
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
    drawer.innerHTML = isPublicCustomerSite ? `
      <div class="joker-comm-head">
        <div>
          <strong style="font-size:0.9rem;color:#22d3ee;">🤖 مستشار الحلول البرمجية — م. محمود قطب</strong>
          <div style="font-size:0.68rem;color:#94a3b8;font-weight:700;">استشارات المشاريع والباقات • رد فوري 24/7</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" id="jokerClearChatBtn" title="مسح المحادثة" style="background:none;border:none;color:#94a3b8;font-size:0.86rem;cursor:pointer;">🗑️</button>
          <button type="button" id="jokerCommCloseBtn" style="background:none;border:none;color:#94a3b8;font-size:1.1rem;cursor:pointer;">✕</button>
        </div>
      </div>
      <div class="joker-quick-chips">
        <button type="button" class="joker-quick-chip" data-joker-chip="إيه الباقات والأسعار المتاحة لتصميم موقع أو تطبيق؟">💼 الباقات والأسعار</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="عايز أعمل موقع أو تطبيق موبايل لشركتي">📱 موقع أو تطبيق موبايل</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="عايز نظام CRM لإدارة المبيعات والعملاء في شركتي">🏢 نظام CRM للشركات</button>
        <button type="button" class="joker-quick-chip" data-joker-chip="إزاي أتواصل مع المهندس محمود قطب لبدء مشروعي؟">💬 حجز استشارة مباشرة</button>
      </div>
      <div class="joker-comm-messages" id="jokerCommMessages"></div>
      <form class="joker-comm-row" id="jokerCommForm">
        <input type="text" class="joker-comm-input" id="jokerCommInput" placeholder="اكتب فكرة مشروعك أو استفسارك عن الباقات..." />
        <button type="submit" class="joker-comm-send">إرسال</button>
      </form>
    ` : `
      <div class="joker-comm-head">
        <div>
          <strong style="font-size:0.9rem;color:#22d3ee;">🃏 مساعدك البشري — Mr. Joker</strong>
          <div style="font-size:0.68rem;color:#4ade80;font-weight:700;">⚡ غرفة التحكم الهندسي • صوت مصري طبيعي</div>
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
    if (openSpBtn && !isPublicCustomerSite) openSpBtn.addEventListener("click", () => openSelfPatchModal());
    bindHumanCharacterEvents();
    renderCommDrawer();
    startHumanAnimationLoop();
    startAutonomousScreenObserver();

    // Never load internal build execution history into public customer website drawer!
    if (!isPublicCustomerSite) {
      try {
        if (!localStorage.getItem("mq_joker_v17_live_reset")) {
          localStorage.setItem("mq_joker_v17_live_reset", "1");
        }
        syncPersistedExecutionHistory();
      } catch (_) { }
    }

    // Never auto-record or display owner avatar on the unauthenticated /crm login screen!
    const isCrmAuthScreenVisible = () => {
      const authEl = document.getElementById("authScreen");
      return Boolean(authEl && !authEl.classList.contains("hidden") && authEl.offsetParent !== null);
    };
    if (isCrmPage) {
      const syncCrmAuthVisibility = () => {
        const locked = isCrmAuthScreenVisible();
        stage.style.display = locked ? "none" : "";
        if (locked) {
          drawer.classList.remove("open");
          try { stopVoiceListening(); } catch (_) {}
        }
      };
      syncCrmAuthVisibility();
      const obs = new MutationObserver(syncCrmAuthVisibility);
      const authEl = document.getElementById("authScreen");
      if (authEl) obs.observe(authEl, { attributes: true, attributeFilter: ["class", "style"] });
    }

    if (handsFreeMode && isCrmPage && !isCrmAuthScreenVisible()) {
      isLiveConversation = true;
      isVoiceMuted = false;
      drawer.classList.remove("open");
      updateCharacterVisualState();
      setStatusPill("⚡ جاري الاتصال المباشر...", "thinking");
      setTimeout(() => {
        if (!isVoiceMuted && !isCrmAuthScreenVisible()) startVoiceListening(true);
      }, 300);
    } else {
      setStatusPill("🎙️ اسأل مستر جوكر عن مشروعك", "idle");
    }
  }

  // ==========================================================================

  // Bind shared constants, live state properties, and core functions onto __J before loading submodules
  Object.assign(__J, {
    CFG, DEFAULT_SB_URL, DEFAULT_SB_KEY, isCrmPage, isLandingPage, CLOUD_ORIGIN,
    API_BASE, SITE_ORIGIN, CLIENT_ENABLED_KEY, TRAINING_NOTES_KEY, CHAT_HISTORY_KEY,
    VOICEPRINT_STORAGE_KEY, OWNER_SILENCE_HOLD_MS, JOKER_TAB_ID,
    escapeHtml, safeHttpUrl, fetchWithTimeout, isAllowedOnCurrentPage,
    jokerCustomPrompt, jokerCustomConfirm, getOwnerVoiceprint, saveOwnerVoiceprint,
    extractAcousticFeatures, scoreAcousticVoiceMatch, showSilentAcousticRejectBadge,
    verifyRecordedBlobMatchesOwner, getSessionAuthHeaders, isJunkTestRule,
    getTrainingNotes, addTrainingNote, removeTrainingNote, clearAllTrainingNotes,
    syncCloudRulesIntoLocal, showJokerSelfDiagnosticAlert, setStatusPill,
    setBubbleText, updateCharacterVisualState, showBlueprintCard,
    stopAllJokerAudio, scheduleMicRestart, speakSingleEgyptianVoice,
    injectHumanStageStyles, stopLiveAudioPlayback, playLivePcm24kChunk,
    buildLiveSystemInstruction, stopLiveMicStreaming, startLiveMicStreaming,
    closeGemini38LiveSession, startGemini38LiveSession, sendTextToLiveOrBrain,
    cancelActiveSegmentRecorder, cleanupMediaRecorderResources, blobToBase64,
    startSegmentCapture, startGeminiSttRecording, ensureSpeechRecognition,
    startVoiceListening, finishOrStopMicClick, stopVoiceListening,
    bindHumanCharacterEvents, startHumanAnimationLoop, startAutonomousScreenObserver,
    buildLivingHumanDOM, ensureJokerSubmodules,
  });
  Object.defineProperties(__J, {
    _cachedOwnerVoiceprint: { get: () => _cachedOwnerVoiceprint, set: (val) => { _cachedOwnerVoiceprint = val; }, configurable: true },
    _cloudRulesSyncedOnce: { get: () => _cloudRulesSyncedOnce, set: (val) => { _cloudRulesSyncedOnce = val; }, configurable: true },
    isJokerSpeaking: { get: () => isJokerSpeaking, set: (val) => { isJokerSpeaking = val; }, configurable: true },
    isVoiceMuted: { get: () => isVoiceMuted, set: (val) => { isVoiceMuted = val; }, configurable: true },
    isMicListening: { get: () => isMicListening, set: (val) => { isMicListening = val; }, configurable: true },
    isProcessingTurn: { get: () => isProcessingTurn, set: (val) => { isProcessingTurn = val; }, configurable: true },
    voiceState: { get: () => voiceState, set: (val) => { voiceState = val; }, configurable: true },
    micRestartTimer: { get: () => micRestartTimer, set: (val) => { micRestartTimer = val; }, configurable: true },
    speechRec: { get: () => speechRec, set: (val) => { speechRec = val; }, configurable: true },
    lastBlueprint: { get: () => lastBlueprint, set: (val) => { lastBlueprint = val; }, configurable: true },
    isLiveConversation: { get: () => isLiveConversation, set: (val) => { isLiveConversation = val; }, configurable: true },
    handsFreeMode: { get: () => handsFreeMode, set: (val) => { handsFreeMode = val; }, configurable: true },
    jokerSpokeAt: { get: () => jokerSpokeAt, set: (val) => { jokerSpokeAt = val; }, configurable: true },
    echoGuardUntil: { get: () => echoGuardUntil, set: (val) => { echoGuardUntil = val; }, configurable: true },
    isAutoRoaming: { get: () => isAutoRoaming, set: (val) => { isAutoRoaming = val; }, configurable: true },
    isDraggingJoker: { get: () => isDraggingJoker, set: (val) => { isDraggingJoker = val; }, configurable: true },
    pointerPos: { get: () => pointerPos, set: (val) => { pointerPos = val; }, configurable: true },
    activeMediaRecorder: { get: () => activeMediaRecorder, set: (val) => { activeMediaRecorder = val; }, configurable: true },
    useGeminiSttMic: { get: () => useGeminiSttMic, set: (val) => { useGeminiSttMic = val; }, configurable: true },
    pendingCommDesign: { get: () => pendingCommDesign, set: (val) => { pendingCommDesign = val; }, configurable: true },
    jokerHistory: { get: () => jokerHistory, set: (val) => { jokerHistory = val; }, configurable: true }
  });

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
    getCompetitorsDB: () => __J.MARKET_COMPETITORS_DB || [],
  };


  function autoLaunchSharedMeetingIfRequested() {
    try {
      const p = new URLSearchParams(location.search || "");
      if (p.get("meeting") === "1") {
        setTimeout(() => { startInteractiveMeetingSession().catch(() => {}); }, 900);
      }
    } catch (_) {}
  }

  function bootJokerEngine() {
    buildLivingHumanDOM();
    ensureJokerSubmodules().then(() => {
      renderMarketIntelligenceInCrm();
      autoLaunchSharedMeetingIfRequested();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootJokerEngine);
  } else {
    bootJokerEngine();
  }
})();
