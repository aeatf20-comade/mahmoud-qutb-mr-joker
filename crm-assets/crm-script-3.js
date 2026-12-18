
    async function _getFsAuthHeaders() {
      const h = { "Content-Type": "application/json" };
      try {
        const s = JSON.parse(localStorage.getItem("mq_crm_session") || "null");
        if (s?.access_token) h.Authorization = "Bearer " + s.access_token;
      } catch (_) {}
      const jt = await ensureCrmJokerToken();
      if (jt) {
        h["x-joker-secret"] = jt;
        h["x-joker-token"] = jt;
      }
      return h;
    }

    async function jokerFsLoadTree() {
      const box = document.getElementById("fsOutputBox");
      const slug = document.getElementById("fsProjectSelect")?.value || "mahmoud-qutb";
      if (box) box.innerHTML = "⏳ جاري قراءة شجرة ملفات المشروع...";
      try {
        const r = await fetch(`/api/joker-fullstack?action=tree&project=${encodeURIComponent(slug)}`, { headers: await _getFsAuthHeaders() });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error || "تعذر قراءة الشجرة");
        const list = (d.files || []).slice(0, 60).map((f) =>
          `<div style="padding:3px 6px;border-bottom:1px solid rgba(148,163,184,0.12);display:flex;justify-content:space-between;">
            <span>${f.type === "dir" ? "📁" : "📄"} <code>${f.path}</code></span>
            <span style="font-size:0.74rem;color:${f.protected ? "#f87171" : "#86efac"};">${f.protected ? "🔒 محمي" : (f.size ? Math.round(f.size / 1024) + " KB" : "")}</span>
          </div>`
        ).join("");
        if (box) box.innerHTML = `<strong style="color:#22d3ee;">✅ تم فحص ${d.count} عنصر في ${d.project?.name || slug}:</strong><div style="margin-top:6px;">${list}</div>`;
      } catch (e) {
        if (box) box.innerHTML = `<span style="color:#fca5a5;">❌ ${e.message}</span>`;
      }
    }

    async function jokerFsVerifyAndDeploy() {
      const box = document.getElementById("fsOutputBox");
      const slug = document.getElementById("fsProjectSelect")?.value || "mahmoud-qutb";
      if (box) box.innerHTML = "⏳ جاري فحص البناء (npm run build / node --check) ثم Git Push والنشر على Vercel...";
      try {
        const r = await fetch("/api/joker-fullstack", {
          method: "POST",
          headers: await _getFsAuthHeaders(),
          body: JSON.stringify({ action: "verify_and_deploy", project: slug, commitMessage: "chore(joker-fullstack): verified build & deploy" }),
        });
        const d = await r.json();
        const stepsHtml = (d.steps || []).map((s) =>
          `<div style="padding:5px 8px;border-radius:8px;margin-top:4px;background:rgba(15,23,42,0.85);border:1px solid ${s.status === "done" ? "#22c55e" : "#ef4444"};">
            <strong>${s.status === "done" ? "✅" : "❌"} ${s.step}:</strong> ${s.detail || ""}
          </div>`
        ).join("");
        if (box) box.innerHTML = (d.ok ? '<strong style="color:#86efac;">🚀 اكتملت عملية التحقق والنشر بنجاح!</strong>' : `<strong style="color:#fca5a5;">⚠️ ${d.error || "توقف النشر"}</strong>`) + stepsHtml;
      } catch (e) {
        if (box) box.innerHTML = `<span style="color:#fca5a5;">❌ ${e.message}</span>`;
      }
    }

    async function jokerMediaScan() {
      const box = document.getElementById("jmOutputBox");
      if (box) box.innerHTML = "⏳ جاري فحص الفيديوهات والوسائط في الموقع...";
      try {
        const r = await fetch("/api/joker-media", { headers: await _getFsAuthHeaders() });
        const d = await r.json();
        const vids = (d.embeddedVideos || []).map((v) =>
          `<div style="padding:5px 8px;border-radius:8px;margin-top:4px;background:rgba(15,23,42,0.85);border:1px solid rgba(34,211,238,0.3);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span>🎬 <b>${v.file}</b>: <code>${v.src}</code></span>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('jmTargetFile').value='${v.file}';document.getElementById('jmOldVideoSrc').value='${v.src.replace(/'/g, "")}';">تحديد للاستبدال</button>
          </div>`
        ).join("");
        if (box) box.innerHTML = `<strong style="color:#67e8f9;">✅ تم رصد ${(d.embeddedVideos || []).length} فيديو مدمج و ${(d.localAssets || []).length} ملف وسائط (Bucket: <code>${d.bucket}</code>):</strong>` + (vids || "<div style='color:#94a3b8;margin-top:4px;'>لا توجد فيديوهات مدمجة حالياً — يمكنك رفع فيديو جديد وإدراجه مباشرة.</div>");
      } catch (e) {
        if (box) box.innerHTML = `<span style="color:#fca5a5;">❌ ${e.message}</span>`;
      }
    }

    async function jokerMediaUploadFile() {
      const inp = document.getElementById("jmFileInput");
      const box = document.getElementById("jmOutputBox");
      const file = inp?.files?.[0];
      if (!file) { if (box) box.innerHTML = '<span style="color:#fde68a;">⚠️ اختر ملف فيديو أو صورة أولاً.</span>'; return; }
      if (box) box.innerHTML = `⏳ جاري رفع ${file.name} إلى التخزين السحابي...`;
      try {
        const b64 = await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = rej;
          fr.readAsDataURL(file);
        });
        const r = await fetch("/api/joker-media", {
          method: "POST",
          headers: await _getFsAuthHeaders(),
          body: JSON.stringify({ action: "upload_asset", fileName: file.name, mimeType: file.type, base64Data: b64 }),
        });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error || "تعذر الرفع");
        document.getElementById("jmNewVideoUrl").value = d.publicUrl;
        if (box) box.innerHTML = `<span style="color:#86efac;">✅ تم الرفع بنجاح (${d.storedIn})! الرابط المباشر جاهز في خانة الفيديو الجديد: <code>${d.publicUrl}</code></span>`;
      } catch (e) {
        if (box) box.innerHTML = `<span style="color:#fca5a5;">❌ ${e.message}</span>`;
      }
    }

    async function jokerMediaReplaceVideo() {
      const box = document.getElementById("jmOutputBox");
      const targetFile = document.getElementById("jmTargetFile")?.value || "index.html";
      const oldVideoSrc = document.getElementById("jmOldVideoSrc")?.value.trim() || "";
      const newVideoUrl = document.getElementById("jmNewVideoUrl")?.value.trim() || "";
      const deleteOldFile = Boolean(document.getElementById("jmDeleteOldChk")?.checked);
      if (!oldVideoSrc && !newVideoUrl) { if (box) box.innerHTML = '<span style="color:#fde68a;">⚠️ أدخل رابط الفيديو الجديد أو القديم أولاً.</span>'; return; }
      if (box) box.innerHTML = "⏳ جاري تحديث مشغل الفيديو في الصفحة بأمان...";
      try {
        const r = await fetch("/api/joker-media", {
          method: "POST",
          headers: await _getFsAuthHeaders(),
          body: JSON.stringify({ action: "replace_video", targetFile, oldVideoSrc, newVideoUrl, deleteOldFile }),
        });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error || "تعذر الاستبدال");
        if (box) box.innerHTML = `<span style="color:#86efac;">✅ ${d.summaryAr}</span>`;
      } catch (e) {
        if (box) box.innerHTML = `<span style="color:#fca5a5;">❌ ${e.message}</span>`;
      }
    }
    let _crmLocalToken = "";
    async function getCrmAdminHeaders() {
      const h = { "Content-Type": "application/json" };
      try {
        const storedTok = localStorage.getItem("mq_joker_admin_token") || "";
        if (storedTok) _crmLocalToken = storedTok;
        const rawSess = localStorage.getItem("mq_crm_session");
        if (rawSess) {
          const parsed = JSON.parse(rawSess);
          if (parsed?.access_token) h["Authorization"] = `Bearer ${parsed.access_token}`;
        }
      } catch (_) {}
      if (!_crmLocalToken && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname)) {
        try {
          const r = await fetch("/api/joker-local-session");
          const d = await r.json();
          if (d?.ok && d.token) _crmLocalToken = d.token;
        } catch (_) {}
      }
      if (_crmLocalToken) { h["x-joker-secret"] = _crmLocalToken; h["x-joker-token"] = _crmLocalToken; }
      return h;
    }

    async function runOneClickCrmTask(e) {
      e.preventDefault();
      const inp = document.getElementById("crmOneClickTaskInput");
      const btn = document.getElementById("crmOneClickTaskBtn");
      const st = document.getElementById("crmOneClickTaskStatus");
      const task = inp?.value.trim() || "";
      if (!task) return;
      if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري التنفيذ..."; }
      if (st) { st.style.display = "block"; st.textContent = "⚡ مستر جوكر ينفّذ المهمة الآن..."; }
      try {
        const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
        if (!isLocal) {
          const r = await fetch("/api/joker-brain", {
            method: "POST",
            headers: await getCrmAdminHeaders(),
            body: JSON.stringify({
              action: "remote_dispatch",
              command_type: "self_upgrade",
              command_text: task,
              target_project: "mahmoud-landing",
              payload: { task },
            }),
          });
          const d = await r.json();
          if (st) {
            st.textContent = d.ok
              ? `✅ تم إرسال المهمة الهندسية إلى اللابتوب للتنفيذ الفوري (ID: ${d.id || "queued"})`
              : `❌ ${d.error || "تعذر الإرسال"}`;
          }
          if (d.ok && inp) inp.value = "";
          return;
        }
        const r = await fetch("/api/joker-self-upgrade", {
          method: "POST",
          headers: await getCrmAdminHeaders(),
          body: JSON.stringify({ action: "execute_full_engineering_task", task }),
        });
        const d = await r.json();
        if (st) {
          st.textContent = d.ok
            ? `✅ ${d.summaryAr}${d.apkPath ? " • APK: " + d.apkPath : ""}`
            : `❌ ${d.error || "تعذر التنفيذ"}`;
        }
        if (d.ok && inp) inp.value = "";
      } catch (err) {
        if (st) st.textContent = `❌ ${err.message}`;
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "⚡ نفّذ فوراً"; }
      }
    }

    async function triggerDirectApkBuild() {
      const st = document.getElementById("crmOneClickTaskStatus");
      if (st) { st.style.display = "block"; st.textContent = "📱 جاري تشغيل محرك Flutter لبناء Mr-Joker-App.apk على سطح المكتب..."; }
      try {
        const r = await fetch("/api/joker-flutter", {
          method: "POST",
          headers: await getCrmAdminHeaders(),
          body: JSON.stringify({ action: "build_flutter_app_now", appTitle: "Mr. Joker AI", stream: false }),
        });
        const d = await r.json();
        if (st) st.textContent = d.ok ? `✅ تم البناء: ${d.apkPath || d.projectDir}` : `❌ ${d.error || "فشل البناء"}`;
      } catch (err) {
        if (st) st.textContent = `❌ ${err.message}`;
      }
    }

    function openQuickLauncherModal() {
      let m = document.getElementById("crmQuickLauncherModal");
      if (m) m.remove();
      m = document.createElement("div");
      m.id = "crmQuickLauncherModal";
      m.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,0.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;";
      m.innerHTML = `
        <div style="width:min(540px,94vw);background:#0b1328;border:1.5px solid rgba(34,211,238,0.45);border-radius:20px;padding:20px;color:#f8fafc;display:grid;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="color:#67e8f9;font-size:1rem;">🚀 مركز المهام الفورية (ضغطة واحدة)</strong>
            <button type="button" onclick="document.getElementById('crmQuickLauncherModal').remove()" style="background:rgba(239,68,68,0.2);color:#fca5a5;border:1px solid rgba(248,113,113,0.4);border-radius:8px;padding:4px 10px;cursor:pointer;">✕</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
            <button type="button" class="btn btn-outline" onclick="document.getElementById('crmQuickLauncherModal').remove(); window.MrJokerLiveEngine?.openWhatsAppInboxModal?.(true);">🖼️ رفع صورة تصميم</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('crmQuickLauncherModal').remove(); window.MrJokerLiveEngine?.openWhatsAppInboxModal?.(false);">📥 استلام صورة واتساب</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('crmQuickLauncherModal').remove(); window.MrJokerLiveEngine?.openVoiceprintPanel?.(false);">🔐 بصمة صوتي</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('crmQuickLauncherModal').remove(); triggerDirectApkBuild();">📱 بناء تطبيق APK</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('crmQuickLauncherModal').remove(); openAddProjectModal();">+ مشروع جديد</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('crmQuickLauncherModal').remove(); openAddTicketModal();">+ تذكرة دعم</button>
          </div>
        </div>
      `;
      document.body.appendChild(m);
    }
  