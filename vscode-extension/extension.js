"use strict";

const vscode = require("vscode");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");

const KNOWN_REPO = "C:\\Users\\Hp\\OneDrive\\Desktop\\mahmoud-landing";

function cfg() {
  return vscode.workspace.getConfiguration("mrJoker");
}

function serverUrl() {
  return String(cfg().get("serverUrl") || "http://localhost:3000").replace(/\/+$/, "");
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveRepoPath() {
  const configured = String(cfg().get("repoPath") || "").trim();
  if (configured && fs.existsSync(path.join(configured, "dev-server.mjs"))) return configured;
  for (const folder of vscode.workspace.workspaceFolders || []) {
    const candidate = folder.uri.fsPath;
    if (fs.existsSync(path.join(candidate, "dev-server.mjs"))) return candidate;
  }
  if (fs.existsSync(path.join(KNOWN_REPO, "dev-server.mjs"))) return KNOWN_REPO;
  return "";
}

function resolveNodePath() {
  const configured = String(cfg().get("nodePath") || "").trim();
  if (configured) return configured;
  const standard = "C:\\Program Files\\nodejs\\node.exe";
  if (fs.existsSync(standard)) return standard;
  return "node";
}

async function startServer(client) {
  if (await client.ping(1500)) return true;
  const repo = resolveRepoPath();
  if (!repo) {
    const pick = await vscode.window.showErrorMessage(
      "مش لاقي dev-server.mjs. حدّد مسار مستودع mahmoud-landing في الإعدادات.",
      "افتح الإعدادات"
    );
    if (pick) vscode.commands.executeCommand("workbench.action.openSettings", "mrJoker.repoPath");
    return false;
  }
  try {
    const child = spawn(resolveNodePath(), ["dev-server.mjs"], {
      cwd: repo,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.on("error", () => {});
    child.unref();
  } catch (error) {
    vscode.window.showErrorMessage("مش قدرت أشغّل السيرفر: " + error.message);
    return false;
  }
  vscode.window.showInformationMessage("بشغّل سيرفر مستر جوكر…");
  for (let i = 0; i < 30; i += 1) {
    await delay(1000);
    if (await client.ping(1200)) {
      vscode.window.showInformationMessage("سيرفر مستر جوكر اشتغل على " + serverUrl());
      return true;
    }
  }
  vscode.window.showWarningMessage(
    "السيرفر ما ردّش خلال 30 ثانية. جرّب تشغّله من التيرمنال: node dev-server.mjs"
  );
  return false;
}

async function ensureServer(client, interactive) {
  if (await client.ping(1800)) return true;
  if (!interactive) return false;
  const pick = await vscode.window.showWarningMessage(
    "سيرفر مستر جوكر مش شغال على " + serverUrl() + ". أشغّله دلوقتي؟",
    "شغّله",
    "أنا هشغّله بنفسي"
  );
  if (pick !== "شغّله") return false;
  return startServer(client);
}

function friendlyError(error) {
  const message = String(error && error.message ? error.message : error || "");
  if (/401|403|unauthorized|forbidden|مصادقة|صلاحية|جلسة/i.test(message)) {
    return "خطأ مصادقة مع سيرفر مستر جوكر (401/403): جدّد الجلسة المحلية أو أعد تشغيل السيرفر.";
  }
  if (/abort|timeout|timed out|مهلة/i.test(message)) {
    return "انتهت مهلة انتظار الرد من السيرفر. جرّب مرة أخرى.";
  }
  if (/429|quota|rate.?limit|حصة/i.test(message)) {
    return "تم تجاوز حصة الموديل مؤقتاً (HTTP 429). انتظر قليلاً أو بدّل للمحرك المحلي.";
  }
  if (/502|503|gemini|deepseek|ollama|model|موديل/i.test(message)) {
    return "خطأ في استجابة موديل الذكاء (502/503): " + message;
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|network|connect/i.test(message)) {
    return "مش قادر أوصل للسيرفر. اتأكد إنه شغال على " + serverUrl() + ".";
  }
  return message || "حصلت مشكلة غير متوقعة.";
}

class JokerClient {
  constructor(context) {
    this.context = context;
    this.token = "";
    this.tokenAt = 0;
  }

  async getToken(force) {
    if (!force && this.token && Date.now() - this.tokenAt < 10 * 60 * 1000) return this.token;
    const response = await fetch(serverUrl() + "/api/joker-local-session", {
      signal: AbortSignal.timeout(4000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) throw new Error("تعذّر الحصول على جلسة محلية من السيرفر.");
    this.token = data.token;
    this.tokenAt = Date.now();
    return this.token;
  }

  async request(pathname, options) {
    const opts = options || {};
    const method = opts.method || "GET";
    const timeout = opts.timeout || 45000;
    const useAuth = opts.auth !== false;
    const run = async (forceToken) => {
      const headers = { "Content-Type": "application/json" };
      if (useAuth) {
        try {
          const token = await this.getToken(forceToken);
          if (token) headers["x-joker-session"] = token;
        } catch (_) {
          // Loopback requests are trusted by the local dev server even without a token.
        }
      }
      const sig = opts.signal
        ? AbortSignal.any([opts.signal, AbortSignal.timeout(timeout)])
        : AbortSignal.timeout(timeout);
      return fetch(serverUrl() + pathname, {
        method,
        headers,
        body: opts.body == null ? undefined : JSON.stringify(opts.body),
        signal: sig,
      });
    };
    let response = await run(false);
    if (response.status === 401 && useAuth) response = await run(true);
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = { ok: response.ok, raw: text };
    }
    if (!response.ok && !data.error) data.error = "HTTP " + response.status;
    return data;
  }

  async ping(timeout) {
    try {
      const data = await this.request("/api/joker-local-session", {
        timeout: timeout || 2000,
        auth: false,
      });
      return Boolean(data && data.ok && data.token);
    } catch (_) {
      return false;
    }
  }

  async brain(message, screenContext, history, signal) {
    return this.request("/api/joker-brain", {
      method: "POST",
      timeout: 50000,
      signal,
      body: { message, screenContext, history },
    });
  }

  async brainAudio(audioBase64, mimeType, screenContext, history, signal) {
    return this.request("/api/joker-brain", {
      method: "POST",
      timeout: 120000,
      signal,
      body: { audioBase64, mimeType, screenContext, history },
    });
  }

  async executor(payload, timeout) {
    return this.request("/api/joker-executor", {
      method: "POST",
      timeout: timeout || 60000,
      body: payload,
    });
  }

  async engineer(payload, timeout) {
    const start = await this.request("/api/joker-engineer", {
      method: "POST",
      timeout: timeout || 90000,
      body: payload,
    });
    if (!start || !start.jobId) return start;
    const deadline = Date.now() + (timeout || 90000);
    while (Date.now() < deadline) {
      await delay(1500);
      const snap = await this.request(
        "/api/joker-engineer?action=job&jobId=" + encodeURIComponent(start.jobId),
        { method: "GET", timeout: 15000 }
      );
      if (snap && (snap.status === "completed" || snap.status === "failed" || snap.result)) {
        return snap.result || { ok: snap.status === "completed", error: snap.error || "" };
      }
    }
    throw new Error("انتهت مهلة انتظار نتيجة محرك المهندس (jobId: " + start.jobId + ")");
  }
}

function classifyIntent(prompt) {
  const p = String(prompt || "").trim();
  const hasFormulaNumbers = /\d/.test(p) && /(احسب|حساب|معادلة|نقطة التعادل|هامش|تسعير|أرباح|ارباح|حاسبة|pert|evm|roi|break.?even)/i.test(p);
  const isStrictFormula = /(نقطة التعادل|pert|evm|roi|break.?even)/i.test(p);
  if (hasFormulaNumbers || isStrictFormula) return { route: "executor", action: "equation_trace" };

  const explicitBuild = /(?:^|\s)(?:ابنِ|ابني|ابن|أنشئ|انشئ|اصنع|build|create)\s+(?:لي\s+|مشروع\s+)?([a-z][a-z0-9-]*)\s*[:：]/i.exec(p);
  if (explicitBuild) return { route: "engineer", action: "build_project", projectName: explicitBuild[1] };

  const isEditVerb = /(غيّر|غير|عدّل|عدل|أضف|اضف|احذف|بدّل|صلّح|أصلح|حدّث|حدث|edit|change|update|fix|modify)/i.test(p);
  const isEditTarget = /(main-website|movie-night|mr-speak|aqar|landing\.html|index\.html|command-center\.html|الصفحة الرئيسية|الموقع الرئيسي|لاندينج|projects\/[a-z0-9-]+|مشروع\s+[a-z0-9-]+)/i.test(p);
  if (isEditVerb && isEditTarget) return { route: "engineer", action: "edit_project" };

  return { route: "brain", action: "chat" };
}

function activeEditorContext() {
  const editor = vscode.window.activeTextEditor;
  const workspaceName = vscode.workspace.name || "";
  if (!editor) {
    return {
      context: { page: "vscode", workspace: workspaceName, activeFile: "", note: "مفيش ملف مفتوح" },
      label: "مفيش ملف مفتوح",
      editor: null,
    };
  }
  const doc = editor.document;
  const selection = editor.selection;
  const selectedText = selection && !selection.isEmpty ? doc.getText(selection).slice(0, 6000) : "";
  const diagnostics = vscode.languages
    .getDiagnostics(doc.uri)
    .filter((d) => d.severity === vscode.DiagnosticSeverity.Error || d.severity === vscode.DiagnosticSeverity.Warning)
    .slice(0, 12)
    .map((d) => (d.range.start.line + 1) + ": " + d.message);
  const relative = vscode.workspace.asRelativePath(doc.uri, false);
  const selectedLines = selectedText ? selection.end.line - selection.start.line + 1 : 0;
  const label = path.basename(doc.fileName) + (selectedLines ? " · تحديد " + selectedLines + " سطر" : "");
  return {
    context: {
      page: "vscode",
      workspace: workspaceName,
      activeFile: relative,
      language: doc.languageId,
      totalLines: doc.lineCount,
      selection: selectedText,
      selectionStartLine: selection ? selection.start.line + 1 : 0,
      selectionEndLine: selection ? selection.end.line + 1 : 0,
      diagnostics,
    },
    label,
    editor,
  };
}

function languageForFence(language) {
  const key = String(language || "").toLowerCase();
  const map = {
    js: "javascript",
    jsx: "javascriptreact",
    ts: "typescript",
    tsx: "typescriptreact",
    html: "html",
    css: "css",
    scss: "scss",
    json: "json",
    md: "markdown",
    py: "python",
    java: "java",
    php: "php",
    sql: "sql",
    sh: "shellscript",
    bash: "shellscript",
    yml: "yaml",
    yaml: "yaml",
    xml: "xml",
  };
  return map[key] || "plaintext";
}

async function applyCodeToEditor(code) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    await openInNewFile(code);
    return;
  }
  const edit = new vscode.WorkspaceEdit();
  if (editor.selection && !editor.selection.isEmpty) {
    edit.replace(editor.document.uri, editor.selection, code);
  } else {
    edit.insert(editor.document.uri, editor.selection.active, code);
  }
  const applied = await vscode.workspace.applyEdit(edit);
  if (applied) {
    vscode.window.showInformationMessage("اتطبّق الكود في الملف — راجعه واحفظ لو تمام.");
  } else {
    vscode.window.showErrorMessage("تعذّر تطبيق الكود في الملف.");
  }
}

async function openInNewFile(code, language) {
  const doc = await vscode.workspace.openTextDocument({
    content: code,
    language: languageForFence(language),
  });
  await vscode.window.showTextDocument(doc, { preview: false });
}

class ChatViewProvider {
  constructor(context, client) {
    this.context = context;
    this.client = client;
    this.view = null;
    this.history = [];
  }

  resolveWebviewView(view) {
    this.view = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, "media")],
    };
    const nonce = crypto.randomBytes(16).toString("base64");
    view.webview.html = this.buildHtml(view.webview, nonce);
    view.webview.onDidReceiveMessage((message) => this.onMessage(message));
    view.onDidChangeVisibility(() => {
      if (view.visible) {
        this.postStatus();
        this.postContext();
      }
    });
    this.postStatus();
    this.postContext();
  }

  buildHtml(webview, nonce) {
    const file = vscode.Uri.joinPath(this.context.extensionUri, "media", "chat.html");
    let html = fs.readFileSync(file.fsPath, "utf8");
    const csp = webview.cspSource;
    html = html
      .replace(/\{\{cspSource\}\}/g, () => csp)
      .replace(/\{\{nonce\}\}/g, () => nonce)
      .replace(/\{\{serverUrl\}\}/g, () => JSON.stringify(serverUrl()));
    return html;
  }

  post(message) {
    if (this.view) this.view.webview.postMessage(message);
  }

  async postStatus() {
    const online = await this.client.ping(1800);
    this.post({ type: "status", online, serverUrl: serverUrl() });
  }

  postContext() {
    const info = activeEditorContext();
    this.post({ type: "context", label: info.label, hasEditor: Boolean(info.editor) });
  }

  async onMessage(message) {
    const type = message && message.type;
    if (type === "ready") {
      this.postStatus();
      this.postContext();
      return;
    }
    if (type === "send") {
      await this.ask(message.text, { attachContext: message.attachContext });
      return;
    }
    if (type === "quick") {
      await this.quick(message.id);
      return;
    }
    if (type === "applyCode") {
      await applyCodeToEditor(String(message.code || ""));
      return;
    }
    if (type === "newFile") {
      await openInNewFile(String(message.code || ""), message.language);
      return;
    }
    if (type === "speak") {
      await this.speakRealJokerVoice(String(message.text || ""));
      return;
    }
    if (type === "stop") {
      this.stopExecution();
      return;
    }
    if (type === "voiceStart") {
      this.startNativeVoice();
      return;
    }
    if (type === "voiceStop") {
      await this.stopNativeVoice(Boolean(message.attachContext));
      return;
    }
    if (type === "openCommandCenter") {
      await vscode.commands.executeCommand("mrJoker.openCommandCenter");
      return;
    }
    if (type === "startServer") {
      const ok = await startServer(this.client);
      await this.postStatus();
      if (ok) this.post({ type: "notice", text: "السيرفر اشتغل — اكتب طلبك." });
      return;
    }
    if (type === "openUrl") {
      const url = String(message.url || "");
      if (/^https?:\/\//i.test(url) || /^\//.test(url)) {
        const target = /^\//.test(url) ? serverUrl() + url : url;
        await vscode.env.openExternal(vscode.Uri.parse(target));
      }
      return;
    }
    if (type === "reset") {
      this.reset();
    }
  }

  startNativeVoice() {
    if (this._voiceProc) return;
    const os = require("os");
    const { spawn } = require("child_process");
    this._voiceWav = path.join(os.tmpdir(), `joker_vscode_mic_${Date.now()}.wav`);
    const micDev = "audio=@device_cm_{33D9A762-90C8-11D0-BD43-00A0C911CE86}\\wave_{1B597A52-F91D-4A49-BAEE-58EA4E078BAD}";
    try {
      this._voiceProc = spawn("ffmpeg", ["-y", "-f", "dshow", "-i", micDev, "-ac", "1", "-ar", "16000", "-t", "20", this._voiceWav], {
        windowsHide: true,
        stdio: ["pipe", "ignore", "ignore"],
      });
      this._voiceProc.on("error", () => {
        this._voiceProc = null;
        this.post({ type: "voiceState", recording: false });
        this.post({ type: "error", text: "تعذّر تشغيل الميكروفون عبر FFmpeg." });
      });
      this.post({ type: "voiceState", recording: true });
      this.post({ type: "notice", text: "🎙️ جاري التسجيل داخل VS Code... اتكلم واضغط ⏹ للإرسال." });
    } catch (e) {
      this._voiceProc = null;
      this.post({ type: "voiceState", recording: false });
      this.post({ type: "error", text: "تعذّر بدء التسجيل: " + (e && e.message ? e.message : e) });
    }
  }

  async stopNativeVoice(attachContext) {
    const proc = this._voiceProc;
    const wavPath = this._voiceWav;
    this._voiceProc = null;
    this.post({ type: "voiceState", recording: false });
    if (!proc || !wavPath) return;

    await new Promise((resolve) => {
      let done = false;
      const fin = () => { if (!done) { done = true; resolve(); } };
      proc.once("close", fin);
      try { proc.stdin.write("q\n"); } catch (_) {}
      setTimeout(() => { try { proc.kill("SIGINT"); } catch (_) {} fin(); }, 1800);
    });

    if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size < 2000) {
      this.post({ type: "notice", text: "لم يتم التقاط صوت واضح — جرّب تتكلم أقرب للمايك واضغط ⏹ بعد ما تخلص." });
      return;
    }

    const b64 = fs.readFileSync(wavPath).toString("base64");
    try { fs.unlinkSync(wavPath); } catch (_) {}

    this.post({ type: "busy", busy: true });
    try {
      const ctxInfo = attachContext ? activeEditorContext() : { label: "", editor: null };
      const screenContext = { page: "vscode", isOwner: true, activeFile: ctxInfo.label || "" };
      const data = await this.client.brainAudio(b64, "audio/wav", screenContext, this.history.slice(-10));
      if (data && data.heard) {
        this.post({ type: "user", text: "🎙️ " + data.heard });
        this.history.push({ role: "user", text: data.heard });
      }
      if (data && data.reply) {
        this.post({
          type: "reply",
          reply: data.reply,
          text: data.reply,
          details: data.details || "",
          equations: Array.isArray(data.equations) ? data.equations : [],
          mode: data.mode || "voice",
          contextLabel: ctxInfo.label || "",
          action: data.action || {},
        });
        this.history.push({ role: "assistant", content: data.reply });
      } else {
        this.post({ type: "notice", text: "مستر جوكر مسمعش كلام واضح في التسجيل — جرّب تاني." });
      }
    } catch (e) {
      if (e && e.name === "AbortError") {
        this.post({ type: "notice", text: "⏹ تم إيقاف التنفيذ فوراً." });
      } else {
        this.post({ type: "error", text: friendlyError(e) });
      }
    } finally {
      this._activeAbort = null;
      this.post({ type: "busy", busy: false });
    }
  }

  async speakRealJokerVoice(text) {
    const clean = String(text || "").trim().slice(0, 500);
    if (!clean) return;
    try {
      const headers = { "Content-Type": "application/json" };
      try {
        const tok = await this.client.getToken(false);
        if (tok) headers["x-joker-session"] = tok;
      } catch (_) {}
      const res = await fetch(serverUrl() + "/api/joker-voice", {
        method: "POST",
        headers,
        body: JSON.stringify({ text: clean, voice: "ar-eg-concierge-6", preferFast: true }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        this.post({ type: "notice", text: "صوت مستر جوكر مشغول مؤقتاً (حصة Gemini TTS اليومية)، جرّب تاني بعد شوية." });
        return;
      }
      const ct = (res.headers.get("content-type") || "audio/wav").split(";")[0];
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500) {
        this.post({ type: "notice", text: "لم يصل ملف صوتي من السيرفر — جرّب تاني." });
        return;
      }
      this.post({ type: "playAudio", dataUrl: `data:${ct};base64,${buf.toString("base64")}` });
    } catch (e) {
      this.post({ type: "notice", text: "تعذّر تشغيل صوت مستر جوكر المصري: " + friendlyError(e) });
    }
  }

  stopExecution() {
    if (this._voiceProc) {
      try { this._voiceProc.kill("SIGINT"); } catch (_) {}
      this._voiceProc = null;
      this.post({ type: "voiceState", recording: false });
    }
    if (this._activeAbort) {
      try { this._activeAbort.abort(); } catch (_) {}
      this._activeAbort = null;
    }
    this.post({ type: "busy", busy: false });
    this.post({ type: "notice", text: "⏹ تم إيقاف تنفيذ مستر جوكر فوراً." });
  }

  reset() {
    this.history = [];
    this.post({ type: "reset" });
    this.postContext();
  }

  async ask(text, options) {
    const opts = options || {};
    const prompt = String(text || "").trim();
    if (!prompt) return;
    const display = String(opts.displayText || prompt).slice(0, 300);
    this.post({ type: "user", text: display });
    this.post({ type: "busy", busy: true });
    try {
      if (!(await ensureServer(this.client, true))) {
        throw new Error("السيرفر مش شغال. شغّله وبعدين ابعت تاني.");
      }
      const info = activeEditorContext();
      const includeContext =
        opts.attachContext !== undefined ? Boolean(opts.attachContext) : Boolean(cfg().get("includeContext"));
      const screenContext = includeContext
        ? info.context
        : { page: "vscode", workspace: vscode.workspace.name || "" };
      this._activeAbort = new AbortController();
      const routed = classifyIntent(prompt);
      let data;
      let reply;
      let details = "";
      let equations = [];
      if (routed.route === "executor") {
        data = await this.client.executor({ action: routed.action, prompt }, 45000);
        if (!data || data.ok === false) throw new Error((data && data.error) || "فشل حساب المعادلة.");
        const traces = Array.isArray(data.traces) ? data.traces : (Array.isArray(data.equation_traces) ? data.equation_traces : []);
        if (!traces.length && !data.reply) {
          data = await this.client.brain(prompt, screenContext, this.history.slice(-8), this._activeAbort.signal);
          if (!data || data.ok === false) throw new Error((data && data.error) || "رد غير صالح من السيرفر.");
          reply = String(data.reply || "").trim() || "تم الاستلام.";
          details = String(data.details || "").trim();
          equations = Array.isArray(data.equations) ? data.equations : [];
        } else {
          equations = traces.map((t) => `${t.formula || t.name || t.kind} | ${t.substitution || ""} ${t.result || ""}`.trim());
          reply = traces.length
            ? traces.map((t) => `${t.name || t.kind}: ${t.substitution ? t.substitution + " " : ""}${t.result || ""}`).join("\n")
            : String(data.reply || data.message || "تم الحساب.");
          details = "تم التوجيه إلى /api/joker-executor (" + routed.action + ")";
        }
      } else if (routed.route === "engineer") {
        const engPayload = routed.action === "edit_project"
          ? { action: "edit_project", prompt }
          : { prompt, projectName: routed.projectName };
        data = await this.client.engineer(engPayload, 120000);
        if (!data || data.ok === false || (data.qa && data.qa.ok === false)) {
          throw new Error((data && data.error) || "فشل التنفيذ في محرك المهندس.");
        }
        reply = String(data.message || data.summaryAr || "تم التنفيذ بنجاح.").trim();
        details = "تم التوجيه إلى /api/joker-engineer (" + routed.action + ")";
      } else {
        data = await this.client.brain(prompt, screenContext, this.history.slice(-8), this._activeAbort.signal);
        if (!data || data.ok === false) throw new Error((data && data.error) || "رد غير صالح من السيرفر.");
        reply = String(data.reply || "").trim() || "تم الاستلام.";
        details = String(data.details || "").trim();
        equations = Array.isArray(data.equations) ? data.equations : [];
      }
      this.history.push({ role: "user", content: prompt }, { role: "assistant", content: reply });
      if (this.history.length > 16) this.history = this.history.slice(-16);
      this.post({
        type: "reply",
        reply,
        details,
        equations,
        mode: data.mode || routed.route,
        action: data.action || null,
        contextLabel: includeContext ? info.label : "",
      });
    } catch (error) {
      if (error && (error.name === "AbortError" || /aborted/i.test(String(error.message || "")))) {
        this.post({ type: "notice", text: "⏹ تم إيقاف التنفيذ فوراً." });
      } else {
        this.post({
          type: "error",
          text: friendlyError(error),
          canStart: true,
        });
      }
    } finally {
      this._activeAbort = null;
      this.post({ type: "busy", busy: false });
    }
  }

  async quick(id) {
    if (id === "fix") return this.fixCurrentFile();
    if (id === "explain") return this.explainCurrentFile();
    if (id === "selection") return this.askSelection();
    if (id === "review") return this.reviewWorkspace();
    return undefined;
  }

  maxCodeChars() {
    const value = Number(cfg().get("maxCodeChars"));
    return Number.isFinite(value) && value > 2000 ? value : 24000;
  }

  currentDiagnostics(editor) {
    return vscode.languages
      .getDiagnostics(editor.document.uri)
      .filter((d) => d.severity === vscode.DiagnosticSeverity.Error || d.severity === vscode.DiagnosticSeverity.Warning)
      .slice(0, 25)
      .map((d) => (d.range.start.line + 1) + ": " + d.message);
  }

  async fixCurrentFile() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage("افتح ملف الأول عشان أصلّحه.");
      return;
    }
    const relative = vscode.workspace.asRelativePath(editor.document.uri, false);
    const code = editor.document.getText().slice(0, this.maxCodeChars());
    const diagnostics = this.currentDiagnostics(editor);
    const prompt = [
      "راجع الملف ده وصلّح كل المشاكل اللي فيه (أخطاء، منطق، أمان، أداء).",
      "رجّع الملف كامل بعد التعديل في بلوك كود واحد بس، وبعده سطرين شرح بالمصري.",
      "المسار: " + relative,
      "اللغة: " + editor.document.languageId,
      diagnostics.length ? "الأخطاء المرصودة:\n- " + diagnostics.join("\n- ") : "مفيش أخطاء مرصودة من VS Code.",
      "```" + editor.document.languageId + "\n" + code + "\n```",
    ].join("\n");
    await this.ask(prompt, { displayText: "صلّح الملف: " + path.basename(relative), attachContext: false });
  }

  async explainCurrentFile() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage("افتح ملف الأول عشان أشرحه.");
      return;
    }
    const relative = vscode.workspace.asRelativePath(editor.document.uri, false);
    const code = editor.document.getText().slice(0, this.maxCodeChars());
    const prompt = [
      "اشرح الملف ده بالتفصيل وبالمصري: وظيفته، أهم الأجزاء، طريقة الشغل، وأي مخاطر أو تحسينات.",
      "المسار: " + relative,
      "اللغة: " + editor.document.languageId,
      "```" + editor.document.languageId + "\n" + code + "\n```",
    ].join("\n");
    await this.ask(prompt, { displayText: "اشرح الملف: " + path.basename(relative), attachContext: false });
  }

  async askSelection() {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !editor.selection || editor.selection.isEmpty) {
      vscode.window.showWarningMessage("حدّد كود الأول وبعدين اسألني عنه.");
      return;
    }
    const relative = vscode.workspace.asRelativePath(editor.document.uri, false);
    const code = editor.document.getText(editor.selection).slice(0, this.maxCodeChars());
    const startLine = editor.selection.start.line + 1;
    const endLine = editor.selection.end.line + 1;
    const prompt = [
      "راجع التحديد ده من ملف " + relative + " (سطر " + startLine + " لـ " + endLine + ").",
      "اشرحه، حدّد أي مشكلة، ولو محتاج تعديل رجّع النسخة المعدلة في بلوك كود.",
      "```" + editor.document.languageId + "\n" + code + "\n```",
    ].join("\n");
    await this.ask(prompt, { displayText: "اسأل عن التحديد في " + path.basename(relative), attachContext: true });
  }

  async reviewWorkspace() {
    const files = await vscode.workspace.findFiles(
      "**/*",
      "**/{node_modules,.git,dist,build,out,.next,coverage,.venv,venv,vendor}/**",
      100
    );
    const fileList = files.map((uri) => vscode.workspace.asRelativePath(uri, false)).slice(0, 100);
    const diagnostics = vscode.languages.getDiagnostics();
    const problems = [];
    let errorCount = 0;
    let warningCount = 0;
    for (const [uri, list] of diagnostics) {
      const errors = list.filter((d) => d.severity === vscode.DiagnosticSeverity.Error);
      const warnings = list.filter((d) => d.severity === vscode.DiagnosticSeverity.Warning);
      if (!errors.length && !warnings.length) continue;
      errorCount += errors.length;
      warningCount += warnings.length;
      if (problems.length < 20) {
        problems.push(
          vscode.workspace.asRelativePath(uri, false) +
            ": " +
            errors.length +
            " خطأ / " +
            warnings.length +
            " تحذير" +
            (errors[0] ? " — أول خطأ: " + errors[0].message : "")
        );
      }
    }
    const prompt = [
      "راجع حالة المشروع ده بالمصري واقترح أهم 5 إصلاحات مرتبة بالخطورة.",
      "المشروع: " + (vscode.workspace.name || "غير مسمى"),
      "عدد الملفات المرصودة: " + fileList.length,
      "إجمالي الأخطاء: " + errorCount + " · التحذيرات: " + warningCount,
      problems.length ? "أهم المشاكل:\n- " + problems.join("\n- ") : "مفيش أخطاء أو تحذيرات مرصودة.",
      "أهم الملفات:\n- " + fileList.slice(0, 60).join("\n- "),
    ].join("\n");
    await this.ask(prompt, { displayText: "راجع المشروع: " + (vscode.workspace.name || ""), attachContext: false });
  }
}

function hasAntigravity() {
  try {
    return Boolean(vscode.extensions && vscode.extensions.getExtension("google.google-antigravity"));
  } catch (_) {
    return false;
  }
}

async function activate(context) {
  const client = new JokerClient(context);
  const provider = new ChatViewProvider(context, client);
  const antigravityProvider = new ChatViewProvider(context, client);
  const primaryProvider = () => (hasAntigravity() ? antigravityProvider : provider);
  const focusChat = async () => {
    const target = hasAntigravity() ? "mrJoker.antigravityView" : "mrJoker.chatView";
    try {
      await vscode.commands.executeCommand(target + ".focus");
    } catch (_) {
      await vscode.commands.executeCommand("mrJoker.chatView.focus");
    }
    const active = primaryProvider();
    active.postStatus();
    active.postContext();
  };

  const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusItem.command = "mrJoker.openChat";
  statusItem.text = "$(sparkle) مستر جوكر";
  statusItem.tooltip = "افتح شات مستر جوكر";
  statusItem.show();

  let refreshing = false;
  const refreshStatus = async () => {
    if (refreshing) return;
    refreshing = true;
    try {
      const online = await client.ping(1800);
      statusItem.text = online ? "$(sparkle) مستر جوكر" : "$(debug-disconnect) مستر جوكر";
      statusItem.tooltip = online
        ? "متصل بـ " + serverUrl() + " — اضغط لفتح الشات"
        : "السيرفر مش شغال على " + serverUrl() + " — اضغط لفتح الشات وتشغيله";
      statusItem.backgroundColor = online ? undefined : new vscode.ThemeColor("statusBarItem.warningBackground");
    } finally {
      refreshing = false;
    }
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("mrJoker.chatView", provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("mrJoker.antigravityView", antigravityProvider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.openChat", async () => {
      await focusChat();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.askSelection", async () => {
      await focusChat();
      await primaryProvider().askSelection();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.explainFile", async () => {
      await focusChat();
      await primaryProvider().explainCurrentFile();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.fixFile", async () => {
      await focusChat();
      await primaryProvider().fixCurrentFile();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.reviewWorkspace", async () => {
      await focusChat();
      await primaryProvider().reviewWorkspace();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.openCommandCenter", async () => {
      if (!(await ensureServer(client, true))) return;
      await vscode.env.openExternal(vscode.Uri.parse(serverUrl() + "/command-center"));
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.checkServer", async () => {
      const online = await client.ping(3000);
      if (online) {
        vscode.window.showInformationMessage("مستر جوكر متصل على " + serverUrl());
      } else {
        const pick = await vscode.window.showWarningMessage(
          "السيرفر مش شغال على " + serverUrl() + ".",
          "شغّله"
        );
        if (pick) await startServer(client);
      }
      await refreshStatus();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.startServer", async () => {
      await startServer(client);
      await refreshStatus();
      provider.postStatus();
      antigravityProvider.postStatus();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("mrJoker.resetChat", async () => {
      primaryProvider().reset();
      await focusChat();
    })
  );

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => {
      provider.postContext();
      antigravityProvider.postContext();
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("mrJoker")) {
        refreshStatus();
        provider.postStatus();
        antigravityProvider.postStatus();
      }
    })
  );

  const timer = setInterval(refreshStatus, 60000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });

  refreshStatus();
  if (Boolean(cfg().get("autoStart"))) {
    ensureServer(client, false).then((online) => {
      if (!online) startServer(client).then(refreshStatus);
    });
  }
}

function deactivate() {}

module.exports = { activate, deactivate, classifyIntent, friendlyError, JokerClient };
