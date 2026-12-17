// ============================================================================
// 🤖 Extensible Agent Orchestrator: api/core/agent-orchestrator.js
// Least-privilege specialized engineering agents with explicit capabilities.
// - Agents CANNOT exceed their assigned permissions.
// - Agents CANNOT bypass the Central Policy Engine or Tool Registry.
// - Enforces strict recursion depth and per-execution step caps.
// ============================================================================
import { evaluatePolicy } from "./policy-engine.js";
import { validateToolCall } from "./tool-registry.js";
import { routeIntent } from "./intent-router.js";
import {
  createEngineeringPlan,
  loadPlan,
  getNextRunnableTask,
  updateTaskStatus,
  TASK_STATUS,
} from "./task-planner.js";
import {
  LIFECYCLE_STATES,
  createExecution,
  transitionExecution,
  appendExecutionLog,
  runWithTimeoutAndRetry,
} from "./execution-lifecycle.js";
import { recordAuditEvent } from "./audit-log.js";

const MAX_RECURSION_DEPTH = 2;
const MAX_STEPS_PER_EXECUTION = 12;

export const AGENT_ROSTER = Object.freeze({
  architect: Object.freeze({
    id: "architect",
    name: "Architect Agent",
    description: "Inspects workspaces, analyzes architecture, inspects DB schemas read-only, and plans tasks.",
    permissions: new Set(["workspace:read", "code:read", "git:read", "db:read"]),
    allowedTools: new Set(["workspace.list_projects", "workspace.inspect", "workspace.read_file", "git.status", "db.inspect_schema"]),
  }),
  backend_engineer: Object.freeze({
    id: "backend_engineer",
    name: "Backend Engineer",
    description: "Creates isolated projects, generates/patches scoped code, runs builds and tests (cannot deploy or self-upgrade).",
    permissions: new Set(["workspace:read", "workspace:write", "code:read", "code:write", "project:build", "project:test", "git:read"]),
    allowedTools: new Set([
      "workspace.list_projects",
      "workspace.create_project",
      "workspace.inspect",
      "workspace.read_file",
      "workspace.write_file",
      "project.generate_app",
      "project.install_deps",
      "project.build",
      "code.syntax_check",
      "code.patch",
      "project.test",
      "git.status",
      "website.suggest_pricing",
      "website.update_landing",
    ]),
  }),
  debugging_engineer: Object.freeze({
    id: "debugging_engineer",
    name: "Debugging Engineer",
    description: "Diagnoses test/build/syntax failures and applies controlled surgical patches inside isolated projects (cannot deploy or self-upgrade).",
    permissions: new Set(["workspace:read", "workspace:write", "code:read", "code:write", "project:test", "project:build"]),
    allowedTools: new Set([
      "workspace.inspect",
      "workspace.read_file",
      "code.syntax_check",
      "code.patch",
      "code.diagnose_and_fix",
      "project.test",
      "project.build",
    ]),
  }),
  qa_engineer: Object.freeze({
    id: "qa_engineer",
    name: "QA Engineer",
    description: "Read-only code inspection, syntax verification, and automated test execution.",
    permissions: new Set(["workspace:read", "code:read", "project:test"]),
    allowedTools: new Set(["workspace.inspect", "workspace.read_file", "code.syntax_check", "project.test"]),
  }),
  security_engineer: Object.freeze({
    id: "security_engineer",
    name: "Security Engineer",
    description: "Read-only security scanning, workspace auditing, and git status inspection.",
    permissions: new Set(["workspace:read", "code:read", "security:audit", "git:read"]),
    allowedTools: new Set(["workspace.inspect", "workspace.read_file", "security.audit_workspace", "git.status"]),
  }),
  devops_engineer: Object.freeze({
    id: "devops_engineer",
    name: "DevOps Engineer",
    description: "Repository status and approval-gated deployment readiness checks.",
    permissions: new Set(["workspace:read", "git:read", "git:deploy"]),
    allowedTools: new Set(["workspace.inspect", "git.status", "git.deploy"]),
  }),
});

function normalizeHttpStatus(code, fallback = 500) {
  const n = Number(code);
  return Number.isInteger(n) && n >= 400 && n <= 599 ? n : fallback;
}

export function getAgent(agentId) {
  return AGENT_ROSTER[String(agentId || "").trim()] || null;
}

export function listAgents() {
  return Object.values(AGENT_ROSTER).map((a) => ({
    id: a.id,
    name: a.name,
    description: a.description,
    permissions: Array.from(a.permissions),
    allowedTools: Array.from(a.allowedTools),
  }));
}

/**
 * Execute a single registered tool through:
 * 1) Agent permission boundary (if invoked by an agent)
 * 2) Tool Registry schema & call-limit validation
 * 3) Central Policy Engine (auth, role, agent perms, workspace, secret files, payload-bound approval)
 * 4) Timeout-enforced execution + audit logging
 */
export async function executeRegisteredTool({
  req,
  toolName,
  params = {},
  agentId = null,
  execution = null,
  scope = "default",
  depth = 0,
}) {
  if (depth > MAX_RECURSION_DEPTH) {
    return {
      ok: false,
      status: 400,
      code: "MAX_RECURSION_EXCEEDED",
      error: `Agent recursion depth limit (${MAX_RECURSION_DEPTH}) exceeded.`,
    };
  }

  // 1. Validate tool existence and parameters against Tool Registry
  const validation = validateToolCall(toolName, params);
  if (!validation.ok) {
    recordAuditEvent({
      eventType: "tool_rejected",
      executionId: execution?.executionId || "",
      toolName,
      code: validation.code,
      error: validation.error,
    });
    return validation;
  }
  const { tool } = validation;

  // 2. Enforce agent boundary if an agent is executing
  let agent = null;
  if (agentId) {
    agent = getAgent(agentId);
    if (!agent) {
      return { ok: false, status: 400, code: "UNKNOWN_AGENT", error: `Unknown agent: '${agentId}'` };
    }
    if (!agent.allowedTools.has(tool.name)) {
      recordAuditEvent({
        eventType: "agent_tool_denied",
        executionId: execution?.executionId || "",
        agentId: agent.id,
        toolName: tool.name,
      });
      return {
        ok: false,
        status: 403,
        code: "AGENT_TOOL_FORBIDDEN",
        error: `Agent '${agent.id}' is not permitted to invoke tool '${tool.name}'.`,
      };
    }
  }

  // 3. Enforce per-execution call limits
  if (execution) {
    if (execution.toolCallCount >= MAX_STEPS_PER_EXECUTION) {
      return {
        ok: false,
        status: 429,
        code: "EXECUTION_STEP_LIMIT",
        error: `Execution step limit (${MAX_STEPS_PER_EXECUTION}) exceeded.`,
      };
    }
    const perToolCount = execution.toolCallCountsByName[tool.name] || 0;
    if (perToolCount >= tool.maxCallsPerExecution) {
      return {
        ok: false,
        status: 429,
        code: "TOOL_CALL_LIMIT",
        error: `Tool '${tool.name}' exceeded maxCallsPerExecution (${tool.maxCallsPerExecution}).`,
      };
    }
  }

  // 4. Central Policy Engine evaluation (mandatory, non-bypassable)
  const policyDecision = evaluatePolicy({
    req,
    operation: tool.name,
    toolName: tool.name,
    requiredPermissions: tool.requiredPermissions,
    agentPermissions: agent ? agent.permissions : null,
    targetFile: params.filePath || "",
    scope: scope || params.slug || "default",
    riskLevel: tool.riskLevel,
    requiresApproval: tool.requiresApproval,
    approvalPreview: `${tool.description} (params: ${JSON.stringify(params).slice(0, 140)})`,
    params,
    executionId: execution?.executionId || "",
  });

  if (!policyDecision.allowed) {
    return {
      ok: false,
      status: policyDecision.status || 403,
      code: policyDecision.code,
      requiresApproval: Boolean(policyDecision.requiresApproval),
      action: policyDecision.action,
      scope: policyDecision.scope,
      payloadHash: policyDecision.payloadHash,
      approvalToken: policyDecision.approvalToken,
      expiresInSec: policyDecision.expiresInSec,
      preview: policyDecision.preview,
      error: policyDecision.error,
    };
  }

  // 5. Execute tool with timeout & audit record
  if (execution) {
    execution.toolCallCount += 1;
    execution.toolCallCountsByName[tool.name] = (execution.toolCallCountsByName[tool.name] || 0) + 1;
    appendExecutionLog(execution, "info", `Executing tool ${tool.name}`, { agentId: agent?.id || "direct" });
  }

  try {
    const run = await runWithTimeoutAndRetry(
      () => tool.handler(params, { req, execution, agent, policyDecision }),
      { timeoutMs: tool.timeoutMs, maxRetries: 0, executionId: execution?.executionId || "" }
    );
    const result = run.result;
    if (!result || result.ok === false) {
      const errMsg = result?.error || `Tool '${tool.name}' reported failure`;
      const errStatus = normalizeHttpStatus(result?.httpStatus, 422);
      recordAuditEvent({ eventType: "tool_failed", executionId: execution?.executionId || "", toolName: tool.name, code: result?.code || "TOOL_EXECUTION_FAILED", error: errMsg });
      return {
        ok: false,
        status: errStatus,
        code: result?.code || "TOOL_EXECUTION_FAILED",
        error: errMsg,
        result,
      };
    }
    recordAuditEvent({ eventType: "tool_succeeded", executionId: execution?.executionId || "", toolName: tool.name, agentId: agent?.id || "direct" });
    return { ok: true, status: 200, toolName: tool.name, agentId: agent?.id || "direct", auditId: policyDecision.auditId, result };
  } catch (err) {
    const errStatus = normalizeHttpStatus(err?.httpStatus ?? err?.status, 500);
    recordAuditEvent({ eventType: "tool_error", executionId: execution?.executionId || "", toolName: tool.name, error: err?.message || String(err) });
    return {
      ok: false,
      status: errStatus,
      code: err?.code || "TOOL_RUNTIME_ERROR",
      error: err?.message || String(err),
    };
  }
}

/**
 * Full end-to-end orchestrated engineering run:
 * REQUESTED -> ANALYZING -> PLANNING -> (WAITING_APPROVAL?) -> EXECUTING -> TESTING -> VERIFYING -> COMPLETED | FAILED
 * Supports resuming an existing persisted plan via `planId`.
 */
export async function runOrchestratedEngineeringTask({
  req,
  prompt = "",
  explicitIntent = "",
  workspaceSlug = "",
  planId = "",
  customTasks = null,
}) {
  const execution = createExecution({
    operation: "orchestrated_engineering_task",
    planId: planId || null,
  });

  try {
    // 1. ANALYZING: Server-side Intent Routing
    transitionExecution(execution, LIFECYCLE_STATES.ANALYZING, "Classifying and validating engineering intent");
    let plan = null;
    let routed = null;

    if (planId) {
      plan = loadPlan(planId);
      if (!plan) {
        transitionExecution(execution, LIFECYCLE_STATES.FAILED, `Plan not found: ${planId}`);
        return { ok: false, status: 404, code: "PLAN_NOT_FOUND", executionId: execution.executionId, error: `Plan not found: ${planId}` };
      }
      execution.intent = plan.intent;
      execution.planId = plan.planId;
      transitionExecution(execution, LIFECYCLE_STATES.PLANNING, `Resuming persisted plan ${plan.planId}`);
    } else {
      routed = routeIntent({ prompt, explicitIntent, workspaceSlug });
      if (!routed.ok) {
        transitionExecution(execution, LIFECYCLE_STATES.FAILED, routed.error);
        return { ok: false, status: routed.status || 400, code: routed.code, executionId: execution.executionId, error: routed.error };
      }
      execution.intent = routed.intent;

      // 2. PLANNING: Create persistent, dependency-tracked task plan
      transitionExecution(execution, LIFECYCLE_STATES.PLANNING, `Creating plan for intent ${routed.intent}`);
      plan = createEngineeringPlan({
        intent: routed.intent,
        workspaceSlug: routed.workspaceSlug,
        prompt: routed.prompt,
        customTasks,
      });
      execution.planId = plan.planId;
    }

    if (plan.blockers && plan.blockers.length > 0) {
      transitionExecution(execution, LIFECYCLE_STATES.FAILED, `Plan blocked: ${plan.blockers[0].detail}`);
      return {
        ok: false,
        status: 400,
        code: "PLAN_BLOCKED",
        executionId: execution.executionId,
        planId: plan.planId,
        blockers: plan.blockers,
        error: `Plan has unresolved blockers: ${plan.blockers.map((b) => b.detail).join("; ")}`,
      };
    }

    // 3. EXECUTING: Step through dependency-ready tasks via least-privilege agents
    transitionExecution(execution, LIFECYCLE_STATES.EXECUTING, "Executing planned tasks");
    const taskResults = [];
    let steps = 0;

    while (steps < MAX_STEPS_PER_EXECUTION) {
      plan = loadPlan(plan.planId);
      const nextTask = getNextRunnableTask(plan);
      if (!nextTask) break;
      steps++;

      updateTaskStatus(plan.planId, nextTask.id, { status: TASK_STATUS.IN_PROGRESS });
      const res = await executeRegisteredTool({
        req,
        toolName: nextTask.toolName,
        params: nextTask.params,
        agentId: nextTask.agent,
        execution,
        scope: plan.workspaceSlug,
      });

      if (res.requiresApproval) {
        updateTaskStatus(plan.planId, nextTask.id, { status: TASK_STATUS.WAITING_APPROVAL, error: res.error });
        transitionExecution(execution, LIFECYCLE_STATES.WAITING_APPROVAL, `Task ${nextTask.id} (${nextTask.toolName}) requires approval`);
        return {
          ok: false,
          status: 409,
          requiresApproval: true,
          code: "APPROVAL_REQUIRED",
          executionId: execution.executionId,
          planId: plan.planId,
          taskId: nextTask.id,
          action: res.action,
          scope: res.scope,
          payloadHash: res.payloadHash,
          approvalToken: res.approvalToken,
          expiresInSec: res.expiresInSec,
          preview: res.preview,
          error: res.error,
          completedSoFar: taskResults,
        };
      }

      if (!res.ok) {
        updateTaskStatus(plan.planId, nextTask.id, { status: TASK_STATUS.FAILED, error: res.error });
        transitionExecution(execution, LIFECYCLE_STATES.FAILED, `Task ${nextTask.id} failed: ${res.error}`);
        return {
          ok: false,
          status: res.status || 500,
          code: res.code,
          executionId: execution.executionId,
          planId: plan.planId,
          failedTaskId: nextTask.id,
          error: res.error,
          completedSoFar: taskResults,
        };
      }

      const evidence = {
        toolName: nextTask.toolName,
        agentId: nextTask.agent,
        auditId: res.auditId,
        verifiedAt: new Date().toISOString(),
        summary: { ok: true, keys: Object.keys(res.result || {}) },
      };
      updateTaskStatus(plan.planId, nextTask.id, { status: TASK_STATUS.COMPLETED, evidence });
      taskResults.push({ taskId: nextTask.id, title: nextTask.title, agent: nextTask.agent, toolName: nextTask.toolName, result: res.result });
    }

    // 4. TESTING & VERIFYING: Honest evidence verification
    transitionExecution(execution, LIFECYCLE_STATES.TESTING, "Checking task completion evidence");
    plan = loadPlan(plan.planId);
    transitionExecution(execution, LIFECYCLE_STATES.VERIFYING, "Verifying all planned tasks succeeded with evidence");

    const incomplete = plan.tasks.filter((t) => t.status !== TASK_STATUS.COMPLETED || !t.evidence);
    if (incomplete.length > 0) {
      transitionExecution(execution, LIFECYCLE_STATES.FAILED, `Incomplete tasks remain: ${incomplete.map((t) => t.id).join(", ")}`);
      return {
        ok: false,
        status: 500,
        code: "VERIFICATION_FAILED",
        executionId: execution.executionId,
        planId: plan.planId,
        incompleteTasks: incomplete.map((t) => t.id),
        error: "Verification failed: not all tasks completed with verifiable evidence.",
      };
    }

    execution.verified = true;
    execution.verificationEvidence = {
      completedTasks: plan.tasks.length,
      verifiedAt: new Date().toISOString(),
    };
    transitionExecution(execution, LIFECYCLE_STATES.COMPLETED, "All tasks verified with evidence");

    return {
      ok: true,
      status: 200,
      executionId: execution.executionId,
      state: execution.state,
      planId: plan.planId,
      intent: plan.intent,
      workspaceSlug: plan.workspaceSlug,
      tasksCompleted: taskResults.length,
      results: taskResults,
      verification: execution.verificationEvidence,
    };
  } catch (err) {
    if (execution.state !== LIFECYCLE_STATES.FAILED && execution.state !== LIFECYCLE_STATES.CANCELLED) {
      try { transitionExecution(execution, LIFECYCLE_STATES.FAILED, err?.message || String(err)); } catch (_) {}
    }
    return {
      ok: false,
      status: Number(err?.status) || 500,
      code: err?.code || "ORCHESTRATION_ERROR",
      executionId: execution.executionId,
      error: err?.message || String(err),
    };
  }
}
