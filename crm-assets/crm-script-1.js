
    // Electron-Safe Global Override for window.prompt & window.confirm (prevents "prompt() is not supported" crashes)
    (function () {
      const nativePrompt = typeof window.prompt === "function" ? window.prompt.bind(window) : null;
      const nativeConfirm = typeof window.confirm === "function" ? window.confirm.bind(window) : null;
      const isElectron = /Electron/i.test(navigator.userAgent || "");
      window.prompt = function (msg, defVal) {
        if (!isElectron && nativePrompt) {
          try { return nativePrompt(msg, defVal); } catch (_) {}
        }
        if (typeof window.jokerCustomPrompt === "function") {
          window.jokerCustomPrompt(String(msg || "أدخل القيمة:"), String(defVal ?? ""));
        }
        return defVal !== undefined ? String(defVal) : "";
      };
      window.confirm = function (msg) {
        if (!isElectron && nativeConfirm) {
          try { return nativeConfirm(msg); } catch (_) {}
        }
        return true;
      };
    })();
  