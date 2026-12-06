const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("MR_JOKER_DESKTOP", {
  isDesktop: true,
  platform: process.platform,
  version: "1.2.0",
  openWhatsAppBridge: () => ipcRenderer.invoke("joker:open-whatsapp"),
  grabLatestWhatsAppImage: () => ipcRenderer.invoke("joker:grab-whatsapp-image"),
  hardReload: () => ipcRenderer.invoke("joker:hard-reload"),
});

// مستمع اختصارات التحديث في طبقة العرض (يدعم F5 و Ctrl+R و Ctrl+Shift+R باللغتين العربية والإنجليزية)
window.addEventListener(
  "keydown",
  (e) => {
    const code = String(e.code || "");
    const key = String(e.key || "").toLowerCase();
    const isF5 = code === "F5" || key === "f5";
    const isCtrlR = (e.ctrlKey || e.metaKey) && (code === "KeyR" || key === "r" || key === "ق");
    if (isF5 || isCtrlR) {
      e.preventDefault();
      ipcRenderer.invoke("joker:hard-reload").catch(() => {});
    }
  },
  true
);
