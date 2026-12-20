// Electron CDP Webview UI Verification: real vscode-extension/media/chat.html + extension.js pricing equation
import fs from "node:fs";
import http from "node:http";
import Module from "node:module";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing";
const DESKTOP = path.join(ROOT, "desktop");
const ELECTRON = path.join(DESKTOP, "node_modules", "electron", "dist", "electron.exe");
const EV = path.join(process.env.TEMP || "C:/Users/Hp/AppData/Local/Temp", "joker-evidence");
fs.mkdirSync(EV, { recursive: true });
const UD = path.join(EV, "electron-vscode-" + Date.now());
fs.mkdirSync(UD, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const require = Module.createRequire(import.meta.url);
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") {
    return {
      workspace: {
        getConfiguration: () => ({ get: (k) => (k === "serverUrl" ? "http://127.0.0.1:3000" : "") }),
        workspaceFolders: [],
        name: "mahmoud-landing",
      },
      window: {
        activeTextEditor: null,
        showInformationMessage: () => {},
        showWarningMessage: () => {},
        showErrorMessage: () => {},
      },
      languages: { getDiagnostics: () => [] },
    };
  }
  return origLoad.apply(this, arguments);
};

const { classifyIntent, JokerClient } = require(path.join(ROOT, "vscode-extension", "extension.js"));
const client = new JokerClient({});

// Host real vscode-extension/media/chat.html on a temporary loopback port with acquireVsCodeApi bridge
const rawHtml = fs.readFileSync(path.join(ROOT, "vscode-extension", "media", "chat.html"), "utf8");
const nonce = "jokerVscodeE2eNonce";
const bridgeScript = `
<script nonce="${nonce}">
  window.acquireVsCodeApi = function () {
    let state = {};
    return {
      getState: () => state,
      setState: (s) => { state = s || {}; },
      postMessage: async (msg) => {
        if (!msg) return;
        if (msg.type === "ready" || msg.type === "checkServer") {
          window.postMessage({ type: "status", online: true, serverUrl: "http://127.0.0.1:3000" }, "*");
          return;
        }
        if (msg.type === "send" && msg.text) {
          window.postMessage({ type: "user", text: msg.text }, "*");
          window.postMessage({ type: "busy", busy: true }, "*");
          const r = await fetch("/__ext_send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: msg.text }),
          }).then((x) => x.json());
          window.postMessage(r, "*");
          window.postMessage({ type: "busy", busy: false }, "*");
        }
      },
    };
  };
</script>`;

const renderedHtml = rawHtml
  .replace(/content="default-src[^"]*"/i, `content="default-src 'self' http://127.0.0.1:*; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src 'self' data:;"`)
  .replaceAll("{{nonce}}", nonce)
  .replaceAll("{{serverUrl}}", JSON.stringify("http://127.0.0.1:3000"))
  .replace(`<script nonce="${nonce}">`, `${bridgeScript}\n<script nonce="${nonce}">`);

const srv = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/__ext_send") {
    let buf = "";
    for await (const chunk of req) buf += chunk;
    const { prompt } = JSON.parse(buf || "{}");
    const routed = classifyIntent(prompt);
    const data = await client.executor({ action: routed.action, prompt }, 45000);
    const traces = data.traces || data.equation_traces || [];
    const equations = traces.map((t) => `${t.formula || t.name} | ${t.substitution || ""} ${t.result || ""}`.trim());
    const reply = traces.map((t) => `${t.name || t.kind}: ${t.substitution ? t.substitution + " " : ""}${t.result || ""}`).join("\n");
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      type: "reply",
      reply,
      details: `تم التوجيه إلى /api/joker-executor (${routed.action})`,
      equations,
      mode: routed.route,
    }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(renderedHtml);
});

await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const hostPort = srv.address().port;

const proc = spawn(ELECTRON, [
  "--remote-debugging-port=9343",
  "--user-data-dir=" + UD,
  "--window-size=440,780",
  "--no-sandbox",
  "--headless=new",
  ".",
], { cwd: DESKTOP, env: { ...process.env, JOKER_TEST: "1" }, stdio: "ignore" });

try {
  let wsUrl;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch("http://127.0.0.1:9343/json/version");
      if (r.ok) { wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(500);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 1, sessionId = null;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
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
  await send("Emulation.setDeviceMetricsOverride", { width: 440, height: 780, deviceScaleFactor: 2, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${hostPort}/` });
  await sleep(1500);

  await send("Runtime.evaluate", {
    expression: `(() => {
      const inp = document.getElementById('input');
      inp.value = 'احسب تسعير مشروع 100 ساعة بسعر 200 وتكاليف 6000 وهامش 35%';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('sendBtn').click();
    })()`,
  });
  await sleep(2200);

  const uiBody = await send("Runtime.evaluate", { expression: "document.body.innerText", returnByValue: true });
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const out = path.join(EV, "vscode-01-pricing-ui.png");
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  const txt = uiBody.result?.result?.value || "";
  console.log("VSCODE_UI_SHOT:", out);
  console.log("VSCODE_UI_HAS_40000:", txt.includes("40,000") && txt.includes("14,000"));
  if (!txt.includes("40,000") || !txt.includes("14,000")) {
    throw new Error("VS Code UI did not display 40,000 / 14,000: " + txt);
  }
  ws.close();
  console.log("VSCODE_UI_PASS");
} finally {
  srv.close();
  proc.kill();
}
