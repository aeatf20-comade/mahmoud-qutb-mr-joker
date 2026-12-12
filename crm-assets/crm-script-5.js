
    let deferredPwaPrompt = null;
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPwaPrompt = e;
      const btn = document.getElementById("pwaInstallBtn");
      if (btn) btn.classList.remove("hidden");
    });
    window.addEventListener("appinstalled", () => {
      deferredPwaPrompt = null;
      const btn = document.getElementById("pwaInstallBtn");
      if (btn) btn.classList.add("hidden");
    });
    async function triggerPwaInstall() {
      if (!deferredPwaPrompt) return;
      deferredPwaPrompt.prompt();
      await deferredPwaPrompt.userChoice.catch(() => {});
      deferredPwaPrompt = null;
      const btn = document.getElementById("pwaInstallBtn");
      if (btn) btn.classList.add("hidden");
    }
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  