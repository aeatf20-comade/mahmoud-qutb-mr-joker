// ============================================================================
// 📋 Resumable Engineering Task Planner: api/core/task-planner.js
// Inspects workspace, identifies missing info, designs architecture, decomposes
// work into a dependency-tracked DAG of tasks, detects blockers, persists state
// for safe resumption, and requires verifiable evidence before marking complete.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { resolveProjectWorkspace } from "./tool-registry.js";
import { INTENTS } from "./intent-router.js";

const TASKS_DIR = path.resolve(process.cwd(), ".joker", "tasks");

export const TASK_STATUS = Object.freeze({
  PENDING: "pending",
  IN_PROGRESS: "in_progress",
  WAITING_APPROVAL: "waiting_approval",
  BLOCKED: "blocked",
  COMPLETED: "completed",
  FAILED: "failed",
});

function planFilePath(planId) {
  const safeId = String(planId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) throw Object.assign(new Error("Invalid planId"), { status: 400 });
  return path.join(TASKS_DIR, `${safeId}.json`);
}

export function savePlan(plan) {
  fs.mkdirSync(TASKS_DIR, { recursive: true });
  plan.updatedAt = new Date().toISOString();
  fs.writeFileSync(planFilePath(plan.planId), JSON.stringify(plan, null, 2), "utf8");
  return plan;
}

export function loadPlan(planId) {
  const fp = planFilePath(planId);
  if (!fs.existsSync(fp)) return null;
  return JSON.parse(fs.readFileSync(fp, "utf8"));
}

export function listPlans(limit = 20) {
  try {
    if (!fs.existsSync(TASKS_DIR)) return [];
    const files = fs.readdirSync(TASKS_DIR).filter((f) => f.endsWith(".json"));
    const items = [];
    for (const f of files) {
      try {
        const p = JSON.parse(fs.readFileSync(path.join(TASKS_DIR, f), "utf8"));
        items.push({
          planId: p.planId,
          intent: p.intent,
          workspaceSlug: p.workspaceSlug,
          status: p.status,
          completedTasks: (p.tasks || []).filter((t) => t.status === TASK_STATUS.COMPLETED).length,
          totalTasks: (p.tasks || []).length,
          updatedAt: p.updatedAt,
        });
      } catch (_) {}
    }
    return items.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).slice(0, limit);
  } catch (_) {
    return [];
  }
}

function inspectWorkspaceSummary(workspaceSlug) {
  try {
    const dir = resolveProjectWorkspace(workspaceSlug);
    const entries = fs.readdirSync(dir, { withFileTypes: true }).map((e) => e.name);
    return {
      exists: true,
      hasPackageJson: entries.includes("package.json"),
      hasIndexHtml: entries.includes("index.html"),
      hasApiDir: entries.includes("api"),
      hasDocsDir: entries.includes("docs"),
      hasTestsDir: entries.includes("tests") || entries.includes("scripts"),
      topLevelCount: entries.length,
    };
  } catch (err) {
    return { exists: false, error: err?.message || "Workspace not found" };
  }
}

function detectMissingInfo({ prompt, intent, workspaceSummary }) {
  const missing = [];
  if (!prompt || prompt.length < 5) missing.push("Detailed engineering goal or acceptance criteria.");
  if (!workspaceSummary.exists && intent !== INTENTS.CREATE_PROJECT) {
    missing.push("Target workspace does not exist on disk yet.");
  }
  return missing;
}

function buildTasksForIntent({ intent, workspaceSlug, prompt }) {
  const base = [];
  switch (intent) {
    case INTENTS.SECURITY_AUDIT:
      base.push(
        { id: "t1", title: "Inspect workspace structure", agent: "security_engineer", toolName: "workspace.inspect", params: { slug: workspaceSlug }, dependencies: [] },
        { id: "t2", title: "Scan workspace for security patterns", agent: "security_engineer", toolName: "security.audit_workspace", params: { slug: workspaceSlug }, dependencies: ["t1"] },
        { id: "t3", title: "Check repository git status", agent: "security_engineer", toolName: "git.status", params: {}, dependencies: ["t2"] }
      );
      break;
    case INTENTS.CREATE_PROJECT:
      base.push(
        { id: "t1", title: "Create isolated project workspace", agent: "backend_engineer", toolName: "workspace.create_project", params: { slug: workspaceSlug }, dependencies: [] },
        { id: "t2", title: "Generate full-stack application files", agent: "backend_engineer", toolName: "project.generate_app", params: { slug: workspaceSlug, prompt: prompt.slice(0, 400) }, dependencies: ["t1"] },
        { id: "t3", title: "Verify/install project dependencies", agent: "backend_engineer", toolName: "project.install_deps", params: { slug: workspaceSlug, packages: [] }, dependencies: ["t2"] },
        { id: "t4", title: "Build project artifacts", agent: "backend_engineer", toolName: "project.build", params: { slug: workspaceSlug }, dependencies: ["t3"] },
        { id: "t5", title: "Run automated project tests", agent: "qa_engineer", toolName: "project.test", params: { slug: workspaceSlug }, dependencies: ["t4"] }
      );
      break;
    case INTENTS.DEBUG_PROJECT:
      base.push(
        { id: "t1", title: "Inspect workspace layout", agent: "debugging_engineer", toolName: "workspace.inspect", params: { slug: workspaceSlug }, dependencies: [] },
        { id: "t2", title: "Diagnose and apply controlled fix", agent: "debugging_engineer", toolName: "code.diagnose_and_fix", params: { slug: workspaceSlug }, dependencies: ["t1"] },
        { id: "t3", title: "Re-run automated tests to verify fix", agent: "qa_engineer", toolName: "project.test", params: { slug: workspaceSlug }, dependencies: ["t2"] }
      );
      break;
    case INTENTS.BUILD_PROJECT:
      base.push(
        { id: "t1", title: "Inspect workspace files", agent: "backend_engineer", toolName: "workspace.inspect", params: { slug: workspaceSlug }, dependencies: [] },
        { id: "t2", title: "Build project artifacts", agent: "backend_engineer", toolName: "project.build", params: { slug: workspaceSlug }, dependencies: ["t1"] },
        { id: "t3", title: "Verify tests after build", agent: "qa_engineer", toolName: "project.test", params: { slug: workspaceSlug }, dependencies: ["t2"] }
      );
      break;
    case INTENTS.RUN_TESTS:
      base.push(
        { id: "t1", title: "Inspect workspace layout", agent: "qa_engineer", toolName: "workspace.inspect", params: { slug: workspaceSlug }, dependencies: [] },
        { id: "t2", title: "Run automated project tests", agent: "qa_engineer", toolName: "project.test", params: { slug: workspaceSlug }, dependencies: ["t1"] }
      );
      break;
    case INTENTS.DATABASE_OPERATION:
      base.push(
        { id: "t1", title: "Inspect SQL schema and migrations (read-only)", agent: "architect", toolName: "db.inspect_schema", params: { slug: workspaceSlug }, dependencies: [] }
      );
      break;
    case INTENTS.DEPLOY_PROJECT:
      base.push(
        { id: "t1", title: "Check git working tree status", agent: "devops_engineer", toolName: "git.status", params: {}, dependencies: [] },
        { id: "t2", title: "Request server-side approval and run guarded deploy", agent: "devops_engineer", toolName: "git.deploy", params: { branch: "main", dryRun: true }, dependencies: ["t1"] }
      );
      break;
    case INTENTS.ANALYZE_CODEBASE:
    case INTENTS.FILE_OPERATION:
    case INTENTS.MODIFY_PROJECT:
    default:
      base.push(
        { id: "t1", title: "Inspect workspace files and structure", agent: "architect", toolName: "workspace.inspect", params: { slug: workspaceSlug }, dependencies: [] },
        { id: "t2", title: "Verify git status baseline", agent: "architect", toolName: "git.status", params: {}, dependencies: ["t1"] }
      );
      break;
  }

  return base.map((t) => ({
    ...t,
    promptContext: prompt.slice(0, 200),
    status: TASK_STATUS.PENDING,
    attempts: 0,
    maxAttempts: 2,
    evidence: null,
    error: null,
    updatedAt: null,
  }));
}

/**
 * Create and persist a structured, resumable engineering task plan.
 */
export function createEngineeringPlan({ intent, workspaceSlug = "main-website", prompt = "", customTasks = null }) {
  const planId = `plan_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
  const workspaceSummary = inspectWorkspaceSummary(workspaceSlug);
  const missingInfo = detectMissingInfo({ prompt, intent, workspaceSummary });
  const tasks = Array.isArray(customTasks) && customTasks.length > 0
    ? customTasks.map((t, idx) => ({
        id: String(t.id || `t${idx + 1}`),
        title: String(t.title || `Task ${idx + 1}`),
        agent: String(t.agent || "architect"),
        toolName: String(t.toolName || "workspace.inspect"),
        params: t.params && typeof t.params === "object" ? t.params : {},
        dependencies: Array.isArray(t.dependencies) ? t.dependencies : [],
        status: TASK_STATUS.PENDING,
        attempts: 0,
        maxAttempts: Number(t.maxAttempts || 2),
        evidence: null,
        error: null,
        updatedAt: null,
      }))
    : buildTasksForIntent({ intent, workspaceSlug, prompt });

  const blockers = detectBlockers(tasks, workspaceSummary, intent);
  const plan = {
    planId,
    intent,
    workspaceSlug,
    prompt: String(prompt || "").slice(0, 1000),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: blockers.length > 0 ? TASK_STATUS.BLOCKED : TASK_STATUS.PENDING,
    workspaceSummary,
    missingInfo,
    blockers,
    architectureNotes: [
      `Target workspace: ${workspaceSlug}`,
      `Intent: ${intent}`,
      `Planned tasks: ${tasks.length} (dependency-ordered, policy-gated)`,
    ],
    tasks,
  };
  return savePlan(plan);
}

/**
 * Detect unresolved or circular dependencies and missing workspace blockers.
 */
export function detectBlockers(tasks, workspaceSummary = { exists: true }, intent = "") {
  const blockers = [];
  const idSet = new Set(tasks.map((t) => t.id));
  if (!workspaceSummary.exists && intent !== INTENTS.CREATE_PROJECT) {
    blockers.push({ type: "MISSING_WORKSPACE", detail: workspaceSummary.error || "Workspace does not exist" });
  }
  for (const t of tasks) {
    for (const dep of t.dependencies || []) {
      if (!idSet.has(dep)) {
        blockers.push({ type: "MISSING_DEPENDENCY", taskId: t.id, detail: `Depends on unknown task '${dep}'` });
      }
      if (dep === t.id) {
        blockers.push({ type: "SELF_DEPENDENCY", taskId: t.id, detail: `Task '${t.id}' depends on itself` });
      }
    }
  }
  // Cycle detection via DFS
  const visiting = new Set();
  const visited = new Set();
  const byId = new Map(tasks.map((t) => [t.id, t]));
  function hasCycle(id) {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    const node = byId.get(id);
    for (const dep of node?.dependencies || []) {
      if (byId.has(dep) && hasCycle(dep)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  }
  for (const t of tasks) {
    if (hasCycle(t.id)) {
      blockers.push({ type: "DEPENDENCY_CYCLE", taskId: t.id, detail: `Circular dependency involving '${t.id}'` });
      break;
    }
  }
  return blockers;
}

/**
 * Return the next executable task whose dependencies are all COMPLETED with evidence.
 */
export function getNextRunnableTask(plan) {
  if (!plan || !Array.isArray(plan.tasks)) return null;
  const completedIds = new Set(
    plan.tasks.filter((t) => t.status === TASK_STATUS.COMPLETED && t.evidence).map((t) => t.id)
  );
  return (
    plan.tasks.find(
      (t) =>
        (t.status === TASK_STATUS.PENDING || t.status === TASK_STATUS.WAITING_APPROVAL) &&
        (t.dependencies || []).every((dep) => completedIds.has(dep))
    ) || null
  );
}

/**
 * Update a task's status with strict evidence enforcement:
 * Cannot mark COMPLETED without concrete evidence object.
 */
export function updateTaskStatus(planId, taskId, { status, evidence = null, error = null }) {
  const plan = loadPlan(planId);
  if (!plan) throw Object.assign(new Error(`Plan not found: ${planId}`), { status: 404 });
  const task = plan.tasks.find((t) => t.id === taskId);
  if (!task) throw Object.assign(new Error(`Task '${taskId}' not found in plan '${planId}'`), { status: 404 });

  if (status === TASK_STATUS.COMPLETED && (!evidence || typeof evidence !== "object")) {
    throw Object.assign(new Error("Cannot mark task COMPLETED without verifiable evidence."), { status: 400 });
  }

  task.status = status;
  task.updatedAt = new Date().toISOString();
  if (status === TASK_STATUS.IN_PROGRESS) task.attempts = (task.attempts || 0) + 1;
  if (evidence) task.evidence = evidence;
  if (error !== null) task.error = error;

  // Recompute plan-level status honestly
  if (plan.tasks.every((t) => t.status === TASK_STATUS.COMPLETED && t.evidence)) {
    plan.status = TASK_STATUS.COMPLETED;
  } else if (plan.tasks.some((t) => t.status === TASK_STATUS.FAILED)) {
    plan.status = TASK_STATUS.FAILED;
  } else if (plan.tasks.some((t) => t.status === TASK_STATUS.WAITING_APPROVAL)) {
    plan.status = TASK_STATUS.WAITING_APPROVAL;
  } else if (plan.tasks.some((t) => t.status === TASK_STATUS.IN_PROGRESS)) {
    plan.status = TASK_STATUS.IN_PROGRESS;
  } else {
    plan.status = TASK_STATUS.PENDING;
  }

  return savePlan(plan);
}
