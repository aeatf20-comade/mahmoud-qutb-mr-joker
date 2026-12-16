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
  timeoutSeconds: 240,
  tools: {
    joker_chat: { eager: true },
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

const home = os.homedir();
const globalFile = path.join(home, ".gemini", "config", "mcp_config.json");
const workspaceFile = path.join(repo, ".agents", "mcp_config.json");

mergeConfig(globalFile, mrJokerServer);
mergeConfig(workspaceFile, mrJokerServer);

console.log("تم ربط mr-joker بـ Antigravity:");
console.log("  - عام:    " + globalFile);
console.log("  - مشروع:  " + workspaceFile);
console.log("  - العقل:  " + serverUrl);
console.log("  - الأدوات: " + Object.keys(mrJokerServer.tools).join(", "));
console.log("لو Antigravity شغال: MCP Servers → mr-joker → Restart (أو أعد فتح النافذة).");
