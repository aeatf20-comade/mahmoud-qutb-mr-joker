// Electron CDP E2E: build path honors ENGINEER_MODEL (instruction 6).
// Starts its own dev server with process-level ENGINEER_MODEL=gemini-3.5-flash-lite
// (env files untouched), builds a NEW project from the real command-center UI,
// asserts the model_serving event + success bubble match the configured model,
// screenshots, then closes Electron and the server.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.TEMP || process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-model-e2e-${Date.now()}`);
const CDP_PORT = 9339;
const SERVER_URL = "http://127.0.0.1:3000";
const PROJECTS_DIR = path.join(ROOT, "projects");
const CONFIGURED_MODEL = "gemini-3.5-flash-lite";
const SERVING_LABEL = `gemini:${CONFIGURED_MODEL}`;
const SLUG = `mc-model-e2e-${Date.now().toString(36)}`;
// Must match the front-end explicitProjectBuild regex: "ابنِ <slug>: ..." —
// extra words between "ابنِ" and the slug (e.g. "مشروع جديد باسم") misroute it
// to the designs/export flow instead of /api/joker-engineer. No pricing words either.
const PROMPT = `ابنِ ${SLUG}: موقع تعريفي بسيط لمقهى "قهوة الاختبار" يعرض قسما ترحيبيا وقسما عن المقهى وقسما للتواصل مع الزوار.`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_USER_DATA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const beforeDirs = new Set(fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []);
console.log("SLUG:", SLUG);
console.log("CONFIGURED_MODEL:", CONFIGURED_MODEL, "EXPECTED_SERVING:", SERVING_LABEL);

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

async function startServer() {
  const proc = spawn(process.execPath, ["dev-server.mjs"], {
    cwd: ROOT,
    env: { ...process.env, ENGINEER_MODEL: CONFIGURED_MODEL, PORT: "3000" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverLog = "";
  proc.stdout.on("data", (d) => { serverLog += d.toString(); });
  proc.stderr.on("data", (d) => { serverLog += d.toString(); });
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${SERVER_URL}/command-center`);
      if (r.ok) return { proc, serverLog: () => serverLog };
    } catch (_) {}
    await sleep(700);
  }
  proc.kill();
  throw new Error("dev server did not become ready. Log tail:\n" + serverLog.slice(-1500));
}

async function startElectron() {
  const proc = spawn(ELECTRON, [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${TMP_USER_DATA}`,
    "--window-size=1280,860",
    "--no-sandbox",
    "--headless=new",
    ".",
  ], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: ["ignore", "pipe", "pipe"] });

  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (r.ok) return { proc, wsUrl: (await r.json()).webSocketDebuggerUrl };
    } catch (_) {}
    await sleep(700);
  }
  throw new Error("Electron CDP did not become ready");
}

async function main() {
  const startedAt = Date.now();
  const server = await startServer();
  let electron = null;
  let cdp = null;
  try {
    electron = await startElectron();
    cdp = new CdpClient(electron.wsUrl);
    await cdp.connect();
    await sleep(800);
    const targets = (await cdp.send("Target.getTargets")).result.targetInfos;
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Electron page target");
    cdp.sessionId = (await cdp.send("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true })).result.sessionId;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    await cdp.send("Page.navigate", { url: `${SERVER_URL}/command-center` });
    for (let i = 0; i < 20; i++) {
      const ready = await cdp.eval(`document.readyState`);
      if (ready === "complete") break;
      await sleep(700);
    }
    await sleep(2500);
    await cdp.screenshot("mc-model-01-cc-loaded");

    const hasUi = await cdp.eval(`({
      prompt: !!document.getElementById('ccUnifiedPrompt'),
      btn: !!document.getElementById('ccSendBtn'),
      url: location.href
    })`);
    console.log("UI_CHECK:", JSON.stringify(hasUi));
    if (!hasUi.prompt || !hasUi.btn) throw new Error("command-center prompt UI not found");

    const t0 = Date.now();
    await cdp.eval(`(() => {
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = ${JSON.stringify(PROMPT)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`);

    let finished = false;
    let lastTail = "";
    for (let i = 0; i < 60; i++) {
      await sleep(5000);
      const snap = await cdp.eval(`(() => {
        const liveLogs = [...document.querySelectorAll('[data-live-log]')];
        const liveLog = liveLogs.length ? liveLogs[liveLogs.length - 1] : null;
        const streamText = document.getElementById('ccChatStream')?.innerText || '';
        return {
          logText: liveLog ? liveLog.innerText.slice(-3000) : '',
          streamTail: streamText.slice(-4000)
        };
      })()`);
      const elapsedSec = Math.round((Date.now() - t0) / 1000);
      console.log(`[POLL ${elapsedSec}s] modelServingInLog=${snap.logText.includes("model_serving")} servingLabelInLog=${snap.logText.includes(SERVING_LABEL)}`);
      if (snap.streamTail.includes("تم التصدير")) {
        throw new Error("prompt misrouted (zip export flow instead of /api/joker-engineer) — tail: " + snap.streamTail.slice(-500));
      }
      const doneHit = /\] done: ok=/i.test(snap.logText) || /قائمة القبول لمشروع|❌ فشل التنفيذ/i.test(snap.streamTail);
      if (elapsedSec >= 15 && doneHit) {
        await sleep(2500);
        finished = true;
        lastTail = snap.streamTail;
        break;
      }
    }

    const totalSec = Math.round((Date.now() - t0) / 1000);
    await cdp.screenshot("mc-model-02-completed");

    const finalText = await cdp.eval(`(() => {
      const liveLogs = [...document.querySelectorAll('[data-live-log]')];
      const liveLog = liveLogs.length ? liveLogs[liveLogs.length - 1] : null;
      return {
        _liveLog: liveLog ? liveLog.innerText.slice(-4000) : '',
        _chatStream: (document.getElementById('ccChatStream')?.innerText || '').slice(-5000)
      };
    })()`);

    const afterDirs = new Set(fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []);
    const newDirs = [...afterDirs].filter((d) => !beforeDirs.has(d));
    const successHit = finalText._chatStream.includes("قائمة القبول لمشروع");
    const logModelServing = finalText._liveLog.includes("model_serving");
    const logHasConfigured = finalText._liveLog.includes(SERVING_LABEL);
    const bubbleHasConfigured = finalText._chatStream.includes(`الموديل الفعلي: ${SERVING_LABEL}`);
    const bubbleFallbackShown = finalText._chatStream.includes("فالباك من");

    console.log("FINISHED:", finished, "ELAPSED_SEC:", totalSec, "TOTAL_SEC:", Math.round((Date.now() - startedAt) / 1000));
    console.log("NEW_DIRS:", JSON.stringify(newDirs));
    console.log("SUCCESS_BUBBLE:", successHit);
    console.log("LOG_MODEL_SERVING:", logModelServing, "LOG_HAS_CONFIGURED:", logHasConfigured);
    console.log("BUBBLE_HAS_CONFIGURED:", bubbleHasConfigured, "BUBBLE_FALLBACK_SHOWN:", bubbleFallbackShown);
    console.log("FINAL_LIVE_LOG_TAIL:", JSON.stringify(finalText._liveLog.slice(-1500)));
    console.log("FINAL_STREAM_TAIL:", JSON.stringify(finalText._chatStream.slice(-1200)));

    if (!finished) throw new Error("Build never reached a terminal marker. Tail: " + finalText._chatStream.slice(-600));
    if (!successHit) throw new Error("Acceptance checklist bubble never appeared");
    if (!logModelServing) throw new Error("model_serving event missing from job live log");
    if (!logHasConfigured) throw new Error(`live log does not show serving model ${SERVING_LABEL}`);
    if (!bubbleHasConfigured) throw new Error(`success bubble does not show "الموديل الفعلي: ${SERVING_LABEL}"`);
    if (bubbleFallbackShown) throw new Error("unexpected fallback recorded on success path");
    if (newDirs.length === 0) throw new Error("no new project directory was created by the build");
    console.log("MODEL_SERVING_E2E_ALL_PASS");
  } finally {
    if (cdp) cdp.close();
    if (electron) electron.proc.kill();
    server.proc.kill();
    // Remove only what this run created (new project dirs + exported zip).
    const after = new Set(fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []);
    for (const d of after) {
      if (!beforeDirs.has(d)) {
        try { fs.rmSync(path.join(PROJECTS_DIR, d), { recursive: true, force: true }); console.log("[CLEANUP] removed projects/" + d); } catch (e) { console.log("[CLEANUP] keep projects/" + d + " (" + e.message + ")"); }
      }
    }
    const zip = path.join(path.dirname(ROOT), `${SLUG}.zip`);
    if (fs.existsSync(zip)) { try { fs.unlinkSync(zip); console.log("[CLEANUP] removed " + zip); } catch (e) { console.log("[CLEANUP] keep " + zip + " (" + e.message + ")"); } }
  }
}

main().catch((e) => {
  console.error("MODEL_SERVING_E2E_FATAL:", e);
  process.exit(1);
});
