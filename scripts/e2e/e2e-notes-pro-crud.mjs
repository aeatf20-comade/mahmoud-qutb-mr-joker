// Electron CDP E2E Verification: notes-pro CRUD + Search + localStorage persistence + Delete (show:false offscreen CDP)
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.TEMP || process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-notes-crud-${Date.now()}`);
const PORT = 9354;
const URL_NOTES = "http://127.0.0.1:3000/projects/notes-pro/index.html";

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_USER_DATA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const bootFile = path.join(TMP_USER_DATA, "boot.cjs");
fs.writeFileSync(
  bootFile,
  `const {app,BrowserWindow}=require('electron');app.disableHardwareAcceleration();app.whenReady().then(()=>{const w=new BrowserWindow({width:1160,height:800,show:false,webPreferences:{offscreen:true}});w.loadURL(${JSON.stringify(URL_NOTES)});});`,
);

class CdpPageClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.pending = new Map();
    this.nextId = 1;
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
      this.ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.id !== undefined && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else p.resolve(msg);
          }
        } catch (_) {}
      };
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error("CDP timeout: " + method));
        }
      }, 15000);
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

async function startElectronPage() {
  const proc = spawn(ELECTRON, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${TMP_USER_DATA}`,
    "--no-sandbox",
    bootFile,
  ], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: "ignore" });
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === "page" && t.url.includes("notes-pro") && t.webSocketDebuggerUrl);
        if (page) return { proc, pageWsUrl: page.webSocketDebuggerUrl };
      }
    } catch (_) {}
    await sleep(300);
  }
  throw new Error("Electron CDP page target did not become ready");
}

async function main() {
  const { proc, pageWsUrl } = await startElectronPage();
  const cdp = new CdpPageClient(pageWsUrl);
  try {
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await sleep(1000);
    await cdp.screenshot("notes-ui-01-loaded");

    // 1. Add note
    await cdp.eval(`(() => {
      document.getElementById('noteTitle').value = 'ملاحظة اختبار E2E';
      document.getElementById('noteBody').value = 'محتوى الملاحظة الأولى للحفظ والبحث';
      document.getElementById('saveBtn').click();
    })()`);
    await sleep(500);
    const afterAdd = await cdp.eval(`({
      cards: document.querySelectorAll('.note-card').length,
      text: (document.getElementById('notesContainer') || document.getElementById('notesGrid') || document.querySelector('.notes-grid'))?.innerText || ''
    })`);
    console.log("AFTER_ADD:", JSON.stringify(afterAdd));
    if (afterAdd.cards !== 1 || !afterAdd.text.includes("ملاحظة اختبار E2E")) throw new Error("Add failed");
    await cdp.screenshot("notes-ui-02-added");

    // 2. Edit note
    await cdp.eval(`document.querySelector('.btn-edit').click();`);
    await sleep(300);
    await cdp.eval(`(() => {
      document.getElementById('noteTitle').value = 'ملاحظة معدّلة E2E';
      document.getElementById('noteBody').value = 'تم تحديث المحتوى بنجاح';
      document.getElementById('saveBtn').click();
    })()`);
    await sleep(500);
    const afterEdit = await cdp.eval(`({
      cards: document.querySelectorAll('.note-card').length,
      text: (document.getElementById('notesContainer') || document.getElementById('notesGrid') || document.querySelector('.notes-grid'))?.innerText || ''
    })`);
    console.log("AFTER_EDIT:", JSON.stringify(afterEdit));
    if (afterEdit.cards !== 1 || !afterEdit.text.includes("ملاحظة معدّلة E2E")) throw new Error("Edit failed");
    await cdp.screenshot("notes-ui-03-edited");

    // 3. Search note (hit + miss)
    await cdp.eval(`(() => {
      const s = document.getElementById('searchInput');
      s.value = 'معدّلة';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(400);
    const searchHit = await cdp.eval(`({
      cards: document.querySelectorAll('.note-card').length,
      text: (document.getElementById('notesContainer') || document.getElementById('notesGrid') || document.querySelector('.notes-grid'))?.innerText || ''
    })`);
    console.log("SEARCH_HIT:", JSON.stringify(searchHit));
    if (searchHit.cards !== 1) throw new Error("Search hit failed");
    await cdp.screenshot("notes-ui-04-search");

    await cdp.eval(`(() => {
      const s = document.getElementById('searchInput');
      s.value = 'كلمة-غير-موجودة';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(300);
    const searchMiss = await cdp.eval(`({ cards: document.querySelectorAll('.note-card').length })`);
    console.log("SEARCH_MISS:", JSON.stringify(searchMiss));
    if (searchMiss.cards !== 0) throw new Error("Search miss failed");

    // Clear search before reload
    await cdp.eval(`(() => {
      const s = document.getElementById('searchInput');
      s.value = '';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(300);

    // 4. Reload & verify localStorage persistence
    await cdp.send("Page.reload", { ignoreCache: true });
    await sleep(1200);
    const afterReload = await cdp.eval(`({
      cards: document.querySelectorAll('.note-card').length,
      text: (document.getElementById('notesContainer') || document.getElementById('notesGrid') || document.querySelector('.notes-grid'))?.innerText || '',
      storage: localStorage.getItem('notes_pro_data')
    })`);
    console.log("AFTER_RELOAD:", JSON.stringify(afterReload));
    if (afterReload.cards !== 1 || !afterReload.text.includes("ملاحظة معدّلة E2E")) throw new Error("Persistence failed");
    await cdp.screenshot("notes-ui-05-reloaded-persisted");

    // 5. Delete note
    await cdp.eval(`document.querySelector('.btn-delete').click();`);
    await sleep(500);
    const afterDelete = await cdp.eval(`({
      cards: document.querySelectorAll('.note-card').length,
      text: (document.getElementById('notesContainer') || document.getElementById('notesGrid') || document.querySelector('.notes-grid'))?.innerText || ''
    })`);
    console.log("AFTER_DELETE:", JSON.stringify(afterDelete));
    if (afterDelete.cards !== 0) throw new Error("Delete failed");
    await cdp.screenshot("notes-ui-06-deleted");

    console.log("NOTES_PRO_CRUD_ALL_PASS");
  } finally {
    cdp.close();
    proc.kill();
  }
}

main().catch((e) => {
  console.error("NOTES_CRUD_FATAL:", e);
  process.exit(1);
});
