/**
 * ============================================================================
 * 🃏 MR. JOKER — Brain Turn Handler, Live Tools, CRM REST & Execution Actions
 * Extracted from mr-joker-live.js to keep core Avatar & Voice engine < 120 KB
 * ============================================================================
 */
(function () {
  "use strict";
  const __J = window.__JokerLiveScope;
  if (!__J || __J.__actionsLoaded) return;
  __J.__actionsLoaded = true;

  const {
    CFG, DEFAULT_SB_URL, DEFAULT_SB_KEY, isCrmPage, isLandingPage, CLOUD_ORIGIN,
    API_BASE, SITE_ORIGIN, CLIENT_ENABLED_KEY, TRAINING_NOTES_KEY, CHAT_HISTORY_KEY,
    VOICEPRINT_STORAGE_KEY, escapeHtml, safeHttpUrl, fetchWithTimeout,
    jokerCustomPrompt, jokerCustomConfirm, getOwnerVoiceprint, saveOwnerVoiceprint,
    extractAcousticFeatures, scoreAcousticVoiceMatch, getSessionAuthHeaders,
    getTrainingNotes, addTrainingNote, removeTrainingNote, clearAllTrainingNotes,
    syncCloudRulesIntoLocal, showJokerSelfDiagnosticAlert, setStatusPill,
    setBubbleText, updateCharacterVisualState, showBlueprintCard,
    stopAllJokerAudio, scheduleMicRestart, speakSingleEgyptianVoice,
    sendTextToLiveOrBrain, startVoiceListening, stopVoiceListening
  } = __J;

  // Cross-module bridges into joker-panels.js
  const getCompetitorsDB = () => __J.MARKET_COMPETITORS_DB || [];
  const jokerShowSandboxDesigns = (...a) => __J.jokerShowSandboxDesigns(...a);
  const downloadTextFile = (...a) => __J.downloadTextFile(...a);
  const generatePdfReport = (...a) => __J.generatePdfReport(...a);
  const explainMyDashboard = (...a) => __J.explainMyDashboard(...a);
  const ensureMeetingOverlayDOM = (...a) => __J.ensureMeetingOverlayDOM(...a);
  const loadMeetingDashboardData = (...a) => __J.loadMeetingDashboardData(...a);
  const renderMeetingTab = (...a) => __J.renderMeetingTab(...a);
  const startInteractiveMeetingSession = (...a) => __J.startInteractiveMeetingSession(...a);
  const setPublicClientAccess = (...a) => __J.setPublicClientAccess(...a);
  const openSelfPatchModal = (...a) => __J.openSelfPatchModal(...a);
  const showVisionPreviewFromHtml = (...a) => __J.showVisionPreviewFromHtml(...a);
  const openWhatsAppImageIntakeModal = (...a) => __J.openWhatsAppImageIntakeModal(...a);
  const runVisionBuildOnImage = (...a) => __J.runVisionBuildOnImage(...a);
  const receiveAndBuildWhatsAppImage = (...a) => __J.receiveAndBuildWhatsAppImage(...a);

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
    for (const item of getCompetitorsDB()) {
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
    const matched = findCompetitorSpecialty(cleanInd) || getCompetitorsDB()[0];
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

    __J.lastBlueprint = { title, industry: cleanInd, sql, html };
    showBlueprintCard(__J.lastBlueprint);
    return __J.lastBlueprint;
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
          sync: true,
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
      __J.lastBlueprint = {
        title: data.title,
        industry: data.industry,
        sql: sqlFile ? sqlFile.content : "-- SQL Schema ready",
        html: htmlFile.content || data.previewHtml || "",
      };
      showBlueprintCard(__J.lastBlueprint);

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
    __J.jokerHistory.push(entry);
    if (__J.jokerHistory.length > 40) __J.jokerHistory = __J.jokerHistory.slice(-40);
    try { localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(__J.jokerHistory)); } catch (_) {}
    renderCommDrawer();
    try { window.dispatchEvent(new CustomEvent("joker:history-updated", { detail: { entry, history: __J.jokerHistory } })); } catch (_) {}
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
      const existingIds = new Set(__J.jokerHistory.map((m) => m.trace?.syncId || m.trace?.executedAt).filter(Boolean));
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
        __J.jokerHistory = [...additions, ...jokerHistory].slice(-40);
        try { localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(__J.jokerHistory)); } catch (_) {}
        renderCommDrawer();
      }
    } catch (_) {}
  }

  function renderPendingCommDesignPreview() {
    const bar = document.getElementById("jokerPendingDesignBar");
    if (!bar) return;
    if (!__J.pendingCommDesign?.dataUrl) {
      bar.style.display = "none";
      bar.innerHTML = "";
      return;
    }
    bar.style.display = "flex";
    bar.innerHTML = `
      <img src="${__J.pendingCommDesign.dataUrl}" alt="design" style="height:36px;width:36px;border-radius:7px;object-fit:cover;border:1px solid #22d3ee;" />
      <span style="flex:1;font-size:0.72rem;color:#a5f3fc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">🖼️ تصميم مرفق: ${escapeHtmlSafe(__J.pendingCommDesign.fileName || "صورة تصميم")}</span>
      <button type="button" id="jokerClearPendingDesignBtn" style="background:none;border:none;color:#fca5a5;cursor:pointer;font-weight:900;">✕</button>
    `;
    document.getElementById("jokerClearPendingDesignBtn")?.addEventListener("click", () => {
      __J.pendingCommDesign = null;
      renderPendingCommDesignPreview();
    });
  }

  function attachDesignImageFileToUnifiedBar(file) {
    if (!file || !String(file.type || "").startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      __J.pendingCommDesign = {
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
    const attached = opts.design || __J.pendingCommDesign || null;
    if (!clean && !attached) return null;

    __J.pendingCommDesign = null;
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
    const isPublicSite = !isCrmPage;
    if (msgBox) {
      if (!__J.jokerHistory.length) {
        msgBox.innerHTML = isPublicSite
          ? '<div style="font-size:0.82rem;color:#cbd5e1;text-align:center;padding:14px;line-height:1.6;">أهلاً بحضرتك يا فندم في منظومة المهندس محمود قطب! احكيلي فكرة مشروعك أو النظام اللي محتاجه شركتك وهساعدك تختار الباقة الأنسب فوراً.</div>'
          : '<div style="font-size:0.8rem;color:#94a3b8;text-align:center;padding:12px;">مسار موحّد: اكتب أي أمر أو ارفع صورة تصميم (أو اسحب من واتساب) وهيظهر هنا التنفيذ الفعلي + المعادلات + الملفات الحقيقية.</div>';
      } else {
        msgBox.innerHTML = __J.jokerHistory.slice(-24).map((m) => `
          <div style="display:flex;justify-content:${m.role === "user" ? "flex-start" : "flex-end"};margin-bottom:8px;">
            <div style="max-width:94%;padding:8px 11px;border-radius:12px;font-size:0.79rem;line-height:1.5;background:${m.role === "user" ? "rgba(34,211,238,0.14)" : "rgba(15,23,42,0.94)"};border:1px solid ${m.role === "user" ? "rgba(34,211,238,0.42)" : "rgba(168,85,247,0.38)"};color:#f1f5f9;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px;">
                <strong style="font-size:0.68rem;color:${m.role === "user" ? "#22d3ee" : "#c084fc"};">${m.role === "user" ? (isPublicSite ? "حضرتك" : "م. محمود") : (isPublicSite ? "مستشار الحلول البرمجية" : "مستر جوكر (تنفيذ فعلي)")}</strong>
                <span style="font-size:0.62rem;color:#64748b;">${m.at ? new Date(m.at).toLocaleTimeString("ar-EG") : ""}</span>
              </div>
              <div style="white-space:pre-wrap;word-break:break-word;">${escapeHtmlSafe(m.text || "")}</div>
              ${isPublicSite ? "" : buildAntigravityTraceHtml(m.trace)}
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
    clearTimeout(__J.micRestartTimer);
    if (__J.activeMediaRecorder && __J.activeMediaRecorder.state === "recording") {
      try {
        __J.activeMediaRecorder.__cancelSilent && __J.activeMediaRecorder.__cancelSilent();
        __J.activeMediaRecorder.stop();
      } catch (_) { }
    }
    if (__J.speechRec && __J.isMicListening) {
      __J.isMicListening = false;
      try { __J.speechRec.stop(); } catch (_) { }
    }

    // 1) مسار التنفيذ الفوري المحلي (<100ms) للأوامر الشائعة المباشرة بدون انتظار API
    const priorHistory = __J.jokerHistory.slice(-8);
    if (!skipUserPush) pushJokerChat("user", t);
    setStatusPill(`👂 سمعتك: ${t.slice(0, 46)}`, "idle");
    if (await tryFastLocalCommand(t, screen)) {
      return;
    }

    __J.isProcessingTurn = true;
    __J.voiceState = "THINKING";
    updateCharacterVisualState();

    // حارس مهلة صارمة 13 ثانية يضمن استحالة تعليق حالة "بيفكر وبجهز الرد..." أبداً
    const thinkingWatchdog = setTimeout(() => {
      if (__J.isProcessingTurn) {
        __J.isProcessingTurn = false;
        if (!__J.isJokerSpeaking) {
          __J.voiceState = "IDLE";
          updateCharacterVisualState();
          setStatusPill("🎙️ جاهز معاك — اتكلم تاني يا هندسة", "idle");
          scheduleMicRestart(450);
        }
      }
    }, 13000);

    const finishTurn = () => {
      clearTimeout(thinkingWatchdog);
      __J.isProcessingTurn = false;
      if (!__J.isJokerSpeaking) {
        __J.voiceState = "IDLE";
        updateCharacterVisualState();
        scheduleMicRestart(420);
      }
    };

    try {
      // لو المهندس محمود بعت لينك Zoom / Google Meet / Jitsi مباشر ندخل معاه فوراً
      const directMeetMatch = t.match(/https?:\/\/(?:[\w-]+\.)?(?:zoom\.us|meet\.google\.com|meet\.jit\.si|teams\.microsoft\.com)[^\s]*/i);
      if (directMeetMatch) {
        __J.isProcessingTurn = false;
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
            __J.isProcessingTurn = false;
            if (!__J.isJokerSpeaking) {
              __J.voiceState = "IDLE";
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
          __J._cachedOwnerVoiceprint = null;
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


  Object.assign(__J, {
    readLiveScreenSnapshot,
    crmRestCall,
    getActiveLaptopTunnelUrl,
    sendLaptopRemoteCommand,
    findCompetitorSpecialty,
    inspectExternalLandingPage,
    buildLandingOrSystemDesign,
    moveJokerToPosition,
    highlightAndFocusElement,
    explainTabInDetail,
    saveLastProjectContext,
    getLastProjectContext,
    getAdminAuthHeaders,
    runAntigravityStreamDrawer,
    runLiveEngineerBuild,
    runLiveSystemMonitor,
    escapeHtmlSafe,
    compactThumbForStorage,
    pushJokerChat,
    buildAntigravityTraceHtml,
    syncPersistedExecutionHistory,
    renderPendingCommDesignPreview,
    attachDesignImageFileToUnifiedBar,
    runUnifiedExecutiveCommand,
    renderCommDrawer,
    openLivePageInFrontOfEyes,
    executeBrainAction,
    tryFastLocalCommand,
    handleBrainTurn,
    getLiveToolDeclarations,
    executeLiveToolCall,
  });
})();
