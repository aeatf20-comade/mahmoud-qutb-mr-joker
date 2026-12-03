const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("MR_JOKER_DESKTOP", {
  isDesktop: true,
  platform: process.platform,
  version: "1.0.0",
});
