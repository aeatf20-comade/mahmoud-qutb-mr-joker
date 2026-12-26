
    const FALLBACK_URL = "https://cdtmqkaxjoslteoodoou.supabase.co";
    const FALLBACK_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

    const CFG = window.SITE_CONFIG || {};
    const SUPABASE_URL = (CFG.SUPABASE_URL || FALLBACK_URL).replace(/\/$/, "");
    const SUPABASE_KEY = CFG.SUPABASE_ANON_KEY || FALLBACK_KEY;
    const SESSION_KEY = "mq_crm_session";

    const ROLE_MAP = {
      owner: { dbRole: "admin", label: "المالك (صلاحية كاملة)", badgeClass: "badge-owner" },
      sales_manager: { dbRole: "sales", label: "مدير السيلز", badgeClass: "badge-sales-mgr" },
      sales: { dbRole: "sales", label: "موظف سيلز", badgeClass: "badge-sales" },
      operations_manager: { dbRole: "operations", label: "مدير الأوبريشن", badgeClass: "badge-ops-mgr" },
      operations: { dbRole: "operations", label: "فريق الأوبريشن / مطور", badgeClass: "badge-ops" },
      support: { dbRole: "operations", label: "خدمة العملاء", badgeClass: "badge-support" },
    };

    const LEAD_STATUSES = [
      { value: "new", label: "جديد (New)" },
      { value: "contacted", label: "تم التواصل" },
      { value: "proposal", label: "عرض سعر" },
      { value: "won", label: "تم التعاقد ✓" },
      { value: "lost", label: "ملغي / مرفوض" },
    ];

    const PROJECT_STAGES = [
      { value: "planning", label: "تخطيط وتحليل" },
      { value: "in_progress", label: "جاري التطوير" },
      { value: "review", label: "مراجعة العميل" },
      { value: "delivered", label: "تم التسليم ✓" },
      { value: "on_hold", label: "متوقف مؤقتاً" },
    ];

    const TICKET_STATUSES = [
      { value: "open", label: "مفتوحة" },
      { value: "in_progress", label: "جاري الحل" },
      { value: "resolved", label: "تم الحل ✓" },
    ];

    const TAB_TITLES = {
      overview: "📊 لوحة القيادة العامة",
      sales: "💼 قسم المبيعات (السيلز)",
      operations: "⚙️ قسم الأوبريشن والمشاريع (Mr. Joker والفريق)",
      support: "🎧 قسم خدمة العملاء والتواصل",
      team: "👥 إدارة الفريق والصلاحيات",
      intelligence: "🃏 Mr. Joker — تحليل أسعار المنافسين، فحص اللاندينج بيج، والتصميم",
      engineer: "⚙️ مهندس البرمجيات والمراقبة — Mr. Joker AI",
      evolve: "🧬 تطوير مستر جوكر الذاتي — Self-Evolution Engine",
    };

    let session = null;
    let currentTab = "overview";
    let allLeads = [];
    let allProjects = [];
    let allTickets = [];
    let teamUsers = [];

    function escapeHtml(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function roleMeta(deptRole, fallbackRole) {
      if (deptRole && ROLE_MAP[deptRole]) return ROLE_MAP[deptRole];
      if (fallbackRole === "admin") return ROLE_MAP.owner;
      if (fallbackRole === "operations") return ROLE_MAP.operations;
      return ROLE_MAP.sales;
    }

    function showToast(text) {
      const el = document.getElementById("toast");
      el.textContent = text;
      el.classList.remove("hidden");
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => el.classList.add("hidden"), 3400);
    }

    function showAlert(id, text, type) {
      const el = document.getElementById(id);
      el.textContent = text;
      el.className = "alert " + (type === "err" ? "alert-err" : type === "ok" ? "alert-ok" : "alert-info");
      el.classList.remove("hidden");
    }

    function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
    function closeModal(id) { document.getElementById(id).classList.add("hidden"); }
    function toggleSidebar() { document.getElementById("sidebar").classList.toggle("open"); }

    function switchTab(tab) {
      currentTab = tab;
      document.querySelectorAll(".nav-item").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-tab") === tab);
      });
      ["overview", "sales", "operations", "support", "team", "intelligence", "engineer", "evolve"].forEach((t) => {
        const el = document.getElementById(`tab-${t}`);
        if (el) el.classList.toggle("hidden", t !== tab);
      });
      if (tab === "intelligence" && window.MrJokerLiveEngine) {
        window.MrJokerLiveEngine.renderMarketIntelligence();
      }
      document.getElementById("pageTitle").textContent = TAB_TITLES[tab] || "";
      document.getElementById("sidebar").classList.remove("open");
    }

    function switchAuthTab(tab) {
      document.getElementById("authMessage").classList.add("hidden");
      const isLogin = tab === "login";
      document.getElementById("tabLogin").classList.toggle("active", isLogin);
      document.getElementById("tabSignup").classList.toggle("active", !isLogin);
      document.getElementById("loginForm").classList.toggle("hidden", !isLogin);
      document.getElementById("signupForm").classList.toggle("hidden", isLogin);
    }

    function saveSession(s) {
      session = s;
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    }
    function clearSession() {
      session = null;
      localStorage.removeItem(SESSION_KEY);
    }

    let _crmSbJokerToken = "";
    async function ensureCrmJokerToken() {
      if (_crmSbJokerToken) return _crmSbJokerToken;
      try {
        const saved = localStorage.getItem("mq_joker_admin_token") || "";
        if (saved) { _crmSbJokerToken = saved; return _crmSbJokerToken; }
      } catch (_) {}
      try {
        const r = await fetch("/api/joker-local-session");
        const d = await r.json();
        if (d?.ok && d.token) _crmSbJokerToken = d.token;
      } catch (_) {}
      return _crmSbJokerToken;
    }

    async function sbFetch(path, options = {}, useUserToken = true) {
      const jt = await ensureCrmJokerToken();
      const headers = {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        ...(jt ? { "x-joker-token": jt, "x-joker-secret": jt } : {}),
        ...(options.headers || {}),
      };
      if (useUserToken && session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      } else if (!headers.Authorization) {
        headers.Authorization = `Bearer ${SUPABASE_KEY}`;
      }
      const res = await fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
      if (res.status === 401 && useUserToken && session?.refresh_token) {
        const ok = await refreshSession();
        if (ok) {
          headers.Authorization = `Bearer ${session.access_token}`;
          return fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
        }
      }
      return res;
    }

    let refreshInFlight = null;
    async function refreshSession() {
      if (!session?.refresh_token) return false;
      if (refreshInFlight) return refreshInFlight;
      refreshInFlight = (async () => {
        try {
          const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
            body: JSON.stringify({ refresh_token: session.refresh_token }),
          });
          if (!res.ok) return false;
          const data = await res.json();
          if (data?.access_token) {
            saveSession({
              access_token: data.access_token,
              refresh_token: data.refresh_token || session.refresh_token,
              user: data.user || session.user,
            });
            return true;
          }
        } catch (_) {}
        return false;
      })().finally(() => {
        refreshInFlight = null;
      });
      return refreshInFlight;
    }

    async function ensureCrmUserRow(user, overrideName, overrideDeptRole) {
      if (!user?.id || !session?.access_token) return;
      const deptRole = overrideDeptRole || user.user_metadata?.department_role || (user.email === "aeatf20@gmail.com" ? "owner" : "sales");
      const meta = roleMeta(deptRole, user.user_metadata?.role);
      const full_name = overrideName || user.user_metadata?.full_name || user.email;
      try {
        await sbFetch("/rest/v1/crm_users", {
          method: "POST",
          headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({
            id: user.id,
            email: user.email,
            full_name,
            role: meta.dbRole,
            department_role: deptRole in ROLE_MAP ? deptRole : "sales",
          }),
        });
      } catch (_) {}
    }

    async function handleLogin(e) {
      e.preventDefault();
      const btn = document.getElementById("loginBtn");
      const email = document.getElementById("loginEmail").value.trim();
      const password = document.getElementById("loginPassword").value;
      btn.disabled = true;
      showAlert("authMessage", "جاري تسجيل الدخول...", "info");
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token) {
          showAlert("authMessage", data.error_description || data.msg || data.message || "بيانات الدخول غير صحيحة أو الحساب غير مؤكد.", "err");
          return;
        }
        saveSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
        await ensureCrmUserRow(data.user);
        enterWorkspace();
      } catch (err) {
        showAlert("authMessage", "تعذر الاتصال بـ Supabase: " + (err?.message || ""), "err");
      } finally {
        btn.disabled = false;
      }
    }

    async function handleForgotPassword() {
      const email = document.getElementById("loginEmail").value.trim();
      if (!email) {
        showAlert("authMessage", "اكتب بريدك الإلكتروني أولاً في الخانة فوق، وبعدها اضغط «نسيت كلمة المرور؟».", "info");
        return;
      }
      const redirectTarget = location.protocol.startsWith("http")
        ? `${location.origin}/crm`
        : "https://mahmoud-qutb-systems.vercel.app/crm";
      showAlert("authMessage", "جاري إرسال رابط إعادة التعيين...", "info");
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTarget)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
          body: JSON.stringify({ email, redirect_to: redirectTarget }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showAlert("authMessage", err.msg || err.message || "تعذر إرسال رابط التعيين حالياً.", "err");
          return;
        }
        showAlert("authMessage", `تم إرسال رابط إعادة تعيين كلمة المرور إلى ${email}. افتح إيميلك واضغط الرابط ليفتح لك إدخال كلمة المرور الجديدة مباشرة.`, "ok");
      } catch (_) {
        showAlert("authMessage", "تعذر الاتصال بالخادم.", "err");
      }
    }

    async function handleSignup(e) {
      e.preventDefault();
      const btn = document.getElementById("signupBtn");
      const full_name = document.getElementById("signupName").value.trim();
      const email = document.getElementById("signupEmail").value.trim();
      const password = document.getElementById("signupPassword").value;
      const deptRole = document.getElementById("signupRole").value;
      const meta = roleMeta(deptRole);
      btn.disabled = true;
      showAlert("authMessage", "جاري إنشاء الحساب...", "info");
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
          body: JSON.stringify({
            email,
            password,
            data: { full_name, role: meta.dbRole, department_role: deptRole },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showAlert("authMessage", data.msg || data.message || data.error_description || "تعذر إنشاء الحساب.", "err");
          return;
        }
        const token = data.access_token || data.session?.access_token;
        const user = data.user || (data.id ? data : null);
        if (token && user) {
          saveSession({ access_token: token, refresh_token: data.refresh_token || data.session?.refresh_token, user });
          await ensureCrmUserRow(user, full_name, deptRole);
          enterWorkspace();
        } else {
          showAlert("authMessage", "تم إنشاء الحساب! افتح إيميلك لتأكيده ثم سجّل الدخول.", "ok");
          switchAuthTab("login");
          document.getElementById("authMessage").classList.remove("hidden");
          document.getElementById("loginEmail").value = email;
        }
      } catch (err) {
        showAlert("authMessage", "تعذر الاتصال: " + (err?.message || ""), "err");
      } finally {
        btn.disabled = false;
      }
    }

    function logout() {
      clearSession();
      document.getElementById("appScreen").classList.add("hidden");
      document.getElementById("authScreen").classList.remove("hidden");
    }

    function enterWorkspace() {
      document.getElementById("authScreen").classList.add("hidden");
      document.getElementById("appScreen").classList.remove("hidden");
      const user = session?.user || {};
      const deptRole = user.user_metadata?.department_role || (user.email === "aeatf20@gmail.com" ? "owner" : "sales");
      const meta = roleMeta(deptRole, user.user_metadata?.role);
      document.getElementById("userNameLabel").textContent = user.user_metadata?.full_name || "محمود قطب";
      document.getElementById("userEmailLabel").textContent = user.email || "—";
      const badge = document.getElementById("userRoleBadge");
      badge.textContent = meta.label;
      badge.className = "role-badge " + meta.badgeClass;
      switchTab("overview");
      refreshAll();
    }

    async function refreshAll() {
      await Promise.all([loadLeads(), loadProjects(), loadTickets(), loadTeam()]);
      renderOverview();
    }

    async function loadCrmReport() {
      const btn = document.querySelector('button[onclick="loadCrmReport"]');
      if (btn) btn.disabled = true;
      try {
        const res = await fetch("/api/joker-automation?action=crm_report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }).then((r) => r.json().catch(() => null));
        const box = document.getElementById("crmLiveReportBox");
        if (!res || !res.ok) {
          box.innerHTML = `<div class="empty-state" style="color:#f87171;">تعذر جلب التقرير — تأكد من تشغيل السيرفر.</div>`;
          box.style.display = "block";
          return;
        }
        const { summaryAr, data } = res;
        const tierLabels = { A: "🥇 tier A (High)", B: "🥈 tier B (Medium)", C: "🥉 tier C (Low)" };
        const tierCountsHtml = Object.entries(data.tierCounts || {})
          .map(([tier, count]) => `<div><strong>${tier}:</strong> ${count || 0}</div>`).join("");
        box.innerHTML = `
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>📅 التاريخ:</strong> ${summaryAr || data.date || "—"}
          </div>
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>✨ جدد اليوم:</strong> ${data.newToday || 0}
          </div>
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>📈 جدد هذا الأسبوع:</strong> ${data.newWeek || 0}
          </div>
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>👥 إجمالي العملاء:</strong> ${data.totalLeads || 0}
          </div>
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>📊 التوزيع حسب التصنيف:</strong>
            ${tierCountsHtml}
          </div>
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>⏳ المتابعات الجارية:</strong> ${data.pendingFollowups || 0}
          </div>
          <div style="font-size:0.88rem; margin-bottom:10px;">
            <strong>💰 المسار weighted pipeline:</strong> ${(data.weightedPipeline || 0).toLocaleString("en-US")}
          </div>
          ${data.file ? `<div style="font-size:0.88rem; margin-top:8px; color:#93c5fd;"><strong>📄 ملف التقرير:</strong> ${data.file}</div>` : ""}
        `;
        box.style.display = "block";
      } catch (err) {
        const box = document.getElementById("crmLiveReportBox");
        box.innerHTML = `<div class="empty-state" style="color:#f87171;">❌ خطأ: ${err?.message || "Unknown error"}</div>`;
        box.style.display = "block";
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    /* ================= LEADS (SALES) ================= */
    async function loadLeads() {
      const res = await sbFetch("/rest/v1/leads?select=*&order=created_at.desc&limit=50");
      if (res.status === 401) { logout(); showAlert("authMessage", "انتهت الجلسة، سجّل الدخول مجدداً.", "err"); return; }
      if (!res.ok) return;
      allLeads = await res.json();
      document.getElementById("cntSales").textContent = allLeads.length;
      document.getElementById("sKpiNew").textContent = allLeads.filter((l) => l.status === "new").length;
      document.getElementById("sKpiActive").textContent = allLeads.filter((l) => l.status === "contacted" || l.status === "proposal").length;
      document.getElementById("sKpiWon").textContent = allLeads.filter((l) => l.status === "won").length;
      const rev = allLeads.filter((l) => l.status === "won").reduce((a, b) => a + Number(b.deal_value || 0), 0);
      document.getElementById("sKpiRevenue").textContent = rev.toLocaleString("en-US");
      populateServiceFilter();
      renderLeads();
    }

    function populateServiceFilter() {
      const sel = document.getElementById("leadServiceFilter");
      const cur = sel.value;
      const defaults = [
        "نظام CRM",
        "تطبيق موبايل أو ديسكتوب",
        "نظام إدارة مخصص",
        "موقع أو منصة إلكترونية",
        "حلول وفيديوهات AI",
      ];
      const services = [...new Set([...defaults, ...allLeads.map((l) => l.service_type).filter(Boolean)])];
      sel.innerHTML = '<option value="all">كل الخدمات</option>' +
        services.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
      if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
    }

    function clearLeadFilters() {
      document.getElementById("leadSearch").value = "";
      document.getElementById("leadStatusFilter").value = "all";
      document.getElementById("leadServiceFilter").value = "all";
      renderLeads();
    }

    function renderLeads() {
      const q = document.getElementById("leadSearch").value.trim().toLowerCase();
      const st = document.getElementById("leadStatusFilter").value;
      const sv = document.getElementById("leadServiceFilter").value;
      const filtered = allLeads.filter((r) => {
        if (st !== "all" && r.status !== st) return false;
        if (sv !== "all" && r.service_type !== sv) return false;
        if (q) {
          const hay = [r.full_name, r.whatsapp_number, r.service_type, r.project_description, r["مشروع_وصف"], r.assigned_to, r.notes].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const tbody = document.getElementById("leadsTbody");
      if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-state">لا توجد بيانات مطابقة في المبيعات — اضغط "+ عميل جديد" لإضافة عميل.</td></tr>';
        return;
      }
      tbody.innerHTML = filtered.map((r) => {
        const desc = r.project_description || r["مشروع_وصف"] || "—";
        const waDigits = formatWaNumber(r.whatsapp_number);
        const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`أهلاً أ/ ${r.full_name}، معاك فريق م. محمود قطب بخصوص طلبك (${r.service_type}).`)}` : "#";
        const opts = LEAD_STATUSES.map((o) => `<option value="${o.value}" ${r.status === o.value ? "selected" : ""}>${o.label}</option>`).join("");
        return `
          <tr>
            <td><span class="lead-name">${escapeHtml(r.full_name)}</span><span class="lead-date">${escapeHtml(formatDateAr(r.created_at))}</span></td>
            <td><div style="display:flex;flex-direction:column;gap:5px;align-items:flex-start;"><span dir="ltr" style="font-weight:700;">${escapeHtml(r.whatsapp_number)}</span>${waDigits ? `<a class="btn btn-wa" href="${waUrl}" target="_blank" rel="noopener">واتساب 💬</a>` : ""}</div></td>
            <td><strong>${escapeHtml(r.service_type)}</strong><div class="desc-cell">${escapeHtml(desc)}</div></td>
            <td><input class="inline-input" list="teamDatalist" value="${escapeHtml(r.assigned_to || "")}" placeholder="مسؤول السيلز" onchange="patchRow('leads','${r.id}',{assigned_to:this.value.trim()},'تم تعيين المسؤول ✅')" /></td>
            <td><input class="inline-input" style="max-width:95px;" type="number" min="0" value="${Number(r.deal_value || 0)}" onchange="patchRow('leads','${r.id}',{deal_value:Number(this.value||0)},'تم حفظ قيمة الصفقة ✅',loadLeads)" /></td>
            <td><select class="inline-select" onchange="patchRow('leads','${r.id}',{status:this.value},'تم تحديث حالة العميل ✅',loadLeads)">${opts}</select></td>
            <td><div class="inline-pair"><input class="inline-input" id="ln-${r.id}" value="${escapeHtml(r.notes || "")}" placeholder="ملاحظة..." /><button type="button" class="btn btn-outline btn-sm" onclick="patchRow('leads','${r.id}',{notes:document.getElementById('ln-${r.id}').value.trim()},'تم حفظ الملاحظة ✅')">حفظ</button></div></td>
            <td><button type="button" class="btn btn-ops" onclick="convertLeadToProject('${r.id}')">تحويل للأوبريشن 🚀</button></td>
          </tr>
        `;
      }).join("");
    }

    function convertLeadToProject(leadId) {
      const lead = allLeads.find((l) => l.id === leadId);
      if (!lead) return;
      document.getElementById("newProjLeadId").value = lead.id;
      document.getElementById("newProjName").value = `${lead.service_type} — ${lead.full_name}`;
      document.getElementById("newProjClient").value = lead.full_name;
      document.getElementById("newProjWa").value = lead.whatsapp_number;
      document.getElementById("newProjService").value = lead.service_type;
      document.getElementById("newProjAssignee").value = "مستر جوكر";
      document.getElementById("newProjNotes").value = lead.project_description || lead["مشروع_وصف"] || "";
      openModal("addProjectModal");
    }

    /* ================= OPERATIONS (PROJECTS) ================= */
    async function loadProjects() {
      const res = await sbFetch("/rest/v1/projects?select=*&order=created_at.desc&limit=50");
      if (!res.ok) return;
      allProjects = await res.json();
      document.getElementById("cntOps").textContent = allProjects.length;
      document.getElementById("oKpiTotal").textContent = allProjects.length;
      document.getElementById("oKpiProgress").textContent = allProjects.filter((p) => p.stage === "in_progress" || p.stage === "planning").length;
      document.getElementById("oKpiReview").textContent = allProjects.filter((p) => p.stage === "review").length;
      document.getElementById("oKpiDelivered").textContent = allProjects.filter((p) => p.stage === "delivered").length;
      renderProjects();
    }

    function renderProjects() {
      const q = document.getElementById("projSearch").value.trim().toLowerCase();
      const st = document.getElementById("projStageFilter").value;
      const filtered = allProjects.filter((p) => {
        if (st !== "all" && p.stage !== st) return false;
        if (q) {
          const hay = [p.project_name, p.client_name, p.service_type, p.assigned_to, p.notes].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const tbody = document.getElementById("projectsTbody");
      if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">لا توجد مشاريع في الأوبريشن بعد — اضغط "+ مشروع جديد" أو حوّل عميل من المبيعات!</td></tr>';
        return;
      }
      tbody.innerHTML = filtered.map((p) => {
        const waDigits = formatWaNumber(p.client_whatsapp);
        const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`أهلاً أ/ ${p.client_name}، متابعة بخصوص مشروع (${p.project_name}).`)}` : "#";
        const opts = PROJECT_STAGES.map((o) => `<option value="${o.value}" ${p.stage === o.value ? "selected" : ""}>${o.label}</option>`).join("");
        const prog = Number(p.progress || 0);
        return `
          <tr>
            <td><span class="lead-name">${escapeHtml(p.project_name)}</span><span class="lead-date">العميل: ${escapeHtml(p.client_name)} • ${escapeHtml(p.service_type || "")}</span></td>
            <td><div style="display:flex;flex-direction:column;gap:5px;align-items:flex-start;"><span dir="ltr" style="font-weight:700;">${escapeHtml(p.client_whatsapp || "—")}</span>${waDigits ? `<a class="btn btn-wa" href="${waUrl}" target="_blank" rel="noopener">واتساب 💬</a>` : ""}</div></td>
            <td><input class="inline-input" list="teamDatalist" value="${escapeHtml(p.assigned_to || "")}" placeholder="مستر جوكر..." onchange="patchRow('projects','${p.id}',{assigned_to:this.value.trim()},'تم تعيين منفّذ المشروع ✅')" /></td>
            <td><select class="inline-select" onchange="patchRow('projects','${p.id}',{stage:this.value},'تم تحديث مرحلة المشروع ✅',loadProjects)">${opts}</select></td>
            <td class="prog-wrap">
              <div class="prog-bar"><div class="prog-fill" id="pf-${p.id}" style="width:${prog}%"></div></div>
              <div style="display:flex;align-items:center;gap:6px;">
                <input type="range" min="0" max="100" step="5" value="${prog}" oninput="document.getElementById('pf-${p.id}').style.width=this.value+'%';document.getElementById('pv-${p.id}').textContent=this.value+'%'" onchange="patchRow('projects','${p.id}',{progress:Number(this.value)},'تم تحديث نسبة الإنجاز ✅')" />
                <strong id="pv-${p.id}" style="font-size:0.8rem;color:var(--cyan);min-width:36px;">${prog}%</strong>
              </div>
            </td>
            <td><input class="inline-input" type="date" value="${escapeHtml(p.due_date || "")}" onchange="patchRow('projects','${p.id}',{due_date:this.value||null},'تم حفظ موعد التسليم ✅')" /></td>
            <td><div class="inline-pair"><input class="inline-input" id="pn-${p.id}" value="${escapeHtml(p.notes || "")}" placeholder="ملاحظات..." /><button type="button" class="btn btn-outline btn-sm" onclick="patchRow('projects','${p.id}',{notes:document.getElementById('pn-${p.id}').value.trim()},'تم حفظ ملاحظة المشروع ✅')">حفظ</button></div></td>
          </tr>
        `;
      }).join("");
    }

    /* ================= CUSTOMER SUPPORT (TICKETS) ================= */
    async function loadTickets() {
      const res = await sbFetch("/rest/v1/support_tickets?select=*&order=created_at.desc&limit=50");
      if (!res.ok) return;
      allTickets = await res.json();
      document.getElementById("cntSupport").textContent = allTickets.length;
      document.getElementById("supKpiTotal").textContent = allTickets.length;
      document.getElementById("supKpiOpen").textContent = allTickets.filter((t) => t.status === "open").length;
      document.getElementById("supKpiWorking").textContent = allTickets.filter((t) => t.status === "in_progress").length;
      document.getElementById("supKpiDone").textContent = allTickets.filter((t) => t.status === "resolved").length;
      renderTickets();
    }

    function renderTickets() {
      const q = document.getElementById("supSearch").value.trim().toLowerCase();
      const st = document.getElementById("supStatusFilter").value;
      const pr = document.getElementById("supPrioFilter").value;
      const filtered = allTickets.filter((t) => {
        if (st !== "all" && t.status !== st) return false;
        if (pr !== "all" && t.priority !== pr) return false;
        if (q) {
          const hay = [t.client_name, t.client_whatsapp, t.subject, t.assigned_to, t.notes].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const tbody = document.getElementById("ticketsTbody");
      if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">لا توجد طلبات دعم حالياً — اضغط "+ تذكرة / تواصل جديد".</td></tr>';
        return;
      }
      const prioMap = { high: ["عاجل", "prio-high"], medium: ["متوسط", "prio-medium"], low: ["عادي", "prio-low"] };
      tbody.innerHTML = filtered.map((t) => {
        const waDigits = formatWaNumber(t.client_whatsapp);
        const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`أهلاً أ/ ${t.client_name}، معاك قسم خدمة العملاء بمكتب م. محمود قطب بخصوص (${t.subject}).`)}` : "#";
        const [pLabel, pCls] = prioMap[t.priority] || prioMap.medium;
        const opts = TICKET_STATUSES.map((o) => `<option value="${o.value}" ${t.status === o.value ? "selected" : ""}>${o.label}</option>`).join("");
        return `
          <tr>
            <td><span class="lead-name">${escapeHtml(t.client_name)}</span><span class="lead-date">${escapeHtml(formatDateAr(t.created_at))}</span></td>
            <td><div style="display:flex;flex-direction:column;gap:5px;align-items:flex-start;"><span dir="ltr" style="font-weight:700;">${escapeHtml(t.client_whatsapp)}</span>${waDigits ? `<a class="btn btn-wa" href="${waUrl}" target="_blank" rel="noopener">واتساب 💬</a>` : ""}</div></td>
            <td><strong>${escapeHtml(t.subject)}</strong></td>
            <td><span class="prio ${pCls}">${pLabel}</span></td>
            <td><input class="inline-input" list="teamDatalist" value="${escapeHtml(t.assigned_to || "")}" placeholder="مسؤول الدعم" onchange="patchRow('support_tickets','${t.id}',{assigned_to:this.value.trim()},'تم تعيين المسؤول ✅')" /></td>
            <td><select class="inline-select" onchange="patchRow('support_tickets','${t.id}',{status:this.value},'تم تحديث حالة التذكرة ✅',loadTickets)">${opts}</select></td>
            <td><div class="inline-pair"><input class="inline-input" id="tn-${t.id}" value="${escapeHtml(t.notes || "")}" placeholder="ملاحظة..." /><button type="button" class="btn btn-outline btn-sm" onclick="patchRow('support_tickets','${t.id}',{notes:document.getElementById('tn-${t.id}').value.trim()},'تم حفظ الملاحظة ✅')">حفظ</button></div></td>
          </tr>
        `;
      }).join("");
    }

    /* ================= TEAM & ROLES ================= */
    async function loadTeam() {
      const res = await sbFetch("/rest/v1/crm_users?select=*&order=created_at.desc&limit=50");
      if (!res.ok) return;
      teamUsers = await res.json();
      document.getElementById("cntTeam").textContent = teamUsers.length;

      // Update current user badge from DB
      const me = teamUsers.find((u) => u.id === session?.user?.id);
      if (me) {
        const meta = roleMeta(me.department_role, me.role);
        document.getElementById("userNameLabel").textContent = me.full_name || me.email;
        const badge = document.getElementById("userRoleBadge");
        badge.textContent = meta.label;
        badge.className = "role-badge " + meta.badgeClass;
      }

      // Populate team datalist
      const dl = document.getElementById("teamDatalist");
      const names = new Set(["محمود قطب", "مستر جوكر", ...teamUsers.map((u) => u.full_name || u.email).filter(Boolean)]);
      dl.innerHTML = [...names].map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");

      const grid = document.getElementById("teamGrid");
      if (!teamUsers.length) {
        grid.innerHTML = '<div class="empty-state">لا يوجد أعضاء فريق مسجلون بعد.</div>';
        return;
      }
      grid.innerHTML = teamUsers.map((u) => {
        const currentDept = u.department_role || (u.role === "admin" ? "owner" : u.role === "operations" ? "operations" : "sales");
        const meta = roleMeta(currentDept, u.role);
        const roleOpts = Object.entries(ROLE_MAP).map(([k, v]) =>
          `<option value="${k}" ${currentDept === k ? "selected" : ""}>${v.label}</option>`
        ).join("");
        return `
          <div class="team-card">
            <div class="team-top">
              <div>
                <strong>${escapeHtml(u.full_name || "عضو فريق")}</strong>
                <span class="email">${escapeHtml(u.email)}</span>
              </div>
              <span class="role-badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
            </div>
            <div class="field">
              <label style="font-size:0.78rem;">تعديل الدور / الصلاحية</label>
              <select class="inline-select" onchange="updateMemberRole('${u.id}', this.value)">${roleOpts}</select>
            </div>
          </div>
        `;
      }).join("");
    }

    async function updateMemberRole(uid, deptRole) {
      const meta = roleMeta(deptRole);
      await patchRow("crm_users", uid, { role: meta.dbRole, department_role: deptRole }, "تم تحديث صلاحية العضو ✅", loadTeam);
    }

    /* ================= OVERVIEW RENDER ================= */
    function renderOverview() {
      document.getElementById("ovTotalLeads").textContent = allLeads.length;
      const totalDealVal = allLeads
        .filter((l) => l.status !== "lost")
        .reduce((a, b) => a + Number(b.deal_value || 0), 0);
      document.getElementById("ovDealValue").textContent = totalDealVal.toLocaleString("en-US");
      document.getElementById("ovActiveProjects").textContent = allProjects.filter((p) => p.stage !== "delivered").length;
      document.getElementById("ovOpenTickets").textContent = allTickets.filter((t) => t.status !== "resolved").length;

      const lEl = document.getElementById("ovLatestLeads");
      lEl.innerHTML = allLeads.slice(0, 4).map((l) => `
        <div class="mini-item">
          <div><strong>${escapeHtml(l.full_name)}</strong><span>${escapeHtml(l.service_type)} • ${escapeHtml(l.whatsapp_number)}</span></div>
          <span class="role-badge badge-sales">${escapeHtml((LEAD_STATUSES.find((s) => s.value === l.status) || {}).label || l.status)}</span>
        </div>
      `).join("") || '<div class="empty-state">لا يوجد عملاء مبيعات بعد.</div>';

      const pEl = document.getElementById("ovLatestProjects");
      pEl.innerHTML = allProjects.slice(0, 4).map((p) => `
        <div class="mini-item">
          <div><strong>${escapeHtml(p.project_name)}</strong><span>المسؤول: ${escapeHtml(p.assigned_to || "—")} • ${p.progress || 0}%</span></div>
          <span class="role-badge badge-ops-mgr">${escapeHtml((PROJECT_STAGES.find((s) => s.value === p.stage) || {}).label || p.stage)}</span>
        </div>
      `).join("") || '<div class="empty-state">لا توجد مشاريع أوبريشن بعد.</div>';

      const tEl = document.getElementById("ovLatestTickets");
      tEl.innerHTML = allTickets.slice(0, 4).map((t) => `
        <div class="mini-item">
          <div><strong>${escapeHtml(t.subject)}</strong><span>${escapeHtml(t.client_name)} • ${escapeHtml(t.client_whatsapp)}</span></div>
          <span class="role-badge badge-support">${escapeHtml((TICKET_STATUSES.find((s) => s.value === t.status) || {}).label || t.status)}</span>
        </div>
      `).join("") || '<div class="empty-state">لا توجد تذاكر دعم حالياً.</div>';
    }

    /* ================= GENERIC PATCH & MODAL HANDLERS ================= */
    async function patchRow(table, id, payload, okMsg, afterFn) {
      const res = await sbFetch(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        showToast("تعذر الحفظ ❌ — تأكد من الصلاحية");
        return;
      }
      // مزامنة الذاكرة المحلية فوراً حتى لا تضيع التعديلات عند البحث أو الفلترة
      const list = table === "leads" ? allLeads : table === "projects" ? allProjects : table === "support_tickets" ? allTickets : null;
      if (list) {
        const item = list.find((x) => String(x.id) === String(id));
        if (item) Object.assign(item, payload);
      }
      showToast(okMsg || "تم الحفظ ✅");
      if (afterFn) {
        await afterFn();
      }
      renderOverview();
    }

    function openAddLeadModal() { openModal("addLeadModal"); }
    function openAddProjectModal() {
      const form = document.querySelector("#addProjectModal form");
      if (form) form.reset();
      document.getElementById("newProjLeadId").value = "";
      const assEl = document.getElementById("newProjAssignee");
      if (assEl) assEl.value = "مستر جوكر";
      openModal("addProjectModal");
    }
    async function cleanupTestProjects() {
      const ok = typeof window.jokerCustomConfirm === "function"
        ? await window.jokerCustomConfirm("هل تريد مسح كل المشاريع التجريبية والاختبارية القديمة من جدول الأوبريشن ليرجع نظيفاً 0؟")
        : true;
      if (!ok) return;
      try {
        const res = await sbFetch("/rest/v1/projects?id=not.is.null", { method: "DELETE" });
        if (!res.ok) throw new Error("تعذر حذف المشاريع — تأكد من تسجيل الدخول.");
        await loadProjects();
        renderOverview();
        showToast("✅ تم تنظيف جدول الأوبريشن والمشاريع بنجاح (0 مشاريع)!");
      } catch (err) {
        showToast("❌ " + (err?.message || "فشل التنظيف"));
      }
    }
    function openAddTicketModal() { openModal("addTicketModal"); }
    function openAddMemberModal() {
      document.getElementById("memStatus").classList.add("hidden");
      openModal("addMemberModal");
    }
    function openPasswordModal() {
      document.getElementById("passStatus").classList.add("hidden");
      openModal("passwordModal");
    }

    async function handleAddLead(e) {
      e.preventDefault();
      const btn = document.getElementById("saveLeadBtn");
      const desc = document.getElementById("newLeadDesc").value.trim() || "طلب تنفيذ مشروع جديد";
      const leadService = document.getElementById("newLeadService").value;
      const leadValue = Number(document.getElementById("newLeadVal").value || 0);
      btn.disabled = true;
      try {
        // 1) تسجيل العميل فوراً في محرك الأوتوميشن المحلي (تصنيف A/B/C + خطة متابعة)
        try {
          const localRes = await fetch("/api/joker-automation?action=crm_lead_intake", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientName: document.getElementById("newLeadName").value.trim(),
              phone: document.getElementById("newLeadWa").value.trim() || null,
              projectTitle: desc,
              notes: desc,
              channel: "crm_manual",
              service_type: leadService,
              deal_value: leadValue,
            }),
          }).then((r) => r.json().catch(() => null));
          if (localRes && localRes.ok === false) { showToast("فشل إضافة العميل ❌"); return; }
        } catch (_) { /* المحرك المحلي غير متاح — نكمل الحفظ في جدول المبيعات */ }
        const res = await sbFetch("/rest/v1/leads", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            full_name: document.getElementById("newLeadName").value.trim(),
            whatsapp_number: document.getElementById("newLeadWa").value.trim(),
            service_type: document.getElementById("newLeadService").value,
            deal_value: Number(document.getElementById("newLeadVal").value || 0),
            assigned_to: document.getElementById("newLeadAssignee").value.trim() || null,
            project_description: desc,
            "مشروع_وصف": desc,
            source: "crm_manual",
          }),
        });
        if (!res.ok) { showToast("فشل إضافة العميل ❌"); return; }
        e.target.reset();
        closeModal("addLeadModal");
        showToast("تم إضافة العميل في المبيعات ✅");
        try {
          if (window.JokerBridge && typeof window.JokerBridge.syncCrm === "function") {
            window.JokerBridge.syncCrm({
              action: "lead_added",
              full_name: document.getElementById("newLeadName")?.value?.trim() || "",
            }).catch(() => {});
          }
        } catch (_) {}
        await loadLeads();
        renderOverview();
      } finally { btn.disabled = false; }
    }

    async function handleAddProject(e) {
      e.preventDefault();
      const btn = document.getElementById("saveProjBtn");
      const leadId = document.getElementById("newProjLeadId").value.trim() || null;
      btn.disabled = true;
      try {
        const res = await sbFetch("/rest/v1/projects", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            lead_id: leadId,
            project_name: document.getElementById("newProjName").value.trim(),
            client_name: document.getElementById("newProjClient").value.trim(),
            client_whatsapp: document.getElementById("newProjWa").value.trim() || null,
            service_type: document.getElementById("newProjService").value.trim() || null,
            assigned_to: document.getElementById("newProjAssignee").value.trim() || "مستر جوكر",
            due_date: document.getElementById("newProjDue").value || null,
            notes: document.getElementById("newProjNotes").value.trim() || null,
          }),
        });
        if (!res.ok) { showToast("فشل إضافة المشروع ❌"); return; }
        e.target.reset();
        document.getElementById("newProjAssignee").value = "مستر جوكر";
        closeModal("addProjectModal");
        showToast("تم إضافة المشروع في قسم الأوبريشن ✅");
        await loadProjects();
        renderOverview();
        switchTab("operations");
      } finally { btn.disabled = false; }
    }

    async function handleAddTicket(e) {
      e.preventDefault();
      const btn = document.getElementById("saveTicBtn");
      btn.disabled = true;
      try {
        const res = await sbFetch("/rest/v1/support_tickets", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            client_name: document.getElementById("newTicClient").value.trim(),
            client_whatsapp: document.getElementById("newTicWa").value.trim(),
            subject: document.getElementById("newTicSubj").value.trim(),
            priority: document.getElementById("newTicPrio").value,
            assigned_to: document.getElementById("newTicAssignee").value.trim() || null,
            notes: document.getElementById("newTicNotes").value.trim() || null,
          }),
        });
        if (!res.ok) { showToast("فشل فتح التذكرة ❌"); return; }
        e.target.reset();
        closeModal("addTicketModal");
        showToast("تم فتح تذكرة خدمة العملاء ✅");
        await loadTickets();
        renderOverview();
        switchTab("support");
      } finally { btn.disabled = false; }
    }

    async function handleAddMember(e) {
      e.preventDefault();
      const btn = document.getElementById("saveMemBtn");
      const full_name = document.getElementById("memName").value.trim();
      const email = document.getElementById("memEmail").value.trim();
      const password = document.getElementById("memPass").value;
      const deptRole = document.getElementById("memRole").value;
      const meta = roleMeta(deptRole);
      btn.disabled = true;
      showAlert("memStatus", "جاري إنشاء حساب العضو...", "info");
      try {
        // Call signup WITHOUT changing current Owner's localStorage session
        const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
          body: JSON.stringify({
            email,
            password,
            data: { full_name, role: meta.dbRole, department_role: deptRole },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data.msg || data.message || data.error_description || "تعذر إنشاء الحساب.";
          if (msg.toLowerCase().includes("already registered")) {
            showAlert("memStatus", "هذا البريد الإلكتروني مسجل بالفعل — يمكنك تعديل صلاحيته من قائمة الفريق أدناه أو دعوته لتسجيل الدخول.", "err");
          } else {
            showAlert("memStatus", msg, "err");
          }
          return;
        }
        if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
          showAlert("memStatus", "هذا البريد الإلكتروني مسجل بالفعل — يمكنك تعديل صلاحيته من قائمة الفريق أدناه.", "err");
          return;
        }
        const newUserId = data.user?.id || data.id;
        if (newUserId) {
          const cuRes = await sbFetch("/rest/v1/crm_users", {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
            body: JSON.stringify({
              id: newUserId,
              email,
              full_name,
              role: meta.dbRole,
              department_role: deptRole,
            }),
          });
          if (!cuRes.ok) {
            showAlert("memStatus", "تم إنشاء حساب الدخول لكن تعذر حفظ الصلاحية في جدول crm_users — راجع صلاحيات RLS.", "err");
            return;
          }
        }
        e.target.reset();
        showAlert("memStatus", `تمت إضافة (${full_name}) بصلاحية ${meta.label}! يضغط العضو على رابط التأكيد في إيميله (${email}) أو فعّله من Supabase للدخول.`, "ok");
        await loadTeam();
      } catch (err) {
        showAlert("memStatus", "تعذر الاتصال: " + (err?.message || ""), "err");
      } finally { btn.disabled = false; }
    }

    async function handleChangePassword(e) {
      e.preventDefault();
      const p1 = document.getElementById("newOwnPass").value;
      const p2 = document.getElementById("newOwnPass2").value;
      if (p1 !== p2) {
        showAlert("passStatus", "كلمتا المرور غير متطابقتين.", "err");
        return;
      }
      const btn = document.getElementById("savePassBtn");
      btn.disabled = true;
      showAlert("passStatus", "جاري تحديث كلمة المرور...", "info");
      try {
        const res = await sbFetch("/auth/v1/user", {
          method: "PUT",
          body: JSON.stringify({ password: p1 }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showAlert("passStatus", data.msg || data.message || "تعذر تغيير كلمة المرور.", "err");
          return;
        }
        e.target.reset();
        showAlert("passStatus", "تم تغيير كلمة المرور بنجاح! استخدم الجديدة في المرة القادمة.", "ok");
        showToast("تم تغيير كلمة المرور ✅");
      } finally { btn.disabled = false; }
    }

    function formatWaNumber(raw) {
      let digits = String(raw || "").replace(/[^\d]/g, "");
      if (digits.startsWith("00")) digits = digits.slice(2);
      if (digits.startsWith("01") && digits.length === 11) digits = "2" + digits;
      return digits;
    }

    function formatDateAr(iso) {
      if (!iso) return "—";
      try {
        return new Date(iso).toLocaleString("ar-EG", {
          year: "numeric", month: "short", day: "numeric",
          hour: "2-digit", minute: "2-digit",
        });
      } catch (_) { return iso; }
    }

    (async function init() {
      try {
        const hashParams = new URLSearchParams((location.hash || "").replace(/^#/, ""));
        const searchParams = new URLSearchParams(location.search || "");

        const errDesc = hashParams.get("error_description") || searchParams.get("error_description");
        if (errDesc) {
          showAlert("authMessage", "رابط الاستعادة غير صالح أو منتهي الصلاحية: " + errDesc, "err");
          history.replaceState(null, "", location.pathname);
          return;
        }

        const hashToken = hashParams.get("access_token");
        const hashType = hashParams.get("type");
        if (hashToken && (hashType === "recovery" || hashType === "magiclink" || hashType === "invite")) {
          const uRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
            headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${hashToken}` },
          });
          if (uRes.ok) {
            const user = await uRes.json();
            saveSession({ access_token: hashToken, refresh_token: hashParams.get("refresh_token") || "", user });
            history.replaceState(null, "", location.pathname);
            await ensureCrmUserRow(user);
            enterWorkspace();
            openPasswordModal();
            showAlert("passStatus", "اكتب كلمة المرور الجديدة واضغط «تحديث كلمة المرور الآن» لحفظها.", "info");
            return;
          }
        }

        const tokenHash = searchParams.get("token_hash");
        const searchType = searchParams.get("type");
        if (tokenHash && searchType === "recovery") {
          const vRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
            body: JSON.stringify({ token_hash: tokenHash, type: "recovery" }),
          });
          const vData = await vRes.json().catch(() => ({}));
          if (vRes.ok && vData.access_token && vData.user) {
            saveSession({ access_token: vData.access_token, refresh_token: vData.refresh_token || "", user: vData.user });
            history.replaceState(null, "", location.pathname);
            await ensureCrmUserRow(vData.user);
            enterWorkspace();
            openPasswordModal();
            showAlert("passStatus", "اكتب كلمة المرور الجديدة واضغط «تحديث كلمة المرور الآن» لحفظها.", "info");
            return;
          }
        }

        const raw = localStorage.getItem(SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.access_token && parsed?.user) {
            session = parsed;
            enterWorkspace();
            return;
          }
        }
      } catch (_) {}
    })();

    /* ================= JOKER BRIDGE LIVE SYNC ================= */
    (function initJokerCrmBridge() {
      function normalizeHubLead(lead) {
        if (!lead || typeof lead !== "object") return null;
        const fullName = String(lead.full_name || lead.name || "").trim();
        if (!fullName) return null;
        return {
          id: lead.id || ("hub_" + Date.now().toString(36)),
          full_name: fullName,
          whatsapp_number: lead.whatsapp_number || lead.phone || "",
          service_type: lead.service_type || lead.service || "تطوير موقع / نظام ذكي",
          project_description: lead.project_description || lead.details || lead.notes || "طلب تنفيذ مشروع جديد",
          "مشروع_وصف": lead["مشروع_وصف"] || lead.project_description || lead.details || "طلب تنفيذ مشروع جديد",
          status: lead.status || "new",
          deal_value: Number(lead.deal_value || 0),
          assigned_to: lead.assigned_to || "",
          notes: lead.notes || "",
          source: lead.source || "joker-hub",
          created_at: lead.created_at || lead.createdAt || new Date().toISOString(),
        };
      }

      function applyIncomingLead(rawLead, notify) {
        const lead = normalizeHubLead(rawLead);
        if (!lead) return;
        const exists = allLeads.some(
          (l) =>
            (l.id && l.id === lead.id) ||
            (l.full_name === lead.full_name && l.whatsapp_number === lead.whatsapp_number && Math.abs(new Date(l.created_at || 0).getTime() - new Date(lead.created_at || 0).getTime()) < 60000)
        );
        if (exists) return;

        allLeads = [lead, ...allLeads];
        const cntEl = document.getElementById("cntSales");
        const kpiNewEl = document.getElementById("sKpiNew");
        const kpiActEl = document.getElementById("sKpiActive");
        const kpiWonEl = document.getElementById("sKpiWon");
        const kpiRevEl = document.getElementById("sKpiRevenue");
        if (cntEl) cntEl.textContent = allLeads.length;
        if (kpiNewEl) kpiNewEl.textContent = allLeads.filter((l) => l.status === "new").length;
        if (kpiActEl) kpiActEl.textContent = allLeads.filter((l) => l.status === "contacted" || l.status === "proposal").length;
        if (kpiWonEl) kpiWonEl.textContent = allLeads.filter((l) => l.status === "won").length;
        if (kpiRevEl) {
          const rev = allLeads.filter((l) => l.status === "won").reduce((a, b) => a + Number(b.deal_value || 0), 0);
          kpiRevEl.textContent = rev.toLocaleString("en-US");
        }
        try { populateServiceFilter(); } catch (_) {}
        try { renderLeads(); } catch (_) {}
        try { renderOverview(); } catch (_) {}
        if (notify && typeof showToast === "function") {
          showToast("✨ عميل جديد وصل فوراً: " + lead.full_name);
        }
      }

      if (window.JokerBridge && typeof window.JokerBridge.onEvent === "function") {
        window.JokerBridge.onEvent((msg) => {
          if (!msg) return;
          if (msg.type === "add_lead" && msg.payload) {
            applyIncomingLead(msg.payload, true);
          } else if (msg.type === "init" && msg.state && Array.isArray(msg.state.leads)) {
            [...msg.state.leads].reverse().forEach((l) => applyIncomingLead(l, false));
          } else if (msg.type === "sync_crm" && msg._originTabId !== window.JokerBridge.tabId) {
            if (typeof loadLeads === "function" && session?.access_token) {
              loadLeads().then(() => renderOverview()).catch(() => {});
            }
          }
        });
      }
    })();
  