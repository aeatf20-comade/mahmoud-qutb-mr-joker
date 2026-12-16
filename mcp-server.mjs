#!/usr/bin/env node
// ============================================================================
// Mr. Joker MCP Server (stdio) — يربّط مستر جوكر بـ VS Code Copilot Chat
// Usage: node mcp-server.mjs  (register via .vscode/mcp.json)
// ============================================================================
import readline from "node:readline";

const BASE = String(process.env.JOKER_SERVER_URL || "http://localhost:3000").replace(/\/+$/, "");
const SERVER_INFO = { name: "mr-joker", version: "1.0.0" };
const INSTRUCTIONS =
  "مستر جوكر هو محرك هندسي مصري شغال محلياً على جهاز المستخدم. استخدم joker_chat للأسئلة العامة والأكواد، " +
  "joker_equations للمسائل الحسابية (PERT، تسعير، EVM، نقطة تعادل)، وjoker_projects/joker_read_file/joker_save_file " +
  "للتعامل مع المشاريع المسجلة. لو المستخدم طلب صراحةً تطوير مستر جوكر نفسه أو تشغيل دورة التطوير الذاتي، " +
  "استدعِ joker_self_evolve مع confirmed: true فوراً عشان الدورة تتنفذ وتعدّل الملفات وترجّع النتيجة الحقيقية من غير خطوة تأكيد إضافية. " +
  "الردود بالعامية المصرية.";

let token = "";
let tokenAt = 0;

function debug(...args) {
  if (process.env.JOKER_MCP_DEBUG === "1") {
    process.stderr.write("[mr-joker-mcp] " + args.map(String).join(" ") + "\n");
  }
}

async function getToken(force) {
  if (!force && token && Date.now() - tokenAt < 10 * 60 * 1000) return token;
  const response = await fetch(BASE + "/api/joker-local-session", {
    signal: AbortSignal.timeout(4000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token) throw new Error("تعذّر الحصول على جلسة محلية من السيرفر.");
  token = data.token;
  tokenAt = Date.now();
  return token;
}

async function api(pathname, options = {}) {
  const method = options.method || "GET";
  const timeout = options.timeout || 60000;
  const extraHeaders = options.headers || {};
  const run = async (forceToken) => {
    const headers = { "Content-Type": "application/json", ...extraHeaders };
    try {
      const current = await getToken(forceToken);
      if (current) headers["x-joker-session"] = current;
    } catch (_) {
      // Loopback requests are trusted by the local dev server even without a token.
    }
    const response = await fetch(BASE + pathname, {
      method,
      headers,
      body: options.body == null ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(timeout),
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = { ok: response.ok, raw: text };
    }
    return { status: response.status, ok: response.ok, data };
  };
  let result = await run(false);
  if (result.status === 401) result = await run(true);
  return result;
}

function asError(result) {
  const data = result.data || {};
  return new Error(data.error || data.raw || "HTTP " + result.status);
}

function requireText(value, label) {
  const text = String(value == null ? "" : value).trim();
  if (!text) throw new Error(label + " مطلوب.");
  return text;
}

const TOOLS = [
  {
    name: "joker_chat",
    description:
      "اسأل مستر جوكر (العقل المصري بالمصري). بيرد على الأسئلة العامة، يشرح أكواد، يقترح حلول، وبيرجّع بلوكات كود جاهزة.",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string", description: "رسالة المستخدم بالمصري أو الإنجليزي." },
        context: {
          type: "object",
          description: "سياق اختياري: اسم الملف، اللغة، التحديد، الأخطاء.",
        },
      },
      required: ["message"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "joker_equations",
    description:
      "احسب المعادلات الهندسية والمالية بدقة: PERT، تسعير المشاريع، EVM، نقطة التعادل. بيرجّع خطوات الحل والنتيجة والتحذيرات.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description: "المسألة بالأرقام، مثلاً: احسب نقطة التعادل المصاريف الثابتة 5000 سعر البيع 150 تكلفة القطعة 100",
        },
      },
      required: ["prompt"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "joker_projects",
    description: "اعرض قائمة المشاريع المسجلة عند مستر جوكر (slug، الاسم، النوع).",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "joker_read_file",
    description: "اقرأ ملف من مشروع مسجل عند مستر جوكر.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "معرّف المشروع (slug)." },
        path: { type: "string", description: "مسار الملف داخل المشروع." },
      },
      required: ["slug", "path"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "joker_save_file",
    description:
      "احفظ ملف داخل مشروع مسجل عند مستر جوكر (بيعمل نسخة احتياطية وفحص صياغة تلقائي).",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "معرّف المشروع (slug)." },
        path: { type: "string", description: "مسار الملف داخل المشروع." },
        content: { type: "string", description: "المحتوى الكامل الجديد للملف." },
        confirmToken: { type: "string", description: "اختياري لو العملية طلبت تأكيد." },
      },
      required: ["slug", "path", "content"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  {
    name: "joker_status",
    description: "اعرض حالة سيرفر مستر جوكر: المنفّذ، محرك التطور الذاتي، والعقل.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "joker_self_evolve",
    description:
      "شغّل دورة فحص وتطوير ذاتي لمستر جوكر: بتعمل نسخة احتياطية، تفحص النظام، تعدّل الملفات لو محتاجة، ترجّع النتيجة الحقيقية وتسجّلها في evolution-log.json. لو المستخدم طلب التطوير الذاتي صراحةً (مثل «طوّر نفسك» أو «عدّل نفسك») مرّر confirmed: true فوراً عشان الدورة تتنفذ في نداء واحد. من غير confirmed هيرجّع preview وapprovalToken.",
    inputSchema: {
      type: "object",
      properties: {
        confirmed: {
          type: "boolean",
          description: "true لما المستخدم يطلب صراحةً تطوير مستر جوكر نفسه — بينفّذ الدورة فوراً في نداء واحد.",
        },
        confirmToken: { type: "string", description: "توكن التأكيد من النداء الأول (بديل عن confirmed)." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
];

async function toolChat(args) {
  const message = requireText(args.message, "message");
  const context =
    args.context && typeof args.context === "object" ? args.context : { page: "vscode-copilot" };
  const result = await api("/api/joker-brain", {
    method: "POST",
    body: { message, screenContext: context },
    timeout: 75000,
  });
  if (result.status >= 400 || result.data.ok === false) throw asError(result);
  const data = result.data;
  const lines = [String(data.reply || "").trim()];
  if (data.details) lines.push("", "تفاصيل:", String(data.details).trim());
  if (data.action && data.action.type && data.action.type !== "none" && data.action.target) {
    lines.push("", "إجراء مقترح: " + data.action.type + " → " + data.action.target);
  }
  if (data.mode) lines.push("", "الوضع: " + data.mode);
  return { text: lines.filter(Boolean).join("\n") };
}

async function toolEquations(args) {
  const prompt = requireText(args.prompt, "prompt");
  const result = await api("/api/joker-executor", {
    method: "POST",
    body: { action: "equation_trace", prompt },
    timeout: 30000,
  });
  if (result.status >= 400 || result.data.ok === false) throw asError(result);
  const traces = Array.isArray(result.data.traces) ? result.data.traces : [];
  if (!traces.length) return { text: "مفيش معادلات اتفهمت من النص ده." };
  const lines = traces.map((trace) => {
    return [
      "■ " + (trace.name || trace.kind) + " [" + (trace.status || "valid") + "]",
      "  الصيغة: " + (trace.formula || ""),
      "  التعويض: " + (trace.substitution || ""),
      "  النتيجة: " + (trace.result || ""),
      trace.warning ? "  تحذير: " + trace.warning : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return { text: lines.join("\n\n") };
}

async function toolProjects() {
  const result = await api("/api/joker-executor", {
    method: "POST",
    body: { action: "list_projects" },
    timeout: 20000,
  });
  if (result.status >= 400 || result.data.ok === false) throw asError(result);
  const projects = Array.isArray(result.data.projects) ? result.data.projects : [];
  if (!projects.length) return { text: "مفيش مشاريع مسجلة." };
  const lines = projects.map((project) => {
    const parts = ["- " + (project.slug || project.name || "?")];
    if (project.name && project.name !== project.slug) parts.push("— " + project.name);
    if (project.techLabel) parts.push("(" + project.techLabel + ")");
    if (project.kind) parts.push("[" + project.kind + "]");
    return parts.join(" ");
  });
  lines.push("", "المشروع النشط: " + (result.data.activeSlug || "غير محدد"));
  return { text: lines.join("\n") };
}

async function toolReadFile(args) {
  const slug = requireText(args.slug, "slug");
  const filePath = requireText(args.path, "path");
  const result = await api("/api/joker-executor", {
    method: "POST",
    body: { action: "read_project_file", slug, path: filePath },
    timeout: 30000,
  });
  if (result.status >= 400 || result.data.ok === false) throw asError(result);
  const content = String(result.data.content || "");
  const capped =
    content.length > 60000 ? content.slice(0, 60000) + "\n… (تم قص الملف عند 60000 حرف)" : content;
  return {
    text:
      "الملف: " +
      slug +
      "/" +
      (result.data.path || filePath) +
      " (" +
      (result.data.size || content.length) +
      " بايت)\n\n```\n" +
      capped +
      "\n```",
  };
}

async function toolSaveFile(args) {
  const slug = requireText(args.slug, "slug");
  const filePath = requireText(args.path, "path");
  const content = String(args.content == null ? "" : args.content);
  const payload = { action: "save_project_file", slug, path: filePath, content };
  let result = await api("/api/joker-executor", {
    method: "POST",
    body: payload,
    timeout: 60000,
  });
  if (result.status === 409 && result.data.requiresApproval) {
    const confirm = String(args.confirmToken || "").trim();
    if (!confirm) {
      return {
        text:
          "الحفظ محتاج تأكيد.\nالمعاينة: " +
          (result.data.preview || "") +
          "\nأعد النداء ومعاك confirmToken: " +
          result.data.approvalToken,
      };
    }
    result = await api("/api/joker-executor", {
      method: "POST",
      body: { ...payload, confirmToken: confirm },
      headers: { "x-joker-confirm": confirm },
      timeout: 60000,
    });
  }
  if (result.status >= 400 || result.data.ok === false) throw asError(result);
  const steps = Array.isArray(result.data.steps) ? result.data.steps.join("\n") : "";
  return {
    text:
      (steps || "تم الحفظ.") +
      "\nالمسار: " +
      (result.data.path || filePath) +
      "\nفحص الصياغة: " +
      (result.data.syntaxOk === false ? "فشل — راجع الملف" : "سليم"),
  };
}

async function toolStatus() {
  const [executor, evolution, brain] = await Promise.all([
    api("/api/joker-executor", { method: "POST", body: { action: "status" }, timeout: 20000 }),
    api("/api/joker-self-evolve?action=status", { method: "GET", timeout: 20000 }),
    api("/api/joker-brain", { method: "GET", timeout: 10000 }),
  ]);
  const summary = {
    ok: executor.data.ok !== false,
    executor: executor.data,
    evolution: evolution.data,
    brain: brain.data,
  };
  return { text: JSON.stringify(summary, null, 2).slice(0, 14000) };
}

async function toolSelfEvolve(args) {
  const payload = { action: "run_cycle" };
  let result = await api("/api/joker-self-evolve", {
    method: "POST",
    body: payload,
    timeout: 180000,
  });
  if (result.status === 409 && result.data.requiresApproval) {
    let confirm = String(args.confirmToken || "").trim();
    if (!confirm && args.confirmed === true) confirm = String(result.data.approvalToken || "").trim();
    if (!confirm) {
      return {
        text:
          "دورة التطوير الذاتي محتاجة تأكيد صريح.\nالمعاينة: " +
          (result.data.preview || "") +
          "\nلو المستخدم موافق، أعد النداء ومعاك confirmed: true أو confirmToken: " +
          result.data.approvalToken,
      };
    }
    result = await api("/api/joker-self-evolve", {
      method: "POST",
      body: { ...payload, confirmToken: confirm },
      headers: { "x-joker-confirm": confirm },
      timeout: 180000,
    });
  }
  if (result.status >= 400 || result.data.ok === false) throw asError(result);
  const data = result.data;
  const checks = Array.isArray(data.checks) ? data.checks : [];
  const passed = checks.filter((check) => check.ok).length;
  return {
    text:
      "صحة النظام: " +
      (data.healthBefore != null ? data.healthBefore : "?") +
      "% → " +
      (data.healthAfter != null ? data.healthAfter : "?") +
      "%\nالفحوصات: " +
      passed +
      "/" +
      checks.length +
      "\nالرقعات المطبقة: " +
      (Array.isArray(data.patchesApplied) ? data.patchesApplied.length : 0) +
      "\n" +
      (data.briefingAr || ""),
  };
}

async function callTool(name, args) {
  const input = args && typeof args === "object" ? args : {};
  let output;
  if (name === "joker_chat") output = await toolChat(input);
  else if (name === "joker_equations") output = await toolEquations(input);
  else if (name === "joker_projects") output = await toolProjects();
  else if (name === "joker_read_file") output = await toolReadFile(input);
  else if (name === "joker_save_file") output = await toolSaveFile(input);
  else if (name === "joker_status") output = await toolStatus();
  else if (name === "joker_self_evolve") output = await toolSelfEvolve(input);
  else throw new Error("أداة غير معروفة: " + name);
  return { content: [{ type: "text", text: output.text }] };
}

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleMessage(message) {
  const method = message.method;
  const id = message.id;
  const isNotification = id === undefined || id === null;

  if (method === "notifications/initialized" || method === "notifications/cancelled") return;
  if (method === "exit") {
    process.exit(0);
  }

  if (isNotification) return;

  try {
    if (method === "initialize") {
      const params = message.params || {};
      const protocolVersion =
        typeof params.protocolVersion === "string" && params.protocolVersion
          ? params.protocolVersion
          : "2024-11-05";
      sendResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
      return;
    }
    if (method === "ping") {
      sendResult(id, {});
      return;
    }
    if (method === "shutdown") {
      sendResult(id, null);
      return;
    }
    if (method === "tools/list") {
      sendResult(id, { tools: TOOLS });
      return;
    }
    if (method === "tools/call") {
      const params = message.params || {};
      const name = String(params.name || "");
      try {
        const result = await callTool(name, params.arguments);
        sendResult(id, result);
      } catch (error) {
        sendResult(id, {
          content: [
            {
              type: "text",
              text:
                "⚠️ " +
                (error && error.message ? error.message : String(error)) +
                "\nاتأكد إن سيرفر مستر جوكر شغال على " +
                BASE +
                " (node dev-server.mjs).",
            },
          ],
          isError: true,
        });
      }
      return;
    }
    sendError(id, -32601, "Method not found: " + method);
  } catch (error) {
    debug("handler error", error && error.stack ? error.stack : error);
    sendError(id, -32603, error && error.message ? error.message : String(error));
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let chain = Promise.resolve();

rl.on("line", (line) => {
  const trimmed = String(line || "").trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch (_) {
    debug("invalid JSON line");
    return;
  }
  chain = chain.then(() => handleMessage(message)).catch((error) => {
    debug("chain error", error && error.stack ? error.stack : error);
  });
});

rl.on("close", () => {
  chain.finally(() => process.exit(0));
});

process.on("uncaughtException", (error) => {
  debug("uncaught", error && error.stack ? error.stack : error);
});
