const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("MR_JOKER_DESKTOP", {
  isDesktop: true,
  platform: process.platform,
  version: "1.1.0",
  openWhatsAppBridge: () => ipcRenderer.invoke("joker:open-whatsapp"),
  grabLatestWhatsAppImage: () => ipcRenderer.invoke("joker:grab-whatsapp-image"),
  hardReload: () => ipcRenderer.invoke("joker:hard-reload"),
});
