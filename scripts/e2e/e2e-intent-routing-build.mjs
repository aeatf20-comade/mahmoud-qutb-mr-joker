// Electron CDP E2E: intent-based routing (instruction 5).
// (A) Ambiguous build phrasing must ASK for a project name and execute nothing.
// (B) "ابنِ مشروع جديد باسم X ..." must reach the engineer build path and complete.
// Starts its own dev server (process-level ENGINEER_MODEL, env files untouched),
// screenshots, cleans up the new project, closes Electron and the server.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.TEMP || process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-intent-e2e-${Date.now()}`);
const CDP_PORT = 9341;
const SERVER_URL = "http://127.0.0.1:3000";
const PROJECTS_DIR = path.join(ROOT, "projects");
const CONFIGURED_MODEL = "gemini-3.5-flash-lite";
const SERVING_LABEL = `gemini:${CONFIGURED_MODEL}`;
const SLUG = `intent-e2e-${Date.now().toString(36)}`;
const ASK_PROMPT = "اعمل لي تطبيق ملاحظات ذكية";
const BUILD_PROMPT = `ابنِ مشروع جديد باسم ${SLUG}: تطبيق قائمة مهام بإضافة وحذف وحفظ محلي`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_USER_DATA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const beforeDirs = new Set(fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []);
console.log("SLUG:", SLUG);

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
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${SERVER_URL}/command-center`);
      if (r.ok) return proc;
    } catch (_) {}
    await sleep(700);
  }
  proc.kill();
  throw new Error("dev server did not become ready");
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

async function submitPrompt(cdp, text) {
  await cdp.eval(`(() => {
    const el = document.getElementById('ccUnifiedPrompt');
    el.value = ${JSON.stringify(text)};
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('ccSendBtn').click();
  })()`);
}

async function snapshot(cdp) {
  return cdp.eval(`(() => {
    const liveLogs = [...document.querySelectorAll('[data-live-log]')];
    const liveLog = liveLogs.length ? liveLogs[liveLogs.length - 1] : null;
    return {
      logText: liveLog ? liveLog.innerText.slice(-3000) : '',
      streamText: (document.getElementById('ccChatStream')?.innerText || '').slice(-6000)
    };
  })()`);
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
    await cdp.screenshot("intent-01-cc-loaded");

    // --- (A) ambiguous build phrasing -> ask for name, execute nothing ---
    await submitPrompt(cdp, ASK_PROMPT);
    let askShown = false;
    let askText = "";
    for (let i = 0; i < 8; i++) {
      await sleep(2500);
      const snap = await snapshot(cdp);
      if (snap.streamText.includes("ما اسم المشروع")) { askShown = true; askText = snap.streamText; break; }
    }
    const dirsAfterAsk = new Set(fs.readdirSync(PROJECTS_DIR));
    const createdDuringAsk = [...dirsAfterAsk].filter((d) => !beforeDirs.has(d));
    const askExecuted = createdDuringAsk.length > 0 || askText.includes("model_serving");
    console.log("ASK_SHOWN:", askShown, "CREATED_DURING_ASK:", JSON.stringify(createdDuringAsk), "ASK_EXECUTED:", askExecuted);
    await cdp.screenshot("intent-02-ask-for-name");
    if (!askShown) throw new Error("ask-for-name bubble never appeared for: " + ASK_PROMPT);
    if (askExecuted) throw new Error("ambiguous phrasing executed something instead of asking");
    await sleep(1500);

    // --- (B) "ابنِ مشروع جديد باسم X ..." -> engineer build path ---
    const t0 = Date.now();
    await submitPrompt(cdp, BUILD_PROMPT);
    let finished = false;
    let lastStream = "";
    let misrouted = false;
    for (let i = 0; i < 60; i++) {
      await sleep(5000);
      const snap = await snapshot(cdp);
      if (snap.streamText.includes("تم التصدير")) misrouted = true;
      const elapsedSec = Math.round((Date.now() - t0) / 1000);
      console.log(`[POLL ${elapsedSec}s] modelServingInLog=${snap.logText.includes("model_serving")}`);
      const doneHit = /\] done: ok=/i.test(snap.logText) || /قائمة القبول لمشروع|❌ فشل التنفيذ/i.test(snap.streamText);
      if (elapsedSec >= 15 && doneHit) {
        await sleep(2500);
        finished = true;
        lastStream = snap.streamText;
        break;
      }
    }
    await cdp.screenshot("intent-03-build-completed");

    const finalText = await snapshot(cdp);
    const afterDirs = new Set(fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []);
    const newDirs = [...afterDirs].filter((d) => !beforeDirs.has(d));
    const slugDirCreated = newDirs.includes(SLUG);
    const successHit = finalText.streamText.includes("قائمة القبول لمشروع");
    const logHasModelServing = finalText.logText.includes("model_serving");
    const bubbleHasModelLine = /الموديل الفعلي:\s*gemini:/i.test(finalText.streamText);
    const fallbackShown = finalText.streamText.includes("فالباك من");
    // The configured model must have been attempted: either it served or it is
    // listed in the recorded fallbacks (upstream flakiness is legal, silence is not)
    const configuredTried = finalText.streamText.includes(`الموديل الفعلي: ${SERVING_LABEL}`)
      || (fallbackShown && finalText.streamText.includes(CONFIGURED_MODEL));

    console.log("FINISHED:", finished, "ELAPSED_SEC:", Math.round((Date.now() - t0) / 1000), "TOTAL_SEC:", Math.round((Date.now() - startedAt) / 1000));
    console.log("NEW_DIRS:", JSON.stringify(newDirs), "SLUG_DIR_CREATED:", slugDirCreated);
    console.log("SUCCESS_BUBBLE:", successHit, "MISROUTED:", misrouted);
    console.log("LOG_HAS_MODEL_SERVING:", logHasModelServing, "BUBBLE_HAS_MODEL_LINE:", bubbleHasModelLine);
    console.log("FALLBACK_SHOWN:", fallbackShown, "CONFIGURED_TRIED:", configuredTried);
    console.log("FINAL_LIVE_LOG_TAIL:", JSON.stringify(finalText.logText.slice(-1200)));
    console.log("FINAL_STREAM_TAIL:", JSON.stringify(finalText.streamText.slice(-1200)));

    if (misrouted) throw new Error("build request was misrouted (zip export flow)");
    if (!finished) throw new Error("build never reached a terminal marker");
    if (!successHit) throw new Error("acceptance checklist bubble never appeared");
    if (!slugDirCreated) throw new Error(`project dir projects/${SLUG} was not created`);
    if (!logHasModelServing) throw new Error("model_serving event missing from job live log");
    if (!bubbleHasModelLine) throw new Error('success bubble does not show "الموديل الفعلي"');
    if (!configuredTried) throw new Error(`configured model ${CONFIGURED_MODEL} was neither serving nor recorded as a fallback`);
    console.log("INTENT_ROUTING_E2E_ALL_PASS");
  } finally {
    if (cdp) cdp.close();
    if (electron) electron.proc.kill();
    server.kill();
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
  console.error("INTENT_ROUTING_E2E_FATAL:", e);
  process.exit(1);
});
