// Electron CDP E2E Build Test: notes-pro via real command-center UI
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.TEMP || process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-notes-build-${Date.now()}`);
const PORT = 9338;
const NOTES_DIR = path.join(ROOT, "projects", "notes-pro");
const PROMPT = "ابنِ notes-pro: تطبيق ملاحظات بإضافة وتعديل وحذف وبحث وحفظ محلي وتصميم responsive واختبارات";

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_USER_DATA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CdpClient {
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
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
      this.ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.id !== undefined) {
            const p = this.pending.get(msg.id);
            if (p) {
              this.pending.delete(msg.id);
              if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
              else p.resolve(msg);
            }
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
      setTimeout(() => {
        if (this.pending.has(msg.id)) {
          this.pending.delete(msg.id);
          reject(new Error("CDP timeout: " + method));
        }
      }, 60000);
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error("Eval error: " + r.result.exceptionDetails.text);
    return r.result?.result?.value;
  }
  async screenshot(name) {
    const p = path.join(OUT_DIR, `${name}.png`);
    const r = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(p, Buffer.from(r.result.data, "base64"));
    console.log(`[SCREENSHOT] ${name} -> ${p}`);
    return p;
  }
  close() { if (this.ws) this.ws.close(); }
}

async function startElectron() {
  const proc = spawn(ELECTRON, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${TMP_USER_DATA}`,
    "--window-size=1280,860",
    "--no-sandbox",
    "--headless=new",
    ".",
  ], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: ["ignore", "pipe", "pipe"] });

  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return { proc, wsUrl: (await r.json()).webSocketDebuggerUrl };
    } catch (_) {}
    await sleep(700);
  }
  throw new Error("Electron CDP did not become ready");
}

async function main() {
  const startedAt = Date.now();
  const { proc, wsUrl } = await startElectron();
  const cdp = new CdpClient(wsUrl);
  try {
    await cdp.connect();
    await sleep(800);
    const targets = (await cdp.send("Target.getTargets")).result.targetInfos;
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Electron page target");
    cdp.sessionId = (await cdp.send("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true })).result.sessionId;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    await cdp.send("Page.navigate", { url: "http://127.0.0.1:3000/command-center" });
    for (let i = 0; i < 20; i++) {
      const ready = await cdp.eval(`document.readyState`);
      if (ready === "complete") break;
      await sleep(700);
    }
    await sleep(2500);
    await cdp.screenshot("notes-01-cc-loaded");

    // Verify input and button exist
    const hasUi = await cdp.eval(`({
      prompt: !!document.getElementById('ccUnifiedPrompt'),
      btn: !!document.getElementById('ccSendBtn'),
      url: location.href
    })`);
    console.log("UI_CHECK:", JSON.stringify(hasUi));
    if (!hasUi.prompt || !hasUi.btn) throw new Error("command-center prompt UI not found");

    // Submit the exact notes-pro prompt
    const t0 = Date.now();
    await cdp.eval(`(() => {
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = ${JSON.stringify(PROMPT)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`);

    await sleep(5000);
    await cdp.screenshot("notes-02-sent");

    // Wait up to 240s for build completion
    let finished = false;
    let lastStatus = "";
    for (let i = 0; i < 48; i++) {
      await sleep(5000);
      const snap = await cdp.eval(`(() => {
        const log = document.getElementById('ccLiveLog') || document.getElementById('ccLog') || document.getElementById('ccChatFeed') || document.getElementById('ccOutput');
        const bodyText = ((document.getElementById('ccChatStream')?.innerText || '') + '\\n' + (document.body.innerText || '')).slice(0, 12000);
        const btnDisabled = !!document.getElementById('ccSendBtn')?.disabled;
        const jobRunning = /جاري|RUNNING|BUILDING|يتم الآن|queued|in_progress/i.test((document.getElementById('ccStatusBadge')?.innerText || '') + ' ' + (document.getElementById('ccJobStatus')?.innerText || ''));
        return {
          logText: log ? log.innerText.slice(-3000) : '',
          bodyTail: bodyText,
          btnDisabled,
          jobRunning
        };
      })()`);
      const dirExists = fs.existsSync(NOTES_DIR);
      const fileCount = dirExists ? fs.readdirSync(NOTES_DIR).length : 0;
      const elapsedSec = Math.round((Date.now() - t0) / 1000);
      console.log(`[POLL ${elapsedSec}s] notesDir=${dirExists} files=${fileCount} btnDisabled=${snap.btnDisabled} jobRunning=${snap.jobRunning}`);

      // Wait strictly for job terminal SSE event or final chat bubble (not mere directory creation)
      const doneHit = /\] done: ok=|قائمة القبول لمشروع|❌ فشل التنفيذ/i.test(snap.bodyTail);
      if (elapsedSec >= 10 && doneHit) {
        await sleep(2500);
        finished = true;
        lastStatus = snap.bodyTail;
        break;
      }
      lastStatus = snap.bodyTail;
    }

    const totalSec = Math.round((Date.now() - t0) / 1000);
    await cdp.screenshot("notes-03-completed");

    // Extract detailed UI output
    const finalText = await cdp.eval(`(() => {
      const ids = ['ccLiveLog', 'ccChatFeed', 'ccMessages', 'ccOutput', 'ccResult', 'ccStatusBadge', 'ccAcceptance', 'ccJobMeta'];
      const out = {};
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) out[id] = el.innerText.slice(-3000);
      }
      out._chatStream = (document.getElementById('ccChatStream')?.innerText || '').slice(-4000);
      out._bodyTail = (document.body.innerText || '').slice(-4000);
      return out;
    })()`);

    console.log("FINISHED:", finished, "ELAPSED_SEC:", totalSec, "TOTAL_SEC:", Math.round((Date.now() - startedAt) / 1000));
    console.log("NOTES_DIR_EXISTS:", fs.existsSync(NOTES_DIR));
    if (fs.existsSync(NOTES_DIR)) {
      console.log("NOTES_FILES:", JSON.stringify(fs.readdirSync(NOTES_DIR, { recursive: true })));
    }
    console.log("FINAL_UI_JSON:", JSON.stringify(finalText, null, 2));
  } finally {
    cdp.close();
    proc.kill();
  }
}

main().catch((e) => {
  console.error("NOTES_BUILD_FATAL:", e);
  process.exit(1);
});
