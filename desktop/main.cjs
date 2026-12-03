const { app, BrowserWindow, Menu, Tray, shell, session, nativeImage } = require("electron");
const path = require("node:path");
const http = require("node:http");
const https = require("node:https");

// السماح بتشغيل الصوت والمايكروفون تلقائياً فور فتح البرنامج (وضع Hands-Free الكامل بدون انتظار نقرة)
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");

const CLOUD_ORIGIN = "https://mahmoud-qutb-systems.vercel.app";
const LOCAL_ORIGIN = "http://127.0.0.1:3000";

let mainWindow = null;
let tray = null;
let isQuitting = false;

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
  const cloudUrl = `${CLOUD_ORIGIN}${route}`;
  if (await checkUrlReachable(`${CLOUD_ORIGIN}/api/joker-brain`, 4500)) {
    return cloudUrl;
  }
  const localUrl = `${LOCAL_ORIGIN}${route}`;
  if (await checkUrlReachable(`${LOCAL_ORIGIN}/`, 1500)) {
    return localUrl;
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

async function loadAppRoute(route = "/crm") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const target = await resolveTargetUrl(route);
  if (target) {
    mainWindow.loadURL(target);
  } else {
    mainWindow.loadFile(path.join(__dirname, "offline.html"));
  }
}

function buildAppMenu() {
  const template = [
    {
      label: "🃏 Mr. Joker",
      submenu: [
        { label: "📊 لوحة تحكم الـ CRM (السيرفر الحي)", click: () => mainWindow?.loadURL(`${CLOUD_ORIGIN}/crm`) },
        { label: "🌐 الموقع الرئيسي (السيرفر الحي)", click: () => mainWindow?.loadURL(`${CLOUD_ORIGIN}/`) },
        { label: "🚀 صفحة الهبوط (Landing)", click: () => mainWindow?.loadURL(`${CLOUD_ORIGIN}/landing`) },
        { type: "separator" },
        { label: "💻 الوضع المحلي (localhost:3000)", click: () => mainWindow?.loadURL(`${LOCAL_ORIGIN}/crm`) },
        { label: "🔄 تحديث وجلب آخر نسخة", accelerator: "F5", click: () => mainWindow?.webContents.reloadIgnoringCache() },
        { type: "separator" },
        { label: "🚪 خروج نهائي", accelerator: "Alt+F4", click: () => { isQuitting = true; app.quit(); } },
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

function createTray() {
  const iconPath = path.join(__dirname, "icon.png");
  const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip("Mr. Joker AI — Mahmoud Qutb CRM");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "فتح Mr. Joker CRM", click: () => { mainWindow?.show(); mainWindow?.focus(); } },
      { label: "تحديث آخر نسخة من السيرفر", click: () => loadAppRoute("/crm") },
      { type: "separator" },
      { label: "خروج نهائي", click: () => { isQuitting = true; app.quit(); } },
    ])
  );
  tray.on("click", () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) mainWindow.focus();
    else mainWindow.show();
  });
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

  mainWindow.on("close", (e) => {
    if (!isQuitting && tray) {
      e.preventDefault();
      mainWindow.hide();
    }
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
    buildAppMenu();
    createWindow();
    createTray();
  });

  app.on("before-quit", () => {
    isQuitting = true;
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
