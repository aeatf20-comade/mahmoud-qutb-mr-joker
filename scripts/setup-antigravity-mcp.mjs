#!/usr/bin/env node
// ============================================================================
// يربط سيرفر Mr. Joker MCP بـ Google Antigravity (VS Code / IDE / CLI)
// بيكتب الإعداد في:
//   1) ~/.gemini/config/mcp_config.json   (عام لكل المشاريع)
//   2) <repo>/.agents/mcp_config.json     (خاص بالمشروع الحالي)
// Usage: node scripts/setup-antigravity-mcp.mjs
// ============================================================================
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverScript = path.join(repo, "mcp-server.mjs");
const serverUrl = String(process.env.JOKER_SERVER_URL || "http://localhost:3000").replace(/\/+$/, "");

if (!fs.existsSync(serverScript)) {
  console.error("مش لاقي mcp-server.mjs في " + repo);
  process.exit(1);
}

export const mrJokerServer = {
  command: process.execPath,
  args: [serverScript],
  cwd: repo,
  env: { JOKER_SERVER_URL: serverUrl },
  timeoutSeconds: 180,
  tools: {
    joker_chat: { eager: true },
    joker_build_project: { eager: true },
    joker_equations: { eager: true },
    joker_projects: { eager: true },
    joker_read_file: { eager: true },
    joker_status: { eager: true },
    joker_save_file: { eager: true },
    joker_self_evolve: { eager: true },
  },
};

function mergeConfig(file, entry) {
  let config = { mcpServers: {} };
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8").trim();
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) config = parsed;
      } catch (_) {
        const backup = file + ".backup-" + Date.now();
        fs.copyFileSync(file, backup);
        console.log("الملف القديم مش JSON سليم — اتعملت نسخة احتياطية: " + backup);
      }
    }
  }
  if (!config.mcpServers || typeof config.mcpServers !== "object" || Array.isArray(config.mcpServers)) {
    config.mcpServers = {};
  }
  config.mcpServers["mr-joker"] = entry;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n", "utf8");
  return fs.existsSync(file);
}

function fetchMcpCatalog() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [serverScript], {
      cwd: repo,
      stdio: ["pipe", "pipe", "ignore"],
      env: { ...process.env, JOKER_SERVER_URL: serverUrl },
      windowsHide: true,
    });
    let buffer = "";
    let instructions = "";
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.kill(); } catch (_) {}
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 15000);
    const send = (message) => {
      try { child.stdin.write(JSON.stringify(message) + "\n"); } catch (_) {}
    };
    child.on("error", () => finish(null));
    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let index;
      while ((index = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (!line) continue;
        let message;
        try { message = JSON.parse(line); } catch (_) { continue; }
        if (message.id === 1) {
          instructions = message.result?.instructions || "";
          send({ jsonrpc: "2.0", method: "notifications/initialized" });
          send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
        } else if (message.id === 2) {
          finish({
            instructions,
            tools: Array.isArray(message.result?.tools) ? message.result.tools : [],
          });
        }
      }
    });
    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "setup-antigravity-mcp", version: "1.0.0" } },
    });
  });
}

function refreshSchemaCache(catalog) {
  const cacheDir = path.join(home, ".gemini", "antigravity", "mcp", "mr-joker");
  if (!catalog || !catalog.tools.length || !fs.existsSync(cacheDir)) return 0;
  for (const tool of catalog.tools) {
    if (!tool || !tool.name) continue;
    const payload = { name: tool.name, description: tool.description || "", parameters: tool.inputSchema || { type: "object", properties: {} } };
    fs.writeFileSync(path.join(cacheDir, tool.name + ".json"), JSON.stringify(payload) + "\n", "utf8");
  }
  if (catalog.instructions) {
    fs.writeFileSync(path.join(cacheDir, "instructions.md"), catalog.instructions + "\n", "utf8");
  }
  return catalog.tools.length;
}

const home = os.homedir();
const globalFile = path.join(home, ".gemini", "config", "mcp_config.json");
const workspaceFile = path.join(repo, ".agents", "mcp_config.json");

mergeConfig(globalFile, mrJokerServer);
mergeConfig(workspaceFile, mrJokerServer);

const catalog = await fetchMcpCatalog();
const refreshedTools = refreshSchemaCache(catalog);

console.log("تم ربط mr-joker بـ Antigravity:");
console.log("  - عام:    " + globalFile);
console.log("  - مشروع:  " + workspaceFile);
console.log("  - العقل:  " + serverUrl);
console.log("  - الأدوات: " + Object.keys(mrJokerServer.tools).join(", "));
console.log(refreshedTools ? "  - كاش مخططات الأدوات اتحدّث في ~/.gemini/antigravity/mcp/mr-joker (" + refreshedTools + " أداة)" : "  - كاش مخططات Antigravity مش موجود — هيتولّد أول ما Antigravity يتصل.");
console.log("لو Antigravity شغال: MCP Servers → mr-joker → Restart (أو أعد فتح النافذة).");
