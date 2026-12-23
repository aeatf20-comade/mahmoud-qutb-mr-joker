const { app, BrowserWindow, Menu, shell, session, ipcMain, globalShortcut } = require("electron");
const path = require("node:path");
const http = require("node:http");
const https = require("node:https");
const { spawn } = require("node:child_process");

// السماح بتشغيل الصوت والمايكروفون تلقائياً فور فتح البرنامج (وضع Hands-Free الكامل بدون انتظار نقرة)
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");

const CLOUD_ORIGIN = "https://mahmoud-qutb.vercel.app";
const LOCAL_ORIGIN = "http://127.0.0.1:3000";

let mainWindow = null;
let whatsappWindow = null;

function openWhatsAppBridgeWindow() {
  if (whatsappWindow && !whatsappWindow.isDestroyed()) {
    if (whatsappWindow.isMinimized()) whatsappWindow.restore();
    whatsappWindow.show();
    whatsappWindow.focus();
    return whatsappWindow;
  }
  whatsappWindow = new BrowserWindow({
    width: 1120,
    height: 780,
    title: "WhatsApp Web Bridge — Mr. Joker Image & Command Receiver",
    backgroundColor: "#0b141a",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      partition: "persist:whatsapp",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // استخدام User-Agent متوافق مع Chrome الحديث لتشغيل WhatsApp Web بدون تحذير تحديث المتصفح
  const chromeUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";
  whatsappWindow.webContents.setUserAgent(chromeUA);
  whatsappWindow.loadURL("https://web.whatsapp.com/");
  whatsappWindow.on("closed", () => {
    whatsappWindow = null;
  });
  return whatsappWindow;
}

async function grabLatestWhatsAppImageFromWindow() {
  if (!whatsappWindow || whatsappWindow.isDestroyed()) {
    return {
      ok: false,
      needsOpen: true,
      error: "نافذة واتساب ويب المدمجة غير مفتوحة بعد — افتحها أولاً وافتح شات Message yourself (+20 11 46132295 (You)).",
    };
  }
  const extractScript = `
    (async () => {
      try {
        const main = document.querySelector("#main");
        if (!main) {
          return { ok: false, error: "لا يوجد شات مفتوح حالياً في واتساب ويب — افتح شات Message yourself (+20 11 46132295 (You)) أولاً." };
        }
        const headerEl = main.querySelector("header");
        const chatTitle = (headerEl ? headerEl.innerText : "").replace(/\\s+/g, " ").trim().slice(0, 140);
        const isSelfChat = /\\(You\\)|11\\s*4613\\s*2295|46132295|أنت|نفسك/i.test(chatTitle);

        // البحث في أحدث الرسائل سواء كانت message-in أو message-out (مهم جداً لشات Message yourself!)
        const msgNodes = Array.from(main.querySelectorAll(".message-in, .message-out, [data-id]"));
        let bestImg = null;
        let bestClass = "message-out";

        const isValidDesignImg = (img) => {
          if (!img) return false;
          const src = img.getAttribute("src") || img.src || "";
          if (!src.startsWith("blob:") && !src.startsWith("data:image")) return false;
          const rect = img.getBoundingClientRect();
          const w = img.naturalWidth || rect.width || 0;
          const h = img.naturalHeight || rect.height || 0;
          return w >= 64 && h >= 64;
        };

        for (let i = msgNodes.length - 1; i >= 0; i--) {
          const node = msgNodes[i];
          const imgs = Array.from(node.querySelectorAll('img[src^="blob:"], img[src^="data:"]'));
          for (let j = imgs.length - 1; j >= 0; j--) {
            if (isValidDesignImg(imgs[j])) {
              bestImg = imgs[j];
              bestClass = node.classList.contains("message-out")
                ? "message-out"
                : node.classList.contains("message-in")
                  ? "message-in"
                  : (node.closest(".message-out") ? "message-out" : "message-in");
              break;
            }
          }
          if (bestImg) break;
        }

        // مسار احتياطي عام داخل #main لو واتساب غيّر أسماء الكلاسات
        if (!bestImg) {
          const allImgs = Array.from(main.querySelectorAll('img[src^="blob:"], img[src^="data:"]'));
          for (let i = allImgs.length - 1; i >= 0; i--) {
            if (isValidDesignImg(allImgs[i])) {
              bestImg = allImgs[i];
              bestClass = bestImg.closest(".message-out") ? "message-out" : "message-in";
              break;
            }
          }
        }

        if (!bestImg) {
          return { ok: false, chatTitle, isSelfChat, error: "لم أجد صورة محمّلة داخل #main في الشات المفتوح حالياً (message-in / message-out)." };
        }

        // استخراج آخر نص/تعليق مرافق في الشات
        let caption = "";
        try {
          const texts = Array.from(main.querySelectorAll("span.selectable-text")).map((el) => (el.innerText || "").trim()).filter(Boolean);
          if (texts.length) caption = texts[texts.length - 1].slice(0, 600);
        } catch (_) {}

        const src = bestImg.src;
        let dataUrl = "";
        let mimeType = "image/jpeg";

        if (src.startsWith("data:image")) {
          dataUrl = src;
          const mm = src.match(/^data:(image\\/[a-zA-Z0-9.+-]+);base64,/);
          if (mm) mimeType = mm[1];
        } else if (src.startsWith("blob:")) {
          try {
            const resp = await fetch(src);
            const blob = await resp.blob();
            mimeType = blob.type || "image/jpeg";
            dataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(String(reader.result || ""));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          } catch (_) {
            const c = document.createElement("canvas");
            c.width = bestImg.naturalWidth || bestImg.width || 800;
            c.height = bestImg.naturalHeight || bestImg.height || 600;
            const ctx = c.getContext("2d");
            ctx.drawImage(bestImg, 0, 0, c.width, c.height);
            dataUrl = c.toDataURL("image/jpeg", 0.92);
            mimeType = "image/jpeg";
          }
        }

        if (!dataUrl) {
          return { ok: false, error: "تعذر تحويل رابط الصورة blob إلى Base64." };
        }

        return {
          ok: true,
          chatTitle,
          isSelfChat,
          messageClass: bestClass,
          caption,
          mimeType,
          width: bestImg.naturalWidth || bestImg.width || 0,
          height: bestImg.naturalHeight || bestImg.height || 0,
          imageBase64: dataUrl,
        };
      } catch (e) {
        return { ok: false, error: String(e && e.message ? e.message : e) };
      }
    })();
  `;

  const extracted = await whatsappWindow.webContents.executeJavaScript(extractScript, true);
  if (!extracted || !extracted.ok) return extracted || { ok: false, error: "فشل استخراج الصورة." };

  // حفظ الصورة فوراً في السيرفر المحلي لمستر جوكر
  try {
    await fetch(`${LOCAL_ORIGIN}/api/joker-whatsapp-intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...extracted,
        source: "electron-whatsapp-bridge",
      }),
    });
  } catch (_) {}

  return extracted;
}

let devServerProcess = null;

function startDevServer() {
  return new Promise((resolve) => {
    const packagedRoot = process.resourcesPath && app.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, "..");
    const serverPath = path.join(packagedRoot, "dev-server.mjs");
    console.log("[Mr. Joker Desktop] Starting local dev server:", serverPath);
    devServerProcess = spawn(process.execPath, [serverPath], {
      cwd: packagedRoot,
      stdio: ["ignore", "pipe", "pipe"],
      // Electron's binary must run as plain Node for the child dev server.
      env: { ...process.env, LOCAL_DEV_SERVER: "1", ELECTRON_RUN_AS_NODE: "1" },
    });
    devServerProcess.stdout.on("data", (data) => console.log("[dev-server]", data.toString().trim()));
    devServerProcess.stderr.on("data", (data) => console.error("[dev-server]", data.toString().trim()));
    let settled = false;
    // Wait for server to be ready
    const checkReady = setInterval(async () => {
      if (settled) return;
      if (await checkUrlReachable(`${LOCAL_ORIGIN}/`, 1000)) {
        settled = true;
        clearInterval(checkReady);
        clearTimeout(startupTimeout);
        console.log("[Mr. Joker Desktop] Local dev server ready at", LOCAL_ORIGIN);
        resolve(true);
      }
    }, 500);
    // Timeout after 15 seconds
    const startupTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      clearInterval(checkReady);
      console.error("[Mr. Joker Desktop] Dev server failed to start in time");
      resolve(false);
    }, 15000);
  });
}

function checkUrlReachable(urlStr, timeoutMs = 4500) {
  return new Promise((resolve) => {
    const mod = urlStr.startsWith("https:") ? https : http;
    const req = mod.get(urlStr, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
  });
}

async function resolveTargetUrl(route = "/crm") {
  // الأولوية المطلقة للسيرفر المحلي (localhost:3000) لضمان أحدث نسخة وصلاحيات كاملة وبصمة الصوت
  const localUrl = `${LOCAL_ORIGIN}${route}`;
  if (await checkUrlReachable(`${LOCAL_ORIGIN}/`, 1800)) {
    return localUrl;
  }
  // لو السيرفر المحلي مش متاح، شغّله تلقائياً
  console.log("[Mr. Joker Desktop] Local server not reachable, attempting to start dev-server.mjs...");
  const started = await startDevServer();
  if (started && await checkUrlReachable(`${LOCAL_ORIGIN}/`, 2000)) {
    console.log("[Mr. Joker Desktop] Local dev server started successfully");
    return localUrl;
  }
  console.warn("[Mr. Joker Desktop] Failed to start local dev server, falling back to cloud");
  const cloudUrl = `${CLOUD_ORIGIN}${route}`;
  if (await checkUrlReachable(`${CLOUD_ORIGIN}/api/joker-brain`, 4500)) {
    return cloudUrl;
  }
  return null;
}

function isInternalAppUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    return (
      u.origin === CLOUD_ORIGIN ||
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1"
    );
  } catch (_) {
    return false;
  }
}

let isCloudMode = false;

async function loadAppRoute(route = "/crm") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  // مسح الكاش القديم وServiceWorker مع الإبقاء على localStorage (تسجيل الدخول) لضمان تحميل أحدث نسخة دائماً!
  try {
    await session.defaultSession.clearCache();
    await session.defaultSession.clearStorageData({ storages: ["serviceworkers", "cachestorage"] });
  } catch (_) {}
  const target = await resolveTargetUrl(route);
  if (target) {
    const sep = target.includes("?") ? "&" : "?";
    const isCloud = target.startsWith(CLOUD_ORIGIN);
    isCloudMode = isCloud;
    mainWindow.loadURL(`${target}${sep}desktop_fresh=${Date.now()}&cloud_mode=${isCloud ? 1 : 0}`);
    if (isCloud) {
      // Inject cloud mode banner after load
      mainWindow.webContents.once("did-finish-load", () => {
        injectCloudModeBanner();
      });
    }
  } else {
    mainWindow.loadFile(path.join(__dirname, "offline.html"));
  }
}

function injectCloudModeBanner() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bannerScript = `
    (function() {
      if (document.getElementById('joker-cloud-banner')) return;
      const banner = document.createElement('div');
      banner.id = 'joker-cloud-banner';
      banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:linear-gradient(90deg,#b91c1c,#ef4444);color:#fff;padding:12px 20px;text-align:center;font-weight:800;font-size:14px;font-family:system-ui,sans-serif;box-shadow:0 4px 20px rgba(239,68,68,0.4);';
      banner.innerHTML = '☁️ وضع السحابة: بدون تنفيذ — الأوامر البنائية والتعديلات معطلة. للتشغيل الفعلي، افتح التطبيق على نفس شبكة اللابتوب أو شغّل السيرفر المحلي.';
      document.body.appendChild(banner);
      // Add top margin to body to not hide content
      document.body.style.paddingTop = '48px';
    })();
  `;
  mainWindow.webContents.executeJavaScript(bannerScript).catch(() => {});
}

function buildAppMenu() {
  const template = [
    {
      label: "🃏 Mr. Joker",
      submenu: [
        { label: "⚡ مركز القيادة الموحّد (محلي)", click: () => mainWindow?.loadURL(`${LOCAL_ORIGIN}/command-center`) },
        { label: "📊 لوحة تحكم الـ CRM (محلي)", click: () => mainWindow?.loadURL(`${LOCAL_ORIGIN}/crm`) },
        { label: "🌐 الموقع الرئيسي (محلي)", click: () => mainWindow?.loadURL(`${LOCAL_ORIGIN}/`) },
        { label: "🚀 صفحة الهبوط (محلي)", click: () => mainWindow?.loadURL(`${LOCAL_ORIGIN}/landing`) },
        { type: "separator" },
        { label: "💬 فتح واتساب ويب (استلام الصور والأوامر)", click: () => openWhatsAppBridgeWindow() },
        {
          label: "📥 استلام أحدث صورة من واتساب ويب الآن",
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.executeJavaScript("window.MrJokerLiveEngine && window.MrJokerLiveEngine.receiveWhatsAppImage && window.MrJokerLiveEngine.receiveWhatsAppImage()").catch(() => {});
            }
          },
        },
        { type: "separator" },
        { label: "☁️ السيرفر السحابي الاحتياطي (Vercel)", click: () => mainWindow?.loadURL(`${CLOUD_ORIGIN}/crm`) },
        { label: "🔄 تحديث وتجاهل الكاش (F5)", accelerator: "F5", click: () => mainWindow?.webContents.reloadIgnoringCache() },
        { label: "🔄 إعادة تحميل كاملة (Ctrl+R)", accelerator: "CommandOrControl+R", click: () => mainWindow?.webContents.reloadIgnoringCache() },
        { label: "🔄 إعادة تحميل قسرية (Ctrl+Shift+R)", accelerator: "CommandOrControl+Shift+R", click: () => mainWindow?.webContents.reloadIgnoringCache() },
        { type: "separator" },
        { label: "🚪 خروج نهائي", accelerator: "Alt+F4", click: () => app.quit() },
      ],
    },
    {
      label: "تحرير",
      submenu: [
        { role: "undo", label: "تراجع" },
        { role: "redo", label: "إعادة" },
        { type: "separator" },
        { role: "cut", label: "قص" },
        { role: "copy", label: "نسخ" },
        { role: "paste", label: "لصق" },
        { role: "selectAll", label: "تحديد الكل" },
      ],
    },
    {
      label: "عرض",
      submenu: [
        { role: "zoomIn", label: "تكبير" },
        { role: "zoomOut", label: "تصغير" },
        { role: "resetZoom", label: "الحجم الافتراضي" },
        { type: "separator" },
        { role: "togglefullscreen", label: "ملء الشاشة" },
        { role: "toggleDevTools", label: "أدوات المطور (DevTools)" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const iconPath = path.join(__dirname, "icon.png");
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: "Mr. Joker AI — Mahmoud Qutb CRM",
    backgroundColor: "#050b16",
    icon: iconPath,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  // السماح بالمايكروفون والصوت لمستر جوكر تلقائياً داخل تطبيق سطح المكتب
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = ["media", "microphone", "audioCapture", "notifications", "clipboard-read", "clipboard-sanitized-write"];
    callback(allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    return ["media", "microphone", "audioCapture", "notifications"].includes(permission);
  });

  // فتح الروابط الخارجية (واتساب، زوم، فيسبوك) في المتصفح الافتراضي
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalAppUrl(url)) {
      return { action: "allow" };
    }
    shell.openExternal(url).catch(() => {});
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isInternalAppUrl(url) && !url.startsWith("file://")) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  mainWindow.webContents.on("did-fail-load", (_e, code, _desc, validatedURL) => {
    if (code === -3) return; // aborted navigation
    if (validatedURL && validatedURL.startsWith(CLOUD_ORIGIN)) {
      loadAppRoute("/crm");
    }
  });

  // تفعيل اختصارات التحديث F5 و Ctrl+R و Ctrl+Shift+R داخل النافذة (يدعم لوحة المفاتيح العربية والإنجليزية!)
  const triggerHardReload = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reloadIgnoringCache();
    }
  };

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const key = String(input.key || "").toLowerCase();
    const code = String(input.code || "");
    const isF5 = code === "F5" || key === "f5";
    const isCtrlR = (input.control || input.meta) && (code === "KeyR" || key === "r" || key === "ق");
    if (isF5 || isCtrlR) {
      event.preventDefault();
      triggerHardReload();
    }
  });

  // تسجيل الاختصارات أثناء التركيز على النافذة لضمان عملها حتى داخل الإطارات المدمجة (iframes)
  const registerFocusShortcuts = () => {
    try {
      globalShortcut.register("F5", triggerHardReload);
      globalShortcut.register("CommandOrControl+R", triggerHardReload);
      globalShortcut.register("CommandOrControl+Shift+R", triggerHardReload);
    } catch (_) {}
  };
  const unregisterFocusShortcuts = () => {
    try {
      globalShortcut.unregister("F5");
      globalShortcut.unregister("CommandOrControl+R");
      globalShortcut.unregister("CommandOrControl+Shift+R");
    } catch (_) {}
  };
  mainWindow.on("focus", registerFocusShortcuts);
  mainWindow.on("blur", unregisterFocusShortcuts);
  mainWindow.on("closed", unregisterFocusShortcuts);

  // إغلاق النافذة (X) يقفل البرنامج بالكامل فوراً بدون البقاء في الخلفية أو System Tray
  mainWindow.on("close", () => {
    mainWindow = null;
    app.quit();
  });

  loadAppRoute("/crm");
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    ipcMain.handle("joker:open-whatsapp", () => {
      openWhatsAppBridgeWindow();
      return { ok: true };
    });
    ipcMain.handle("joker:grab-whatsapp-image", async () => {
      return await grabLatestWhatsAppImageFromWindow();
    });
    ipcMain.handle("joker:hard-reload", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.reloadIgnoringCache();
      }
      return { ok: true };
    });
    buildAppMenu();
    createWindow();
  });

  app.on("window-all-closed", () => {
    // Clean up dev server process
    if (devServerProcess) {
      console.log("[Mr. Joker Desktop] Stopping local dev server...");
      devServerProcess.kill();
      devServerProcess = null;
    }
    app.quit();
  });
}
