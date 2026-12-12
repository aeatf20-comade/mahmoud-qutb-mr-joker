
    (async function loadActiveEngineerPreviewContext() {
      try {
        const r = await fetch("/api/joker-engineer?action=context");
        const d = await r.json();
        const url = d?.projectContext?.previewUrl;
        const slug = d?.projectContext?.activeSlug;
        if (url) {
          const fr = document.getElementById("jokerEngPreviewFrame");
          const bdg = document.getElementById("jokerEngActiveUrlBadge");
          const lnk = document.getElementById("jokerEngOpenLiveLink");
          if (fr && !fr.getAttribute("src")) fr.src = url;
          if (bdg) bdg.textContent = `📁 المشروع النشط: ${slug || url}`;
          if (lnk) { lnk.href = url; lnk.style.display = "inline-block"; }
        }
      } catch (_) {}
    })();
  