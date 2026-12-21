#!/usr/bin/env node
// Live hub verification: runs dev-server on a free port with isolated cwd/state,
// calls MCP joker_equations -> executor -> hub SSE broadcast, then verifies replay
// of the last 20 live_equation/live_step events for a fresh connection.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const devServerScript = path.join(repo, "dev-server.mjs");
const mcpScript = path.join(repo, "mcp-server.mjs");

function assert(condition, message) {
  if (!condition) throw new Error(message || "assertion failed");
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 15000) {
  const started = Date.now();
  let lastError = "";
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastError = "HTTP " + res.status;
    } catch (error) {
      lastError = String(error && error.message ? error.message : error);
    }
    await sleep(120);
  }
  throw new Error("dev-server did not become ready: " + lastError);
}

function openSse(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const events = [];
    const waiters = [];
    let buffer = "";
    const req = http.get(url, { headers: { Accept: "text/event-stream", ...headers } }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error("SSE failed with HTTP " + res.statusCode));
        return;
      }
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        buffer += chunk;
        let sep;
        while ((sep = buffer.indexOf("\n\n")) >= 0) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          const dataLines = frame
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim());
          if (!dataLines.length) continue;
          let msg;
          try {
            msg = JSON.parse(dataLines.join("\n"));
          } catch (_) {
            continue;
          }
          events.push(msg);
          for (const waiter of [...waiters]) {
            let matched = false;
            try {
              matched = waiter.predicate(msg);
            } catch (_) {
              matched = false;
            }
            if (matched) {
              waiters.splice(waiters.indexOf(waiter), 1);
              clearTimeout(waiter.timer);
              waiter.resolve(msg);
            }
          }
        }
      });
      resolve({
        req,
        res,
        events,
        waitFor(predicate, timeoutMs = 3000, label = "SSE event") {
          const existing = events.find(predicate);
          if (existing) return Promise.resolve(existing);
          return new Promise((resolveWait, rejectWait) => {
            const waiter = {
              predicate,
              resolve: resolveWait,
              timer: setTimeout(() => {
                const index = waiters.indexOf(waiter);
                if (index >= 0) waiters.splice(index, 1);
                rejectWait(new Error("Timed out waiting for " + label));
              }, timeoutMs),
            };
            waiters.push(waiter);
          });
        },
        close() {
          for (const waiter of waiters.splice(0)) {
            clearTimeout(waiter.timer);
            waiter.reject(new Error("SSE closed"));
          }
          try {
            req.destroy();
          } catch (_) {}
          try {
            res.destroy();
          } catch (_) {}
        },
      });
    });
    req.on("error", reject);
  });
}

function createMcpClient(base) {
  const child = spawn(process.execPath, [mcpScript], {
    cwd: repo,
    env: { ...process.env, JOKER_SERVER_URL: base, JOKER_MCP_DEBUG: "0" },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  let nextId = 1;
  let buffer = "";
  const pending = new Map();
  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch (_) {
        continue;
      }
      if (msg.id != null && pending.has(msg.id)) {
        const resolve = pending.get(msg.id);
        pending.delete(msg.id);
        resolve(msg);
      }
    }
  });
  function rpc(method, params = {}, timeoutMs = 10000) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("MCP RPC timeout: " + method));
      }, timeoutMs);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }
  return { child, rpc };
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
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
    }, 600);
    child.once("exit", () => {
      clearTimeout(timer);
      finish();
    });
  });
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "mr-joker-hub-live-"));
const tempEnvFile = path.join(tempDir, "test.env");
fs.writeFileSync(tempEnvFile, "# isolated hub-live test env\nLOCAL_ONLY=1\n", "utf8");

const port = await getFreePort();
const base = `http://127.0.0.1:${port}`;
const devOut = [];
const devChild = spawn(process.execPath, [devServerScript], {
  cwd: tempDir,
  env: {
    ...process.env,
    PORT: String(port),
    JOKER_ENV_FILE: tempEnvFile,
    JOKER_DISABLE_BACKGROUND: "1",
    LOCAL_ONLY: "1",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
devChild.stdout.on("data", (chunk) => devOut.push(chunk.toString("utf8")));
devChild.stderr.on("data", (chunk) => devOut.push(chunk.toString("utf8")));

let sse1 = null;
let sse2 = null;
let mcp = null;

try {
  await waitForHttp(base + "/api/joker-hub?action=state", 15000);
  console.log("PASS | isolated dev-server ready on " + base + " (cwd=" + tempDir + ")");

  const sessionRes = await fetch(base + "/api/joker-local-session");
  const sessionData = await sessionRes.json().catch(() => ({}));
  const token = String(sessionData.token || "");
  assert(sessionRes.ok && token, "failed to get local session token");
  const authHeaders = { "Content-Type": "application/json", "x-joker-session": token };

  // 1) Connect SSE before any live event; expect init immediately.
  sse1 = await openSse(base + "/api/joker-hub?action=stream", { "x-joker-session": token });
  const init1 = await sse1.waitFor((msg) => msg.type === "init", 3000, "initial SSE init");
  assert(init1 && init1.state, "missing init state");
  console.log("PASS | SSE stream connected and init received");

  // 2) Trigger equations through the real MCP server and verify live broadcast.
  mcp = createMcpClient(base);
  const initMcp = await mcp.rpc("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "hub-live-test", version: "1.0.0" },
  });
  assert(initMcp.result && initMcp.result.serverInfo.name === "mr-joker", "MCP initialize failed");
  mcp.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const prompt = "احسب نقطة التعادل المصاريف الثابتة 5000 سعر البيع 150 تكلفة القطعة 100";
  const eqRes = await mcp.rpc("tools/call", {
    name: "joker_equations",
    arguments: { prompt },
  });
  assert(eqRes.result && !eqRes.result.isError, "joker_equations failed: " + JSON.stringify(eqRes));
  const eqText = (eqRes.result.content || []).map((item) => item.text || "").join("\n");
  assert(eqText.includes("Break-Even Point") && eqText.includes("قطعة"), "equations output missing trace: " + eqText);

  const startEvt = await sse1.waitFor(
    (msg) => msg.type === "live_step" && msg.payload && msg.payload.step === "equation_trace" && msg.payload.event === "step_start",
    3000,
    "live_step step_start"
  );
  const eqEvt = await sse1.waitFor(
    (msg) => msg.type === "live_equation" && msg.payload && msg.payload.kind === "breakeven",
    3000,
    "live_equation breakeven"
  );
  const doneEvt = await sse1.waitFor(
    (msg) => msg.type === "live_step" && msg.payload && msg.payload.step === "equation_trace" && msg.payload.event === "step_done",
    3000,
    "live_step step_done"
  );
  assert(startEvt.payload.sourceTool === "joker_equations", "step_start sourceTool mismatch");
  assert(eqEvt.payload.result.includes("قطعة"), "live_equation result mismatch: " + eqEvt.payload.result);
  assert(eqEvt.payload.formula && eqEvt.payload.substitution, "live_equation missing formula/substitution");
  assert(eqEvt.payload.sourceTool === "joker_equations", "live_equation sourceTool mismatch");
  assert(doneEvt.payload.ok === true && doneEvt.payload.count >= 1, "step_done payload mismatch");
  console.log("PASS | MCP joker_equations broadcast live_step + live_equation over hub SSE");
  console.log("  live_equation:", JSON.stringify({ name: eqEvt.payload.name, result: eqEvt.payload.result, sourceTool: eqEvt.payload.sourceTool }));

  // 3) Emit enough additional live events to exceed the 20-event replay cap.
  for (let i = 0; i < 8; i++) {
    const res = await fetch(base + "/api/joker-executor", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ action: "equation_trace", prompt, sourceTool: "hub_live_test_" + i }),
    });
    const data = await res.json();
    assert(res.ok && data.ok, "executor equation_trace failed during burst: " + JSON.stringify(data));
  }
  // Wait until the live connection has observed the burst's last event.
  await sse1.waitFor(
    (msg) => msg.type === "live_step" && msg.payload && msg.payload.sourceTool === "hub_live_test_7" && msg.payload.event === "step_done",
    4000,
    "burst completion on live SSE"
  );

  // 4) Fresh connection must receive replay of exactly the last 20 live events.
  sse2 = await openSse(base + "/api/joker-hub?action=stream", { "x-joker-session": token });
  const init2 = await sse2.waitFor((msg) => msg.type === "init", 3000, "second SSE init");
  await sse2.waitFor(
    (msg) => msg.type === "live_step" && msg.payload && msg.payload.sourceTool === "hub_live_test_7" && msg.payload.event === "step_done",
    3000,
    "replayed latest event on second SSE"
  );
  const replayed = sse2.events.filter((msg) => msg.type !== "init");
  assert(replayed.length === 20, "expected replay of last 20 live events, got " + replayed.length);
  assert(
    replayed.every((msg) => msg.type === "live_equation" || msg.type === "live_step"),
    "replay contains non-live event types"
  );
  assert(
    replayed.some((msg) => msg.type === "live_equation" && msg.payload && String(msg.payload.result || "").includes("قطعة")),
    "replay missing live_equation payload"
  );
  assert(
    replayed.some((msg) => msg.type === "live_step" && msg.payload && msg.payload.step === "equation_trace"),
    "replay missing live_step payload"
  );
  for (let i = 1; i < replayed.length; i++) {
    assert(
      new Date(replayed[i].at).getTime() >= new Date(replayed[i - 1].at).getTime(),
      "replay not chronological at index " + i
    );
  }
  assert(
    Array.isArray(init2.state.events) &&
      init2.state.events.some((ev) => ev && (ev.type === "live_equation" || ev.type === "live_step")),
    "init state missing persisted live events"
  );
  console.log("PASS | fresh SSE connection replayed last 20 live_equation/live_step events in order");

  // 5) Verify persisted state on disk in the isolated cwd.
  const stateFile = path.join(tempDir, ".joker", "hub-state.json");
  assert(fs.existsSync(stateFile), "isolated hub-state.json missing");
  const saved = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  const savedLive = (saved.events || []).filter((ev) => ev && (ev.type === "live_equation" || ev.type === "live_step"));
  assert(savedLive.length >= 21, "expected >=21 saved live events, got " + savedLive.length);
  assert(savedLive.length <= 50, "saved hub events should remain capped at 50, got " + savedLive.length);
  console.log("PASS | hub-state.json persisted live events (count=" + savedLive.length + ", replay=20)");

  // Summary of event types observed
  const summary = sse1.events.reduce((acc, msg) => {
    acc[msg.type] = (acc[msg.type] || 0) + 1;
    return acc;
  }, {});
  console.log("OBSERVED SSE1 EVENTS:", JSON.stringify(summary));
  console.log("REPLAY TYPES:", JSON.stringify(replayed.reduce((acc, msg) => {
    acc[msg.type] = (acc[msg.type] || 0) + 1;
    return acc;
  }, {})));
} catch (error) {
  console.error("HUB LIVE TEST FAILED:", error && error.stack ? error.stack : error);
  if (devOut.length) console.error("DEV SERVER OUTPUT:\n" + devOut.join("").slice(-4000));
  process.exitCode = 1;
} finally {
  if (sse1) sse1.close();
  if (sse2) sse2.close();
  if (mcp) await stopChild(mcp.child);
  await stopChild(devChild);
  await sleep(150);
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch (_) {}
}
