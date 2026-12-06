const { app, BrowserWindow, Menu, shell, session } = require("electron");
const path = require("node:path");
const http = require("node:http");
const https = require("node:https");

// السماح بتشغيل الصوت والمايكروفون تلقائياً فور فتح البرنامج (وضع Hands-Free الكامل بدون انتظار نقرة)
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");

const CLOUD_ORIGIN = "https://mahmoud-qutb-systems.vercel.app";
const LOCAL_ORIGIN = "http://127.0.0.1:3000";

let mainWindow = null;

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
    mainWindow.loadURL(`${target}${sep}desktop_fresh=${Date.now()}`);
  } else {
    mainWindow.loadFile(path.join(__dirname, "offline.html"));
  }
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
        { label: "☁️ السيرفر السحابي الاحتياطي (Vercel)", click: () => mainWindow?.loadURL(`${CLOUD_ORIGIN}/crm`) },
        { label: "🔄 تحديث وجلب آخر نسخة", accelerator: "F5", click: () => mainWindow?.webContents.reloadIgnoringCache() },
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
    buildAppMenu();
    createWindow();
  });

  app.on("window-all-closed", () => {
    app.quit();
  });
}
