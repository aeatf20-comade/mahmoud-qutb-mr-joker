// Electron CDP E2E Verification: 4C (projects/todo-pro CRUD + localStorage persistence)
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local", "Temp", "opencode", "joker-e2e");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-4c-${Date.now()}`);
const PORT = 9336;
const URL_4C = "http://127.0.0.1:3000/projects/todo-pro/index.html";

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
      }, 20000);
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
    "--window-size=1100,760",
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
  const { proc, wsUrl } = await startElectron();
  const cdp = new CdpClient(wsUrl);
  try {
    await cdp.connect();
    await sleep(700);
    const targets = (await cdp.send("Target.getTargets")).result.targetInfos;
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Electron page target");
    cdp.sessionId = (await cdp.send("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true })).result.sessionId;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    await cdp.send("Page.navigate", { url: URL_4C });
    await sleep(2000);
    await cdp.eval(`localStorage.clear(); location.reload();`);
    await sleep(1800);
    await cdp.screenshot("4c-01-loaded");

    // 1. Add task
    await cdp.eval(`(() => {
      const inp = document.getElementById('taskInput');
      inp.value = 'مهمة اختبار E2E';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('addTaskBtn').click();
    })()`);
    await sleep(600);
    const afterAdd = await cdp.eval(`({ total: document.getElementById('totalTasks')?.textContent, text: document.getElementById('taskList')?.innerText })`);
    console.log("AFTER_ADD:", JSON.stringify(afterAdd));
    if (!String(afterAdd.text || "").includes("مهمة اختبار E2E")) throw new Error("Add failed");
    await cdp.screenshot("4c-02-added");

    // 2. Edit task
    await cdp.eval(`(() => {
      document.querySelector('.edit-task-btn').click();
    })()`);
    await sleep(400);
    await cdp.eval(`(() => {
      const editInp = document.querySelector('.edit-task-input');
      editInp.value = 'مهمة معدّلة E2E';
      document.querySelector('.save-task-btn').click();
    })()`);
    await sleep(600);
    const afterEdit = await cdp.eval(`({ total: document.getElementById('totalTasks')?.textContent, text: document.getElementById('taskList')?.innerText })`);
    console.log("AFTER_EDIT:", JSON.stringify(afterEdit));
    if (!String(afterEdit.text || "").includes("مهمة معدّلة E2E")) throw new Error("Edit failed");
    await cdp.screenshot("4c-03-edited");

    // 3. Reload & verify localStorage persistence
    await cdp.send("Page.reload", { ignoreCache: true });
    await sleep(1800);
    const afterReload = await cdp.eval(`({ total: document.getElementById('totalTasks')?.textContent, text: document.getElementById('taskList')?.innerText, storage: localStorage.getItem('todo_pro_tasks_v1') })`);
    console.log("AFTER_RELOAD:", JSON.stringify(afterReload));
    if (!String(afterReload.text || "").includes("مهمة معدّلة E2E")) throw new Error("Persistence after reload failed");
    await cdp.screenshot("4c-04-reloaded-persisted");

    // 4. Delete task
    await cdp.eval(`(() => {
      document.querySelector('.delete-task-btn').click();
    })()`);
    await sleep(600);
    const afterDelete = await cdp.eval(`({ total: document.getElementById('totalTasks')?.textContent, text: document.getElementById('taskList')?.innerText })`);
    console.log("AFTER_DELETE:", JSON.stringify(afterDelete));
    if (String(afterDelete.total) !== "0") throw new Error("Delete failed");
    await cdp.screenshot("4c-05-deleted");

    console.log("4C_ALL_PASS");
  } finally {
    cdp.close();
    proc.kill();
  }
}

main().catch((e) => {
  console.error("4C_FATAL:", e);
  process.exit(1);
});
