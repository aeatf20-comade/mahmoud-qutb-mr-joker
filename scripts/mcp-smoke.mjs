// Smoke test for mcp-server.mjs: spawns the stdio server and runs initialize + tools/list + a few tool calls.
// Usage: node scripts/mcp-smoke.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const child = spawn(process.execPath, [path.join(root, "mcp-server.mjs")], {
  cwd: root,
  stdio: ["pipe", "pipe", "pipe"],
  env: { ...process.env, JOKER_SERVER_URL: process.env.JOKER_SERVER_URL || "http://localhost:3000" },
});

let buffer = "";
let nextId = 1;
const pending = new Map();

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
      console.error("non-JSON stdout:", line.slice(0, 200));
      continue;
    }
    if (message.id != null && pending.has(message.id)) {
      const resolve = pending.get(message.id);
      pending.delete(message.id);
      resolve(message);
    }
  }
});

child.stderr.on("data", (chunk) => process.stderr.write(chunk));

function rpc(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("timeout waiting for " + method));
    }, 90000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      resolve(message);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params: params || {} }) + "\n");
  });
}

function textOf(response) {
  return String(response?.result?.content?.[0]?.text || response?.error?.message || "");
}

const init = await rpc("initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "mcp-smoke", version: "1.0.0" },
});
console.log("init:", init.result?.serverInfo?.name, init.result?.protocolVersion);
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

const list = await rpc("tools/list", {});
console.log("tools:", (list.result?.tools || []).map((tool) => tool.name).join(", "));

const eq = await rpc("tools/call", {
  name: "joker_equations",
  arguments: { prompt: "احسب نقطة التعادل المصاريف الثابتة 5000 سعر البيع 150 تكلفة القطعة 100" },
});
console.log("equations:", textOf(eq).replace(/\s+/g, " ").slice(0, 260), eq.result?.isError ? "[ERR]" : "[OK]");

const projects = await rpc("tools/call", { name: "joker_projects", arguments: {} });
console.log("projects:", textOf(projects).replace(/\s+/g, " ").slice(0, 220), projects.result?.isError ? "[ERR]" : "[OK]");

const status = await rpc("tools/call", { name: "joker_status", arguments: {} });
console.log("status:", textOf(status).slice(0, 120).replace(/\s+/g, " "), status.result?.isError ? "[ERR]" : "[OK]");

if (process.env.JOKER_SMOKE_EVOLVE === "1") {
  const evolve = await rpc("tools/call", { name: "joker_self_evolve", arguments: { confirmed: true } });
  console.log("self_evolve:", textOf(evolve).replace(/\s+/g, " ").slice(0, 320), evolve.result?.isError ? "[ERR]" : "[OK]");
}

child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "exit" }) + "\n");
setTimeout(() => child.kill(), 300);
