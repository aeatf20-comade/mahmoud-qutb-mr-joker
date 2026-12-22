#!/usr/bin/env node
// ============================================================================
// Mr. Joker MCP Server (stdio) — يربّط مستر جوكر بـ VS Code Copilot Chat
// Usage: node mcp-server.mjs  (register via .vscode/mcp.json)
// ============================================================================
import readline from "node:readline";

const BASE = String(process.env.JOKER_SERVER_URL || "http://localhost:3000").replace(/\/+$/, "");
const SERVER_INFO = { name: "mr-joker", version: "1.1.0" };

function clampTimeout(raw, fallback, min, max) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const CALL_TIMEOUT_MS = clampTimeout(process.env.JOKER_MCP_CALL_TIMEOUT_MS, 18000, 1000, 20000);
const MAX_CALL_TIMEOUT_MS = 20000;
const TOKEN_TIMEOUT_MS = 4000;
const DEFAULT_BUILD_STEPS = 4;
const MAX_BUILD_STEPS = 4;
const DEFAULT_BUILD_FILES = 6;
const MAX_BUILD_FILES = 8;

const INSTRUCTIONS =
  "مستر جوكر هو محرك هندسي مصري شغال محلياً على جهاز المستخدم. استخدم joker_chat للأسئلة العامة والقرارات المركّبة وشرح الأكواد " +
  "(من غير تشغيل حلقة بناء ثقيلة)، وjoker_build_project لبناء أي مشروع كامل من فكرة: بيقسّمه لخطوات ذرية (خطة ← توليد وحفظ ملف بملف عبر " +
  "joker_save_file ← فحص ← إصلاح واحد) بحد أقصى 4 مراحل و6 ملفات افتراضياً (8 كحد أقصى). " +
  "استخدم joker_equations للمسائل الحسابية (PERT، تسعير، EVM، نقطة تعادل) — نتائجها وخطوات التنفيذ بتظهر Live على الداشبورد تلقائياً. " +
  "joker_projects/joker_read_file/joker_save_file للتعامل مع المشاريع المسجلة. لو المستخدم طلب صراحةً تطوير مستر جوكر نفسه أو تشغيل دورة " +
  "التطوير الذاتي، استدعِ joker_self_evolve مع confirmed: true فوراً عشان الدورة تتنفذ في نداء واحد. الردود بالعامية المصرية.";

let token = "";
let tokenAt = 0;

function debug(...args) {
  if (process.env.JOKER_MCP_DEBUG === "1") {
    process.stderr.write("[mr-joker-mcp] " + args.map(String).join(" ") + "\n");
  }
}

function abortError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function createTimeoutSignal(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) controller.abort();
    else parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }
  return {
    signal: controller.signal,
    isTimedOut: () => timedOut,
    cleanup() {
      clearTimeout(timer);
      if (parentSignal) parentSignal.removeEventListener("abort", onParentAbort);
    },
  };
}

async function getToken(force, signal) {
  if (!force && token && Date.now() - tokenAt < 10 * 60 * 1000) return token;
  const timeoutHandle = createTimeoutSignal(signal, TOKEN_TIMEOUT_MS);
  try {
    const response = await fetch(BASE + "/api/joker-local-session", {
      signal: timeoutHandle.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) throw new Error("تعذّر الحصول على جلسة محلية من السيرفر.");
    token = data.token;
    tokenAt = Date.now();
    return token;
  } catch (error) {
    if (signal?.aborted) throw abortError("ABORTED", "تم إلغاء الطلب.");
    if (timeoutHandle.isTimedOut()) throw abortError("TIMEOUT", "انتهت مهلة الحصول على الجلسة المحلية.");
    throw error;
  } finally {
    timeoutHandle.cleanup();
  }
}

async function api(pathname, options = {}) {
  const method = options.method || "GET";
  const requestedTimeout = Number(options.timeout) > 0 ? Number(options.timeout) : CALL_TIMEOUT_MS;
  const timeout = Math.min(MAX_CALL_TIMEOUT_MS, Math.max(1000, requestedTimeout));
  const extraHeaders = options.headers || {};
  const externalSignal = options.signal;
  const deadline = Date.now() + timeout;

  if (externalSignal?.aborted) throw abortError("ABORTED", "تم إلغاء الطلب.");

  const run = async (forceToken, budgetMs) => {
    const remaining = Math.max(1000, Math.min(MAX_CALL_TIMEOUT_MS, budgetMs));
    const timeoutHandle = createTimeoutSignal(externalSignal, remaining);
    const headers = { "Content-Type": "application/json", ...extraHeaders };
    try {
      try {
        const current = await getToken(forceToken, externalSignal);
        if (current) headers["x-joker-session"] = current;
      } catch (tokenError) {
        if (tokenError?.code === "ABORTED" || externalSignal?.aborted) throw tokenError;
        // Loopback requests are trusted by the local dev server even without a token.
      }
      const response = await fetch(BASE + pathname, {
        method,
        headers,
        body: options.body == null ? undefined : JSON.stringify(options.body),
        signal: timeoutHandle.signal,
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = { ok: response.ok, raw: text };
      }
      return { status: response.status, ok: response.ok, data };
    } catch (error) {
      if (error?.code === "ABORTED") throw error;
      if (externalSignal?.aborted) throw abortError("ABORTED", "تم إلغاء الطلب.");
      if (timeoutHandle.isTimedOut()) {
        throw abortError("TIMEOUT", `انتهت مهلة الاستدعاء (${Math.round(remaining / 1000)} ثانية) لـ ${pathname}.`);
      }
      if (error?.name === "AbortError") throw abortError("ABORTED", "تم إلغاء الطلب.");
      throw abortError("NETWORK", `تعذّر الاتصال بسيرفر مستر جوكر على ${BASE}: ${error?.message || error}`);
    } finally {
      timeoutHandle.cleanup();
    }
  };

  let result = await run(false, timeout);
  if (result.status === 401) {
    const remaining = deadline - Date.now();
    if (remaining <= 250) {
      throw abortError("TIMEOUT", `انتهت مهلة الاستدعاء (${Math.round(timeout / 1000)} ثانية) لـ ${pathname}.`);
    }
    result = await run(true, remaining);
  }
  return result;
}

function asError(result) {
  const data = result.data || {};
  const error = new Error(String(data.error || data.raw || "HTTP " + result.status));
  error.status = result.status;
  error.data = data;
  return error;
}

function requireText(value, label) {
  const text = String(value == null ? "" : value).trim();
  if (!text) throw new Error(label + " مطلوب.");
  return text;
}

function clampIntArg(value, fallback, min, max) {
  const n = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const TOOLS = [
  {
    name: "joker_chat",
    description:
      "اسأل مستر جوكر (العقل المصري بالمصري). بيرد على الأسئلة العامة والقرارات المركّبة، يشرح أكواد، ويقترح حلول. لا يستخدم لبناء مشروع كامل — استخدم joker_build_project.",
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
    name: "joker_build_project",
    description:
      "ابنِ مشروعاً كاملاً من فكرة: خطة وملفات ← إنشاء المشروع وتوليد وحفظ كل ملف عبر joker_save_file ← فحص وتحقق ← إصلاح واحد عند الحاجة. خطوات ذرية بمهل قصيرة، سقف maxSteps 4 مراحل وسقف maxFiles 6 ملفات افتراضياً (8 كحد أقصى)، وإيقاف فوري عند تكرار نفس الخطأ.",
    inputSchema: {
      type: "object",
      properties: {
        idea: { type: "string", description: "فكرة أو وصف المشروع المطلوب بناءه." },
        slug: { type: "string", description: "اختياري: معرّف المشروع بحروف إنجليزية وأرقام و - _." },
        projectName: { type: "string", description: "اختياري: اسم المشروع المعروض." },
        maxSteps: {
          type: "integer",
          minimum: 1,
          maximum: 4,
          description: "سقف المراحل الذرية (خطة ← كتابة ← فحص ← إصلاح واحد). افتراضي 4 وحد أقصى 4.",
        },
        maxFiles: {
          type: "integer",
          minimum: 1,
          maximum: 8,
          description: "سقف عدد الملفات في الدفعة الواحدة. افتراضي 6 وحد أقصى 8.",
        },
        confirmToken: { type: "string", description: "اختياري: توكن تأكيد لو الحفظ طلب موافقة." },
      },
      required: ["idea"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  {
    name: "joker_equations",
    description:
      "احسب المعادلات الهندسية والمالية بدقة: PERT، تسعير المشاريع، EVM، نقطة التعادل. بيرجّع خطوات الحل والنتيجة والتحذيرات، والنتائج تظهر Live على الداشبورد.",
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
  {
    name: "joker_automations",
    description:
      "تحكّم في سيرفر الأوتوميشن 24/7 لمستر جوكر: عرض القواعد وسجل التشغيل (status)، تشغيل قاعدة أوتوميشن فوراً (run)، تفعيل/إيقاف قاعدة (toggle)، أو إنشاء أوتوميشن جديد مجدول أو بـ Webhook (create).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["status", "run", "toggle", "create"],
          description: "الإجراء المطلوب: status | run | toggle | create",
        },
        id: { type: "string", description: "معرّف الأوتوميشن أو الـ hookKey (عند run أو toggle)." },
        enabled: { type: "boolean", description: "تفعيل أو إيقاف عند toggle." },
        name: { type: "string", description: "اسم الأوتوميشن الجديد عند create." },
        trigger: { type: "string", enum: ["interval", "webhook", "manual"], description: "نوع المشغّل عند create." },
        intervalMinutes: { type: "number", description: "الدقائق بين كل تشغيل تلقائي عند trigger=interval." },
        stepType: {
          type: "string",
          description: "نوع الخطوة عند create مثل health_probe أو active_project_smoke أو calculate_quote أو code_health_audit أو workspace_digest.",
        },
        payload: { type: "object", description: "بيانات إضافية لتشغيل الأوتوميشن (مثل hours, clientName, projectTitle, prompt)." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
];

async function toolChat(args, signal) {
  const message = requireText(args.message, "message");
  const baseContext =
    args.context && typeof args.context === "object" ? args.context : { page: "vscode-copilot" };
  const context = {
    ...baseContext,
    page: baseContext.page || "vscode-copilot",
    skipAutonomousLoop: true,
  };
  const result = await api("/api/joker-brain", {
    method: "POST",
    body: { message, screenContext: context },
    signal,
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

async function toolEquations(args, signal) {
  const prompt = requireText(args.prompt, "prompt");
  const result = await api("/api/joker-executor", {
    method: "POST",
    body: { action: "equation_trace", prompt, sourceTool: "joker_equations" },
    signal,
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

async function toolProjects(signal) {
  const result = await api("/api/joker-executor", {
    method: "POST",
    body: { action: "list_projects" },
    signal,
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

async function toolReadFile(args, signal) {
  const slug = requireText(args.slug, "slug");
  const filePath = requireText(args.path, "path");
  const result = await api("/api/joker-executor", {
    method: "POST",
    body: { action: "read_project_file", slug, path: filePath },
    signal,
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

async function toolSaveFile(args, signal) {
  const slug = requireText(args.slug, "slug");
  const filePath = requireText(args.path, "path");
  const content = String(args.content == null ? "" : args.content);
  const payload = { action: "save_project_file", slug, path: filePath, content };
  let result = await api("/api/joker-executor", {
    method: "POST",
    body: payload,
    signal,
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
      signal,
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

async function toolStatus(signal) {
  const [executor, evolution, brain] = await Promise.all([
    api("/api/joker-executor", { method: "POST", body: { action: "status" }, timeout: 15000, signal }),
    api("/api/joker-self-evolve?action=status", { method: "GET", timeout: 15000, signal }),
    api("/api/joker-brain", { method: "GET", timeout: 10000, signal }),
  ]);
  const summary = {
    ok: executor.data.ok !== false,
    executor: executor.data,
    evolution: evolution.data,
    brain: brain.data,
  };
  return { text: JSON.stringify(summary, null, 2).slice(0, 14000) };
}

async function toolSelfEvolve(args, signal) {
  const payload = { action: "run_cycle" };
  let result = await api("/api/joker-self-evolve", {
    method: "POST",
    body: payload,
    timeout: MAX_CALL_TIMEOUT_MS,
    signal,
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
      timeout: MAX_CALL_TIMEOUT_MS,
      signal,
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

async function toolBuildProject(args, signal) {
  const idea = requireText(args.idea, "idea");
  if (idea.length > 6000) throw new Error("فكرة المشروع طويلة جداً (الحد 6000 حرف).");
  const maxSteps = clampIntArg(args.maxSteps, DEFAULT_BUILD_STEPS, 1, MAX_BUILD_STEPS);
  const maxFiles = clampIntArg(args.maxFiles, DEFAULT_BUILD_FILES, 1, MAX_BUILD_FILES);
  const confirmToken = String(args.confirmToken || "").trim();

  const summary = [];
  const errors = [];
  const errorCounts = new Map();
  let stepsUsed = 0;
  let slug = "";
  let projectName = "";
  let plan = null;
  let files = [];
  const savedFiles = [];
  let testReport = null;
  let writeFailure = null;
  let repairAttempted = false;
  let abortedByRepeat = false;
  let verifiedOk = false;

  const noteIssue = (phase, error) => {
    const message = String(error?.message || error || "").replace(/\s+/g, " ").trim();
    const signature = message;
    const count = (errorCounts.get(signature) || 0) + 1;
    errorCounts.set(signature, count);
    const repeated = count >= 2;
    errors.push({ phase, message: message.slice(0, 300), repeated });
    if (repeated) abortedByRepeat = true;
    return repeated;
  };

  const beginStep = (name) => {
    if (stepsUsed >= maxSteps) return false;
    stepsUsed += 1;
    summary.push(`المرحلة ${stepsUsed}/${maxSteps}: ${name}`);
    return true;
  };

  const recordSaved = (filePath, bytes, syntaxOk) => {
    const existing = savedFiles.find((item) => item.path === filePath);
    if (existing) {
      existing.bytes = bytes;
      existing.syntaxOk = syntaxOk;
    } else {
      savedFiles.push({ path: filePath, bytes, syntaxOk });
    }
  };

  // Phase 1: plan
  if (!beginStep("خطة الملفات")) {
    return { text: "❌ لم يبدأ البناء: سقف الخطوات maxSteps غير كافٍ.", isError: true };
  }
  try {
    const planRes = await api("/api/joker-executor", {
      method: "POST",
      body: { action: "plan_project_files", idea, slug: args.slug, projectName: args.projectName, maxFiles },
      timeout: MAX_CALL_TIMEOUT_MS,
      signal,
    });
    if (planRes.status >= 400 || planRes.data.ok === false) throw asError(planRes);
    const data = planRes.data;
    slug = String(data.slug || "").trim();
    projectName = String(data.projectName || slug).trim();
    plan = data.plan && typeof data.plan === "object"
      ? data.plan
      : { slug, projectName, files: data.files || [], summaryAr: data.summaryAr || "" };
    files = (Array.isArray(data.files) ? data.files : []).slice(0, maxFiles);
    if (!slug) throw new Error("السيرفر لم يرجع slug صالح للمشروع.");
    if (!files.length) throw new Error("خطة المشروع رجعت بدون ملفات.");
    summary.push(`المشروع: ${projectName} (${slug}) — ${files.length} ملف (سقف ${maxFiles})`);
    if (data.summaryAr) summary.push("الخطة: " + String(data.summaryAr).trim());
    summary.push("الملفات المخططة: " + files.map((file) => file.path).join("، "));
    const traces = Array.isArray(data.traces) ? data.traces : [];
    if (traces.length) {
      summary.push("المعادلات المحسوبة:");
      for (const tr of traces.slice(0, 6)) {
        summary.push(`  - ${tr.name || tr.kind}: ${tr.formula || ""} → ${tr.result || ""}`);
      }
    }
  } catch (error) {
    if (error?.code === "ABORTED") throw error;
    noteIssue("plan", error);
    return {
      isError: true,
      text: [
        "❌ فشلت مرحلة الخطة — تم الإيقاف بدون إعادة محاولة.",
        ...summary,
        "الأخطاء:",
        ...errors.map((item) => `- [${item.phase}] ${item.message}`),
      ].join("\n"),
    };
  }

  // Phase 2: create project + generate/save each file individually
  if (!abortedByRepeat && beginStep("كتابة الملفات ملف بملف")) {
    try {
      const createRes = await api("/api/joker-executor", {
        method: "POST",
        body: { action: "create_project", slug, projectName },
        signal,
      });
      if (createRes.status >= 400 || createRes.data.ok === false) throw asError(createRes);
      summary.push(
        createRes.data.created
          ? `تم إنشاء مجلد المشروع: projects/${slug}`
          : `مجلد المشروع موجود: projects/${slug}`
      );
    } catch (error) {
      if (error?.code === "ABORTED") throw error;
      noteIssue("create_project", error);
      writeFailure = { phase: "create_project", error };
    }

    if (!writeFailure && !abortedByRepeat) {
      for (const file of files) {
        if (signal?.aborted) throw abortError("ABORTED", "تم إلغاء الطلب.");
        if (abortedByRepeat) break;
        let content = "";
        try {
          const genRes = await api("/api/joker-executor", {
            method: "POST",
            body: {
              action: "generate_project_file",
              idea,
              slug,
              projectName,
              path: file.path,
              purpose: file.purpose || "",
              plan: { ...plan, slug, projectName, files },
            },
            timeout: MAX_CALL_TIMEOUT_MS,
            signal,
          });
          if (genRes.status >= 400 || genRes.data.ok === false) throw asError(genRes);
          content = String(genRes.data.content || "");
          if (!content.trim()) throw new Error("محتوى فارغ للملف " + file.path);
        } catch (error) {
          if (error?.code === "ABORTED") throw error;
          const repeated = noteIssue("generate_file", error);
          writeFailure = writeFailure || { phase: "generate_file", path: file.path, error };
          if (repeated) {
            abortedByRepeat = true;
            break;
          }
          continue;
        }
        try {
          let saveRes = await api("/api/joker-executor", {
            method: "POST",
            body: { action: "save_project_file", slug, path: file.path, content },
            signal,
          });
          if (saveRes.status === 409 && saveRes.data.requiresApproval) {
            if (!confirmToken) {
              throw new Error(
                "حفظ " + file.path + " محتاج تأكيد. أعد النداء ومعاك confirmToken: " + (saveRes.data.approvalToken || "")
              );
            }
            saveRes = await api("/api/joker-executor", {
              method: "POST",
              body: { action: "save_project_file", slug, path: file.path, content, confirmToken },
              headers: { "x-joker-confirm": confirmToken },
              signal,
            });
          }
          if (saveRes.status >= 400 || saveRes.data.ok === false) throw asError(saveRes);
          const saved = saveRes.data;
          const savedPath = saved.path || file.path;
          const syntaxOk = saved.syntaxOk !== false;
          recordSaved(savedPath, content.length, syntaxOk);
          summary.push(
            `  ✓ ${savedPath} (${content.length} حرف)` + (syntaxOk ? "" : " — تحذير: صياغة JS غير سليمة")
          );
          if (!syntaxOk) {
            const failure = {
              phase: "save_file",
              path: savedPath,
              error: new Error("صياغة JS غير سليمة في " + savedPath),
            };
            const repeated = noteIssue("syntax_file", failure.error);
            writeFailure = writeFailure || failure;
            if (repeated) {
              abortedByRepeat = true;
              break;
            }
            continue;
          }
        } catch (error) {
          if (error?.code === "ABORTED") throw error;
          const repeated = noteIssue("save_file", error);
          writeFailure = writeFailure || { phase: "save_file", path: file.path, error };
          if (repeated) {
            abortedByRepeat = true;
            break;
          }
          continue;
        }
      }
    }
  }

  // Phase 3: verify
  if (!abortedByRepeat && !writeFailure && beginStep("فحص وتحقق")) {
    try {
      const testRes = await api("/api/joker-executor", {
        method: "POST",
        body: { action: "test_project", slug },
        signal,
      });
      if (testRes.status >= 400 || testRes.data.ok === false) throw asError(testRes);
      testReport = testRes.data.testReport || { ok: testRes.data.testOk !== false, logs: [] };
      verifiedOk = testRes.data.testOk !== false && testReport.ok !== false;
      summary.push(
        `الفحص: ${verifiedOk ? "PASS" : "FAIL"} (${testReport.passedCount ?? 0} ناجح، ${testReport.failedCount ?? 0} فاشل) — ${testReport.runner || "runner"}`
      );
      if (!verifiedOk) {
        noteIssue(
          "verify",
          new Error(
            "فشل فحص المشروع: " +
              (testReport.summaryAr || (testReport.logs || []).slice(-2).join(" | ") || "unknown")
          )
        );
      }
    } catch (error) {
      if (error?.code === "ABORTED") throw error;
      noteIssue("verify", error);
      writeFailure = writeFailure || { phase: "verify", error };
    }
  }

  // Phase 4: single repair phase (includes verification after repair)
  if (!abortedByRepeat && !verifiedOk && beginStep("إصلاح واحد")) {
    repairAttempted = true;
    let repairPath = "";
    if (writeFailure?.path) repairPath = writeFailure.path;
    else if (files.length) {
      const verifyLogs = (testReport?.logs || []).slice(-12).join("\n");
      const testMention = files.find((file) => /^tests\//i.test(file.path) && verifyLogs.includes(file.path));
      const mentioned = testMention || files.find((file) => verifyLogs.includes(file.path));
      const candidate =
        mentioned ||
        files.find((file) => /\.(m?js)$/i.test(file.path) && !/tests\//i.test(file.path)) ||
        files.find((file) => file.path !== "index.html") ||
        files[0];
      repairPath = candidate ? candidate.path : "";
    }
    if (!repairPath) {
      noteIssue("repair", new Error("لا يوجد ملف محدد للإصلاح"));
    } else {
      try {
        const errorContext = [
          ...errors.map((item) => `[${item.phase}] ${item.message}`),
          ...(testReport?.logs || []).slice(-8),
        ]
          .filter(Boolean)
          .join("\n")
          .slice(0, 1200);
        const genRes = await api("/api/joker-executor", {
          method: "POST",
          body: {
            action: "generate_project_file",
            idea,
            slug,
            projectName,
            path: repairPath,
            purpose:
              (files.find((file) => file.path === repairPath)?.purpose || "إصلاح الملف بعد فشل الفحص"),
            plan: { ...plan, slug, projectName, files },
            errorContext,
          },
          timeout: MAX_CALL_TIMEOUT_MS,
          signal,
        });
        if (genRes.status >= 400 || genRes.data.ok === false) throw asError(genRes);
        const content = String(genRes.data.content || "");
        if (!content.trim()) throw new Error("محتوى إصلاح فارغ لـ " + repairPath);
        let saveRes = await api("/api/joker-executor", {
          method: "POST",
          body: { action: "save_project_file", slug, path: repairPath, content },
          signal,
        });
        if (saveRes.status === 409 && saveRes.data.requiresApproval) {
          if (!confirmToken) {
            throw new Error(
              "حفظ الإصلاح محتاج تأكيد. أعد النداء ومعاك confirmToken: " + (saveRes.data.approvalToken || "")
            );
          }
          saveRes = await api("/api/joker-executor", {
            method: "POST",
            body: { action: "save_project_file", slug, path: repairPath, content, confirmToken },
            headers: { "x-joker-confirm": confirmToken },
            signal,
          });
        }
        if (saveRes.status >= 400 || saveRes.data.ok === false) throw asError(saveRes);
        const repairSyntaxOk = saveRes.data.syntaxOk !== false;
        recordSaved(repairPath, content.length, repairSyntaxOk);
        summary.push(`  ↔ إصلاح: تم تحديث ${repairPath} (${content.length} حرف)`);
        if (!repairSyntaxOk) {
          noteIssue("syntax_file", new Error("صياغة JS غير سليمة في " + repairPath));
        }
        const retestRes = await api("/api/joker-executor", {
          method: "POST",
          body: { action: "test_project", slug },
          signal,
        });
        if (retestRes.status >= 400 || retestRes.data.ok === false) throw asError(retestRes);
        testReport = retestRes.data.testReport || { ok: retestRes.data.testOk !== false, logs: [] };
        verifiedOk = retestRes.data.testOk !== false && testReport.ok !== false;
        summary.push(
          `الفحص بعد الإصلاح: ${verifiedOk ? "PASS" : "FAIL"} (${testReport.passedCount ?? 0} ناجح، ${testReport.failedCount ?? 0} فاشل)`
        );
        if (verifiedOk) {
          writeFailure = null;
        } else {
          noteIssue(
            "verify_after_repair",
            new Error(
              "فشل الفحص بعد الإصلاح: " +
                (testReport.summaryAr || (testReport.logs || []).slice(-2).join(" | ") || "unknown")
            )
          );
        }
      } catch (error) {
        if (error?.code === "ABORTED") throw error;
        noteIssue("repair", error);
        writeFailure = writeFailure || { phase: "repair", error };
      }
    }
  }

  const missingFiles = files.filter(
    (file) => !savedFiles.some((item) => item.path === file.path && item.syntaxOk !== false)
  );
  if (missingFiles.length) {
    const missingMessage = "ملفات مخططة لم تُحفظ: " + missingFiles.map((file) => file.path).join("، ");
    if (!errors.some((item) => item.message === missingMessage)) {
      errors.push({ phase: "verify", message: missingMessage, repeated: false });
    }
  }
  const ok = verifiedOk && !writeFailure && missingFiles.length === 0;
  const lines = [
    ok ? "✅ تم بناء المشروع والتحقق منه بنجاح." : "❌ لم يكتمل بناء المشروع بالكامل.",
    `المشروع: ${projectName || slug || "?"} (${slug || "?"})`,
    `الخطوات: ${stepsUsed}/${maxSteps} · الملفات المحفوظة: ${savedFiles.length}/${files.length || 0} (سقف ${maxFiles})`,
    ...summary,
  ];
  if (savedFiles.length) {
    lines.push(
      "الملفات المحفوظة: " +
        savedFiles
          .map((file) => `${file.path}${file.syntaxOk === false ? " (JS غير سليم)" : ""}`)
          .join("، ")
    );
  }
  if (testReport) {
    lines.push(
      `نتيجة الفحص النهائية: ${verifiedOk ? "PASS" : "FAIL"} · ${testReport.runner || ""} · ناجح ${testReport.passedCount ?? 0} / فاشل ${testReport.failedCount ?? 0}`
    );
  }
  if (abortedByRepeat) lines.push("توقف فوري: تكرار نفس الخطأ أكثر من مرة.");
  if (repairAttempted) lines.push("تم استهلاك مرحلة الإصلاح الواحدة.");
  if (!verifiedOk && !abortedByRepeat && stepsUsed >= maxSteps) {
    lines.push("تم الوصول إلى سقف maxSteps قبل التحقق الكامل.");
  }
  if (errors.length) {
    lines.push(ok ? "أخطاء اتعالجت خلال البناء:" : "الأخطاء:");
    for (const item of errors) {
      lines.push(`- [${item.phase}] ${item.message}${item.repeated ? " (متكرر)" : ""}`);
    }
  }
  if (ok) lines.push(`المعاينة: /projects/${slug}/index.html`);
  return { text: lines.join("\n"), isError: !ok };
}

async function toolAutomations(input, signal) {
  const act = String(input.action || "status").trim();
  if (act === "status") {
    const res = await api("/api/joker-automation?action=status", { method: "GET", signal });
    if (res.status >= 400 || res.data?.ok === false) throw asError(res);
    const d = res.data;
    const lines = [
      `🤖 سيرفر أوتوميشن مستر جوكر: ${d.schedulerRunning ? "نشط 24/7 ✅" : "متوقف مؤقتاً"}`,
      `القواعد المفعّلة: ${d.stats?.enabledAutomations ?? 0}/${d.stats?.totalAutomations ?? 0} · التشغيلات المسجّلة: ${d.stats?.successfulRuns ?? 0}/${d.stats?.totalRecordedRuns ?? 0} ناجحة`,
      "",
      "القواعد المتاحة:",
      ...(d.automations || []).map(
        (a) =>
          `• [${a.enabled ? "ON" : "OFF"}] ${a.name} (id: ${a.id} · trigger: ${
            a.trigger === "interval" ? `كل ${a.intervalMinutes} د` : a.trigger === "webhook" ? `webhook:${a.hookKey}` : "manual"
          })`
      ),
    ];
    return { text: lines.join("\n") };
  }
  if (act === "run") {
    const res = await api("/api/joker-automation", {
      method: "POST",
      body: { action: "run", id: input.id, payload: input.payload || {} },
      timeout: MAX_CALL_TIMEOUT_MS,
      signal,
    });
    const run = res.data?.run;
    if (!run) throw asError(res);
    return {
      text: `${run.ok ? "✅" : "❌"} ${run.automationName} (${run.durationMs}ms)\n${run.summaryAr}`,
      isError: !run.ok,
    };
  }
  if (act === "toggle") {
    const res = await api("/api/joker-automation", {
      method: "POST",
      body: { action: "toggle", id: input.id, enabled: input.enabled },
      signal,
    });
    if (res.status >= 400 || res.data?.ok === false) throw asError(res);
    const a = res.data.automation;
    return { text: `تم ضبط (${a.name}) إلى: ${a.enabled ? "مفعّل ON ✅" : "متوقف OFF ⏸️"}` };
  }
  if (act === "create") {
    const stepType = String(input.stepType || "health_probe").trim();
    const res = await api("/api/joker-automation", {
      method: "POST",
      body: {
        action: "create",
        name: input.name || "أوتوميشن مخصص",
        trigger: input.trigger || "interval",
        intervalMinutes: input.intervalMinutes || 60,
        steps: [{ type: stepType, labelAr: `تنفيذ ${stepType}` }],
      },
      signal,
    });
    if (res.status >= 400 || res.data?.ok === false) throw asError(res);
    const a = res.data.automation;
    return { text: `✅ تم إنشاء الأوتوميشن (${a.name}) بمعرّف ${a.id} وWebhook: /api/joker-automation?action=webhook&hook=${a.hookKey}` };
  }
  throw new Error("إجراء غير معروف في joker_automations: " + act);
}

async function callTool(name, args, signal) {
  const input = args && typeof args === "object" ? args : {};
  let output;
  if (name === "joker_chat") output = await toolChat(input, signal);
  else if (name === "joker_build_project") output = await toolBuildProject(input, signal);
  else if (name === "joker_equations") output = await toolEquations(input, signal);
  else if (name === "joker_projects") output = await toolProjects(signal);
  else if (name === "joker_read_file") output = await toolReadFile(input, signal);
  else if (name === "joker_save_file") output = await toolSaveFile(input, signal);
  else if (name === "joker_status") output = await toolStatus(signal);
  else if (name === "joker_self_evolve") output = await toolSelfEvolve(input, signal);
  else if (name === "joker_automations") output = await toolAutomations(input, signal);
  else throw new Error("أداة غير معروفة: " + name);
  if (output && output.isError) {
    return { content: [{ type: "text", text: output.text }], isError: true };
  }
  return { content: [{ type: "text", text: output ? output.text : "" }] };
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

const inflight = new Map();
const cancelledIds = new Set();

function abortAllInflight() {
  for (const [id, controller] of inflight) {
    cancelledIds.add(id);
    try {
      controller.abort();
    } catch (_) {}
  }
  inflight.clear();
}

async function handleMessage(message) {
  const method = message.method;
  const id = message.id;
  const isNotification = id === undefined || id === null;

  if (method === "notifications/initialized") return;
  if (method === "notifications/cancelled") {
    const requestId = message.params?.requestId;
    if (requestId != null) {
      const controller = inflight.get(requestId);
      if (controller) {
        cancelledIds.add(requestId);
        try {
          controller.abort();
        } catch (_) {}
        debug("cancelled", requestId);
      }
    }
    return;
  }
  if (method === "exit") {
    abortAllInflight();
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
      const controller = new AbortController();
      inflight.set(id, controller);
      try {
        const result = await callTool(name, params.arguments, controller.signal);
        if (!cancelledIds.has(id)) sendResult(id, result);
      } catch (error) {
        if (!cancelledIds.has(id)) {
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
      } finally {
        inflight.delete(id);
        cancelledIds.delete(id);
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
  handleMessage(message).catch((error) => {
    debug("handler error", error && error.stack ? error.stack : error);
  });
});

rl.on("close", () => {
  abortAllInflight();
  process.exit(0);
});

process.on("uncaughtException", (error) => {
  debug("uncaught", error && error.stack ? error.stack : error);
});

process.on("unhandledRejection", (error) => {
  debug("unhandledRejection", error && error.stack ? error.stack : error);
});
