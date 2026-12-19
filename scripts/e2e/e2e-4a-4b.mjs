// Electron CDP E2E Verification: 4A (Arabic edit on landing.html), 4B (Pricing 40,000)
// Uses real loopback URL http://127.0.0.1:3000/command-center and /api/joker-local-session (never prints any token).
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const OUT_DIR = path.join(process.env.LOCALAPPDATA || "C:/Users/Hp/AppData/Local", "Temp", "opencode", "joker-e2e");
const TMP_USER_DATA = path.join(OUT_DIR, `electron-profile-${Date.now()}`);
const PORT = 9335;
const BASE_URL = "http://127.0.0.1:3000";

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
    this.listeners = [];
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
          } else {
            for (const fn of this.listeners) fn(msg);
          }
        } catch (_) {}
      };
    });
  }
  onEvent(fn) { this.listeners.push(fn); }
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
      }, 30000);
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) {
      throw new Error("Eval error: " + JSON.stringify(r.result.exceptionDetails.text));
    }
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
  const env = { ...process.env, JOKER_TEST: "1", ENGINEER_MODEL: "gemini-3.8-flash" };
  const proc = spawn(ELECTRON, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${TMP_USER_DATA}`,
    "--window-size=1400,900",
    "--no-sandbox",
    "--headless=new",
    ".",
  ], { cwd: DESKTOP, env, stdio: ["ignore", "pipe", "pipe"] });

  proc.stderr.on("data", (d) => {
    const s = d.toString().trim();
    if (s && !/Gpu|EGL|DevTools listening/i.test(s)) console.log("[ELECTRON-ERR]", s.slice(0, 300));
  });

  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) {
        const info = await r.json();
        return { proc, wsUrl: info.webSocketDebuggerUrl };
      }
    } catch (_) {}
    await sleep(800);
  }
  throw new Error("Electron CDP did not become ready");
}

function redactToken(str) {
  return String(str || "").replace(/jks_[A-Za-z0-9._-]+/g, "jks_[REDACTED]");
}

async function main() {
  // Check local session endpoint directly (without printing token)
  const sessRes = await fetch(`${BASE_URL}/api/joker-local-session`);
  const sessData = await sessRes.json();
  console.log(`LOCAL_SESSION_CHECK: status=${sessRes.status} ok=${sessData.ok} scope=${sessData.scope} hasToken=${Boolean(sessData.token)}`);
  if (!sessRes.ok || !sessData.ok || !sessData.token) {
    throw new Error("Local session endpoint failed: " + sessRes.status);
  }

  const { proc, wsUrl } = await startElectron();
  const cdp = new CdpClient(wsUrl);
  try {
    await cdp.connect();
    await sleep(800);
    const targets = (await cdp.send("Target.getTargets")).result.targetInfos;
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Electron page target found");
    const attach = await cdp.send("Target.attachToTarget", { targetId: pageTarget.targetId, flatten: true });
    cdp.sessionId = attach.result.sessionId;

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    const consoleErrors = [];
    const engineerResponses = [];
    cdp.onEvent((msg) => {
      if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        consoleErrors.push((msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
      }
      if (msg.method === "Runtime.exceptionThrown") {
        consoleErrors.push("EXCEPTION: " + (msg.params?.exceptionDetails?.text || ""));
      }
      if (msg.method === "Network.responseReceived" && /\/api\/joker-engineer/.test(msg.params?.response?.url || "")) {
        const r = msg.params.response;
        engineerResponses.push({ reqId: msg.params.requestId, url: r.url, status: r.status });
      }
    });

    await cdp.send("Page.navigate", { url: `${BASE_URL}/command-center` });
    for (let i = 0; i < 30; i++) {
      const state = await cdp.eval("document.readyState").catch(() => "");
      if (state === "complete") break;
      await sleep(800);
    }
    await sleep(2500);

    // Ensure Electron page uses real local session check
    const pageSessionOk = await cdp.eval(`
      (async () => {
        const r = await fetch('/api/joker-local-session');
        const d = await r.json();
        return { status: r.status, ok: Boolean(d.ok), scope: d.scope, hasToken: Boolean(d.token) };
      })()
    `);
    console.log("PAGE_LOCAL_SESSION:", JSON.stringify(pageSessionOk));

    // ===== 4A: Arabic edit on landing.html =====
    const prompt4A = "غيّر عنوان الصفحة الرئيسية في landing.html إلى: أهلاً بك";
    await cdp.eval(`(() => {
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = ${JSON.stringify(prompt4A)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(600);
    await cdp.screenshot("4a-01-before-send");

    const t0 = Date.now();
    await cdp.eval(`document.getElementById('ccSendBtn').click();`);
    await sleep(3000);
    await cdp.screenshot("4a-02-during-exec");

    // Wait until SSE logs event "done" or final failure/success bubble appears (up to 90s)
    let final4AChat = "";
    let eqBoardCountDuring4A = 0;
    for (let i = 0; i < 45; i++) {
      await sleep(2000);
      const state = await cdp.eval(`
        (() => {
          const stream = document.getElementById('ccChatStream');
          const text = stream ? stream.innerText : '';
          const eqBoards = document.querySelectorAll('[data-eq-board], .eq-trace-board').length;
          const hasDone = /\\] done[:\\s]/.test(text) || text.includes('فشل التنفيذ — التفاصيل الخام') || text.includes('تم التعديل بنجاح') || text.includes('تم تعديل') || (text.includes('test_result') && text.includes('done'));
          return { text: text.slice(-1500), eqBoards, hasDone };
        })()
      `);
      final4AChat = state.text;
      eqBoardCountDuring4A = state.eqBoards;
      if (state.hasDone) break;
    }
    const elapsed4A = ((Date.now() - t0) / 1000).toFixed(1);
    await sleep(800);
    await cdp.screenshot("4a-03-after-exec");

    console.log(`=== 4A RESULT (${elapsed4A}s) ===`);
    console.log("EQ_BOARDS_DURING_4A:", eqBoardCountDuring4A);
    console.log("ENGINEER_RESPONSES:", JSON.stringify(engineerResponses.map((x) => ({ url: x.url.split("?")[0], status: x.status }))));
    console.log("CHAT_TAIL_4A:", redactToken(final4AChat.slice(-900)));
    console.log("CONSOLE_ERRORS_4A:", JSON.stringify(consoleErrors));

    // Check git diff landing.html
    const diff4A = execFileSync("git", ["-C", ROOT, "--no-pager", "diff", "--", "landing.html"], { encoding: "utf8" });
    console.log("GIT_DIFF_LANDING_HTML:\n" + diff4A.slice(0, 1200));

    // Restore landing.html
    execFileSync("git", ["-C", ROOT, "checkout", "--", "landing.html"], { encoding: "utf8" });
    console.log("RESTORED landing.html via git checkout.");

    // ===== 4B: Pricing equation =====
    const prompt4B = "احسب تسعير مشروع 100 ساعة بسعر 200 وتكاليف 6000 وهامش 35%";
    await cdp.eval(`(() => {
      const el = document.getElementById('ccUnifiedPrompt');
      el.value = ${JSON.stringify(prompt4B)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('ccSendBtn').click();
    })()`);
    let chat4B = "";
    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      chat4B = await cdp.eval(`(document.getElementById('ccChatStream')?.innerText || '').slice(-1500)`);
      if (chat4B.includes("40,000")) break;
    }
    await sleep(600);
    await cdp.screenshot("4b-01-pricing-40000");
    console.log("=== 4B RESULT ===");
    console.log("HAS_40000:", chat4B.includes("40,000"));
    console.log("CHAT_TAIL_4B:", redactToken(chat4B.slice(-500)));
  } finally {
    cdp.close();
    proc.kill();
  }
}

main().catch((e) => {
  console.error("E2E_FATAL:", e);
  process.exit(1);
});
