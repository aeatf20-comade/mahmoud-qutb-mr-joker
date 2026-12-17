"use strict";

const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
const http = require("http");
const { execFile } = require("child_process");

let jokerOutputChannel = null;
function getJokerOutput() {
  if (!jokerOutputChannel) jokerOutputChannel = vscode.window.createOutputChannel("Mr. Joker");
  return jokerOutputChannel;
}

function readLocalJokerToken() {
  try {
    const ws = getWorkspaceDir();
    const envPath = path.join(ws, ".env.local");
    if (!fs.existsSync(envPath)) return "";
    const raw = fs.readFileSync(envPath, "utf8");
    const m = raw.match(/^(?:JOKER_ADMIN_SECRET|JOKER_ADMIN_TOKEN)=(.+)$/m);
    return m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
  } catch (_) {
    return "";
  }
}

function postLocalJokerApi(apiPath, payload, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const bodyStr = JSON.stringify(payload || {});
    const token = readLocalJokerToken();
    const headers = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(bodyStr),
    };
    if (token) headers["x-joker-token"] = token;

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: 3000,
        path: apiPath,
        method: "POST",
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(data || "{}");
            resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, data: parsed });
          } catch (_) {
            resolve({ ok: false, status: res.statusCode, data: { raw: data } });
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ ok: false, status: 408, data: { error: "انتهت مهلة الاتصال بسيرفر مستر جوكر (localhost:3000)." } });
    });
    req.on("error", (err) => {
      resolve({ ok: false, status: 503, data: { error: `تعذر الاتصال بسيرفر مستر جوكر على localhost:3000: ${err.message}` } });
    });
    req.write(bodyStr);
    req.end();
  });
}

async function runJokerCommandInVsCode(commandText) {
  const out = getJokerOutput();
  const cmd = String(commandText || "").trim();
  if (!cmd) return null;
  out.show(true);
  out.appendLine(`\n[Mr. Joker Command] ${new Date().toLocaleTimeString()} -> ${cmd}`);

  const isSelfEvolveMetrics = /(معادلات التطوير الذاتي|صحة الكود|self[_ -]?evolve|tech debt|كفاءة التنفيذ)/i.test(cmd);
  const res = isSelfEvolveMetrics
    ? await postLocalJokerApi("/api/joker-self-upgrade", { action: "self_evolve_metrics", workspace: "mahmoud-landing" })
    : await postLocalJokerApi("/api/joker-core", { message: cmd, prompt: cmd, source: "vscode-extension" });

  const summary =
    res.data?.summaryAr ||
    res.data?.reply ||
    res.data?.message ||
    res.data?.error ||
    JSON.stringify(res.data).slice(0, 600);

  out.appendLine(`HTTP ${res.status} | OK=${res.ok}`);
  out.appendLine(summary);
  if (res.data?.formulas) {
    out.appendLine(JSON.stringify(res.data.formulas, null, 2));
  }
  if (Array.isArray(res.data?.steps) && res.data.steps.length) {
    out.appendLine("Steps:");
    for (const s of res.data.steps) out.appendLine(` - [${s.status || "info"}] ${s.phase || ""}: ${s.detail || ""}`);
  }
  return { ...res, summary };
}

function findOpenCodeCli() {
  const appData = process.env.APPDATA || "";
  const localAppData = process.env.LOCALAPPDATA || "";

  if (appData) {
    const cliRoot = path.join(appData, "ai.opencode.desktop", "cli");
    if (fs.existsSync(cliRoot)) {
      try {
        const dirs = fs
          .readdirSync(cliRoot, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => path.join(cliRoot, d.name, "opencode-cli.exe"))
          .filter((p) => fs.existsSync(p))
          .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
        if (dirs.length) return dirs[0];
      } catch (_) {}
    }
  }

  const candidates = [
    localAppData ? path.join(localAppData, "Programs", "ai.opencode.desktop", "resources", "opencode-cli.exe") : "",
    appData ? path.join(appData, "npm", "opencode.exe") : "",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return "opencode";
}

function findDesktopExe() {
  const localAppData = process.env.LOCALAPPDATA || "";
  if (!localAppData) return "";
  const exe = path.join(localAppData, "Programs", "ai.opencode.desktop", "OpenCode.exe");
  return fs.existsSync(exe) ? exe : "";
}

function runCli(cliPath, args, timeoutMs = 8000) {
  return new Promise((resolve) => {
    execFile(
      cliPath,
      args,
      { timeout: timeoutMs, windowsHide: true, cwd: getWorkspaceDir() },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          stdout: String(stdout || ""),
          stderr: String(stderr || ""),
          combined: String(stdout || "") + "\n" + String(stderr || ""),
        });
      }
    );
  });
}

function getWorkspaceDir() {
  const folders = vscode.workspace.workspaceFolders;
  if (folders && folders.length > 0) return folders[0].uri.fsPath;
  return process.env.USERPROFILE || process.cwd();
}

function getActiveFileMention() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return "";
  const doc = editor.document;
  const rel = vscode.workspace.asRelativePath(doc.uri, false);
  let ref = "@" + rel;
  const sel = editor.selection;
  if (sel && !sel.isEmpty) {
    const start = sel.start.line + 1;
    const end = sel.end.character === 0 && sel.end.line > sel.start.line ? sel.end.line : sel.end.line + 1;
    ref += start === end ? `#${start}` : `#${start}-${end}`;
  }
  return ref;
}

async function ensureServiceAndPair(cliPath) {
  let statusRes = await runCli(cliPath, ["service", "status"], 5000);
  let baseMatch = statusRes.combined.match(/https?:\/\/127\.0\.0\.1:\d+/i);

  if (!baseMatch) {
    await runCli(cliPath, ["service", "start"], 10000);
    statusRes = await runCli(cliPath, ["service", "status"], 5000);
    baseMatch = statusRes.combined.match(/https?:\/\/127\.0\.0\.1:\d+/i);
  }

  const verRes = await runCli(cliPath, ["--version"], 4000);
  const version = (verRes.stdout.trim().split(/\r?\n/)[0] || "OpenCode v2").trim();

  const pairRes = await runCli(cliPath, ["pair"], 6000);
  const pairMatch = pairRes.combined.match(/https?:\/\/127\.0\.0\.1:(\d+)(\/auth\/connect\/[^\s]+)/i);

  if (pairMatch) {
    const port = Number(pairMatch[1]);
    const pathPart = pairMatch[2];
    const baseUrl = `http://127.0.0.1:${port}`;
    return { ok: true, version, port, baseUrl, pairUrl: baseUrl + pathPart };
  }

  if (baseMatch) {
    const baseUrl = baseMatch[0];
    const portMatch = baseUrl.match(/:(\d+)$/);
    const port = portMatch ? Number(portMatch[1]) : 28894;
    return { ok: true, version, port, baseUrl, pairUrl: baseUrl + "/" };
  }

  return { ok: false, version, port: 0, baseUrl: "", pairUrl: "" };
}

function openNativeTuiTerminal(context, locationBeside = false) {
  const cliPath = findOpenCodeCli();
  const existing = vscode.window.terminals.find((t) => t.name === "OpenCode" && t.exitStatus === undefined);
  if (existing) {
    existing.show();
    return existing;
  }
  const term = vscode.window.createTerminal({
    name: "OpenCode",
    shellPath: cliPath,
    cwd: getWorkspaceDir(),
    iconPath: vscode.Uri.file(context.asAbsolutePath("media/opencode-activity.svg")),
    location: locationBeside ? { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false } : undefined,
    env: { OPENCODE_CALLER: "vscode" },
  });
  term.show();
  return term;
}

class OpenCodeSidebarProvider {
  constructor(context) {
    this.context = context;
    this.view = null;
    this.lastPairUrl = "";
  }

  async resolveWebviewView(webviewView) {
    this.view = webviewView;
    await this.render();

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === "openTerminal") {
        openNativeTuiTerminal(this.context, false);
      } else if (msg.type === "openBeside") {
        openNativeTuiTerminal(this.context, true);
      } else if (msg.type === "reconnect") {
        await this.render();
      } else if (msg.type === "openExternal") {
        await this.openExternal();
      } else if (msg.type === "sendJokerCommand") {
        const result = await runJokerCommandInVsCode(msg.text || "");
        if (result && this.view) {
          this.view.webview.postMessage({ type: "jokerResult", ok: result.ok, summary: result.summary });
        }
      } else if (msg.type === "runSelfEvolveMetrics") {
        const result = await runJokerCommandInVsCode("معادلات التطوير الذاتي وصحة الكود");
        if (result && this.view) {
          this.view.webview.postMessage({ type: "jokerResult", ok: result.ok, summary: result.summary });
        }
      } else if (msg.type === "sendActiveFile") {
        const mention = getActiveFileMention();
        if (!mention) {
          vscode.window.showInformationMessage("افتح أي ملف في المحرر أولاً لإرسال مساره إلى OpenCode.");
          return;
        }
        await vscode.env.clipboard.writeText(mention);
        const existing = vscode.window.terminals.find((t) => t.name === "OpenCode" && t.exitStatus === undefined);
        if (existing) {
          existing.sendText(mention + " ", false);
          existing.show();
        } else {
          vscode.window.showInformationMessage(`تم نسخ ${mention} للحافظة — الصقه مباشرة في شات OpenCode.`);
        }
      }
    });
  }

  async openExternal() {
    const cliPath = findOpenCodeCli();
    const info = await ensureServiceAndPair(cliPath);
    if (info.ok && info.pairUrl) {
      await vscode.env.openExternal(vscode.Uri.parse(info.pairUrl));
      return;
    }
    const desktopExe = findDesktopExe();
    if (desktopExe) {
      execFile(desktopExe, [], { windowsHide: false });
    }
  }

  async render() {
    if (!this.view) return;
    const cliPath = findOpenCodeCli();
    const info = await ensureServiceAndPair(cliPath);
    this.lastPairUrl = info.pairUrl;

    const portMapping = info.port
      ? [{ webviewPort: info.port, extensionHostPort: info.port }]
      : [];

    this.view.webview.options = {
      enableScripts: true,
      portMapping,
    };

    let iframeSrc = info.pairUrl;
    if (info.ok && info.pairUrl) {
      try {
        const extUri = await vscode.env.asExternalUri(vscode.Uri.parse(info.baseUrl));
        const baseMapped = extUri.toString().replace(/\/+$/, "");
        const suffix = info.pairUrl.slice(info.baseUrl.length);
        iframeSrc = baseMapped + suffix;
      } catch (_) {
        iframeSrc = info.pairUrl;
      }
    }

    this.view.webview.html = this.buildHtml(info, iframeSrc);
  }

  buildHtml(info, iframeSrc) {
    const safeVer = String(info.version || "OpenCode").replace(/[<>&"]/g, "");
    const safeSrc = String(iframeSrc || "").replace(/"/g, "&quot;");

    const bodyContent = info.ok && safeSrc
      ? `<iframe id="ocFrame" class="oc-frame" src="${safeSrc}" allow="clipboard-read; clipboard-write"></iframe>`
      : `<div class="oc-empty">
           <h3>خدمة OpenCode غير متصلة حالياً</h3>
           <p>اضغط «تحديث» لتشغيل خدمة الخلفية تلقائياً، أو افتح التيرمينال التفاعلي مباشرة.</p>
           <div class="oc-empty-actions">
             <button class="btn primary" onclick="send('reconnect')">🔄 تشغيل وتحديث</button>
             <button class="btn" onclick="send('openTerminal')">⚡ فتح تيرمينال OpenCode</button>
           </div>
         </div>`;

    return `<!DOCTYPE html>
<html lang="ar">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src http://127.0.0.1:* http://localhost:* https://*; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--vscode-sideBar-background, #0f1117);
      color: var(--vscode-sideBar-foreground, #e5e7eb);
      font-family: var(--vscode-font-family, system-ui, sans-serif);
      display: flex;
      flex-direction: column;
    }
    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      background: var(--vscode-editorWidget-background, rgba(255,255,255,0.03));
      border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border, rgba(255,255,255,0.08));
      flex-wrap: wrap;
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      opacity: 0.9;
      white-space: nowrap;
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: ${info.ok ? "#10b981" : "#f59e0b"};
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .btn {
      background: var(--vscode-button-secondaryBackground, rgba(255,255,255,0.08));
      color: var(--vscode-button-secondaryForeground, #e5e7eb);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 5px;
      padding: 3px 7px;
      font-size: 11px;
      cursor: pointer;
    }
    .btn:hover {
      background: var(--vscode-button-secondaryHoverBackground, rgba(255,255,255,0.15));
    }
    .btn.primary {
      background: var(--vscode-button-background, #0ea5e9);
      color: var(--vscode-button-foreground, #ffffff);
      border-color: transparent;
    }
    .oc-frame {
      flex: 1;
      width: 100%;
      height: 100%;
      border: 0;
      background: #0f1117;
    }
    .oc-empty {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 24px 16px;
      gap: 10px;
      direction: rtl;
    }
    .oc-empty h3 { font-size: 14px; }
    .oc-empty p { font-size: 12px; opacity: 0.8; line-height: 1.6; }
    .oc-empty-actions { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; justify-content: center; }
    .joker-bar {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 6px 8px;
      background: rgba(14, 165, 233, 0.06);
      border-bottom: 1px solid rgba(56, 189, 248, 0.22);
      direction: rtl;
    }
    .joker-row { display: flex; gap: 4px; align-items: center; }
    .joker-input {
      flex: 1;
      background: var(--vscode-input-background, #0b1120);
      color: var(--vscode-input-foreground, #f8fafc);
      border: 1px solid rgba(56, 189, 248, 0.35);
      border-radius: 5px;
      padding: 4px 8px;
      font-size: 11px;
      font-family: inherit;
    }
    .joker-out {
      font-size: 11px;
      line-height: 1.45;
      color: #bae6fd;
      background: rgba(2, 6, 23, 0.7);
      border-radius: 5px;
      padding: 5px 7px;
      max-height: 96px;
      overflow-y: auto;
      display: none;
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="status"><span class="dot"></span>${safeVer}</span>
    <div class="actions">
      <button class="btn primary" title="معادلات التطوير الذاتي وصحة الكود" onclick="send('runSelfEvolveMetrics')">🧠 تطوير ذاتي</button>
      <button class="btn" title="فتح تيرمينال OpenCode التفاعلي" onclick="send('openTerminal')">⚡ تيرمينال</button>
      <button class="btn" title="نسخ/إرسال مسار الملف الحالي (@file)" onclick="send('sendActiveFile')">📎 ملف</button>
      <button class="btn" title="إعادة الاتصال وتحديث الجلسة" onclick="send('reconnect')">🔄</button>
      <button class="btn" title="فتح في نافذة كاملة" onclick="send('openExternal')">↗</button>
    </div>
  </div>
  <div class="joker-bar">
    <div class="joker-row">
      <input id="jokerCmdInput" class="joker-input" type="text" placeholder="اكتب أمر أو معادلة لمستر جوكر (localhost:3000)..." onkeydown="if(event.key==='Enter')submitJoker()" />
      <button class="btn primary" onclick="submitJoker()">▶ نفّذ</button>
    </div>
    <div id="jokerOut" class="joker-out"></div>
  </div>
  ${bodyContent}
  <script>
    const vscode = acquireVsCodeApi();
    function send(type, extra) { vscode.postMessage(Object.assign({ type }, extra || {})); }
    function submitJoker() {
      const inp = document.getElementById("jokerCmdInput");
      const out = document.getElementById("jokerOut");
      const text = (inp && inp.value || "").trim();
      if (!text) return;
      out.style.display = "block";
      out.textContent = "⏳ جاري الإرسال إلى مستر جوكر...";
      send("sendJokerCommand", { text });
      inp.value = "";
    }
    window.addEventListener("message", (event) => {
      const msg = event.data || {};
      if (msg.type === "jokerResult") {
        const out = document.getElementById("jokerOut");
        if (out) {
          out.style.display = "block";
          out.textContent = (msg.ok ? "✅ " : "⚠️ ") + (msg.summary || "");
        }
      }
    });
  </script>
</body>
</html>`;
  }
}

function activate(context) {
  const provider = new OpenCodeSidebarProvider(context);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("opencodeSidebar.mainView", provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("opencodeSidebar.openSidebar", async () => {
      await vscode.commands.executeCommand("opencodeSidebar.mainView.focus");
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("opencodeSidebar.launchTuiTerminal", () => {
      openNativeTuiTerminal(context, false);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("opencodeSidebar.reconnect", async () => {
      await provider.render();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("opencodeSidebar.openExternalWeb", async () => {
      await provider.openExternal();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("opencodeSidebar.sendJokerCommand", async () => {
      const input = await vscode.window.showInputBox({
        prompt: "اكتب أمر أو معادلة لتنفيذها عبر مستر جوكر (localhost:3000)",
        placeHolder: "مثال: احسب معادلات التطوير الذاتي أو عدل اسعار الموقع",
      });
      if (!input) return;
      const res = await runJokerCommandInVsCode(input);
      if (res) {
        vscode.window.showInformationMessage(`Mr. Joker: ${String(res.summary || "").slice(0, 140)}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("opencodeSidebar.runSelfEvolution", async () => {
      const res = await runJokerCommandInVsCode("معادلات التطوير الذاتي وصحة الكود");
      if (res) {
        vscode.window.showInformationMessage(`Mr. Joker Self-Evolution: ${String(res.summary || "").slice(0, 140)}`);
      }
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
