// Electron CDP test - flat protocol with sessionId at top level
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const TMP_USER_DATA = path.join("C:/Users/Hp/AppData/Local/Temp/opencode", `electron-user-data-${Date.now()}`);
const PORT = 9333;

const screenshots = [];

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function screenshotPath(name) {
  const p = path.join("C:/Users/Hp/AppData/Local/Temp/opencode", `e2e-${name}-${Date.now()}.png`);
  screenshots.push(p);
  return p;
}

class CdpFlat {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.pending = new Map();
    this.nextId = 1;
    this.sessionId = null;
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.id !== undefined) {
            const p = this.pending.get(msg.id);
            if (p) { p.resolve(msg); this.pending.delete(msg.id); }
          }
        } catch (_) {}
      };
    });
  }
  send(method, params = {}) {
    const msg = { id: this.nextId++, method, params };
    if (this.sessionId) msg.sessionId = this.sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(msg.id, { resolve, reject });
      this.ws.send(JSON.stringify(msg));
      setTimeout(() => { if (this.pending.has(msg.id)) { this.pending.delete(msg.id); reject(new Error("timeout: " + method)); } }, 25000);
    });
  }
  close() { if (this.ws) this.ws.close(); }
}

async function startElectronHeadless() {
  fs.mkdirSync(TMP_USER_DATA, { recursive: true });
  const env = { ...process.env, JOKER_TEST: "1", ENGINEER_MODEL: "gemini-3.8-flash" };
  const proc = spawn(ELECTRON, [
    "--remote-debugging-port=" + PORT,
    "--user-data-dir=" + TMP_USER_DATA,
    "--no-sandbox",
    "--headless=new",
    ".",
  ], { cwd: DESKTOP, env, stdio: ["pipe", "pipe", "pipe"] });

  proc.stdout.on("data", d => console.log("[ELECTRON]", d.toString().trim()));
  proc.stderr.on("data", d => console.log("[ELECTRON-ERR]", d.toString().trim()));

  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/json/version`);
      if (res.ok) {
        const info = await res.json();
        console.log("CDP available:", info.webSocketDebuggerUrl);
        return { proc, cdpWsUrl: info.webSocketDebuggerUrl };
      }
    } catch (_) {}
    await sleep(1000);
  }
  throw new Error("Electron CDP did not become available");
}

async function takeScreenshot(cdp, name) {
  const p = screenshotPath(name);
  const res = await cdp.send("Page.captureScreenshot", { format: "png" });
  const buf = Buffer.from(res.result.data, "base64");
  fs.writeFileSync(p, buf);
  console.log(`[SCREENSHOT] ${name} -> ${p}`);
  return p;
}

async function main() {
  console.log("Starting Electron headless...");
  const { proc, cdpWsUrl } = await startElectronHeadless();
  console.log("Electron started, PID:", proc.pid);

  const cdp = new CdpFlat(cdpWsUrl);
  await cdp.connect();
  console.log("CDP WebSocket connected");

  await cdp.send("Target.enable");
  await sleep(1000);

  const targetsRes = await cdp.send("Target.getTargets");
  const targets = targetsRes.result.targetInfos;
  console.log("Targets:", targets.length);
  const pageTarget = targets.find(t => t.type === "page");
  if (!pageTarget) throw new Error("No page target found");
  console.log("Page target:", pageTarget.targetId, pageTarget.url);

  const attachRes = await cdp.send("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true });
  cdp.sessionId = attachRes.result.sessionId;
  console.log("Session ID:", cdp.sessionId);

  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.navigate", { url: "http://localhost:3000/command-center" });
  // Wait for page to load
  for (let i = 0; i < 30; i++) {
    const state = await cdp.send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true });
    if (state.result.result.value === "complete") break;
    await sleep(1000);
  }
  await sleep(2000);
  await takeScreenshot(cdp, "01-command-center-loaded");

  // Helper to type into an element via Runtime.evaluate
  async function typeInto(selector, text) {
    // Check element exists
    for (let i = 0; i < 10; i++) {
      const check = await cdp.send("Runtime.evaluate", {
        expression: `!!document.getElementById("${selector.replace(/#/, "")}")`,
        returnByValue: true,
      });
      if (check.result.result.value === true) break;
      await sleep(1000);
    }
    await cdp.send("Runtime.evaluate", {
      expression: `
        const el = document.getElementById("${selector.replace(/#/, "")}");
        el.value = ${JSON.stringify(text)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      `,
    });
  }

  async function click(selector) {
    for (let i = 0; i < 10; i++) {
      const check = await cdp.send("Runtime.evaluate", {
        expression: `!!document.getElementById("${selector.replace(/#/, "")}")`,
        returnByValue: true,
      });
      if (check.result.result.value === true) break;
      await sleep(1000);
    }
    await cdp.send("Runtime.evaluate", {
      expression: `
        document.getElementById("${selector.replace(/#/, "")}").click();
      `,
    });
  }

  // Test A: Arabic edit on landing.html
  console.log("=== TEST A: Arabic edit on landing.html ===");
  await typeInto("#ccUnifiedPrompt", "غيّر عنوان الصفحة الرئيسية في landing.html إلى: أهلاً بك");
  await sleep(1000);
  await click("#ccSendBtn");
  await sleep(5000);
  await takeScreenshot(cdp, "02-test-a-sent");

  await sleep(15000);
  await takeScreenshot(cdp, "03-test-a-completed");

  // Test B: Pricing calculation
  console.log("=== TEST B: Pricing calculation ===");
  await typeInto("#ccUnifiedPrompt", "احسب تسعير مشروع 100 ساعة بسعر 200 وتكاليف 6000 وهامش 35%");
  await sleep(1000);
  await click("#ccSendBtn");
  await sleep(3000);
  await takeScreenshot(cdp, "04-test-b-during-calc");

  await sleep(15000);
  await takeScreenshot(cdp, "05-test-b-after-calc");

  // Test C: Build todo-pro
  console.log("=== TEST C: Build todo-pro ===");
  await typeInto("#ccUnifiedPrompt", "ابنِ todo-pro: إضافة وتعديل وحذف وتصفية مهام مع حفظ محلي وresponsive واختبارات");
  await sleep(1000);
  await click("#ccSendBtn");
  await sleep(5000);
  await takeScreenshot(cdp, "06-test-c-sent");

  await sleep(45000);
  await takeScreenshot(cdp, "07-test-c-completed");

  console.log("=== All tests completed ===");
  console.log("Screenshots:", screenshots.join("\n"));

  cdp.close();
  proc.kill();
}

main().catch(e => {
  console.error("E2E ERROR:", e);
  process.exit(1);
});
