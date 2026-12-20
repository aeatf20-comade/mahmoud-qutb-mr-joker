// Electron CDP E2E: edit target-project choice bubble (real build -> edit another project).
// Uses a local fake Gemini upstream (temp env file via JOKER_ENV_FILE, no real keys, no live LLM):
//   1. Build a fresh project from the real command-center UI -> UI auto-selects it as active.
//   2. Submit an edit that clearly names landing.html (main-website) while the new project is active.
//      Asserts: two-button choice bubble appears, NOTHING is executed before a choice
//      (no engineer POST, landing.html byte-identical, no backup dirs), and a direct
//      conflicting edit_project request without a choice returns 409 and executes nothing.
//   3. Click "عدّل main-website" -> edit runs on main-website with targetChoiceConfirmed, landing.html updated.
//   4. Submit the same conflicting prompt again, click "عدّل <new project>" -> edit runs on the new
//      project (targetChoiceConfirmed + selectedSlug=new), root landing.html untouched.
// Restores landing.html / project-context.json and removes only what this run created.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildDefaultApiHandlerJs, buildDefaultSupabaseSchemaSql } from "../../api/_fullstack-scaffold.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.TEMP || process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-target-choice-${Date.now()}`);
const CDP_PORT = 9343;
const SERVER_URL = "http://127.0.0.1:3000";
const SLUG = `tg-e2e-${Date.now().toString(36)}`;
const FAKE_MODEL = `gemini-fake-target-${Math.random().toString(36).slice(2, 8)}`;
const MARKER = "<!-- TARGET-CHOICE-E2E-MARKER -->";
const BUILD_PROMPT = `ابنِ ${SLUG}: موقع تعريفي بسيط لمقهى "قهوة الاختبار" يعرض قسما ترحيبيا وقسما للتعريف بالمقهى.`;
const EDIT_PROMPT = "غيّر عنوان الصفحة في landing.html إلى: أهلاً بك";

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_USER_DATA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

const landingPath = path.join(ROOT, "landing.html");
const landingBefore = fs.readFileSync(landingPath, "utf8");
const landingHashBefore = sha(landingBefore);
const ctxPath = path.join(ROOT, "project-context.json");
const ctxBefore = fs.existsSync(ctxPath) ? fs.readFileSync(ctxPath, "utf8") : null;
const projectsDir = path.join(ROOT, "projects");
const projectsBefore = new Set(fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir) : []);
const backupsDir = path.join(ROOT, ".engineer-backups");
const backupsList = () => (fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).sort() : []);
const backupsBefore = backupsList();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "joker-target-e2e-"));

console.log("SLUG:", SLUG, "FAKE_MODEL:", FAKE_MODEL);

function fakePlanJson() {
  return JSON.stringify({
    slug: SLUG,
    projectName: "Target Guard E2E",
    domain: "custom",
    summaryAr: "مشروع اختبار حارس المشروع",
    reasoningSummaryAr: "بناء موقع تعريفي بسيط",
    files: {
      "index.html": `<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>Target Guard E2E</title><link rel='stylesheet' href='style.css'></head><body><h1 id='hdr'>مرحباً</h1><ul id='list'></ul><script src='app.js'></script></body></html>`,
      "style.css": "body { background: #0b0d12; color: #f8fafc; }",
      "app.js": "document.addEventListener('DOMContentLoaded', () => { const h = document.getElementById('hdr'); const list = document.getElementById('list'); const items = JSON.parse(localStorage.getItem('tg_items_v1') || '[]'); function render() { if (h) h.textContent = 'العناصر المحفوظة: ' + items.length; if (list) list.innerHTML = items.map((it) => '<li>' + it.title + '</li>').join(''); } function addItem(title) { items.push({ id: Date.now(), title: String(title || '') }); localStorage.setItem('tg_items_v1', JSON.stringify(items)); render(); } function removeItem(id) { const i = items.findIndex((it) => it.id === id); if (i >= 0) items.splice(i, 1); localStorage.setItem('tg_items_v1', JSON.stringify(items)); render(); } window.addItem = addItem; window.removeItem = removeItem; render(); });",
      "api/handler.js": buildDefaultApiHandlerJs(SLUG, "Target Guard E2E"),
      "supabase/schema.sql": buildDefaultSupabaseSchemaSql(SLUG, "Target Guard E2E"),
    },
  });
}

function addMarkerBeforeBodyClose(html) {
  const idx = html.toLowerCase().lastIndexOf("</body>");
  return idx >= 0 ? html.slice(0, idx) + MARKER + "\n" + html.slice(idx) : html + "\n" + MARKER + "\n";
}

function fakeSurgicalJson(surgicalSlug) {
  // main-website edits landing.html; other projects get an edit to their own existing index.html
  // (the surgical editor only adds NEW files under assets/api/supabase/docs/tests).
  const isRoot = !surgicalSlug || surgicalSlug === "main-website";
  const rel = isRoot ? "landing.html" : "index.html";
  const full = isRoot ? landingPath : path.join(projectsDir, surgicalSlug, "index.html");
  const edited = addMarkerBeforeBodyClose(fs.readFileSync(full, "utf8"));
  return JSON.stringify({
    files: { [rel]: edited },
    summaryAr: isRoot ? "تم تحديث صفحة الهبوط بنجاح" : "تم تحديث الصفحة الرئيسية للمشروع بنجاح",
    reasoningSummaryAr: isRoot ? "تعديل عنوان الصفحة الرئيسية" : "تعديل صفحة المشروع المختار",
  });
}

const fakeHits = [];
const fakeServer = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => { raw += c.toString(); });
  req.on("end", () => {
    let text = "";
    try {
      const j = JSON.parse(raw || "{}");
      text = (j.contents || []).flatMap((c) => (c.parts || []).map((p) => p.text || "")).join("\n");
    } catch (_) {}
    const isSurgical = text.includes("Surgical Edit") || text.includes("التعديل المطلوب:");
    const model = (String(req.url).match(/\/models\/([^:/]+):generateContent/) || [])[1] || "";
    const surgicalSlug = (text.match(/المشروع النشط:\s*([a-z0-9-]+)/) || [])[1] || "";
    fakeHits.push({ model, kind: isSurgical ? "surgical:" + (surgicalSlug || "?") : "build" });
    const payload = isSurgical ? fakeSurgicalJson(surgicalSlug) : fakePlanJson();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: payload }] } }] }));
  });
});
await new Promise((r) => fakeServer.listen(0, "127.0.0.1", r));
const fakePort = fakeServer.address().port;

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
      this.ws.onopen = () => resolve();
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
  send(method, params = {}, timeoutMs = 60000) {
    const msg = { id: this.nextId++, method, params };
    if (this.sessionId) msg.sessionId = this.sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(msg.id, { resolve, reject });
      this.ws.send(JSON.stringify(msg));
      setTimeout(() => {
        if (this.pending.has(msg.id)) { this.pending.delete(msg.id); reject(new Error("CDP timeout: " + method)); }
      }, timeoutMs);
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error("Eval error: " + JSON.stringify(r.result.exceptionDetails).slice(0, 600));
    return r.result?.result?.value;
  }
  async screenshot(name) {
    const p = path.join(OUT_DIR, `${name}.png`);
    const r = await this.send("Page.captureScreenshot", { format: "png" }, 20000);
    fs.writeFileSync(p, Buffer.from(r.result.data, "base64"));
    console.log("[SCREENSHOT]", p);
    return p;
  }
  close() { try { if (this.ws) this.ws.close(); } catch (_) {} }
}

function assert(cond, msg) {
  if (!cond) throw new Error("ASSERT: " + msg);
}

async function portInUse(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: "127.0.0.1" });
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
    setTimeout(() => { s.destroy(); resolve(false); }, 800);
  });
}

let serverProc = null;
let electronProc = null;
let cdp = null;

try {
  if (await portInUse(3000)) throw new Error("port 3000 is already in use — close the running dev-server before this e2e");

  const envFilePath = path.join(tmpDir, "target-e2e.env");
  fs.writeFileSync(envFilePath, [
    `ENGINEER_MODEL=${FAKE_MODEL}`,
    "GEMINI_API_KEY=test-dummy-key-not-real",
    `GEMINI_API_BASE_URL=http://127.0.0.1:${fakePort}`,
    "OLLAMA_URL=http://127.0.0.1:9",
    "SUPABASE_URL=http://127.0.0.1:9",
    "SUPABASE_ANON_KEY=test-dummy",
    "",
  ].join("\n"));
  const childEnv = { ...process.env, JOKER_ENV_FILE: envFilePath, JOKER_DISABLE_BACKGROUND: "1", LOCAL_DEV_SERVER: "1", PORT: "3000" };
  for (const k of [
    "GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3", "GOOGLE_GENERATIVE_AI_API_KEY",
    "JOKER_ADMIN_TOKEN", "JOKER_ADMIN_SECRET", "JOKER_ENGINEER_MODEL", "ENGINEER_MODEL_TIMEOUT_MS",
    "GEMINI_API_BASE_URL", "OLLAMA_URL", "SUPABASE_URL", "SUPABASE_ANON_KEY",
  ]) delete childEnv[k];

  serverProc = spawn(process.execPath, ["dev-server.mjs"], { cwd: ROOT, env: childEnv, stdio: ["ignore", "pipe", "pipe"] });
  let serverLog = "";
  serverProc.stdout.on("data", (d) => { serverLog += d.toString(); });
  serverProc.stderr.on("data", (d) => { serverLog += d.toString(); });
  let serverReady = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${SERVER_URL}/command-center`);
      if (r.ok) { serverReady = true; break; }
    } catch (_) {}
    await sleep(400);
  }
  if (!serverReady) throw new Error("dev-server not ready\n" + serverLog.slice(-1200));
  const modelsLine = serverLog.split(/\r?\n/).find((l) => l.includes("Engineer models:")) || "";
  console.log("SERVER_STARTUP_LINE:", modelsLine.trim());

  electronProc = spawn(ELECTRON, [
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${TMP_USER_DATA}`,
    "--window-size=1400,900",
    "--no-sandbox",
    "--headless=new",
    ".",
  ], { cwd: DESKTOP, env: { ...childEnv, JOKER_TEST: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (r.ok) { wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(500);
  }
  if (!wsUrl) throw new Error("Electron CDP did not become ready");

  cdp = new CdpClient(wsUrl);
  await cdp.connect();
  await sleep(800);
  const targets = (await cdp.send("Target.getTargets")).result.targetInfos;
  const page = targets.find((t) => t.type === "page");
  if (!page) throw new Error("no Electron page target");
  cdp.sessionId = (await cdp.send("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.navigate", { url: `${SERVER_URL}/command-center` });
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    try { if ((await cdp.eval("document.readyState")) === "complete") break; } catch (_) {}
  }
  await sleep(2000);
  const ready = await cdp.eval(`({ prompt: !!document.getElementById('ccUnifiedPrompt'), btn: !!document.getElementById('ccSendBtn'), guard: !!(window.CcEditTargetGuard && window.CcEditTargetGuard.decideEditTargetGate), projects: (window.__ccProjectsList || []).length })`);
  console.log("UI_READY:", JSON.stringify(ready));
  assert(ready.prompt && ready.btn, "command-center prompt UI missing");
  assert(ready.guard, "CcEditTargetGuard not loaded in command-center page (real UI check)");

  const submit = async (text) => {
    await cdp.eval(`(() => {
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = ${JSON.stringify(text)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`);
  };
  const snapshot = async () => cdp.eval(`(() => {
    const liveLogs = [...document.querySelectorAll('[data-live-log]')];
    const liveLog = liveLogs.length ? liveLogs[liveLogs.length - 1] : null;
    return {
      active: (typeof unifiedActiveSlug !== 'undefined' && unifiedActiveSlug) || window.__ccActiveSlug || '',
      stream: (document.getElementById('ccChatStream')?.innerText || '').slice(-5000),
      log: liveLog ? liveLog.innerText.slice(-2500) : '',
    };
  })()`);

  // ---- Step 1: build a fresh project from the real UI ----
  await submit(BUILD_PROMPT);
  let built = false;
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const s = await snapshot();
    if (s.stream.includes("❌ فشل التنفيذ")) throw new Error("build failed in UI: " + s.stream.slice(-600));
    if (s.active === SLUG && fs.existsSync(path.join(projectsDir, SLUG, "index.html"))) { built = true; break; }
  }
  assert(built, "build did not complete / new project was not auto-selected as active");
  await sleep(1200);
  const afterBuild = await snapshot();
  console.log("STEP1_BUILD_DONE: active=" + afterBuild.active + " dirExists=" + fs.existsSync(path.join(projectsDir, SLUG)));
  console.log("FAKE_HITS_AFTER_BUILD:", JSON.stringify(fakeHits));
  assert(fakeHits.length > 0 && fakeHits.every((h) => h.model === FAKE_MODEL), "fake upstream must be the one serving");

  // Instrument engineer POSTs from this point on.
  await cdp.eval(`(() => {
    if (window.__tgWrapped) return true;
    const orig = window.fetch.bind(window);
    window.__tgPosts = [];
    window.fetch = (input, init) => {
      try {
        const u = typeof input === 'string' ? input : (input && input.url) || '';
        const m = String((init && init.method) || 'GET').toUpperCase();
        if (String(u).includes('/api/joker-engineer') && m === 'POST') {
          let body = null;
          try { body = JSON.parse((init && init.body) || '{}'); } catch (_) { body = { raw: String((init && init.body) || '').slice(0, 200) }; }
          window.__tgPosts.push(body);
        }
      } catch (_) {}
      return orig(input, init);
    };
    window.__tgWrapped = true;
    return true;
  })()`);

  // ---- Step 2: conflicting edit prompt mentioning landing.html while new project is active ----
  const backupsBeforeEdit = backupsList();
  await submit(EDIT_PROMPT);
  let bubble = null;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    bubble = await cdp.eval(`(() => {
      const b = document.querySelector('[data-target-choice]');
      if (!b) return null;
      const m = document.getElementById('ccTargetChoiceMentionedBtn');
      const a = document.getElementById('ccTargetChoiceActiveBtn');
      return { text: b.innerText, mentioned: m ? m.innerText : '', active: a ? a.innerText : '', mSlug: m ? m.getAttribute('data-target-slug') : '', aSlug: a ? a.getAttribute('data-target-slug') : '' };
    })()`);
    if (bubble) break;
  }
  assert(bubble, "two-button target choice bubble did not appear");
  console.log("STEP2_BUBBLE:", JSON.stringify(bubble));
  assert(bubble.mentioned === "عدّل main-website", "first button label mismatch: " + bubble.mentioned);
  assert(bubble.active === `عدّل ${SLUG}`, "second button label mismatch: " + bubble.active);
  assert(bubble.mSlug === "main-website" && bubble.aSlug === SLUG, "button slugs mismatch");
  assert(bubble.text.includes("main-website") && bubble.text.includes(SLUG), "bubble text must name both projects");

  await sleep(1500);
  const postsBeforeChoice = await cdp.eval(`window.__tgPosts.length`);
  const landingMid = fs.readFileSync(landingPath, "utf8");
  const backupsMid = backupsList();
  const bubbleStillThere = await cdp.eval(`document.querySelectorAll('[data-target-choice]').length`);
  console.log("STEP2_NO_EXECUTION: posts=" + postsBeforeChoice + " landingUnchanged=" + (sha(landingMid) === landingHashBefore) + " newBackups=" + (backupsMid.length - backupsBeforeEdit.length) + " bubbles=" + bubbleStillThere);
  assert(postsBeforeChoice === 0, "no edit job/POST may be sent before the user chooses (got " + postsBeforeChoice + ")");
  assert(sha(landingMid) === landingHashBefore, "landing.html must stay byte-identical before the choice");
  assert(backupsMid.length === backupsBeforeEdit.length, "no backup dir may be created before the choice");
  assert(bubbleStillThere === 1, "exactly one choice bubble expected");
  await cdp.screenshot("target-choice-01-bubble");

  // Direct server conflict without choice -> 409, nothing executed.
  const direct = await cdp.eval(`(async () => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/joker-engineer', { method: 'POST', headers, body: JSON.stringify({ action: 'edit_project', selectedSlug: ${JSON.stringify(SLUG)}, prompt: ${JSON.stringify(EDIT_PROMPT)}, sync: true }) });
    const j = await res.json().catch(() => ({}));
    return { status: res.status, ok: j.ok, error: String(j.error || ''), selectedSlug: j.selectedSlug || '', mentionedSlug: j.mentionedSlug || '' };
  })()`);
  console.log("STEP2_DIRECT_409:", JSON.stringify(direct));
  assert(direct.status === 409, "direct edit_project conflict without choice must return 409");
  assert(direct.ok === false && direct.error.includes("تعارض في اسم المشروع"), "409 must carry the explicit conflict message");
  assert(direct.selectedSlug === SLUG && direct.mentionedSlug === "main-website", "409 must report both slugs");
  assert(sha(fs.readFileSync(landingPath, "utf8")) === landingHashBefore, "landing.html untouched after 409");
  assert(backupsList().length === backupsBeforeEdit.length, "no backups after 409");
  assert(!fs.readFileSync(path.join(projectsDir, SLUG, "index.html"), "utf8").includes(MARKER), "new project must stay untouched after 409");

  // ---- Step 3: click "عدّل main-website" ----
  await cdp.eval(`document.getElementById('ccTargetChoiceMentionedBtn').click(); true`);
  let landingEdited = false;
  for (let i = 0; i < 60; i++) {
    await sleep(800);
    if (fs.readFileSync(landingPath, "utf8").includes(MARKER)) { landingEdited = true; break; }
  }
  await sleep(1500);
  const postsAfterMentioned = await cdp.eval(`window.__tgPosts`);
  const lastPost = postsAfterMentioned[postsAfterMentioned.length - 1] || {};
  console.log("STEP3_AFTER_MENTIONED_CLICK: landingEdited=" + landingEdited + " posts=" + JSON.stringify(postsAfterMentioned.map((p) => ({ action: p.action, selectedSlug: p.selectedSlug, confirmed: p.targetChoiceConfirmed }))));
  assert(landingEdited, "clicking 'عدّل main-website' must execute the edit on landing.html");
  assert(lastPost.action === "edit_project" && lastPost.selectedSlug === "main-website" && lastPost.targetChoiceConfirmed === true, "chosen main-website must be sent with targetChoiceConfirmed=true: " + JSON.stringify(lastPost));
  const landingAfterFirst = fs.readFileSync(landingPath, "utf8");
  assert(landingAfterFirst.split(MARKER).length === 2, "landing.html must contain exactly one marker after first edit");
  const activeAfterMentioned = (await snapshot()).active;
  console.log("STEP3_ACTIVE:", activeAfterMentioned);
  await cdp.screenshot("target-choice-02-after-mentioned");

  // ---- Step 4: same conflicting prompt, now choose the active/new project ----
  // Re-activate the built project (the first edit switched the UI to main-website).
  await cdp.eval(`setUnifiedProject(${JSON.stringify(SLUG)}, true); true`);
  await sleep(800);
  const activeReset = (await snapshot()).active;
  console.log("STEP4_ACTIVE_RESET:", activeReset);
  assert(activeReset === SLUG, "UI must be able to switch back to the built project; active=" + activeReset);
  const postsCountBeforeSecond = (await cdp.eval(`window.__tgPosts.length`));
  await submit(EDIT_PROMPT);
  let bubble2 = false;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    const n = await cdp.eval(`document.querySelectorAll('[data-target-choice]').length`);
    if (n >= 2) { bubble2 = true; break; }
  }
  assert(bubble2, "second choice bubble did not appear");
  await cdp.eval(`(() => { const rows = document.querySelectorAll('[data-target-choice]'); const last = rows[rows.length - 1]; last.querySelector('#ccTargetChoiceActiveBtn').click(); return true; })()`);
  let newProjFile = false;
  for (let i = 0; i < 60; i++) {
    await sleep(800);
    const p = path.join(projectsDir, SLUG, "index.html");
    if (fs.existsSync(p) && fs.readFileSync(p, "utf8").includes(MARKER)) { newProjFile = true; break; }
  }
  await sleep(1200);
  const postsAfterActive = await cdp.eval(`window.__tgPosts`);
  const lastPost2 = postsAfterActive[postsAfterActive.length - 1] || {};
  console.log("STEP4_AFTER_ACTIVE_CLICK: newProjectGotEdit=" + newProjFile + " postsCount=" + postsAfterActive.length + " last=" + JSON.stringify({ action: lastPost2.action, selectedSlug: lastPost2.selectedSlug, confirmed: lastPost2.targetChoiceConfirmed }));
  assert(newProjFile, "clicking the active/new project button must edit that project");
  assert(postsAfterActive.length > postsCountBeforeSecond, "second flow must have sent a new edit POST");
  assert(lastPost2.action === "edit_project" && lastPost2.selectedSlug === SLUG && lastPost2.targetChoiceConfirmed === true, "chosen new project must be sent with targetChoiceConfirmed=true: " + JSON.stringify(lastPost2));
  assert(sha(fs.readFileSync(landingPath, "utf8")) === sha(landingAfterFirst), "root landing.html must not change when the other project is chosen");
  await cdp.screenshot("target-choice-03-after-active");

  console.log("FAKE_HITS_FINAL:", JSON.stringify(fakeHits));
  console.log("TARGET_CHOICE_E2E_ALL_PASS");
} catch (e) {
  console.error("TARGET_CHOICE_E2E_FATAL:", e?.stack || e);
  process.exitCode = 1;
} finally {
  try { if (cdp) cdp.close(); } catch (_) {}
  try { if (electronProc) electronProc.kill(); } catch (_) {}
  try { if (serverProc) serverProc.kill(); } catch (_) {}
  await sleep(600);
  // Cleanup only this run's artifacts.
  try { if (fs.readFileSync(landingPath, "utf8") !== landingBefore) fs.writeFileSync(landingPath, landingBefore, "utf8"); } catch (_) {}
  try { if (ctxBefore !== null && fs.readFileSync(ctxPath, "utf8") !== ctxBefore) fs.writeFileSync(ctxPath, ctxBefore, "utf8"); } catch (_) {}
  for (const d of (fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir) : [])) {
    if (!projectsBefore.has(d)) {
      try { fs.rmSync(path.join(projectsDir, d), { recursive: true, force: true }); console.log("[CLEANUP] removed projects/" + d); } catch (_) {}
    }
  }
  try { fs.rmSync(path.join(ROOT, "exports", `${SLUG}.zip`), { force: true }); } catch (_) {}
  for (const b of backupsList()) {
    if (!backupsBefore.includes(b)) {
      try { fs.rmSync(path.join(backupsDir, b), { recursive: true, force: true }); console.log("[CLEANUP] removed .engineer-backups/" + b); } catch (_) {}
    }
  }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  try { fs.rmSync(TMP_USER_DATA, { recursive: true, force: true }); } catch (_) {}
  try { await new Promise((r) => fakeServer.close(r)); } catch (_) {}
  console.log("CLEANUP_DONE: landingRestored=" + (sha(fs.readFileSync(landingPath, "utf8")) === landingHashBefore));
}
process.exit(process.exitCode || 0);
