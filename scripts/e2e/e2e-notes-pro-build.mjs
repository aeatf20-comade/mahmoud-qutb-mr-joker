// Electron CDP E2E Build Test: notes-pro via real command-center UI
// New flow: notes-pro already exists -> UI must show explicit replace/rename choice (no silent suffix) -> rename -> build completes
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.TEMP || process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-notes-build-${Date.now()}`);
const PORT = 9338;
const NOTES_DIR = path.join(ROOT, "projects", "notes-pro");
const NOTES_HTML = path.join(NOTES_DIR, "index.html");
const PROMPT = "ابنِ notes-pro: تطبيق ملاحظات بإضافة وتعديل وحذف وبحث وحفظ محلي وتصميم responsive واختبارات";
const NEW_SLUG = `notes-pro-e2e-${Date.now().toString(36)}`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_USER_DATA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const origNotesHash = crypto.createHash("sha256").update(fs.readFileSync(NOTES_HTML)).digest("hex");
console.log("NEW_SLUG:", NEW_SLUG);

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

    // Wait up to 180s for the explicit conflict choice bubble (notes-pro already exists)
    let conflictText = "";
    let conflictShown = false;
    for (let i = 0; i < 60; i++) {
      await sleep(3000);
      const snap = await cdp.eval(`(() => {
        const box = document.querySelector('[data-slug-choice]');
        return box ? box.innerText : '';
      })()`);
      if (snap && snap.includes("موجود بالفعل")) {
        conflictText = snap;
        conflictShown = true;
        break;
      }
      const elapsedSec = Math.round((Date.now() - t0) / 1000);
      console.log(`[WAIT-CONFLICT ${elapsedSec}s] ${snap ? snap.slice(0, 80) : "no bubble yet"}`);
    }
    console.log("CONFLICT_SHOWN:", conflictShown, "TEXT:", JSON.stringify(conflictText.slice(0, 400)));
    if (!conflictShown) throw new Error("Conflict choice bubble never appeared for existing notes-pro slug");
    await cdp.screenshot("notes-02-conflict-choice");

    const hasChoiceButtons = await cdp.eval(`({
      replace: !!document.getElementById('ccSlugReplaceBtn'),
      rename: !!document.getElementById('ccSlugRenameBtn'),
      input: !!document.getElementById('ccSlugRenameInput')
    })`);
    console.log("CHOICE_BUTTONS:", JSON.stringify(hasChoiceButtons));
    if (!hasChoiceButtons.replace || !hasChoiceButtons.rename || !hasChoiceButtons.input) {
      throw new Error("Explicit replace/rename choice UI incomplete");
    }

    // Choose "rename" with a fresh unique name (no silent random suffix — explicit choice only)
    await cdp.eval(`(() => {
      const input = document.getElementById('ccSlugRenameInput');
      input.value = ${JSON.stringify(NEW_SLUG)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSlugRenameBtn').click();
    })()`);
    console.log("RENAME_CLICKED:", NEW_SLUG);

    // Wait up to 300s for the renamed build to complete
    let finished = false;
    let lastStatus = "";
    for (let i = 0; i < 60; i++) {
      await sleep(5000);
      const snap = await cdp.eval(`(() => {
        const liveLogs = [...document.querySelectorAll('[data-live-log]')];
        const liveLog = liveLogs.length ? liveLogs[liveLogs.length - 1] : null;
        const streamText = document.getElementById('ccChatStream')?.innerText || '';
        const bodyText = (streamText + '\\n' + (document.body.innerText || '')).slice(0, 12000);
        return {
          logText: liveLog ? liveLog.innerText.slice(-3000) : '',
          streamTail: streamText.slice(-4000),
          bodyTail: bodyText
        };
      })()`);
      const newDir = path.join(ROOT, "projects", NEW_SLUG);
      const dirExists = fs.existsSync(newDir);
      const fileCount = dirExists ? fs.readdirSync(newDir).length : 0;
      const elapsedSec = Math.round((Date.now() - t0) / 1000);
      console.log(`[POLL ${elapsedSec}s] newDir=${dirExists} files=${fileCount} modelServingInLog=${snap.logText.includes("model_serving")}`);

      // Wait strictly for the renamed job's terminal markers (last timeline log + stream bubbles),
      // never job 1's stale 409 text ("موجود بالفعل" / done ok=false) which caused premature exit
      const doneHit = /\] done: ok=/i.test(snap.logText) || /قائمة القبول لمشروع|❌ فشل التنفيذ/i.test(snap.streamTail);
      if (elapsedSec >= 15 && doneHit) {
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
      const liveLogs = [...document.querySelectorAll('[data-live-log]')];
      const liveLog = liveLogs.length ? liveLogs[liveLogs.length - 1] : null;
      const out = {};
      out._liveLog = liveLog ? liveLog.innerText.slice(-4000) : '';
      out._chatStream = (document.getElementById('ccChatStream')?.innerText || '').slice(-5000);
      out._bodyTail = (document.body.innerText || '').slice(-4000);
      return out;
    })()`);

    const newDir = path.join(ROOT, "projects", NEW_SLUG);
    const newHtml = path.join(newDir, "index.html");
    const newDirExists = fs.existsSync(newHtml);
    const afterNotesHash = crypto.createHash("sha256").update(fs.readFileSync(NOTES_HTML)).digest("hex");
    const successHit = lastStatus.includes("قائمة القبول لمشروع");
    const modelRecorded = String(finalText._liveLog || "").includes("model_serving") || String(finalText._chatStream || "").includes("الموديل الفعلي");

    console.log("FINISHED:", finished, "ELAPSED_SEC:", totalSec, "TOTAL_SEC:", Math.round((Date.now() - startedAt) / 1000));
    console.log("NEW_DIR_EXISTS:", newDirExists, "SUCCESS_BUBBLE:", successHit);
    console.log("ORIGINAL_NOTES_UNCHANGED:", afterNotesHash === origNotesHash);
    console.log("MODEL_RECORDED:", modelRecorded);
    if (newDirExists) {
      console.log("NEW_FILES:", JSON.stringify(fs.readdirSync(newDir, { recursive: true })));
    }
    console.log("FINAL_UI_JSON:", JSON.stringify(finalText, null, 2));

    if (!newDirExists) throw new Error(`Renamed build did not create projects/${NEW_SLUG}/index.html`);
    if (!successHit) throw new Error("Acceptance checklist bubble never appeared. Tail: " + lastStatus.slice(-600));
    if (afterNotesHash !== origNotesHash) throw new Error("Original projects/notes-pro was modified during the rename flow");
    if (!modelRecorded) throw new Error("model_serving / الموديل الفعلي not recorded in job events or report");
    console.log("NOTES_BUILD_CONFLICT_RENAME_ALL_PASS");
  } finally {
    cdp.close();
    proc.kill();
  }
}

main().catch((e) => {
  console.error("NOTES_BUILD_FATAL:", e);
  process.exit(1);
});
