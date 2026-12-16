// ============================================================================
// 📜 Structured Append-Only Audit Log: api/core/audit-log.js
// Records every policy decision, approval request/grant, tool execution,
// lifecycle transition, and security block in JSONL format under .joker/audit/.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const AUDIT_DIR = path.resolve(process.cwd(), ".joker", "audit");
const AUDIT_FILE = path.join(AUDIT_DIR, "engineering-audit.jsonl");

const SENSITIVE_KEY_RE = /(secret|token|password|apikey|api_key|authorization|confirmToken|approvalToken)/i;

function sanitizeValue(val, depth = 0) {
  if (depth > 4) return "[depth-limit]";
  if (val === null || val === undefined) return val;
  if (typeof val === "string") {
    if (val.length > 500) return val.slice(0, 500) + "...[truncated]";
    return val;
  }
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) return val.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = v ? "[REDACTED]" : "";
    } else {
      out[k] = sanitizeValue(v, depth + 1);
    }
  }
  return out;
}

export function recordAuditEvent(event) {
  const entry = {
    auditId: `aud_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
    timestamp: new Date().toISOString(),
    ...sanitizeValue(event || {}),
  };
  try {
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    fs.appendFileSync(AUDIT_FILE, JSON.stringify(entry) + "\n", "utf8");
  } catch (_) {
    // Non-fatal on read-only filesystems; caller still receives auditId
  }
  return entry;
}

export function readRecentAuditEvents({ limit = 50, executionId = "", toolName = "" } = {}) {
  try {
    if (!fs.existsSync(AUDIT_FILE)) return [];
    const lines = fs.readFileSync(AUDIT_FILE, "utf8").split(/\r?\n/).filter(Boolean);
    const results = [];
    for (let i = lines.length - 1; i >= 0 && results.length < limit; i--) {
      try {
        const parsed = JSON.parse(lines[i]);
        if (executionId && parsed.executionId !== executionId) continue;
        if (toolName && parsed.toolName !== toolName) continue;
        results.push(parsed);
      } catch (_) {}
    }
    return results;
  } catch (_) {
    return [];
  }
}

export { AUDIT_FILE };
