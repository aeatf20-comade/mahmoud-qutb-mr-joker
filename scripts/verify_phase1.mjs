// ============================================================================
// ✅ Mr. Joker — Phase 1 Central Engineering Core Verification Suite
// Verifies all 7 Final Success Criteria + Live HTTP Integration
// Usage: node scripts/verify_phase1.mjs
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";

const ROOT = process.cwd();
const TEST_SECRET = "phase1-verification-secret-only";
process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;
process.env.JOKER_ADMIN_SECRET = TEST_SECRET;

const tests = [];
const createdPlans = [];
const createdExecs = [];

function record(id, pass, detail) {
  tests.push({ id, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${id} — ${detail}`);
}

const localAuthReq = (body = {}, headers = {}) => ({
  method: "POST",
  url: "/api/joker-core",
  query: {},
  body,
  headers: { host: "localhost:3000", "x-joker-secret": TEST_SECRET, ...headers },
  socket: { remoteAddress: "127.0.0.1" },
});

// ----------------------------------------------------------------------------
// 1. Syntax check across all Phase 1 core modules + modified handlers
// ----------------------------------------------------------------------------
{
  const files = [
    "api/_guard.js",
    "api/joker-core.js",
    "api/core/audit-log.js",
    "api/core/policy-engine.js",
    "api/core/tool-registry.js",
    "api/core/intent-router.js",
    "api/core/task-planner.js",
    "api/core/execution-lifecycle.js",
    "api/core/agent-orchestrator.js",
    "api/joker-executor.js",
    "api/joker-self-upgrade.js",
    "api/joker-self-evolve.js",
    "api/joker-fullstack.js",
    "api/joker-remote.js",
    "api/joker-stream.js",
    "dev-server.mjs",
  ];
  let ok = true;
  let bad = "";
  for (const rel of files) {
    try {
      execFileSync(process.execPath, ["--check", path.join(ROOT, rel)], { stdio: "pipe", shell: false });
    } catch (err) {
      ok = false;
      bad = `${rel}: ${err.message}`;
      break;
    }
  }
  record("P1_1_SYNTAX_CHECK_ALL_CORE_AND_MODIFIED", ok, ok ? `${files.length}/${files.length} files valid` : bad);
}

// ----------------------------------------------------------------------------
// 2. Central Policy Engine: auth, workspace, secret & api/core/* protection, audit
// ----------------------------------------------------------------------------
{
  const { evaluatePolicy, RISK_LEVELS } = await import("../api/core/policy-engine.js");
  const { readRecentAuditEvents } = await import("../api/core/audit-log.js");

  // 2a. Unauthenticated remote caller rejected (401)
  const unauth = evaluatePolicy({
    req: { headers: { host: "example.com" }, socket: { remoteAddress: "203.0.113.5" } },
    operation: "workspace.inspect",
    requiredPermissions: ["workspace:read"],
  });

  // 2b. Arbitrary workspace outside allowlist blocked (403)
  const badWs = evaluatePolicy({
    req: localAuthReq(),
    operation: "workspace.inspect",
    requiredPermissions: ["workspace:read"],
    workspacePath: "C:\\Windows\\System32",
  });

  // 2c. Secret file & api/core/* system-core files blocked (403)
  const secretFile = evaluatePolicy({
    req: localAuthReq(),
    operation: "workspace.write_file",
    requiredPermissions: ["workspace:write"],
    targetFile: ".env.local",
  });
  const coreFile = evaluatePolicy({
    req: localAuthReq(),
    operation: "workspace.write_file",
    requiredPermissions: ["workspace:write"],
    targetFile: "api/core/policy-engine.js",
  });

  // 2d. Valid low-risk operation allowed + audit emitted
  const allowed = evaluatePolicy({
    req: localAuthReq(),
    operation: "workspace.inspect",
    requiredPermissions: ["workspace:read"],
    riskLevel: RISK_LEVELS.LOW,
  });
  const recentAudit = readRecentAuditEvents({ limit: 10 });
  const hasAudit = recentAudit.some((e) => e.auditId === allowed.auditId);

  record(
    "P1_2_CENTRAL_POLICY_ENGINE_CONTROLS",
    !unauth.allowed && unauth.status === 401 &&
      !badWs.allowed && badWs.code === "WORKSPACE_FORBIDDEN" &&
      !secretFile.allowed && secretFile.code === "RESOURCE_PATH_BLOCKED" &&
      !coreFile.allowed && coreFile.code === "RESOURCE_PATH_BLOCKED" &&
      allowed.allowed && hasAudit,
    `unauth=${unauth.status}, badWs=${badWs.code}, secret=${secretFile.code}, core=${coreFile.code}, audited=${hasAudit}`
  );
}

// ----------------------------------------------------------------------------
// 3. Payload-Bound Single-Use Approval Token (blocks cross-payload, cross-op, replay)
// ----------------------------------------------------------------------------
{
  const { evaluatePolicy, RISK_LEVELS } = await import("../api/core/policy-engine.js");

  const req1 = localAuthReq({});
  const d1 = evaluatePolicy({
    req: req1,
    operation: "git.deploy",
    requiredPermissions: ["git:deploy"],
    scope: "main",
    riskLevel: RISK_LEVELS.CRITICAL,
    requiresApproval: true,
    params: { branch: "main", dryRun: true },
  });
  const tok = d1.approvalToken;

  // Cross-payload reuse: same action & scope, DIFFERENT params -> MUST BE REJECTED (409)
  const dWrongPayload = evaluatePolicy({
    req: localAuthReq({ confirmToken: tok }),
    operation: "git.deploy",
    requiredPermissions: ["git:deploy"],
    scope: "main",
    riskLevel: RISK_LEVELS.CRITICAL,
    requiresApproval: true,
    params: { branch: "evil-branch", dryRun: false },
  });

  // Cross-operation reuse: DIFFERENT action -> MUST BE REJECTED (409)
  const dWrongOp = evaluatePolicy({
    req: localAuthReq({ confirmToken: tok }),
    operation: "system.self_upgrade",
    requiredPermissions: ["system:upgrade"],
    scope: "main",
    riskLevel: RISK_LEVELS.HIGH,
    requiresApproval: true,
    params: { branch: "main", dryRun: true },
  });

  // Exact payload -> ALLOWED (200)
  const dValid = evaluatePolicy({
    req: localAuthReq({ confirmToken: tok }),
    operation: "git.deploy",
    requiredPermissions: ["git:deploy"],
    scope: "main",
    riskLevel: RISK_LEVELS.CRITICAL,
    requiresApproval: true,
    params: { branch: "main", dryRun: true },
  });

  // Replay of already-consumed token -> REJECTED (409)
  const dReplay = evaluatePolicy({
    req: localAuthReq({ confirmToken: tok }),
    operation: "git.deploy",
    requiredPermissions: ["git:deploy"],
    scope: "main",
    riskLevel: RISK_LEVELS.CRITICAL,
    requiresApproval: true,
    params: { branch: "main", dryRun: true },
  });

  record(
    "P1_3_APPROVAL_PAYLOAD_BOUND_SINGLE_USE",
    d1.status === 409 && Boolean(tok) &&
      dWrongPayload.status === 409 &&
      dWrongOp.status === 409 &&
      dValid.allowed === true &&
      dReplay.status === 409,
    `init=${d1.status}, wrongPayload=${dWrongPayload.status}, wrongOp=${dWrongOp.status}, valid=${dValid.allowed}, replay=${dReplay.status}`
  );
}

// ----------------------------------------------------------------------------
// 4. Server-Side Intent Router (11 intents, invalid intent & LLM tool rejection)
// ----------------------------------------------------------------------------
{
  const { routeIntent, INTENTS } = await import("../api/core/intent-router.js");

  const samples = [
    ["Create a new SaaS project for invoicing", INTENTS.CREATE_PROJECT],
    ["Modify the login handler to add rate limiting", INTENTS.MODIFY_PROJECT],
    ["Debug the TypeError crash in checkout", INTENTS.DEBUG_PROJECT],
    ["Analyze the codebase architecture", INTENTS.ANALYZE_CODEBASE],
    ["Run tests on the CRM project", INTENTS.RUN_TESTS],
    ["Build project APK bundle", INTENTS.BUILD_PROJECT],
    ["Deploy the app to production", INTENTS.DEPLOY_PROJECT],
    ["Inspect the Postgres database schema and RLS policy", INTENTS.DATABASE_OPERATION],
    ["Run a security audit for exposed secrets", INTENTS.SECURITY_AUDIT],
    ["Read file package.json", INTENTS.FILE_OPERATION],
    ["What is the capital of Egypt?", INTENTS.GENERAL_QUESTION],
  ];

  const allMatched = samples.every(([prompt, expected]) => routeIntent({ prompt }).intent === expected);
  const badIntent = routeIntent({ explicitIntent: "DROP_ALL_TABLES" });
  const llmDisallowedTool = routeIntent({
    prompt: "What is the weather?",
    proposedTool: "git.deploy",
    proposedParams: { branch: "main" },
  });
  const llmUnknownTool = routeIntent({
    explicitIntent: INTENTS.SECURITY_AUDIT,
    proposedTool: "shell.exec_arbitrary",
  });

  record(
    "P1_4_INTENT_ROUTER_11_INTENTS_AND_REJECTIONS",
    allMatched &&
      !badIntent.ok && badIntent.code === "INVALID_INTENT" &&
      !llmDisallowedTool.ok && llmDisallowedTool.code === "TOOL_NOT_ALLOWED_FOR_INTENT" &&
      !llmUnknownTool.ok,
    `all11Matched=${allMatched}, badIntent=${badIntent.code}, disallowedTool=${llmDisallowedTool.code}`
  );
}

// ----------------------------------------------------------------------------
// 5. Tool Registry: rejects unknown tools & invalid parameters
// ----------------------------------------------------------------------------
{
  const { validateToolCall } = await import("../api/core/tool-registry.js");
  const unknown = validateToolCall("shell.rm_rf", {});
  const missingReq = validateToolCall("workspace.read_file", {});
  const extraProp = validateToolCall("git.status", { inject: "whoami" });
  const badSlug = validateToolCall("workspace.inspect", { slug: "../../etc" });
  const valid = validateToolCall("workspace.inspect", { slug: "main-website", maxFiles: 10 });

  record(
    "P1_5_TOOL_REGISTRY_SCHEMA_AND_UNKNOWN_REJECTION",
    !unknown.ok && unknown.code === "UNKNOWN_TOOL" &&
      !missingReq.ok && missingReq.code === "INVALID_TOOL_INPUT" &&
      !extraProp.ok && extraProp.code === "INVALID_TOOL_INPUT" &&
      !badSlug.ok && badSlug.code === "INVALID_TOOL_INPUT" &&
      valid.ok === true,
    `unknown=${unknown.code}, missing=${missingReq.code}, extra=${extraProp.code}, badSlug=${badSlug.code}, valid=${valid.ok}`
  );
}

// ----------------------------------------------------------------------------
// 6. Agent Orchestrator: agents cannot exceed assigned permissions
// ----------------------------------------------------------------------------
{
  const { executeRegisteredTool } = await import("../api/core/agent-orchestrator.js");

  // Architect cannot write files or deploy
  const archWrite = await executeRegisteredTool({
    req: localAuthReq(),
    agentId: "architect",
    toolName: "workspace.write_file",
    params: { slug: "crm-system", filePath: "test.txt", content: "nope" },
  });
  const qaDeploy = await executeRegisteredTool({
    req: localAuthReq(),
    agentId: "qa_engineer",
    toolName: "git.deploy",
    params: { branch: "main", dryRun: true },
  });
  const secUpgrade = await executeRegisteredTool({
    req: localAuthReq(),
    agentId: "security_engineer",
    toolName: "system.self_upgrade",
    params: { task: "hack system", dryRun: true },
  });
  // Architect CAN read/inspect
  const archInspect = await executeRegisteredTool({
    req: localAuthReq(),
    agentId: "architect",
    toolName: "workspace.inspect",
    params: { slug: "main-website", maxFiles: 5 },
  });
  // DevOps requesting git.deploy without approval still gets 409
  const devopsDeploy = await executeRegisteredTool({
    req: localAuthReq(),
    agentId: "devops_engineer",
    toolName: "git.deploy",
    params: { branch: "main", dryRun: true },
  });

  record(
    "P1_6_AGENT_LEAST_PRIVILEGE_BOUNDARIES",
    archWrite.status === 403 && archWrite.code === "AGENT_TOOL_FORBIDDEN" &&
      qaDeploy.status === 403 &&
      secUpgrade.status === 403 &&
      archInspect.ok === true &&
      devopsDeploy.status === 409 && devopsDeploy.requiresApproval === true,
    `archWrite=${archWrite.status}, qaDeploy=${qaDeploy.status}, secUpgrade=${secUpgrade.status}, archInspect=${archInspect.ok}, devopsDeploy=${devopsDeploy.status}`
  );
}

// ----------------------------------------------------------------------------
// 7. Task Planner & Execution Lifecycle: blockers, evidence, cancellation, resumption
// ----------------------------------------------------------------------------
{
  const { createEngineeringPlan, updateTaskStatus, TASK_STATUS } = await import("../api/core/task-planner.js");
  const { createExecution, transitionExecution, cancelExecution, LIFECYCLE_STATES } = await import("../api/core/execution-lifecycle.js");
  const { runOrchestratedEngineeringTask } = await import("../api/core/agent-orchestrator.js");

  // 7a. Circular dependency blocker detection
  const cyclicPlan = createEngineeringPlan({
    intent: "ANALYZE_CODEBASE",
    workspaceSlug: "main-website",
    prompt: "Cyclic test",
    customTasks: [
      { id: "a", title: "A", agent: "architect", toolName: "git.status", dependencies: ["b"] },
      { id: "b", title: "B", agent: "architect", toolName: "git.status", dependencies: ["a"] },
    ],
  });
  createdPlans.push(cyclicPlan.planId);

  // 7b. Evidence enforcement: cannot mark COMPLETED without evidence
  let evidenceBlocked = false;
  try {
    updateTaskStatus(cyclicPlan.planId, "a", { status: TASK_STATUS.COMPLETED, evidence: null });
  } catch (_) {
    evidenceBlocked = true;
  }

  // 7c. Lifecycle blocks COMPLETED without verified=true + supports cancellation
  const exec = createExecution({ operation: "lifecycle_test" });
  createdExecs.push(exec.executionId);
  transitionExecution(exec, LIFECYCLE_STATES.ANALYZING, "step 1");
  transitionExecution(exec, LIFECYCLE_STATES.EXECUTING, "step 2");
  transitionExecution(exec, LIFECYCLE_STATES.VERIFYING, "step 3");
  let unverifiedCompleteBlocked = false;
  try {
    transitionExecution(exec, LIFECYCLE_STATES.COMPLETED, "premature");
  } catch (_) {
    unverifiedCompleteBlocked = true;
  }
  const cancelled = cancelExecution(exec.executionId, "user cancelled");

  // 7d. Resumable plan with approval gate: pauses at WAITING_APPROVAL (409), resumes with confirmToken -> COMPLETED
  const rPause = await runOrchestratedEngineeringTask({
    req: localAuthReq(),
    explicitIntent: "DEPLOY_PROJECT",
    workspaceSlug: "main-website",
    prompt: "Deploy main-website safely",
  });
  if (rPause.planId) createdPlans.push(rPause.planId);
  if (rPause.executionId) createdExecs.push(rPause.executionId);

  const rResume = await runOrchestratedEngineeringTask({
    req: localAuthReq({ confirmToken: rPause.approvalToken }),
    planId: rPause.planId,
  });
  if (rResume.executionId) createdExecs.push(rResume.executionId);

  record(
    "P1_7_PLANNER_LIFECYCLE_AND_RESUMABLE_APPROVAL",
    cyclicPlan.status === TASK_STATUS.BLOCKED &&
      cyclicPlan.blockers.some((b) => b.type === "DEPENDENCY_CYCLE") &&
      evidenceBlocked &&
      unverifiedCompleteBlocked &&
      cancelled.state === LIFECYCLE_STATES.CANCELLED &&
      rPause.status === 409 && rPause.requiresApproval === true &&
      rResume.ok === true && rResume.state === LIFECYCLE_STATES.COMPLETED,
    `cycleBlocked=${cyclicPlan.status}, evidenceBlocked=${evidenceBlocked}, unverifiedBlocked=${unverifiedCompleteBlocked}, cancelled=${cancelled.state}, pause=${rPause.status}, resume=${rResume.state}`
  );
}

// ----------------------------------------------------------------------------
// 8. Live HTTP Integration on dev-server.mjs (ephemeral port 39124)
// ----------------------------------------------------------------------------
{
  const port = 39124;
  const child = spawn(process.execPath, ["dev-server.mjs"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), LOCAL_ONLY: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("dev-server boot timeout")), 8000);
    child.stdout.on("data", (d) => {
      if (String(d).includes("Ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
  });

  try {
    const base = `http://127.0.0.1:${port}`;
    const rSess = await fetch(`${base}/api/joker-local-session`);
    const { token } = await rSess.json();
    const hdrs = { "Content-Type": "application/json", "x-joker-session": token };

    // 8a. GET /api/joker-core?action=status
    const rStatus = await fetch(`${base}/api/joker-core?action=status`, { headers: hdrs });
    const dStatus = await rStatus.json();

    // 8b. POST /api/joker-core run_task (SECURITY_AUDIT) -> full lifecycle COMPLETED
    const rAuditRun = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: hdrs,
      body: JSON.stringify({ action: "run_task", prompt: "Run a security audit on main-website", workspaceSlug: "main-website" }),
    });
    const dAuditRun = await rAuditRun.json();
    if (dAuditRun.planId) createdPlans.push(dAuditRun.planId);
    if (dAuditRun.executionId) createdExecs.push(dAuditRun.executionId);

    // 8c. POST /api/joker-core execute_tool (git.deploy) -> 409 -> cross-payload 409 -> valid 200 -> replay 409
    const rDep1 = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: hdrs,
      body: JSON.stringify({ action: "execute_tool", toolName: "git.deploy", params: { branch: "main", dryRun: true } }),
    });
    const dDep1 = await rDep1.json();

    const rDepCross = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: { ...hdrs, "x-joker-confirm": dDep1.approvalToken || "" },
      body: JSON.stringify({ action: "execute_tool", toolName: "git.deploy", params: { branch: "other", dryRun: true }, confirmToken: dDep1.approvalToken }),
    });

    const rDepOk = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: { ...hdrs, "x-joker-confirm": dDep1.approvalToken || "" },
      body: JSON.stringify({ action: "execute_tool", toolName: "git.deploy", params: { branch: "main", dryRun: true }, confirmToken: dDep1.approvalToken }),
    });

    const rDepReplay = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: { ...hdrs, "x-joker-confirm": dDep1.approvalToken || "" },
      body: JSON.stringify({ action: "execute_tool", toolName: "git.deploy", params: { branch: "main", dryRun: true }, confirmToken: dDep1.approvalToken }),
    });

    // 8d. Existing endpoint integration: POST /api/joker-remote edit_site_page -> 409 requiresApproval
    const rRem = await fetch(`${base}/api/joker-remote`, {
      method: "POST",
      headers: hdrs,
      body: JSON.stringify({ action: "edit_site_page", target_project: "mahmoud-landing", file: "index.html" }),
    });
    const dRem = await rRem.json();

    record(
      "P1_8_LIVE_HTTP_CORE_AND_ENDPOINT_INTEGRATION",
      rStatus.status === 200 && dStatus.phase === "1" &&
        rAuditRun.status === 200 && dAuditRun.state === "COMPLETED" &&
        rDep1.status === 409 &&
        rDepCross.status === 409 &&
        rDepOk.status === 200 &&
        rDepReplay.status === 409 &&
        rRem.status === 409 && dRem.requiresApproval === true,
      `status=${rStatus.status}, auditRun=${dAuditRun.state}, dep1=${rDep1.status}, cross=${rDepCross.status}, ok=${rDepOk.status}, replay=${rDepReplay.status}, remoteEdit=${rRem.status}`
    );
  } finally {
    child.kill();
  }
}

// Cleanup temporary test plans/executions from .joker/
for (const pid of createdPlans) {
  try { fs.rmSync(path.join(ROOT, ".joker", "tasks", `${pid}.json`), { force: true }); } catch (_) {}
}
for (const eid of createdExecs) {
  try { fs.rmSync(path.join(ROOT, ".joker", "executions", `${eid}.json`), { force: true }); } catch (_) {}
}

const passed = tests.filter((t) => t.pass).length;
const failed = tests.filter((t) => !t.pass);
console.log(`\nPhase 1 Summary: ${passed}/${tests.length} passed, ${failed.length} failed.`);
if (failed.length > 0) process.exit(1);
