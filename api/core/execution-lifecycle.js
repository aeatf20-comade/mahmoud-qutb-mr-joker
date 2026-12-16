// ============================================================================
// 🔄 Execution Lifecycle State Machine: api/core/execution-lifecycle.js
// Enforces the canonical lifecycle:
// REQUESTED -> ANALYZING -> PLANNING -> WAITING_APPROVAL -> EXECUTING
// -> TESTING -> VERIFYING -> COMPLETED | FAILED | CANCELLED
// Supports structured logs, execution IDs, timeouts, retry limits,
// cancellation, failure recovery, persistence, and mandatory audit records.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { recordAuditEvent } from "./audit-log.js";

const EXEC_DIR = path.resolve(process.cwd(), ".joker", "executions");

export const LIFECYCLE_STATES = Object.freeze({
  REQUESTED: "REQUESTED",
  ANALYZING: "ANALYZING",
  PLANNING: "PLANNING",
  WAITING_APPROVAL: "WAITING_APPROVAL",
  EXECUTING: "EXECUTING",
  TESTING: "TESTING",
  VERIFYING: "VERIFYING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
});

const ALLOWED_TRANSITIONS = Object.freeze({
  REQUESTED: new Set(["ANALYZING", "FAILED", "CANCELLED"]),
  ANALYZING: new Set(["PLANNING", "WAITING_APPROVAL", "EXECUTING", "FAILED", "CANCELLED"]),
  PLANNING: new Set(["WAITING_APPROVAL", "EXECUTING", "FAILED", "CANCELLED"]),
  WAITING_APPROVAL: new Set(["EXECUTING", "FAILED", "CANCELLED"]),
  EXECUTING: new Set(["WAITING_APPROVAL", "TESTING", "VERIFYING", "FAILED", "CANCELLED"]),
  TESTING: new Set(["VERIFYING", "EXECUTING", "FAILED", "CANCELLED"]),
  VERIFYING: new Set(["COMPLETED", "FAILED", "CANCELLED"]),
  COMPLETED: new Set([]),
  FAILED: new Set(["PLANNING", "EXECUTING"]), // controlled retry/recovery
  CANCELLED: new Set([]),
});

const ACTIVE_CANCELLATIONS = new Set();

function execFilePath(executionId) {
  const safeId = String(executionId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) throw Object.assign(new Error("Invalid executionId"), { status: 400 });
  return path.join(EXEC_DIR, `${safeId}.json`);
}

export function saveExecution(exec) {
  fs.mkdirSync(EXEC_DIR, { recursive: true });
  exec.updatedAt = new Date().toISOString();
  fs.writeFileSync(execFilePath(exec.executionId), JSON.stringify(exec, null, 2), "utf8");
  return exec;
}

export function loadExecution(executionId) {
  const fp = execFilePath(executionId);
  if (!fs.existsSync(fp)) return null;
  return JSON.parse(fs.readFileSync(fp, "utf8"));
}

export function listExecutions(limit = 20) {
  try {
    if (!fs.existsSync(EXEC_DIR)) return [];
    const files = fs.readdirSync(EXEC_DIR).filter((f) => f.endsWith(".json"));
    const items = [];
    for (const f of files) {
      try {
        const e = JSON.parse(fs.readFileSync(path.join(EXEC_DIR, f), "utf8"));
        items.push({
          executionId: e.executionId,
          state: e.state,
          intent: e.intent || null,
          planId: e.planId || null,
          toolCalls: e.toolCallCount || 0,
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        });
      } catch (_) {}
    }
    return items.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).slice(0, limit);
  } catch (_) {
    return [];
  }
}

export function createExecution({ operation = "", intent = null, planId = null, principalId = "unknown", maxRetries = 2 } = {}) {
  const executionId = `exec_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
  const exec = {
    executionId,
    operation,
    intent,
    planId,
    principalId,
    state: LIFECYCLE_STATES.REQUESTED,
    retries: 0,
    maxRetries: Math.min(Math.max(Number(maxRetries || 0), 0), 3),
    toolCallCount: 0,
    toolCallCountsByName: {},
    verified: false,
    verificationEvidence: null,
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    history: [{ state: LIFECYCLE_STATES.REQUESTED, at: new Date().toISOString(), detail: "Execution requested" }],
    logs: [],
  };
  saveExecution(exec);
  recordAuditEvent({ eventType: "execution_created", executionId, operation, intent, principalId });
  return exec;
}

export function transitionExecution(exec, nextState, detail = "") {
  if (ACTIVE_CANCELLATIONS.has(exec.executionId) && nextState !== LIFECYCLE_STATES.CANCELLED) {
    throw Object.assign(new Error(`Execution '${exec.executionId}' was cancelled.`), { status: 409, code: "EXECUTION_CANCELLED" });
  }
  const allowed = ALLOWED_TRANSITIONS[exec.state];
  if (!allowed || !allowed.has(nextState)) {
    throw Object.assign(new Error(`Invalid lifecycle transition: ${exec.state} -> ${nextState}`), { status: 400 });
  }
  if (nextState === LIFECYCLE_STATES.COMPLETED && !exec.verified) {
    throw Object.assign(new Error("Cannot transition to COMPLETED without verification passing."), { status: 400 });
  }
  exec.state = nextState;
  exec.history.push({ state: nextState, at: new Date().toISOString(), detail: String(detail || "") });
  saveExecution(exec);
  recordAuditEvent({ eventType: "execution_transition", executionId: exec.executionId, state: nextState, detail });
  return exec;
}

export function appendExecutionLog(exec, level, message, meta = null) {
  exec.logs.push({
    at: new Date().toISOString(),
    level: String(level || "info"),
    message: String(message || ""),
    ...(meta ? { meta } : {}),
  });
  if (exec.logs.length > 200) exec.logs = exec.logs.slice(-200);
  saveExecution(exec);
}

export function cancelExecution(executionId, reason = "Cancelled by caller") {
  const exec = loadExecution(executionId);
  if (!exec) throw Object.assign(new Error(`Execution not found: ${executionId}`), { status: 404 });
  if (exec.state === LIFECYCLE_STATES.COMPLETED || exec.state === LIFECYCLE_STATES.CANCELLED) {
    return exec;
  }
  ACTIVE_CANCELLATIONS.add(executionId);
  exec.state = LIFECYCLE_STATES.CANCELLED;
  exec.error = reason;
  exec.history.push({ state: LIFECYCLE_STATES.CANCELLED, at: new Date().toISOString(), detail: reason });
  saveExecution(exec);
  recordAuditEvent({ eventType: "execution_cancelled", executionId, reason });
  return exec;
}

/**
 * Execute an async function with a strict timeout and bounded retries.
 */
export async function runWithTimeoutAndRetry(fn, { timeoutMs = 15000, maxRetries = 0, executionId = "" } = {}) {
  const cappedRetries = Math.min(Math.max(Number(maxRetries || 0), 0), 2);
  let lastErr = null;
  for (let attempt = 0; attempt <= cappedRetries; attempt++) {
    if (executionId && ACTIVE_CANCELLATIONS.has(executionId)) {
      throw Object.assign(new Error(`Execution '${executionId}' was cancelled.`), { status: 409, code: "EXECUTION_CANCELLED" });
    }
    let timer = null;
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => fn(attempt)),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Object.assign(new Error(`Operation timed out after ${timeoutMs}ms`), { status: 504, code: "TIMEOUT" })), timeoutMs);
        }),
      ]);
      clearTimeout(timer);
      return { ok: true, attempt: attempt + 1, result };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      // Never retry security/validation/approval errors
      if (err?.status && err.status >= 400 && err.status < 500) break;
    }
  }
  throw lastErr;
}
