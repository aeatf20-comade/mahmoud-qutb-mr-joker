// Electron CDP E2E Verification: Phase D (broken HTML edit -> lightweight check fail -> automatic rollback + UI reason + empty git diff)
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const EV = path.join(process.env.TEMP || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
fs.mkdirSync(EV, { recursive: true });
const UD = path.join(EV, "electron-d-" + Date.now());
fs.mkdirSync(UD, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const landingPath = path.join(ROOT, "landing.html");
const beforeHash = crypto.createHash("sha256").update(fs.readFileSync(landingPath)).digest("hex");

const proc = spawn(ELECTRON, [
  "--remote-debugging-port=9342",
  "--user-data-dir=" + UD,
  "--window-size=1280,860",
  "--no-sandbox",
  "--headless=new",
  ".",
], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: "ignore" });

try {
  let wsUrl;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch("http://127.0.0.1:9342/json/version");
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
  await send("Page.navigate", { url: "http://127.0.0.1:3000/command-center" });
  await sleep(2800);

  // Send broken HTML (broken inline <script>) into landing.html through command-center UI
  await send("Runtime.evaluate", {
    expression: `(() => {
      if (typeof setUnifiedProject === 'function') setUnifiedProject('main-website', true);
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = 'landing.html:\\n  <div id="d-broken-html"><script>const broken = ;</script></div>';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`,
  });
  await sleep(2500);

  const dBody = await send("Runtime.evaluate", { expression: "(document.getElementById('ccChatStream')?.innerText || document.body.innerText)", returnByValue: true });
  const dShot = await send("Page.captureScreenshot", { format: "png" });
  const dOut = path.join(EV, "d-01-broken-html-rollback.png");
  fs.writeFileSync(dOut, Buffer.from(dShot.result.data, "base64"));

  const dText = dBody.result?.result?.value || "";
  const afterHash = crypto.createHash("sha256").update(fs.readFileSync(landingPath)).digest("hex");
  const gitDiff = execFileSync("git", ["diff", "--", "landing.html"], { cwd: ROOT, encoding: "utf8" }).trim();
  const hasRollbackMsg = dText.includes("تم التراجع عن التعديل تلقائياً") && dText.includes("Rollback");
  const noSilent502 = !dText.includes("HTTP 502");

  console.log("D_SHOT:", dOut);
  console.log("D_ROLLBACK_VISIBLE:", hasRollbackMsg, "NO_502:", noSilent502);
  console.log("D_HASH_EQUAL:", beforeHash === afterHash, "GIT_DIFF_LEN:", gitDiff.length);
  if (!hasRollbackMsg || !noSilent502 || beforeHash !== afterHash || gitDiff.length !== 0) {
    throw new Error("Phase D failed: " + JSON.stringify({ hasRollbackMsg, noSilent502, hashEq: beforeHash === afterHash, gitDiffLen: gitDiff.length, tail: dText.slice(-500) }));
  }

  ws.close();
  console.log("PHASE_D_ALL_PASS");
} finally {
  proc.kill();
}
