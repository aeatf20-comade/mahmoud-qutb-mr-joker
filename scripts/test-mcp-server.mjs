#!/usr/bin/env node
// Local verification for mcp-server.mjs using only Node builtins (no external deps).
import http from "node:http";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mcpScript = path.join(repo, "mcp-server.mjs");

const state = {
  requests: [],
  trace: [],
  chatBodies: [],
  longStartedAt: 0,
  longAborted: false,
  longClosedAt: 0,
  slowStartedAt: 0,
  slowAborted: false,
  buildFailMode: false,
  failFirstTest: false,
  testedOnce: false,
};

function resetState() {
  state.requests.length = 0;
  state.trace.length = 0;
  state.chatBodies.length = 0;
  state.longStartedAt = 0;
  state.longAborted = false;
  state.longClosedAt = 0;
  state.slowStartedAt = 0;
  state.slowAborted = false;
  state.buildFailMode = false;
  state.failFirstTest = false;
  state.testedOnce = false;
}

function sampleTrace() {
  return {
    event: "equation_trace",
    id: "mock-breakeven-1",
    kind: "breakeven",
    name: "Break-Even Point",
    formula: "Break-Even Units = Fixed Costs ÷ (Price − Variable Cost)",
    substitution: "Units = 5000 ÷ (150 − 100) = 5000 ÷ 50",
    result: "= 100 قطعة",
    status: "valid",
    warning: "",
    inputs: { fixedCosts: 5000, price: 150, variableCost: 100 },
    data: { breakEvenUnits: 100 },
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      let parsed = {};
      try {
        parsed = raw ? JSON.parse(raw) : {};
      } catch (_) {
        parsed = {};
      }
      resolve(parsed);
    });
    req.on("error", () => resolve({}));
  });
}

function sendJson(res, status, data) {
  if (res.writableEnded) return;
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

const mockServer = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const method = req.method || "GET";
  let body = {};
  if (method === "POST" || method === "PUT" || method === "PATCH") body = await readBody(req);
  state.requests.push({ method, pathname: url.pathname, search: url.search, body });

  if (url.pathname === "/api/joker-local-session") {
    return sendJson(res, 200, { ok: true, token: "mock-session-token" });
  }

  if (url.pathname === "/api/joker-brain") {
    if (method === "GET") return sendJson(res, 200, { ok: true, mode: "mock-brain-ready" });
    const message = String(body.message || "");
    if (message === "LONG_WAIT") {
      state.longStartedAt = Date.now();
      const timer = setTimeout(() => sendJson(res, 200, { ok: true, reply: "late" }), 10000);
      res.on("close", () => {
        clearTimeout(timer);
        if (!res.writableEnded) {
          state.longAborted = true;
          state.longClosedAt = Date.now();
        }
      });
      return;
    }
    if (message === "SLOW_TIMEOUT") {
      state.slowStartedAt = Date.now();
      const timer = setTimeout(() => sendJson(res, 200, { ok: true, reply: "slow" }), 5000);
      res.on("close", () => {
        clearTimeout(timer);
        if (!res.writableEnded) state.slowAborted = true;
      });
      return;
    }
    state.chatBodies.push(body);
    return sendJson(res, 200, {
      ok: true,
      reply: "رد تجريبي: " + message,
      details: "تفاصيل تجريبية",
      mode: "mock",
    });
  }

  if (url.pathname === "/api/joker-self-evolve") {
    if (method === "GET") return sendJson(res, 200, { ok: true, lastCycle: null, health: 95 });
    return sendJson(res, 200, {
      ok: true,
      healthBefore: 95,
      healthAfter: 95,
      checks: [{ ok: true, name: "mock" }],
      patchesApplied: [],
      briefingAr: "دورة تجريبية",
    });
  }

  if (url.pathname === "/api/joker-executor") {
    if (method === "GET") return sendJson(res, 200, { ok: true, status: "mock-executor-ready" });
    const action = String(body.action || "status");
    if (action === "status") return sendJson(res, 200, { ok: true, executor: "mock-executor-ready" });
    if (action === "equation_trace") {
      return sendJson(res, 200, {
        ok: true,
        success: true,
        action,
        event: "equation_trace",
        traces: [sampleTrace()],
        equation_traces: [sampleTrace()],
      });
    }
    if (action === "list_projects") {
      return sendJson(res, 200, {
        ok: true,
        projects: [{ slug: "mock-proj", name: "Mock Project", techLabel: "HTML" }],
        activeSlug: "mock-proj",
      });
    }
    if (action === "read_project_file") {
      return sendJson(res, 200, { ok: true, path: body.path, content: "mock file content", size: 17 });
    }
    if (action === "plan_project_files") {
      state.trace.push("plan_project_files");
      const slug = String(body.slug || "test-build-flow");
      const projectName = String(body.projectName || "Test Build");
      const files = [
        { path: "index.html", purpose: "واجهة المشروع" },
        { path: "app.js", purpose: "منطق التطبيق" },
      ];
      return sendJson(res, 200, {
        ok: true,
        slug,
        projectName,
        summaryAr: "خطة تجريبية من ملفين",
        files,
        equations: ["Break-Even Units = Fixed / (Price - Variable)"],
        traces: [sampleTrace()],
        plan: { slug, projectName, summaryAr: "خطة تجريبية من ملفين", files, equations: [] },
        model: "mock-model",
      });
    }
    if (action === "create_project") {
      state.trace.push("create_project");
      return sendJson(res, 200, {
        ok: true,
        steps: ["Project Created: projects/" + body.slug],
        slug: body.slug,
        created: true,
      });
    }
    if (action === "generate_project_file") {
      state.trace.push("generate:" + String(body.path || ""));
      if (state.buildFailMode) {
        return sendJson(res, 500, { ok: false, error: "boom failure" });
      }
      const filePath = String(body.path || "");
      const content = "/* mock content for " + filePath + " */\n";
      return sendJson(res, 200, {
        ok: true,
        path: filePath,
        content,
        bytes: Buffer.byteLength(content, "utf8"),
        model: "mock-model",
      });
    }
    if (action === "save_project_file") {
      state.trace.push("save:" + String(body.path || ""));
      return sendJson(res, 200, {
        ok: true,
        path: body.path,
        syntaxOk: true,
        steps: ["Saved mock file: " + body.path],
      });
    }
    if (action === "test_project") {
      state.trace.push("test_project");
      if (state.failFirstTest && !state.testedOnce) {
        state.testedOnce = true;
        return sendJson(res, 200, {
          ok: true,
          slug: body.slug,
          testOk: false,
          testReport: {
            ok: false,
            runner: "node",
            passedCount: 1,
            failedCount: 1,
            logs: ["PASS | mock check", "FAIL | mock check"],
            summaryAr: "فشل فحص تجريبي أول",
          },
        });
      }
      return sendJson(res, 200, {
        ok: true,
        slug: body.slug,
        testOk: true,
        testReport: {
          ok: true,
          runner: "node",
          passedCount: 2,
          failedCount: 0,
          logs: ["PASS | mock check 1", "PASS | mock check 2"],
          summaryAr: "نجاح تجريبي",
        },
      });
    }
    return sendJson(res, 400, { ok: false, error: "Unsupported mock action: " + action });
  }

  return sendJson(res, 404, { ok: false, error: "Not found: " + url.pathname });
});

await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
const mockPort = mockServer.address().port;
const mockBase = `http://127.0.0.1:${mockPort}`;

function createClient(envOverrides = {}) {
  const child = spawn(process.execPath, [mcpScript], {
    cwd: repo,
    env: {
      ...process.env,
      JOKER_SERVER_URL: mockBase,
      JOKER_MCP_DEBUG: "0",
      ...envOverrides,
    },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  let nextId = 1;
  let buffer = "";
  const waiters = new Map();
  const messages = [];
  const stderr = [];

  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch (_) {
        continue;
      }
      messages.push(message);
      if (message.id != null && waiters.has(message.id)) {
        const waiter = waiters.get(message.id);
        waiters.delete(message.id);
        waiter.resolve(message);
      }
    }
  });
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));

  function call(method, params = {}, timeoutMs = 5000, id = nextId++) {
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(id);
        reject(new Error(`RPC timeout after ${timeoutMs}ms for ${method} (id=${id})`));
      }, timeoutMs);
      waiters.set(id, {
        resolve: (message) => {
          clearTimeout(timer);
          resolve(message);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    return { id, promise };
  }

  function notify(method, params = {}) {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }

  async function initialize() {
    const init = await call(
      "initialize",
      {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test-mcp-server", version: "1.0.0" },
      },
      3000
    ).promise;
    assert(init.result && init.result.serverInfo && init.result.serverInfo.name === "mr-joker", "initialize serverInfo");
    assert(
      typeof init.result.instructions === "string" && init.result.instructions.includes("joker_build_project"),
      "instructions mention joker_build_project"
    );
    notify("notifications/initialized");
    return init;
  }

  async function close() {
    try {
      child.stdin.end();
    } catch (_) {}
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch (_) {}
        finish();
      }, 500);
      child.once("exit", () => {
        clearTimeout(timer);
        finish();
      });
    });
    for (const waiter of waiters.values()) waiter.reject(new Error("client closed"));
    waiters.clear();
  }

  function responsesFor(id) {
    return messages.filter((message) => message.id === id);
  }

  return { child, call, notify, initialize, close, responsesFor, messages, stderr };
}

function assert(condition, message) {
  if (!condition) throw new Error(message || "assertion failed");
}

function waitFor(predicate, timeoutMs = 1500, label = "condition") {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      let ok = false;
      try {
        ok = Boolean(predicate());
      } catch (_) {
        ok = false;
      }
      if (ok) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error("Timed out waiting for " + label));
      setTimeout(tick, 10);
    };
    tick();
  });
}

async function toolCall(client, name, args = {}, timeoutMs = 6000) {
  const res = await client.call("tools/call", { name, arguments: args }, timeoutMs).promise;
  assert(res && !res.error, `tools/call ${name} returned JSON-RPC error: ${JSON.stringify(res && res.error)}`);
  assert(res.result && Array.isArray(res.result.content), `tools/call ${name} missing content`);
  return {
    text: res.result.content.map((item) => item.text || "").join("\n"),
    isError: res.result.isError === true,
    raw: res,
  };
}

const results = [];
async function run(name, fn) {
  resetState();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log("PASS | " + name);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log("FAIL | " + name + " — " + (error && error.stack ? error.stack : error));
  }
}

try {
  await run("initialize + tools/list exposes 8 tools including joker_build_project", async () => {
    const client = createClient();
    try {
      await client.initialize();
      const list = await client.call("tools/list", {}, 3000).promise;
      const tools = list.result.tools;
      const names = tools.map((tool) => tool.name);
      assert(tools.length === 8, "expected 8 tools, got " + tools.length + ": " + names.join(", "));
      for (const expected of [
        "joker_chat",
        "joker_build_project",
        "joker_equations",
        "joker_projects",
        "joker_read_file",
        "joker_save_file",
        "joker_status",
        "joker_self_evolve",
      ]) {
        assert(names.includes(expected), "missing tool " + expected);
      }
      const buildTool = tools.find((tool) => tool.name === "joker_build_project");
      assert(buildTool.inputSchema.required.includes("idea"), "joker_build_project requires idea");
      assert(buildTool.inputSchema.properties.maxSteps.maximum === 4, "maxSteps schema maximum 4");
      assert(buildTool.inputSchema.properties.maxFiles.maximum === 8, "maxFiles schema maximum 8");
    } finally {
      await client.close();
    }
  });

  await run("joker_build_project success flow: plan -> create -> file-by-file -> verify, clamps maxFiles=8", async () => {
    const client = createClient();
    try {
      await client.initialize();
      const res = await toolCall(
        client,
        "joker_build_project",
        { idea: "build a todo app", slug: "test-build-flow", projectName: "Todo Flow", maxSteps: 99, maxFiles: 99 },
        8000
      );
      assert(!res.isError, "expected success result, got: " + res.text);
      assert(res.text.includes("تم بناء المشروع والتحقق منه بنجاح"), "missing success line");
      assert(res.text.includes("الخطوات: 3/4"), "expected 3/4 steps, got: " + res.text);
      assert(res.text.includes("سقف 8"), "expected maxFiles clamp to 8 in output");
      assert(res.text.includes("/projects/test-build-flow/index.html"), "missing preview path");
      const expectedTrace = [
        "plan_project_files",
        "create_project",
        "generate:index.html",
        "save:index.html",
        "generate:app.js",
        "save:app.js",
        "test_project",
      ];
      assert(
        JSON.stringify(state.trace) === JSON.stringify(expectedTrace),
        "unexpected trace: " + JSON.stringify(state.trace)
      );
      const planReq = state.requests.find((req) => req.body.action === "plan_project_files");
      assert(planReq, "missing plan request");
      assert(planReq.body.maxFiles === 8, "plan maxFiles should clamp to 8, got " + planReq.body.maxFiles);
      assert(planReq.body.slug === "test-build-flow", "plan slug mismatch");
      const genReqs = state.requests.filter((req) => req.body.action === "generate_project_file");
      assert(genReqs.length === 2, "expected 2 generate calls");
      assert(genReqs.every((req) => req.body.idea === "build a todo app"), "generate missing idea");
      assert(genReqs.every((req) => req.body.plan && Array.isArray(req.body.plan.files)), "generate missing plan context");
      const saveReqs = state.requests.filter((req) => req.body.action === "save_project_file");
      assert(saveReqs.length === 2, "expected 2 save calls");
      assert(saveReqs.every((req) => typeof req.body.content === "string" && req.body.content.length > 0), "save missing content");
    } finally {
      await client.close();
    }
  });

  await run("joker_build_project single repair phase succeeds within maxSteps=4", async () => {
    state.failFirstTest = true;
    const client = createClient();
    try {
      await client.initialize();
      const res = await toolCall(
        client,
        "joker_build_project",
        { idea: "repair app", slug: "test-repair-flow", maxFiles: 4 },
        8000
      );
      assert(!res.isError, "expected repaired success result, got: " + res.text);
      assert(res.text.includes("الخطوات: 4/4"), "expected 4/4 steps, got: " + res.text);
      assert(res.text.includes("تم استهلاك مرحلة الإصلاح الواحدة"), "missing repair note");
      const expectedTrace = [
        "plan_project_files",
        "create_project",
        "generate:index.html",
        "save:index.html",
        "generate:app.js",
        "save:app.js",
        "test_project",
        "generate:app.js",
        "save:app.js",
        "test_project",
      ];
      assert(
        JSON.stringify(state.trace) === JSON.stringify(expectedTrace),
        "unexpected repair trace: " + JSON.stringify(state.trace)
      );
    } finally {
      await client.close();
    }
  });

  await run("joker_build_project stops immediately on repeated identical error", async () => {
    state.buildFailMode = true;
    const client = createClient();
    try {
      await client.initialize();
      const res = await toolCall(
        client,
        "joker_build_project",
        { idea: "failing app", slug: "test-fail-flow", maxFiles: 4 },
        8000
      );
      assert(res.isError, "expected isError true on failure");
      assert(res.text.includes("توقف فوري: تكرار نفس الخطأ أكثر من مرة"), "missing immediate-stop line: " + res.text);
      assert(res.text.includes("boom failure"), "missing repeated error message");
      const generateCount = state.trace.filter((item) => item.startsWith("generate:")).length;
      const saveCount = state.trace.filter((item) => item.startsWith("save:")).length;
      const testCount = state.trace.filter((item) => item === "test_project").length;
      assert(generateCount === 2, "expected exactly 2 generate attempts (initial + repair), got " + generateCount);
      assert(saveCount === 0, "expected no saves, got " + saveCount);
      assert(testCount === 0, "expected no tests, got " + testCount);
      assert(
        JSON.stringify(state.trace) ===
          JSON.stringify(["plan_project_files", "create_project", "generate:index.html", "generate:app.js"]),
        "unexpected failure trace: " + JSON.stringify(state.trace)
      );
    } finally {
      await client.close();
    }
  });

  await run("joker_equations sends sourceTool and returns formatted trace", async () => {
    const client = createClient();
    try {
      await client.initialize();
      const res = await toolCall(client, "joker_equations", {
        prompt: "احسب نقطة التعادل المصاريف الثابتة 5000 سعر البيع 150 تكلفة القطعة 100",
      });
      assert(!res.isError, "equations returned error: " + res.text);
      assert(res.text.includes("Break-Even Point"), "missing equation name");
      assert(res.text.includes("= 100 قطعة"), "missing equation result");
      const eqReq = state.requests.find((req) => req.body.action === "equation_trace");
      assert(eqReq, "missing equation_trace request");
      assert(eqReq.body.sourceTool === "joker_equations", "sourceTool should be joker_equations");
      assert(String(eqReq.body.prompt).includes("نقطة التعادل"), "missing prompt in equation_trace body");
    } finally {
      await client.close();
    }
  });

  await run("AbortController per-call timeout returns isError in ~1.2s", async () => {
    const client = createClient({ JOKER_MCP_CALL_TIMEOUT_MS: "1200" });
    try {
      await client.initialize();
      const started = Date.now();
      const res = await toolCall(client, "joker_chat", { message: "SLOW_TIMEOUT" }, 8000);
      const elapsed = Date.now() - started;
      assert(res.isError, "expected isError true on timeout, got: " + res.text);
      assert(res.text.includes("مهلة"), "timeout error should mention مهلة: " + res.text);
      assert(elapsed >= 900 && elapsed < 3500, "unexpected timeout elapsed: " + elapsed + "ms");
      await waitFor(() => state.slowAborted === true, 1500, "slow request abort propagated to mock server");
      assert(state.slowAborted === true, "mock server did not observe closed connection");
    } finally {
      await client.close();
    }
  });

  await run("concurrent tools: long call does not block ping/status/cancel and propagates close", async () => {
    const client = createClient();
    try {
      await client.initialize();
      const longCall = client.call("tools/call", { name: "joker_chat", arguments: { message: "LONG_WAIT" } }, 12000);
      longCall.promise.catch(() => {});
      await waitFor(() => state.longStartedAt > 0, 1500, "long brain request arrival");

      const pingStarted = Date.now();
      const ping = await client.call("ping", {}, 1500).promise;
      const pingMs = Date.now() - pingStarted;
      assert(ping.result && typeof ping.result === "object" && !ping.error, "ping response invalid");
      assert(pingMs < 1000, "ping blocked by long call: " + pingMs + "ms");

      const statusStarted = Date.now();
      const status = await toolCall(client, "joker_status", {}, 3000);
      const statusMs = Date.now() - statusStarted;
      assert(!status.isError, "joker_status failed during long call: " + status.text);
      assert(status.text.includes("mock-executor-ready"), "joker_status missing executor status");
      assert(statusMs < 1500, "joker_status blocked by long call: " + statusMs + "ms");
      assert(client.responsesFor(longCall.id).length === 0, "long call should still be pending");

      client.notify("notifications/cancelled", { requestId: longCall.id, reason: "test cancellation" });
      await waitFor(() => state.longAborted === true, 1500, "cancelled request close propagation");
      assert(state.longAborted === true, "mock server did not observe cancelled request close");
      await new Promise((resolve) => setTimeout(resolve, 250));
      assert(
        client.responsesFor(longCall.id).length === 0,
        "cancelled request must not receive a tools/call response"
      );

      const ping2 = await client.call("ping", {}, 1500).promise;
      assert(ping2.result && !ping2.error, "server unresponsive after cancellation");

      const chat = await toolCall(client, "joker_chat", { message: "HELLO" }, 3000);
      assert(!chat.isError && chat.text.includes("رد تجريبي: HELLO"), "quick chat failed: " + chat.text);
      const lastChatBody = state.chatBodies[state.chatBodies.length - 1];
      assert(lastChatBody && lastChatBody.screenContext, "joker_chat missing screenContext");
      assert(lastChatBody.screenContext.skipAutonomousLoop === true, "skipAutonomousLoop not set");
      assert(lastChatBody.screenContext.page === "vscode-copilot", "default page not vscode-copilot");
    } finally {
      await client.close();
    }
  });
} finally {
  await new Promise((resolve) => mockServer.close(resolve));
}

const failed = results.filter((item) => !item.ok);
console.log("\nSUMMARY: " + (results.length - failed.length) + "/" + results.length + " tests passed");
if (failed.length) process.exit(1);
