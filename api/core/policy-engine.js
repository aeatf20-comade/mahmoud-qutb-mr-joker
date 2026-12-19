// ============================================================================
// 🛡️ Central Policy Engine: api/core/policy-engine.js
// Single server-side authorization, risk classification, workspace scoping,
// approval enforcement (payload-bound single-use HMAC), and audit layer.
// - No frontend-only authorization
// - No LLM-generated authorization decisions
// - No direct execution path that bypasses this policy engine
// ============================================================================
import crypto from "node:crypto";
import path from "node:path";
import {
  isCloudVercelEnv,
  isLoopbackLocalRequest,
  isPrivateLanRequest,
  getConfiguredAdminSecret,
  verifyLocalSessionToken,
  verifyLanSessionToken,
  isWorkspacePathAllowed,
  resolveSafePath,
  isBlockedSecretPath,
  issueApprovalToken,
  consumeApprovalToken,
} from "../_guard.js";
import { recordAuditEvent } from "./audit-log.js";

export const RISK_LEVELS = Object.freeze({
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
  CRITICAL: "critical",
});

// Explicit role -> granted permissions (least privilege)
export const ROLE_PERMISSIONS = Object.freeze({
  anonymous: new Set([]),
  local_session: new Set([
    "workspace:read",
    "workspace:write",
    "code:read",
    "code:write",
    "project:test",
    "project:build",
    "project:scaffold",
    "git:read",
    "git:write",
    "git:deploy",
    "security:audit",
    "db:read",
    "system:upgrade",
    "system:evolve",
    "system:rollback",
    "system:restart",
    "remote:control",
  ]),
  local_owner: new Set([
    "workspace:read",
    "workspace:write",
    "code:read",
    "code:write",
    "project:test",
    "project:build",
    "project:scaffold",
    "git:read",
    "git:write",
    "git:deploy",
    "security:audit",
    "db:read",
    "system:upgrade",
    "system:evolve",
    "system:rollback",
    "system:restart",
    "remote:control",
  ]),
  admin_token: new Set([
    "workspace:read",
    "workspace:write",
    "code:read",
    "code:write",
    "project:test",
    "project:build",
    "project:scaffold",
    "git:read",
    "git:write",
    "git:deploy",
    "security:audit",
    "db:read",
    "system:upgrade",
    "system:evolve",
    "system:rollback",
    "system:restart",
    "remote:control",
  ]),
});

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Derive caller identity strictly server-side from HTTP request metadata & credentials.
 * Never trusts body.role, body.user, or LLM-supplied identity fields.
 */
export function resolveCallerIdentity(req) {
  const headers = req?.headers || {};
  const hSecret = String(headers["x-joker-secret"] || "").trim();
  const hToken = String(headers["x-joker-token"] || "").trim();
  const hSession = String(headers["x-joker-session"] || "").trim();
  const auth = String(headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const provided = hSecret || hToken || hSession || auth;
  const loopback = isLoopbackLocalRequest(req);
  const expectedSecret = getConfiguredAdminSecret();

  if (provided && provided.startsWith("jks_")) {
    if (loopback && verifyLocalSessionToken(provided)) {
      return {
        authenticated: true,
        principalId: "local_session_ui",
        role: "local_session",
        authMethod: "scoped_local_session",
        loopback: true,
      };
    }
    if (!loopback && verifyLanSessionToken(provided) && isPrivateLanRequest(req)) {
      return {
        authenticated: true,
        principalId: "lan_session_ui",
        role: "lan_session",
        authMethod: "scoped_lan_session",
        loopback: false,
      };
    }
    return {
      authenticated: false,
      principalId: "anonymous",
      role: "anonymous",
      authMethod: "invalid_session_token",
      loopback,
      reason: "Invalid or expired session token",
    };
  }

  if (expectedSecret && provided && safeEqual(provided, expectedSecret)) {
    return {
      authenticated: true,
      principalId: loopback ? "local_admin_secret" : "remote_admin_secret",
      role: "admin_token",
      authMethod: "admin_secret",
      loopback,
    };
  }

  if (!provided && loopback && process.env.LOCAL_DEV_SERVER === "1") {
    return {
      authenticated: true,
      principalId: "local_loopback_owner",
      role: "local_owner",
      authMethod: "loopback_dev_server",
      loopback: true,
    };
  }

  return {
    authenticated: false,
    principalId: "anonymous",
    role: "anonymous",
    authMethod: "none",
    loopback,
    reason: !expectedSecret && !loopback
      ? "JOKER_ADMIN_SECRET / JOKER_ADMIN_TOKEN is not configured"
      : "Missing or invalid authentication credentials",
  };
}

/**
 * Compute a deterministic canonical SHA-256 digest of the sensitive operation parameters
 * to prevent cross-operation and cross-payload approval token reuse.
 */
export function computeOperationDigest({ operation, scope = "default", principalId = "", params = {} }) {
  const canonical = stableStringify({
    operation: String(operation || ""),
    scope: String(scope || "default"),
    principalId: String(principalId || ""),
    params: stripTransientFields(params),
  });
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 32);
}

function stripTransientFields(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj ?? null;
  const out = {};
  for (const key of Object.keys(obj).sort()) {
    if (key === "confirmToken" || key === "approvalToken" || key === "stream" || key === "_internal") continue;
    const val = obj[key];
    out[key] = val && typeof val === "object" && !Array.isArray(val) ? stripTransientFields(val) : val;
  }
  return out;
}

function stableStringify(val) {
  if (val === null || val === undefined) return "null";
  if (typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableStringify).join(",")}]`;
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(val[k])}`).join(",")}}`;
}

/**
 * Central policy evaluation.
 * Every sensitive tool execution or endpoint action MUST pass through this function.
 */
export function evaluatePolicy({
  req,
  operation,
  toolName = "",
  requiredPermissions = [],
  agentPermissions = null, // Optional Set/Array of permissions assigned to an invoking agent
  workspacePath = "",
  targetFile = "",
  scope = "default",
  riskLevel = RISK_LEVELS.LOW,
  requiresApproval = false,
  approvalPreview = "",
  params = {},
  executionId = "",
  localOnly = true,
  allowLegacyScopeOnlyToken = false,
}) {
  const identity = resolveCallerIdentity(req);
  const auditBase = {
    eventType: "policy_evaluation",
    executionId,
    operation,
    toolName: toolName || operation,
    principalId: identity.principalId,
    role: identity.role,
    riskLevel,
    scope,
  };

  // 1. Local-only environment enforcement (Phase 0A preservation)
  if (localOnly && isCloudVercelEnv()) {
    const decision = {
      allowed: false,
      status: 403,
      code: "LOCAL_ENV_REQUIRED",
      error: "This engineering operation is restricted to local execution and disabled on Vercel.",
      identity,
      riskLevel,
    };
    recordAuditEvent({ ...auditBase, decision: "deny", code: decision.code });
    return decision;
  }

  // 2. Caller authentication (server-side fail-closed)
  if (!identity.authenticated) {
    const status = identity.reason?.includes("not configured") ? 503 : 401;
    const decision = {
      allowed: false,
      status,
      code: "UNAUTHENTICATED",
      error: identity.reason || "Unauthorized",
      identity,
      riskLevel,
    };
    recordAuditEvent({ ...auditBase, decision: "deny", code: decision.code });
    return decision;
  }

  // 3. Role-based permission check
  const rolePerms = ROLE_PERMISSIONS[identity.role] || ROLE_PERMISSIONS.anonymous;
  for (const perm of requiredPermissions) {
    if (!rolePerms.has(perm)) {
      const decision = {
        allowed: false,
        status: 403,
        code: "ROLE_PERMISSION_DENIED",
        error: `Role '${identity.role}' lacks required permission '${perm}'.`,
        identity,
        riskLevel,
      };
      recordAuditEvent({ ...auditBase, decision: "deny", code: decision.code, missingPermission: perm });
      return decision;
    }
  }

  // 4. Least-privilege agent capability check (agents cannot exceed assigned permissions)
  if (agentPermissions !== null) {
    const allowedSet = agentPermissions instanceof Set ? agentPermissions : new Set(agentPermissions);
    for (const perm of requiredPermissions) {
      if (!allowedSet.has(perm)) {
        const decision = {
          allowed: false,
          status: 403,
          code: "AGENT_PERMISSION_EXCEEDED",
          error: `Agent is not permitted to perform '${perm}' (tool: ${toolName || operation}).`,
          identity,
          riskLevel,
        };
        recordAuditEvent({ ...auditBase, decision: "deny", code: decision.code, missingPermission: perm });
        return decision;
      }
    }
  }

  // 5. Workspace path allowlist check
  if (workspacePath) {
    if (!isWorkspacePathAllowed(workspacePath)) {
      const decision = {
        allowed: false,
        status: 403,
        code: "WORKSPACE_FORBIDDEN",
        error: `Workspace path is outside allowed workspace roots: ${workspacePath}`,
        identity,
        riskLevel,
      };
      recordAuditEvent({ ...auditBase, decision: "deny", code: decision.code, workspacePath });
      return decision;
    }
  }

  // 6. Resource / file path containment & secret/system-core protection
  if (targetFile) {
    const rootForCheck = workspacePath ? path.resolve(workspacePath) : path.resolve(process.cwd());
    try {
      if (isBlockedSecretPath(targetFile, { blockSystemCore: true })) {
        throw new Error(`Access to protected/secret file is blocked: ${targetFile}`);
      }
      resolveSafePath(rootForCheck, targetFile, { blockSecrets: true, blockSystemCore: true });
    } catch (err) {
      const decision = {
        allowed: false,
        status: 403,
        code: "RESOURCE_PATH_BLOCKED",
        error: err?.message || "Target file path is forbidden",
        identity,
        riskLevel,
      };
      recordAuditEvent({ ...auditBase, decision: "deny", code: decision.code, targetFile });
      return decision;
    }
  }

  // 7. Risk-based server-side approval gate (payload-bound single-use HMAC token)
  const mustApprove =
    Boolean(requiresApproval) ||
    riskLevel === RISK_LEVELS.HIGH ||
    riskLevel === RISK_LEVELS.CRITICAL;

  if (mustApprove) {
    const payloadHash = computeOperationDigest({
      operation,
      scope,
      principalId: identity.principalId,
      params,
    });
    const bodyToken = req?.body && typeof req.body === "object" ? req.body.confirmToken : "";
    const headerToken = req?.headers?.["x-joker-confirm"] || "";
    const providedToken = String(bodyToken || headerToken || "").trim();

    let approved = false;
    if (providedToken) {
      approved = consumeApprovalToken(providedToken, { action: operation, scope, payloadHash });
      if (!approved && allowLegacyScopeOnlyToken) {
        approved = consumeApprovalToken(providedToken, { action: operation, scope, payloadHash: "" });
      }
    }

    if (!approved) {
      const approvalToken = issueApprovalToken({ action: operation, scope, payloadHash });
      const decision = {
        allowed: false,
        requiresApproval: true,
        status: 409,
        code: "APPROVAL_REQUIRED",
        action: operation,
        scope,
        payloadHash,
        approvalToken,
        expiresInSec: 300,
        preview: approvalPreview || `Sensitive operation '${operation}' (${riskLevel} risk) requires explicit server-side approval.`,
        error: `Approval required before executing '${operation}'. Re-submit with confirmToken.`,
        identity,
        riskLevel,
      };
      recordAuditEvent({ ...auditBase, decision: "approval_required", code: decision.code, payloadHash });
      return decision;
    }

    const audit = recordAuditEvent({ ...auditBase, decision: "allow_approved", payloadHash });
    return {
      allowed: true,
      approved: true,
      status: 200,
      code: "ALLOWED_WITH_APPROVAL",
      identity,
      riskLevel,
      payloadHash,
      auditId: audit.auditId,
    };
  }

  const audit = recordAuditEvent({ ...auditBase, decision: "allow" });
  return {
    allowed: true,
    approved: false,
    status: 200,
    code: "ALLOWED",
    identity,
    riskLevel,
    auditId: audit.auditId,
  };
}

/**
 * Convenience helper for HTTP endpoints: evaluates policy and writes standard error / 409 response if denied.
 * Preserves existing Phase 0A/0B response shape (`ok`, `requiresApproval`, `approvalToken`, `action`, `scope`, `preview`, `error`).
 */
export function enforcePolicy(req, res, policyInput) {
  const decision = evaluatePolicy({ req, ...policyInput });
  if (!decision.allowed) {
    if (decision.requiresApproval) {
      res.status(409).json({
        ok: false,
        requiresApproval: true,
        action: decision.action,
        scope: decision.scope,
        payloadHash: decision.payloadHash,
        preview: decision.preview,
        approvalToken: decision.approvalToken,
        expiresInSec: decision.expiresInSec,
        error: decision.error,
      });
    } else {
      res.status(decision.status || 403).json({
        ok: false,
        code: decision.code,
        error: decision.error,
      });
    }
    return null;
  }
  return decision;
}
