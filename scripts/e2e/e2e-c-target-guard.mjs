// Electron CDP E2E Verification: Phase C (both cases: 1. mismatch shows two-button target choice with nothing executed, 2. selected project allowed with banner)
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const EV = path.join(process.env.TEMP || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
fs.mkdirSync(EV, { recursive: true });
const UD = path.join(EV, "electron-c-" + Date.now());
fs.mkdirSync(UD, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const landingPath = path.join(ROOT, "landing.html");
const origLanding = fs.readFileSync(landingPath);
const origLandingHash = crypto.createHash("sha256").update(origLanding).digest("hex");
const todoHtmlPath = path.join(ROOT, "projects", "todo-pro", "index.html");
const origTodoHash = crypto.createHash("sha256").update(fs.readFileSync(todoHtmlPath)).digest("hex");

const proc = spawn(ELECTRON, [
  "--remote-debugging-port=9341",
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
      const r = await fetch("http://127.0.0.1:9341/json/version");
      if (r.ok) { wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(500);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 1, sessionId = null;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") {
      errors.push("CONSOLE[error]: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" | ").slice(0, 300));
    }
    if (m.method === "Runtime.exceptionThrown") {
      const d = m.params?.exceptionDetails;
      errors.push("EXCEPTION: " + (d?.exception?.description || d?.text || "").slice(0, 300));
    }
    if (m.method === "Log.entryAdded" && m.params?.entry?.level === "error") {
      errors.push("LOG[error]: " + String(m.params.entry.text || "").slice(0, 300));
    }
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
  await send("Log.enable");
  await send("Page.navigate", { url: "http://127.0.0.1:3000/command-center" });
  await sleep(2800);
  errors.length = 0; // baseline: only capture errors after navigation settles

  // Case C1: Select profit-engine, then ask to edit todo-pro -> MUST SHOW two-button choice (عدّل todo-pro / عدّل profit-engine), nothing executed
  await send("Runtime.evaluate", {
    expression: `(() => {
      if (typeof setUnifiedProject === 'function') setUnifiedProject('profit-engine', true);
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = 'عدّل العنوان في مشروع todo-pro إلى مرحباً';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`,
  });
  await sleep(2200);
  const c1Body = await send("Runtime.evaluate", { expression: "(document.getElementById('ccChatStream')?.innerText || document.body.innerText)", returnByValue: true });
  const c1Shot = await send("Page.captureScreenshot", { format: "png" });
  const c1Out = path.join(EV, "c-01-mismatch-rejected.png");
  fs.writeFileSync(c1Out, Buffer.from(c1Shot.result.data, "base64"));
  const c1Text = c1Body.result?.result?.value || "";
  const c1ChoiceEval = await send("Runtime.evaluate", { expression: `(() => { const b = document.querySelector('[data-target-choice]'); return b ? { text: b.innerText, m: document.getElementById('ccTargetChoiceMentionedBtn')?.innerText || '', a: document.getElementById('ccTargetChoiceActiveBtn')?.innerText || '' } : null; })()`, returnByValue: true });
  const c1Choice = c1ChoiceEval.result?.result?.value;
  const c1Rejected = Boolean(c1Choice && c1Choice.m.includes("todo-pro") && c1Choice.a.includes("profit-engine") && !c1Text.includes("تم رفض التعديل"));
  const afterTodoHash = crypto.createHash("sha256").update(fs.readFileSync(todoHtmlPath)).digest("hex");
  console.log("C1_SHOT:", c1Out);
  console.log("C1_CHOICE_BUBBLE:", Boolean(c1Choice), "C1_CHOICE_OK:", c1Rejected, "TODO_UNCHANGED:", afterTodoHash === origTodoHash);
  if (!c1Rejected || afterTodoHash !== origTodoHash) {
    throw new Error("C1 failed: expected two-button target choice and untouched todo-pro. Text tail: " + c1Text.slice(-500));
  }

  // Case C2: Select main-website, send a valid edit on landing.html -> MUST SHOW "سيُعدَّل المشروع: main-website" AND SUCCEED
  await send("Runtime.evaluate", {
    expression: `(() => {
      if (typeof setUnifiedProject === 'function') setUnifiedProject('main-website', true);
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = 'landing.html:\\n  <!-- e2e-c2-allowed -->\\n  <div hidden data-c2-allowed="1"></div>';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`,
  });
  await sleep(1300);
  const bannerEval = await send("Runtime.evaluate", { expression: "document.getElementById('ccChatStream')?.innerText || ''", returnByValue: true });
  const bannerText = bannerEval.result?.result?.value || "";
  const bannerShot = await send("Page.captureScreenshot", { format: "png" });
  const bannerOut = path.join(EV, "c-02-selected-banner.png");
  fs.writeFileSync(bannerOut, Buffer.from(bannerShot.result.data, "base64"));
  const alertAtBanner = await send("Runtime.evaluate", { expression: "Boolean(document.getElementById('jokerSelfDiagAlert'))", returnByValue: true });
  const bannerVisible = bannerText.includes("سيُعدَّل المشروع: main-website");
  console.log("C2_BANNER_SHOT:", bannerOut);
  console.log("C2_BANNER_AT_1.3S:", bannerVisible, "SELF_DIAG_ALERT_AT_BANNER:", alertAtBanner.result?.result?.value === true);
  if (!bannerVisible) throw new Error("C2 banner not visible at 1.3s. Text tail: " + bannerText.slice(-300));
  if (alertAtBanner.result?.result?.value === true) throw new Error("C2: jokerSelfDiagAlert visible at banner time — a runtime error occurred");

  let c2Text = "", hasSuccess = false;
  for (let i = 0; i < 12 && !hasSuccess; i++) {
    await sleep(1000);
    const r = await send("Runtime.evaluate", { expression: "document.getElementById('ccChatStream')?.innerText || ''", returnByValue: true });
    c2Text = r.result?.result?.value || "";
    hasSuccess = c2Text.includes("تم حقن الكود وحفظه في landing.html");
  }
  const c2Shot = await send("Page.captureScreenshot", { format: "png" });
  const c2Out = path.join(EV, "c-02-selected-allowed.png");
  fs.writeFileSync(c2Out, Buffer.from(c2Shot.result.data, "base64"));
  const finalAlert = await send("Runtime.evaluate", { expression: "Boolean(document.getElementById('jokerSelfDiagAlert'))", returnByValue: true });
  const hasBanner = c2Text.includes("سيُعدَّل المشروع: main-website");
  console.log("C2_SHOT:", c2Out);
  console.log("C2_BANNER:", hasBanner, "C2_SUCCESS:", hasSuccess, "SELF_DIAG_ALERT_FINAL:", finalAlert.result?.result?.value === true);
  if (!hasBanner || !hasSuccess) {
    throw new Error("C2 failed: expected target project banner + allowed edit. Text tail: " + c2Text.slice(-500));
  }
  if (finalAlert.result?.result?.value === true) {
    throw new Error("C2: jokerSelfDiagAlert visible at completion — a runtime error occurred");
  }
  if (errors.length) {
    console.log("CAPTURED_ERRORS:\n" + errors.join("\n"));
    throw new Error("C2: " + errors.length + " runtime error(s) captured during the flow (see above)");
  }

  ws.close();
  console.log("PHASE_C_ALL_PASS");
} finally {
  fs.writeFileSync(landingPath, origLanding);
  const restoredHash = crypto.createHash("sha256").update(fs.readFileSync(landingPath)).digest("hex");
  console.log("LANDING_RESTORED_CLEAN:", restoredHash === origLandingHash);
  proc.kill();
}
