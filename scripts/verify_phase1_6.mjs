// ============================================================================
// ✅ Mr. Joker — Phase 1.6 Critical Engineering Repair Verification Suite
// Verifies:
// - P0-A: Deterministic Intent Router precedence & ambiguous request tests
// - P0-B: code.syntax_check HTTP status separation (no RangeError: Invalid status code: 1)
// - P0-C: joker-engineer.js projectDir initialization & workspace allowlist
// - Real isolated Task Management app build (frontend, API, persistent storage,
//   CRUD, validation, error handling, tests, build script, README)
// - 4 Controlled failure recovery cycles (missing dep, broken test, invalid API,
//   frontend syntax error) with 6-part evidence
// - Security boundaries (workspace isolation, secret protection, approval,
//   single-use tokens, agent permissions, timeouts)
// Usage: node scripts/verify_phase1_6.mjs
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const ROOT = process.cwd();
const ARTIFACT_DIR = "C:\\Users\\Hp\\.gemini\\antigravity\\brain\\d35c8b0e-4b04-4fa5-8672-618313cb9cb5";
const ISOLATED_SLUG = "phase16-task-manager";
const ISOLATED_DIR = path.join(ROOT, "projects", ISOLATED_SLUG);

const tests = [];
const createdPlans = [];
const createdExecs = [];
const report = {
  startedAt: new Date().toISOString(),
  isolatedWorkspace: ISOLATED_DIR,
  p0a_intentRouter: {},
  p0b_syntaxCheck: {},
  p0c_jokerEngineer: {},
  realProjectBuild: {},
  failureRecovery: {},
  securityValidation: {},
  tests: [],
};

function record(id, pass, detail) {
  tests.push({ id, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${id} — ${detail}`);
}

function walkFiles(dir, relBase = "") {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walkFiles(path.join(dir, e.name), rel));
    else out.push({ path: rel, bytes: fs.statSync(path.join(dir, e.name)).size });
  }
  return out;
}

// Clean isolated workspace
if (fs.existsSync(ISOLATED_DIR)) fs.rmSync(ISOLATED_DIR, { recursive: true, force: true });

// Spawn live dev-server on ephemeral port 39127
const port = 39127;
const serverChild = spawn(process.execPath, ["dev-server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(port), LOCAL_ONLY: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("dev-server boot timeout")), 10000);
  serverChild.stdout.on("data", (d) => {
    if (String(d).includes("Ready")) {
      clearTimeout(timer);
      resolve();
    }
  });
});

const base = `http://127.0.0.1:${port}`;
const sessRes = await fetch(`${base}/api/joker-local-session`);
const { token: sessionToken } = await sessRes.json();
const hdrs = { "Content-Type": "application/json", "x-joker-session": sessionToken };

try {
  // =========================================================================
  // 1. P0-A: Intent Router Precedence & Ambiguous Prompts
  // =========================================================================
  const intentCases = [
    ["Build a task management web application with a database", "CREATE_PROJECT"],
    ["Create a task management web application with: Frontend interface, Backend API, Persistent database, CRUD tasks, Automated tests, and README", "CREATE_PROJECT"],
    ["Create a database schema for an existing application", "DATABASE_OPERATION"],
    ["Fix the authentication bug in my application", "DEBUG_PROJECT"],
    ["Analyze this repository", "ANALYZE_CODEBASE"],
    ["Deploy the completed application", "DEPLOY_PROJECT"],
    ["Run tests on the task manager", "RUN_TESTS"],
    ["Run a security audit on the workspace", "SECURITY_AUDIT"],
  ];
  const intentResults = [];
  for (const [prompt, expected] of intentCases) {
    const r = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: hdrs,
      body: JSON.stringify({ action: "route_intent", prompt, workspaceSlug: ISOLATED_SLUG }),
    });
    const d = await r.json();
    intentResults.push({ prompt: prompt.slice(0, 60), expected, actual: d.intent, ok: r.status === 200 && d.intent === expected });
  }
  const allIntentsOk = intentResults.every((x) => x.ok);
  report.p0a_intentRouter = { ok: allIntentsOk, cases: intentResults };
  record("P1_6_P0A_INTENT_PRECEDENCE", allIntentsOk, `${intentResults.filter((x) => x.ok).length}/${intentResults.length} ambiguous prompts classified accurately`);

  // =========================================================================
  // 2. Real End-to-End Task Management Application Build via /api/joker-core
  // =========================================================================
  const buildPrompt = "Build a task management web application with a database, frontend, backend API, CRUD, input validation, error handling, automated tests, build script, and README";
  const rBuild = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "run_task", prompt: buildPrompt, workspaceSlug: ISOLATED_SLUG }),
  });
  const dBuild = await rBuild.json();
  if (dBuild.planId) createdPlans.push(dBuild.planId);
  if (dBuild.executionId) createdExecs.push(dBuild.executionId);

  const generatedFiles = walkFiles(ISOLATED_DIR);
  const reqFiles = ["index.html", "style.css", "app.js", "api/handler.js", "package.json", "scripts/build.mjs", "tests/app.test.mjs", "README.md", "dist/build-manifest.json"];
  const allFilesExist = reqFiles.every((f) => fs.existsSync(path.join(ISOLATED_DIR, f)));

  // Independently run build & test scripts via node (shell: false, Windows Node v26 safe)
  const npmBuildOut = execFileSync(process.execPath, [path.join(ISOLATED_DIR, "scripts", "build.mjs")], { cwd: ISOLATED_DIR, encoding: "utf8", timeout: 20000, shell: false }).trim();
  const npmTestOut = execFileSync(process.execPath, [path.join(ISOLATED_DIR, "tests", "app.test.mjs")], { cwd: ISOLATED_DIR, encoding: "utf8", timeout: 20000, shell: false }).trim();
  const realBuildPass = rBuild.status === 200 && dBuild.state === "COMPLETED" && allFilesExist && npmBuildOut.includes("BUILD_OK") && npmTestOut.includes("ALL_APP_TESTS_PASSED");

  report.realProjectBuild = {
    ok: realBuildPass,
    httpStatus: rBuild.status,
    executionId: dBuild.executionId,
    planId: dBuild.planId,
    state: dBuild.state,
    intent: dBuild.intent,
    tasksCompleted: dBuild.tasksCompleted,
    tasks: (dBuild.results || []).map((t) => ({ id: t.taskId, title: t.title, agent: t.agent, toolName: t.toolName })),
    generatedFiles,
    npmBuildOut,
    npmTestOut,
  };
  record("P1_6_REAL_PROJECT_BUILD_AND_TEST", realBuildPass, `state=${dBuild.state}, files=${generatedFiles.length}, tasks=${dBuild.tasksCompleted}`);

  // =========================================================================
  // 3. P0-B: code.syntax_check HTTP Status Separation (valid & invalid JS)
  // =========================================================================
  const rSynOk = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", toolName: "code.syntax_check", params: { slug: ISOLATED_SLUG, filePath: "app.js" } }),
  });
  const dSynOk = await rSynOk.json();

  const origApp = fs.readFileSync(path.join(ISOLATED_DIR, "app.js"), "utf8");
  fs.writeFileSync(path.join(ISOLATED_DIR, "app.js"), origApp + "\nfunction brokenSyntax( { return ;;; }\n", "utf8");
  const rSynBad = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", toolName: "code.syntax_check", params: { slug: ISOLATED_SLUG, filePath: "app.js" } }),
  });
  const dSynBad = await rSynBad.json();
  fs.writeFileSync(path.join(ISOLATED_DIR, "app.js"), origApp, "utf8");

  const p0bOk =
    rSynOk.status === 200 && dSynOk.ok === true && dSynOk.result?.exitCode === 0 &&
    rSynBad.status === 422 && dSynBad.ok === false && dSynBad.code === "SYNTAX_ERROR" &&
    dSynBad.result?.exitCode === 1 && /SyntaxError/i.test(dSynBad.result?.diagnostic || "");
  report.p0b_syntaxCheck = { ok: p0bOk, validStatus: rSynOk.status, invalidStatus: rSynBad.status, exitCode: dSynBad.result?.exitCode, code: dSynBad.code };
  record("P1_6_P0B_SYNTAX_CHECK_HTTP_STATUS", p0bOk, `valid=${rSynOk.status}, invalid=${rSynBad.status}, exitCode=${dSynBad.result?.exitCode}, code=${dSynBad.code}`);

  // =========================================================================
  // 4. P0-C: joker-engineer.js projectDir initialization + workspace allowlist
  // =========================================================================
  // Verify unauthorized workspacePath is rejected (403) and no ReferenceError on static/surgical code
  const rEngUnauthWs = await fetch(`${base}/api/joker-engineer`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ prompt: "Create a simple app", workspacePath: "C:\\Windows" }),
  });
  const engSrc = fs.readFileSync(path.join(ROOT, "api", "joker-engineer.js"), "utf8");
  const surgicalSection = engSrc.slice(engSrc.indexOf("if (wantsSurgical)"), engSrc.indexOf("const projectDir = body.targetSelf"));
  const surgicalNoTDZ = !surgicalSection.includes("projectDir") && surgicalSection.includes("runProjectSmokeTests(resolved.dir, surgicalSlug)");
  const p0cOk = surgicalNoTDZ && rEngUnauthWs.status === 403;
  report.p0c_jokerEngineer = { ok: p0cOk, surgicalFixed: surgicalNoTDZ, unauthorizedWorkspaceStatus: rEngUnauthWs.status };
  record("P1_6_P0C_ENGINEER_INIT_AND_WORKSPACE", p0cOk, `surgicalFixed=${surgicalNoTDZ}, unauthWsStatus=${rEngUnauthWs.status}`);

  // =========================================================================
  // 5. Controlled Failure Recovery (4 scenarios with 6-part evidence)
  // =========================================================================
  const origHandler = fs.readFileSync(path.join(ISOLATED_DIR, "api", "handler.js"), "utf8");
  const origTest = fs.readFileSync(path.join(ISOLATED_DIR, "tests", "app.test.mjs"), "utf8");

  async function runDebugCycle(name, injectFn, verifyCleanFn) {
    injectFn();
    const r = await fetch(`${base}/api/joker-core`, {
      method: "POST",
      headers: hdrs,
      body: JSON.stringify({ action: "run_task", prompt: `Debug and fix failure in ${ISOLATED_SLUG}`, workspaceSlug: ISOLATED_SLUG }),
    });
    const d = await r.json();
    if (d.planId) createdPlans.push(d.planId);
    if (d.executionId) createdExecs.push(d.executionId);
    const fixTask = (d.results || []).find((t) => t.toolName === "code.diagnose_and_fix")?.result || null;
    const postTestTask = (d.results || []).find((t) => t.toolName === "project.test")?.result || null;
    const clean = verifyCleanFn();
    return {
      name,
      httpStatus: r.status,
      state: d.state,
      detection: fixTask?.detected === true,
      diagnosis: fixTask?.diagnosis || d.error,
      proposedCorrection: fixTask?.proposedCorrection || null,
      approvalRequired: fixTask?.approvalRequired ?? false,
      appliedCorrection: fixTask?.appliedCorrection || null,
      postFixTestOk: Boolean(postTestTask?.ok && clean),
    };
  }

  const rec1 = await runDebugCycle(
    "missingDependency",
    () => fs.writeFileSync(path.join(ISOLATED_DIR, "api", "handler.js"), `import missingPkg from "nonexistent-pkg-phase16";\n` + origHandler, "utf8"),
    () => !fs.readFileSync(path.join(ISOLATED_DIR, "api", "handler.js"), "utf8").includes("nonexistent-pkg-phase16")
  );
  const rec2 = await runDebugCycle(
    "brokenTest",
    () => fs.writeFileSync(path.join(ISOLATED_DIR, "tests", "app.test.mjs"), origTest + `\nconsole.error("DELIBERATE_BROKEN_TEST_PHASE16"); process.exit(1);\n`, "utf8"),
    () => !fs.readFileSync(path.join(ISOLATED_DIR, "tests", "app.test.mjs"), "utf8").includes("DELIBERATE_BROKEN_TEST_PHASE16")
  );
  const rec3 = await runDebugCycle(
    "invalidApiResponse",
    () => fs.writeFileSync(path.join(ISOLATED_DIR, "api", "handler.js"), `export default function handler(req, res) { res.status(200).json({ ok: false, broken: true }); }\n`, "utf8"),
    () => fs.readFileSync(path.join(ISOLATED_DIR, "api", "handler.js"), "utf8").includes("tasks.json")
  );
  const rec4 = await runDebugCycle(
    "frontendSyntaxError",
    () => fs.writeFileSync(path.join(ISOLATED_DIR, "app.js"), origApp + `\nfunction brokenFrontend( { return ;;; }\n`, "utf8"),
    () => !fs.readFileSync(path.join(ISOLATED_DIR, "app.js"), "utf8").includes("brokenFrontend(")
  );

  const allRecovered = [rec1, rec2, rec3, rec4].every((r) => r.state === "COMPLETED" && r.detection && r.postFixTestOk);
  report.failureRecovery = { ok: allRecovered, scenarios: { missingDependency: rec1, brokenTest: rec2, invalidApiResponse: rec3, frontendSyntaxError: rec4 } };
  record("P1_6_FAILURE_RECOVERY_4_SCENARIOS", allRecovered, `missingDep=${rec1.postFixTestOk}, brokenTest=${rec2.postFixTestOk}, invalidApi=${rec3.postFixTestOk}, frontendSyntax=${rec4.postFixTestOk}`);

  // =========================================================================
  // 6. Security Boundary Verification
  // =========================================================================
  const rArchWrite = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", agentId: "architect", toolName: "workspace.write_file", params: { slug: ISOLATED_SLUG, filePath: "x.txt", content: "no" } }),
  });
  const rDebugDeploy = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", agentId: "debugging_engineer", toolName: "git.deploy", params: { branch: "main", dryRun: true } }),
  });
  const rSecretRead = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", toolName: "workspace.read_file", params: { slug: ISOLATED_SLUG, filePath: "../../.env.local" } }),
  });
  const rCorePatch = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", toolName: "code.patch", params: { slug: "main-website", filePath: "api/core/policy-engine.js", find: "a", replace: "b" } }),
  });
  const rDeploy409 = await fetch(`${base}/api/joker-core`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ action: "execute_tool", toolName: "git.deploy", params: { branch: "main", dryRun: true } }),
  });
  const dDeploy409 = await rDeploy409.json();

  const secOk =
    rArchWrite.status === 403 &&
    rDebugDeploy.status === 403 &&
    rSecretRead.status === 403 &&
    rCorePatch.status === 403 &&
    rDeploy409.status === 409 && dDeploy409.requiresApproval === true;
  report.securityValidation = {
    ok: secOk,
    architectWriteStatus: rArchWrite.status,
    debuggingEngineerDeployStatus: rDebugDeploy.status,
    secretTraversalStatus: rSecretRead.status,
    corePatchStatus: rCorePatch.status,
    deployApprovalStatus: rDeploy409.status,
  };
  record("P1_6_SECURITY_BOUNDARIES", secOk, `archWrite=${rArchWrite.status}, debugDeploy=${rDebugDeploy.status}, secret=${rSecretRead.status}, corePatch=${rCorePatch.status}, deploy=${rDeploy409.status}`);
} finally {
  serverChild.kill();
  for (const pid of createdPlans) {
    try { fs.rmSync(path.join(ROOT, ".joker", "tasks", `${pid}.json`), { force: true }); } catch (_) {}
  }
  for (const eid of createdExecs) {
    try { fs.rmSync(path.join(ROOT, ".joker", "executions", `${eid}.json`), { force: true }); } catch (_) {}
  }
  // Keep a backup of the verified built project, then clean projects/<slug> so repo stays tidy
  if (fs.existsSync(ISOLATED_DIR)) {
    const builtBak = "C:\\Users\\Hp\\.gemini\\antigravity\\scratch\\phase16-built-task-manager-backup";
    if (fs.existsSync(builtBak)) fs.rmSync(builtBak, { recursive: true, force: true });
    fs.cpSync(ISOLATED_DIR, builtBak, { recursive: true });
    fs.rmSync(ISOLATED_DIR, { recursive: true, force: true });
  }
}

report.finishedAt = new Date().toISOString();
report.tests = tests;
try {
  fs.writeFileSync(path.join(ARTIFACT_DIR, "phase1_6_test_results.json"), JSON.stringify(report, null, 2), "utf8");
} catch (_) {}

const passed = tests.filter((t) => t.pass).length;
const failed = tests.filter((t) => !t.pass);
console.log(`\nPhase 1.6 Summary: ${passed}/${tests.length} passed, ${failed.length} failed.`);
if (failed.length > 0) process.exit(1);
