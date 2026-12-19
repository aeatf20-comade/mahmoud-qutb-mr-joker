// Minimal CDP test - check if Page.captureScreenshot works in Electron headless
import { spawn } from "node:child_process";
import fetch from "node-fetch";

const DESKTOP = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing/desktop";
const ELECTRON = DESKTOP + "/node_modules/electron/dist/electron.exe";
const TMP = "C:/Users/Hp/AppData/Local/Temp/opencode/e2e-minimal-" + Date.now();
const PORT = 9334;

const fs = await import("node:fs");
fs.default.mkdirSync(TMP, { recursive: true });

const env = { ...process.env, JOKER_TEST: "1" };
const proc = spawn(ELECTRON, [
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + TMP,
  "--no-sandbox",
  "--headless=new",
  ".",
], { cwd: DESKTOP, env, stdio: ["pipe", "pipe", "pipe"] });

proc.stdout.on("data", d => console.log("[ELECTRON]", d.toString().trim()));
proc.stderr.on("data", d => console.log("[ELECTRON-ERR]", d.toString().trim()));

let ws = null;
let pending = new Map();
let nextId = 1;

function connect(url) {
  return new Promise((resolve, reject) => {
    ws = new WebSocket(url);
    ws.onopen = () => resolve();
    ws.onerror = (e) => reject(e);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.id !== undefined) {
          const p = pending.get(msg.id);
          if (p) { p.resolve(msg); pending.delete(msg.id); }
        }
      } catch (_) {}
    };
  });
}

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error("timeout: " + method)); } }, 15000);
  });
}

async function main() {
  // Wait for CDP
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/json/version`);
      if (r.ok) {
        const info = await r.json();
        console.log("CDP:", info.webSocketDebuggerUrl);
        await connect(info.webSocketDebuggerUrl);
        break;
      }
    } catch (_) { await new Promise(r => setTimeout(r, 1000)); }
  }

  await send("Target.enable");
  await new Promise(r => setTimeout(r, 1000));

  const targets = (await send("Target.getTargets")).result.targetInfos;
  console.log("Targets:", targets.length);
  const page = targets.find(t => t.type === "page");
  console.log("Page:", page ? page.targetId : "none", page ? page.url : "");

  const attach = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  const sessionId = attach.result.sessionId;
  console.log("Session:", sessionId);

  // Page-scoped send
  const pageSend = (method, params) =>
    send("Target.sendMessageToTarget", { sessionId, message: JSON.stringify({ method, ...params, id: Date.now() }) })
      .then(r => { console.log("RAW RESPONSE for", method, ":", JSON.stringify(r).slice(0, 200)); return r; });

  try {
    await pageSend("Page.enable");
    console.log("Page.enable OK");
  } catch (e) { console.log("Page.enable ERROR:", e.message); }

  try {
    const cap = await pageSend("Page.captureScreenshot", { format: "png" });
    console.log("captureScreenshot result keys:", Object.keys(cap.result || {}));
    if (cap.result && cap.result.data) {
      const buf = Buffer.from(cap.result.data, "base64");
      fs.default.writeFileSync(TMP + "/test-screenshot.png", buf);
      console.log("Screenshot saved:", TMP + "/test-screenshot.png", buf.length, "bytes");
    } else {
      console.log("No screenshot data. Full response:", JSON.stringify(cap).slice(0, 500));
    }
  } catch (e) { console.log("captureScreenshot ERROR:", e.message); }

  ws.close();
  proc.kill();
}

main().catch(e => { console.error("ERROR:", e); process.exit(1); });
