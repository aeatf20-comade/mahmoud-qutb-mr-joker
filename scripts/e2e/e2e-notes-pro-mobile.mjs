import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const EV = path.join(process.env.TEMP || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
fs.mkdirSync(EV, { recursive: true });
const UD = path.join(EV, "electron-mobile-" + Date.now());
fs.mkdirSync(UD, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(ELECTRON, [
  "--remote-debugging-port=9340",
  "--user-data-dir=" + UD,
  "--window-size=390,844",
  "--no-sandbox",
  "--disable-gpu",
  "--headless=new",
  ".",
], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: "ignore" });

try {
  let wsUrl;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch("http://127.0.0.1:9340/json/version");
      if (r.ok) { wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(500);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 1, sessionId = null;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = id++;
    const msg = { id: mid, method, params };
    if (sessionId) msg.sessionId = sessionId;
    pending.set(mid, res);
    ws.send(JSON.stringify(msg));
  });
  await send("Target.enable");
  const targets = (await send("Target.getTargets")).result.targetInfos;
  const page = targets.find((t) => t.type === "page");
  sessionId = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
  await send("Page.enable");
  await send("Runtime.enable");
  for (let i = 0; i < 25; i++) {
    const h = await send("Runtime.evaluate", { expression: "location.href", returnByValue: true });
    const href = h.result?.result?.value || "";
    if (String(href).includes("/crm") || String(href).includes("offline.html")) break;
    await sleep(300);
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: "http://127.0.0.1:3000/projects/notes-pro/index.html" });
  for (let i = 0; i < 20; i++) {
    const rdy = await send("Runtime.evaluate", { expression: "location.href.includes('notes-pro') && document.readyState === 'complete'", returnByValue: true });
    if (rdy.result?.result?.value === true) break;
    await sleep(300);
  }
  await sleep(600);
  const overflow = await send("Runtime.evaluate", {
    expression: "({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflow: document.documentElement.scrollWidth > window.innerWidth })",
    returnByValue: true,
  });
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const out = path.join(EV, "notes-ui-07-mobile-390.png");
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log("MOBILE_OUT:", out, "METRICS:", JSON.stringify(overflow.result?.result?.value));
  ws.close();
} finally {
  proc.kill();
}
