import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const EV = path.join(process.env.TEMP || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
fs.mkdirSync(EV, { recursive: true });
const UD = path.join(EV, "electron-mobile-fresh-" + Date.now());
fs.mkdirSync(UD, { recursive: true });
const PORT = 9358;
const URL_NOTES = "http://127.0.0.1:3000/projects/notes-pro-7nsh/index.html";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const bootFile = path.join(UD, "boot.cjs");
fs.writeFileSync(
  bootFile,
  `const {app,BrowserWindow}=require('electron');app.disableHardwareAcceleration();app.whenReady().then(()=>{const w=new BrowserWindow({width:390,height:844,useContentSize:true,show:false,webPreferences:{offscreen:true}});w.loadURL(${JSON.stringify(URL_NOTES)});});`,
);

const proc = spawn(ELECTRON, [
  `--remote-debugging-port=${PORT}`,
  "--user-data-dir=" + UD,
  "--no-sandbox",
  bootFile,
], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: "ignore" });

try {
  let pageWsUrl;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === "page" && t.url.includes("notes-pro") && t.webSocketDebuggerUrl);
        if (page) { pageWsUrl = page.webSocketDebuggerUrl; break; }
      }
    } catch (_) {}
    await sleep(300);
  }
  if (!pageWsUrl) throw new Error("Electron mobile CDP target not ready");
  const ws = new WebSocket(pageWsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 1;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = id++;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
    setTimeout(() => { if (pending.has(mid)) { pending.delete(mid); rej(new Error("CDP timeout: " + method)); } }, 15000);
  });

  await send("Page.enable");
  await send("Runtime.enable");
  await sleep(1000);
  const overflow = await send("Runtime.evaluate", {
    expression: "({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflow: document.documentElement.scrollWidth > window.innerWidth })",
    returnByValue: true,
  });
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const out = path.join(EV, "notes-fresh-07-mobile-390.png");
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log("MOBILE_FRESH_OUT:", out, "METRICS:", JSON.stringify(overflow.result?.result?.value));
  ws.close();
} finally {
  proc.kill();
}
