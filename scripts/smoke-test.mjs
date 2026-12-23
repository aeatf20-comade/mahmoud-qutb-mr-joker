import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { ensureFullStackFiles, runProjectSmokeTests } from "../api/_fullstack-scaffold.js";
import { isLoopbackSocketRequest, hasVerifiedLoopbackMarker } from "../api/_guard.js";
import { executeAgentTool, getEngineerModelPlan, buildAcceptanceChecklist } from "../api/_joker-agent-loop.js";

const ROOT = process.cwd();
process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;
let failures = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`PASS | ${name}`);
  } catch (err) {
    failures++;
    console.error(`FAIL | ${name}: ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// 1. Docs & Engineering Methodology files
check("Docs (PRD, ARCHITECTURE, TASKS) exist", () => {
  for (const rel of ["docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md"]) {
    assert(fs.existsSync(path.join(ROOT, rel)), `Missing ${rel}`);
  }
});

// 2. .joker Skills & Rules
check(".joker/skills & .joker/rules integrity", () => {
  const rulesDir = path.join(ROOT, ".joker", "rules");
  const skillsDir = path.join(ROOT, ".joker", "skills");
  assert(fs.existsSync(path.join(rulesDir, "core-discipline.md")), "Missing core-discipline.md");
  assert(fs.existsSync(path.join(skillsDir, "full-stack-builder.md")), "Missing full-stack-builder.md");
  assert(fs.existsSync(path.join(skillsDir, "engineering-formulas-reference.md")), "Missing engineering-formulas-reference.md");
  const skills = fs.readdirSync(skillsDir).filter((f) => f.endsWith(".md"));
  assert(skills.length >= 6, `Expected >=6 skills, found ${skills.length}`);
});

// 3. Node JS syntax checks across api/*.js, js/*.js, dev-server.mjs, mr-joker-live.js
check("Backend & modular client JS syntax (node --check)", () => {
  const targets = [
    "dev-server.mjs",
    "mr-joker-live.js",
    "joker-bridge.js",
    ...fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => path.join("js", f)),
    ...fs.readdirSync(path.join(ROOT, "api")).filter((f) => f.endsWith(".js")).map((f) => path.join("api", f)),
  ];
  for (const rel of targets) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, rel)], { stdio: "pipe" });
  }
});

// 3b. Local upload marker cannot be spoofed by header alone (60MB limit requires loopback TCP peer)
check("Local upload guard requires real loopback socket (not x-joker-local header alone)", () => {
  for (const addr of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) {
    assert(isLoopbackSocketRequest({ socket: { remoteAddress: addr } }), `${addr} should count as loopback`);
    assert(hasVerifiedLoopbackMarker({ headers: { "x-joker-local": "1" }, socket: { remoteAddress: addr } }), `loopback ${addr} with marker should be accepted`);
  }
  assert(!hasVerifiedLoopbackMarker({ headers: { "x-joker-local": "1" }, socket: { remoteAddress: "192.168.1.50" } }), "LAN socket with spoofed marker must be rejected");
  assert(!hasVerifiedLoopbackMarker({ headers: { "x-joker-local": "1" } }), "marker without socket must be rejected");
  assert(!hasVerifiedLoopbackMarker({ headers: {}, socket: { remoteAddress: "127.0.0.1" } }), "loopback without stamped marker must use external limit");
  const devSrv = fs.readFileSync(path.join(ROOT, "dev-server.mjs"), "utf8");
  assert(devSrv.includes("hasVerifiedLoopbackMarker(req) ? MAX_LOCAL_BODY_BYTES : MAX_BODY_BYTES"), "dev-server readRawBody must use hasVerifiedLoopbackMarker for 60MB limit");
});

// 4. Modular Size & Linkage Invariants (mr-joker-live.js < 120 KB + VM mount check)
check("Modular mr-joker-live.js (<120 KB) & slimmed joker-brain.js invariants", () => {
  const liveBytes = fs.statSync(path.join(ROOT, "mr-joker-live.js")).size;
  assert(liveBytes < 120 * 1024, `Expected mr-joker-live.js < 120 KB, got ${Math.round(liveBytes / 1024)} KB`);
  assert(fs.existsSync(path.join(ROOT, "assets", "joker-stage.css")), "Missing assets/joker-stage.css");
  assert(fs.existsSync(path.join(ROOT, "js", "joker-panels.js")), "Missing js/joker-panels.js");
  assert(fs.existsSync(path.join(ROOT, "js", "joker-actions.js")), "Missing js/joker-actions.js");

  const brainTxt = fs.readFileSync(path.join(ROOT, "api", "joker-brain.js"), "utf8");
  assert(!brainTxt.includes("MR. JOKER Remote Master Controller"), "Legacy injected mobile prompt should not exist in joker-brain.js");
});

// 5. HTML inline <script> syntax checks on HTML pages
check("HTML inline <script> syntax", () => {
  for (const htmlFile of ["command-center.html", "crm.html", "index.html", "landing.html", "meeting.html"]) {
    const html = fs.readFileSync(path.join(ROOT, htmlFile), "utf8");
    const re = /<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi;
    let m;
    let i = 0;
    while ((m = re.exec(html))) {
      if (m[1].trim()) {
        i++;
        new vm.Script(m[1], { filename: `${htmlFile}#script${i}` });
      }
    }
  }
});

// 6. Command Center Architecture & Full-Stack Pipeline Invariants
check("command-center.html invariants (Audio Lock, Paste, Switcher, Full-Stack/Test/Git Controls)", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("window.__jokerAudioLock"), "Missing Global Audio Lock");
  assert(cc.includes('addEventListener("paste"'), "Missing image paste listener");
  assert(cc.includes("ccDesignSwitcherBar"), "Missing unified design switcher bar");
  assert(!cc.includes('id="ccModeDesigns"'), "Legacy ccModeDesigns grid should not exist");
  assert(cc.includes("window.__ccExecuteVoiceCommand"), "Missing voice-to-execution bridge");
  assert(cc.includes("ccFullStackScaffoldBtn"), "Missing Full-Stack scaffold button");
  assert(cc.includes("ccRunTestsBtn"), "Missing automated test runner button");
  assert(cc.includes("ccGitCommitBar"), "Missing Electron-safe inline Git commit bar");
  assert(!cc.includes('fixed inset-0 z-[9999]'), "Pop-up modal overlay is forbidden in the unified screen");
});

// 7. Full-Stack Web Builder & Smoke Test Runner E2E Check
check("Full-Stack Web Scaffolder (PRD + API + Supabase RLS + Smoke Runner)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "joker-smoke-fs-"));
  try {
    const files = {
      "index.html": '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Smoke</title></head><body><main>OK</main><script>const ready = true;</script></body></html>',
    };
    const added = ensureFullStackFiles(files, { slug: "smoke-app", projectName: "Smoke App", brief: "اختبار بناء مشروع Full-Stack" });
    assert(added.includes("docs/PRD.md") && added.includes("api/handler.js") && added.includes("supabase/schema.sql"), "Missing generated Full-Stack files");
    for (const [rel, txt] of Object.entries(files)) {
      const full = path.join(tmpDir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, txt, "utf8");
    }
    const rep = runProjectSmokeTests(tmpDir, "smoke-app");
    assert(rep.ok && rep.passedCount >= 5, `Generated project smoke tests failed: ${rep.logs.join(" | ")}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 8. Joker Hub API (GET ?action=state & POST events) + Cross-Page Bridge Wiring
async function checkAsync(name, fn) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
  } catch (err) {
    failures++;
    console.error(`FAIL | ${name}: ${err.message}`);
  }
}

await checkAsync("Joker Hub API (GET ?action=state & POST events) + Bridge Wiring", async () => {
  for (const htmlFile of ["index.html", "command-center.html", "crm.html", "meeting.html"]) {
    const html = fs.readFileSync(path.join(ROOT, htmlFile), "utf8");
    assert(/<script src="\/joker-bridge\.js(?:\?[^"]*)?"><\/script>/.test(html), `Missing /joker-bridge.js in ${htmlFile}`);
  }
  const devSrv = fs.readFileSync(path.join(ROOT, "dev-server.mjs"), "utf8");
  assert(devSrv.includes('"joker-hub"'), "Missing joker-hub registration in dev-server.mjs");

  const { default: hubHandler } = await import("../api/joker-hub.js");
  const statePath = path.join(ROOT, ".joker", "hub-state.json");
  const hadPrev = fs.existsSync(statePath);
  const prevRaw = hadPrev ? fs.readFileSync(statePath, "utf8") : null;

  function makeMockRes() {
    const headers = {};
    let statusCode = 200;
    let body = "";
    const res = {
      get statusCode() { return statusCode; },
      set statusCode(v) { statusCode = v; },
      status(code) { statusCode = code; return res; },
      json(obj) { body = JSON.stringify(obj); return res; },
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      writeHead(code, hdrs = {}) {
        statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) headers[k.toLowerCase()] = v;
      },
      write(chunk) { body += String(chunk); },
      end(chunk = "") { body += String(chunk); },
      jsonBody() { return JSON.parse(body); },
    };
    return res;
  }

  try {
    const localLoopback = { headers: { host: "localhost:3000" }, socket: { remoteAddress: "127.0.0.1" } };

    // 1) GET /api/joker-hub?action=state
    const resGet1 = makeMockRes();
    await hubHandler({ method: "GET", url: "/api/joker-hub?action=state", ...localLoopback }, resGet1);
    assert(resGet1.statusCode === 200, `Expected 200 on GET state, got ${resGet1.statusCode}`);
    const dataGet1 = resGet1.jsonBody();
    assert(dataGet1.ok === true && dataGet1.state && Array.isArray(dataGet1.state.leads), "Invalid GET state response");

    // 2) POST set_project
    const resProj = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      ...localLoopback,
      body: { type: "set_project", source: "/command-center", payload: { slug: "smoke-hub-proj" } },
    }, resProj);
    const dataProj = resProj.jsonBody();
    assert(resProj.statusCode === 200 && dataProj.ok && dataProj.state.activeProject === "smoke-hub-proj", "POST set_project failed");

    // 3) POST navigate
    const resNav = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      ...localLoopback,
      body: { type: "navigate", source: "/meeting", payload: { route: "/crm" } },
    }, resNav);
    const dataNav = resNav.jsonBody();
    assert(resNav.statusCode === 200 && dataNav.ok && dataNav.state.activePage === "/crm", "POST navigate failed");

    // 4) POST add_lead
    const resLead = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      ...localLoopback,
      body: { type: "add_lead", source: "/index.html", target: "/crm", payload: { name: "Smoke Hub Lead", phone: "01012345678" } },
    }, resLead);
    const dataLead = resLead.jsonBody();
    assert(resLead.statusCode === 200 && dataLead.ok && dataLead.state.leads.some((l) => l.name === "Smoke Hub Lead"), "POST add_lead failed");

    // 5) POST meeting_signal & sync_crm
    const resSig = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      ...localLoopback,
      body: { type: "meeting_signal", source: "/meeting", payload: { room: "SmokeRoom-1" } },
    }, resSig);
    assert(resSig.statusCode === 200 && resSig.jsonBody().state.meeting?.room === "SmokeRoom-1", "POST meeting_signal failed");

    const resSync = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      ...localLoopback,
      body: { type: "sync_crm", source: "/crm", payload: { action: "ping" } },
    }, resSync);
    assert(resSync.statusCode === 200 && Boolean(resSync.jsonBody().state.lastCrmSync), "POST sync_crm failed");

    // 6) Re-read GET /api/joker-hub?action=state to verify disk persistence
    const resGet2 = makeMockRes();
    await hubHandler({ method: "GET", url: "/api/joker-hub?action=state", ...localLoopback }, resGet2);
    const dataGet2 = resGet2.jsonBody();
    assert(dataGet2.state.activeProject === "smoke-hub-proj" && dataGet2.state.activePage === "/crm", "Hub state did not persist");
  } finally {
    if (hadPrev && prevRaw !== null) {
      fs.writeFileSync(statePath, prevRaw, "utf8");
    } else if (fs.existsSync(statePath)) {
      fs.rmSync(statePath, { force: true });
    }
  }
});

// 9. Project Execution Equations (PERT, Pricing, EVM + Egyptian Arabic Intent + UI)
await checkAsync("Project Execution Equations (calcPertTime, calcProjectPricing, calcProjectEVM)", async () => {
  const { calcPertTime, calcProjectPricing, calcProjectEVM, solveEquationIntent } = await import("../api/_shared.js");
  const brainMod = await import("../api/joker-brain.js");
  assert(typeof brainMod.calcPertTime === "function" && typeof brainMod.calcProjectPricing === "function" && typeof brainMod.calcProjectEVM === "function", "Equations must be exported from api/joker-brain.js");

  // PERT: O=6, M=9, P=18, buffer=20% => expected=10, stdDev=2, final=12
  const pert = calcPertTime(6, 9, 18, 0.2);
  assert(Math.abs(pert.expected - 10) < 1e-9, `PERT expected mismatch: ${pert.expected}`);
  assert(Math.abs(pert.stdDev - 2) < 1e-9, `PERT stdDev mismatch: ${pert.stdDev}`);
  assert(Math.abs(pert.finalWithBuffer - 12) < 1e-9, `PERT finalWithBuffer mismatch: ${pert.finalWithBuffer}`);

  // Pricing: 100h * 200 + 6000 tools = 26000 cost; margin 35% => sell = 40000, profit = 14000
  const pricing = calcProjectPricing(100, 200, 6000, 0.35);
  assert(Math.abs(pricing.actualCost - 26000) < 1e-9, `Pricing actualCost mismatch: ${pricing.actualCost}`);
  assert(Math.abs(pricing.suggestedPrice - 40000) < 1e-6, `Pricing suggestedPrice mismatch: ${pricing.suggestedPrice}`);
  assert(Math.abs(pricing.netProfit - 14000) < 1e-6, `Pricing netProfit mismatch: ${pricing.netProfit}`);

  // EVM: PV=50000, EV=45000, AC=40000, BAC=100000 => SPI=0.9, CPI=1.125, EAC=88888.888...
  const evm = calcProjectEVM(50000, 45000, 40000, 100000);
  assert(Math.abs(evm.spi - 0.9) < 1e-9, `EVM SPI mismatch: ${evm.spi}`);
  assert(Math.abs(evm.cpi - 1.125) < 1e-9, `EVM CPI mismatch: ${evm.cpi}`);
  assert(Math.abs(evm.eac - (100000 / 1.125)) < 1e-6, `EVM EAC mismatch: ${evm.eac}`);
  assert(evm.scheduleStatus.includes("متأخر"), `Unexpected scheduleStatus: ${evm.scheduleStatus}`);
  assert(evm.budgetStatus.includes("داخل الميزانية"), `Unexpected budgetStatus: ${evm.budgetStatus}`);

  // Egyptian Arabic intent tests
  const q1 = solveEquationIntent("احسبلي مدة وسعر مشروع هياخد من 5 لـ 12 يوم");
  assert(q1 && q1.kind === "project_pert_pricing" && q1.data?.pert?.expected > 0 && q1.data?.pricing?.suggestedPrice > 0, "Egyptian PERT+Pricing intent failed");

  const q2 = solveEquationIntent("احسبلي أداء مشروع خلصت منه 60%");
  assert(q2 && q2.kind === "project_evm" && isFinite(q2.data?.spi) && isFinite(q2.data?.cpi), "Egyptian EVM intent failed");

  // UI check in command-center.html
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("ccProjectExecCard") && cc.includes("ccCopyQuotePlanBtn") && cc.includes("copyProjectQuotePlan"), "Missing Project Execution Equations UI in command-center.html");
});

// 10. Live Equation Trace Streaming (step_start -> equation_trace with formula, substitution, result, status)
await checkAsync("Live Equation Trace Streaming & Inline Recalc (joker-executor + UI)", async () => {
  const { default: executorHandler, buildEquationTraces, recalculateEquationTrace } = await import("../api/joker-executor.js");

  // Direct trace validation: valid, warning, missing
  const trFull = buildEquationTraces("احسبلي مدة وسعر مشروع هياخد 5 و 8 و 14 يوم بسعر ساعة 300");
  assert(Array.isArray(trFull) && trFull.length >= 2, "Expected >=2 traces for PERT+Pricing");
  for (const tr of trFull) {
    assert(tr.event === "equation_trace", "Missing event=equation_trace");
    assert(typeof tr.formula === "string" && tr.formula.length > 5, "Missing formula");
    assert(typeof tr.substitution === "string" && tr.substitution.length > 5, "Missing substitution");
    assert(typeof tr.result === "string" && tr.result.startsWith("="), "Missing result");
    assert(["valid", "warning", "missing"].includes(tr.status), `Invalid status: ${tr.status}`);
  }

  const trMissing = buildEquationTraces("نفذ خطة مشروع بدون أرقام");
  assert(trMissing.some((t) => t.status === "missing" && t.warning.includes("⚠️")), "Expected missing status warning when numbers are omitted");

  // Inline correction recalc
  const recalc = recalculateEquationTrace({ kind: "pert", inputs: { optimistic: 6, mostLikely: 9, pessimistic: 18, bufferPct: 20, unit: "يوم" } });
  assert(recalc.status === "valid" && recalc.result.includes("10.0") && recalc.result.includes("12.0"), `Unexpected recalc result: ${recalc.result}`);

  // SSE Stream check on api/joker-executor.js (step_start -> equation_trace -> step_done)
  const chunks = [];
  let statusCode = 200;
  const mockRes = {
    status(c) { statusCode = c; return this; },
    setHeader() {},
    writeHead(c) { statusCode = c; },
    write(c) { chunks.push(String(c)); },
    end(c) { if (c) chunks.push(String(c)); },
    json(o) { chunks.push(JSON.stringify(o)); },
  };
  await executorHandler({
    method: "POST",
    url: "/api/joker-executor",
    headers: { host: "localhost:3000", "x-joker-local": "1" },
    socket: { remoteAddress: "127.0.0.1" },
    body: { action: "equation_trace", stream: true, prompt: "احسبلي مدة وسعر مشروع هياخد من 5 لـ 12 يوم" },
  }, mockRes);
  const sseText = chunks.join("");
  assert(statusCode === 200, `Expected 200 SSE stream, got ${statusCode}`);
  assert(sseText.includes('"event":"step_start"'), "Missing step_start event in SSE stream");
  assert(sseText.includes('"event":"equation_trace"'), "Missing equation_trace event in SSE stream");
  assert(sseText.includes('"formula"') && sseText.includes('"substitution"') && sseText.includes('"result"') && sseText.includes('"status"'), "Missing required fields in SSE equation_trace");

  // UI invariants in command-center.html
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("data-eq-box") && cc.includes("data-edit-eq") && cc.includes("data-add-eq") && cc.includes("data-copy-all"), "Missing Live Equations Trace UI controls in command-center.html");
});

// 11. Engineer Loop behavior (injected LLM caller -> deterministic, no network)
const LOOP_FAIL_BANNER = "❌ لم يكتمل: الاختبارات فاشلة";

await checkAsync("Engineer loop: passing case (write_file -> edit_file -> tests -> audit -> done)", async () => {
  const { runAutonomousEngineerLoop } = await import("../api/_joker-agent-loop.js");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-loop-pass-"));
  try {
    const turns = [
      {
        done: false,
        thought: "create tasks module",
        tool_calls: [{
          tool: "write_file",
          args: { path: "projects/todo-demo/tasks.js", content: "export function add(a, b) {\n  return a + b;\n}\n" },
        }],
      },
      {
        done: false,
        thought: "create index page",
        tool_calls: [{
          tool: "write_file",
          args: {
            path: "projects/todo-demo/index.html",
            content: `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>Todo Pro</title></head><body><div id="out"></div><script type="module" src="app.js"></script></body></html>
`,
          },
        }],
      },
      {
        done: false,
        thought: "create app wiring",
        tool_calls: [{
          tool: "write_file",
          args: {
            path: "projects/todo-demo/app.js",
            content: `import { add } from './tasks.js';
document.getElementById('out').textContent = String(add(2, 3));
`,
          },
        }],
      },
      {
        done: false,
        thought: "edit right after write_file without read_file",
        tool_calls: [{
          tool: "edit_file",
          args: { path: "projects/todo-demo/tasks.js", target: "return a + b;", replacement: "return a + b + 0;" },
        }],
      },
      {
        done: false,
        thought: "run real node test",
        tool_calls: [{
          tool: "run_test_script",
          args: {
            projectDir: "projects/todo-demo",
            code: `import assert from 'node:assert/strict';
import { add } from './tasks.js';
assert.equal(add(2, 3), 5);
console.log('LOAD_TEST_OK');
`,
          },
        }],
      },
      {
        done: false,
        thought: "audit generated web project",
        tool_calls: [{ tool: "audit_web_project", args: { projectDir: "projects/todo-demo" } }],
      },
      {
        done: true,
        reply: "تم بناء todo-demo واختباره وفحصه بنجاح.",
        projectSlug: "todo-demo",
        equationsVerified: ["add(2, 3) = 5"],
      },
    ];
    let calls = 0;
    const fakeLLM = async () => ({
      text: JSON.stringify(turns[calls++] ?? { done: true, reply: "unexpected extra turn" }),
      model: "fake-test-llm",
    });
    const res = await runAutonomousEngineerLoop({
      message: "ابني لي تطبيق todo-pro بسيط",
      rootDir: tmpRoot,
      maxIterations: 8,
      llmCaller: fakeLLM,
    });
    assert(calls === turns.length, `Expected ${turns.length} LLM turns, got ${calls}`);
    assert(!res.reply.startsWith(LOOP_FAIL_BANNER), `Passing loop must not start with failure banner: ${res.reply}`);
    assert(!res.details.startsWith(LOOP_FAIL_BANNER), "Passing details must not start with failure banner");
    assert(
      res.touchedFiles.includes("projects/todo-demo/tasks.js") &&
      res.touchedFiles.includes("projects/todo-demo/index.html") &&
      res.touchedFiles.includes("projects/todo-demo/app.js"),
      `Unexpected touchedFiles: ${JSON.stringify(res.touchedFiles)}`
    );
    const tasksTxt = fs.readFileSync(path.join(tmpRoot, "projects/todo-demo/tasks.js"), "utf8");
    assert(tasksTxt.includes("return a + b + 0;"), "edit_file after write_file must work without read_file");
    assert(res.equations.includes("add(2, 3) = 5"), "equationsVerified missing on successful loop");
    assert(res.action.type === "open_preview" && res.action.target.includes("/projects/todo-demo/index.html"), `Unexpected preview action: ${JSON.stringify(res.action)}`);
    assert(res.testRuns.some((r) => r.kind === "script" && r.ok && r.stdout.includes("LOAD_TEST_OK")), "Passing run_test_script missing");
    assert(res.testRuns.some((r) => r.kind === "audit" && r.ok), "Passing audit_web_project missing (Todo title must not be flagged as placeholder)");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("Engineer loop: failing case caps huge output and prints ❌ banner", async () => {
  const { runAutonomousEngineerLoop } = await import("../api/_joker-agent-loop.js");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-loop-fail-"));
  try {
    const hugeTest = `import assert from 'node:assert/strict';
import { add } from './calc.js';
for (let i = 1; i <= 600; i++) console.log('LINE-' + String(i).padStart(3, '0'));
assert.equal(add(2, 3), 5);
`;
    const wrongDone = {
      done: true,
      reply: "خلصت",
      projectSlug: "broken-calc",
      equationsVerified: ["should not be included"],
    };
    const turns = [
      {
        done: false,
        thought: "write broken calc",
        tool_calls: [{
          tool: "write_file",
          args: { path: "projects/broken-calc/calc.js", content: "export function add(a, b) {\n  return a - b;\n}\n" },
        }],
      },
      {
        done: false,
        thought: "run failing test with huge output",
        tool_calls: [{
          tool: "run_test_script",
          args: { projectDir: "projects/broken-calc", code: hugeTest },
        }],
      },
      wrongDone,
      wrongDone,
    ];
    let calls = 0;
    const fakeLLM = async () => ({
      text: JSON.stringify(turns[calls++] ?? wrongDone),
      model: "fake-test-llm",
    });
    const res = await runAutonomousEngineerLoop({
      message: "ابني حاسبة",
      rootDir: tmpRoot,
      maxIterations: 4,
      llmCaller: fakeLLM,
    });
    assert(calls === 4, `Expected 4 LLM turns, got ${calls}`);
    assert(res.reply.startsWith(LOOP_FAIL_BANNER), `Reply must start with failure banner: ${res.reply.slice(0, 120)}`);
    assert(res.details.startsWith(LOOP_FAIL_BANNER), "Details must start with failure banner");
    assert(res.equations.length === 0, "Failed loop must not return equationsVerified");
    assert(res.action.type === "none", "Failed loop must not return open_preview");
    const scriptRun = res.testRuns.find((r) => r.kind === "script");
    assert(scriptRun && scriptRun.ok === false && scriptRun.exitCode !== 0, "Expected failed run_test_script");
    assert(scriptRun.stdout.includes("LINE-001") && scriptRun.stdout.includes("LINE-600"), "Output cap must keep first and last lines");
    assert(!scriptRun.stdout.includes("LINE-300"), "Output cap must drop middle lines");
    assert(scriptRun.stdout.includes("تم اختصار"), "Output cap must include omission marker");
    assert(scriptRun.stdout.split("\n").length <= 401, `Expected capped stdout <=401 lines, got ${scriptRun.stdout.split("\n").length}`);
    assert(res.reply.includes("LINE-001") && res.reply.includes("LINE-600") && !res.reply.includes("LINE-300"), "Final failure report must use capped output");
    assert(res.reply.split(LOOP_FAIL_BANNER).length - 1 === 1, "Failure banner must appear once in reply");
    assert(res.details.split(LOOP_FAIL_BANNER).length - 1 === 1, "Failure banner must appear once in details");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("Engineer loop: no-tests case (landing text edit) accepts done without spinning or ❌", async () => {
  const { runAutonomousEngineerLoop } = await import("../api/_joker-agent-loop.js");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-loop-notests-"));
  try {
    fs.writeFileSync(
      path.join(tmpRoot, "landing.html"),
      "<!DOCTYPE html><html><body><h1>Old headline</h1></body></html>",
      "utf8"
    );
    const turns = [
      {
        done: false,
        thought: "update landing copy",
        tool_calls: [{
          tool: "write_file",
          args: { path: "landing.html", content: "<!DOCTYPE html><html><body><h1>New headline</h1></body></html>" },
        }],
      },
      { done: true, reply: "تم تحديث نص اللاندنج بنجاح.", projectSlug: "" },
    ];
    let calls = 0;
    const fakeLLM = async () => ({
      text: JSON.stringify(turns[calls++] ?? { done: true, reply: "extra" }),
      model: "fake-test-llm",
    });
    const res = await runAutonomousEngineerLoop({
      message: "عدّل نص اللاندنج",
      rootDir: tmpRoot,
      maxIterations: 5,
      llmCaller: fakeLLM,
    });
    assert(calls === 2, `No-tests case should accept done on turn 2 (got ${calls} LLM calls)`);
    assert(!res.reply.startsWith(LOOP_FAIL_BANNER), `No-tests done must not be refused: ${res.reply}`);
    assert(!res.details.startsWith(LOOP_FAIL_BANNER), "No-tests details must not start with failure banner");
    assert(res.testRuns.length === 0, `Expected zero test runs, got ${res.testRuns.length}`);
    assert(res.touchedFiles.includes("landing.html"), `Unexpected touchedFiles: ${JSON.stringify(res.touchedFiles)}`);
    assert(fs.readFileSync(path.join(tmpRoot, "landing.html"), "utf8").includes("New headline"), "Landing edit was not written");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

check("Engineer model env override (ENGINEER_MODEL)", () => {
  const prev = process.env.ENGINEER_MODEL;
  try {
    process.env.ENGINEER_MODEL = "gemini-3.6-flash";
    const custom = getEngineerModelPlan();
    assert(custom.provider === "gemini" && custom.models[0] === "gemini-3.6-flash", `Unexpected custom plan: ${JSON.stringify(custom)}`);
    process.env.ENGINEER_MODEL = "local";
    const local = getEngineerModelPlan();
    assert(local.provider === "local", `Expected local provider plan, got ${JSON.stringify(local)}`);
    delete process.env.ENGINEER_MODEL;
    const fallback = getEngineerModelPlan();
    assert(fallback.provider === "gemini" && fallback.models[0] === "gemini-3.6-flash", `Unexpected default plan: ${JSON.stringify(fallback)}`);
  } finally {
    if (prev === undefined) delete process.env.ENGINEER_MODEL;
    else process.env.ENGINEER_MODEL = prev;
  }
});

await checkAsync("Engineer loop: audit placeholders report file:line and allow Todo Pro title", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-audit-placeholder-"));
  try {
    const projDir = path.join(tmpRoot, "projects", "todo-title");
    fs.mkdirSync(projDir, { recursive: true });
    fs.writeFileSync(
      path.join(projDir, "index.html"),
      `<!DOCTYPE html><html lang="ar"><head><meta charset="UTF-8"><title>Todo Pro</title></head><body><div id="out"></div><script src="app.js"></script></body></html>`,
      "utf8"
    );
    fs.writeFileSync(path.join(projDir, "app.js"), `document.getElementById('out').textContent = 'Todo Pro';\n`, "utf8");
    const makeCtx = () => ({ rootDir: tmpRoot, touchedFiles: [], testRuns: [], readFiles: new Set(), revision: { value: 0 } });
    const todoAudit = executeAgentTool("audit_web_project", { projectDir: "projects/todo-title" }, makeCtx());
    assert(todoAudit.ok === true, `Todo Pro title must pass audit: ${todoAudit.issues.join(" | ")}`);
    assert(todoAudit.placeholders.length === 0, "Todo Pro title must not produce placeholder hits");

    const cases = [
      { label: "Lorem ipsum", line: `const text = "Lorem ipsum dolor sit amet";`, needle: /lorem ipsum/i },
      { label: "TODO marker", line: `// TODO: implement`, needle: /TODO: implement/ },
      { label: "mockData", line: `const mockData = [];`, needle: /mockData/ },
    ];
    for (const c of cases) {
      fs.writeFileSync(path.join(projDir, "app.js"), `const ready = true;\n${c.line}\n`, "utf8");
      const audit = executeAgentTool("audit_web_project", { projectDir: "projects/todo-title" }, makeCtx());
      assert(audit.ok === false, `${c.label} must fail audit`);
      const hit = audit.placeholders.find((p) => p.file === "app.js" && p.line === 2 && c.needle.test(p.match));
      assert(hit, `${c.label} must report file app.js line 2 and matched text: ${JSON.stringify(audit.placeholders)}`);
      assert(audit.issues.some((issue) => issue.includes("app.js:2") && c.needle.test(issue)), `${c.label} issue must include file:line + match: ${audit.issues.join(" | ")}`);
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("Engineer loop: edit_file missing target returns current file content + write_file hint", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-edit-missing-"));
  try {
    fs.writeFileSync(path.join(tmpRoot, "notes.txt"), "alpha\nbeta\n", "utf8");
    const ctx = { rootDir: tmpRoot, touchedFiles: [], testRuns: [], readFiles: new Set(), revision: { value: 0 } };
    const readRes = executeAgentTool("read_file", { path: "notes.txt" }, ctx);
    assert(readRes.ok === true, "read_file should succeed");
    const editRes = executeAgentTool("edit_file", { path: "notes.txt", target: "gamma", replacement: "delta" }, ctx);
    assert(editRes.ok === false, "edit_file with missing target must fail");
    assert(editRes.error.includes("write_file"), "edit_file error must direct model to write_file");
    assert(editRes.error.includes("alpha") && editRes.error.includes("beta"), "edit_file error must include current file content");
    assert(fs.readFileSync(path.join(tmpRoot, "notes.txt"), "utf8") === "alpha\nbeta\n", "File must remain unchanged");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("Engineer loop: acceptance checklist 5/5 for todo features and marks missing filter ❌", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-accept-"));
  try {
    const proj = path.join(tmpRoot, "projects", "demo-todo");
    fs.mkdirSync(path.join(proj, "docs"), { recursive: true });
    fs.mkdirSync(path.join(proj, "tests"), { recursive: true });
    const htmlWithFilter = `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Todo Pro</title><link rel="stylesheet" href="style.css"></head><body>
<select id="filter"><option value="all">الكل</option><option value="active">نشط</option><option value="completed">مكتمل</option></select>
<script type="module" src="app.js"></script></body></html>
`;
    fs.writeFileSync(path.join(proj, "index.html"), htmlWithFilter, "utf8");
    fs.writeFileSync(
      path.join(proj, "app.js"),
      `import { addTask, editTask, deleteTask, filterTasks } from './tasks.js';
localStorage.setItem('tasks', localStorage.getItem('tasks') || '[]');
document.getElementById('filter').addEventListener('change', () => filterTasks());
`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(proj, "tasks.js"),
      `export function addTask() { return []; }
export function editTask() { return true; }
export function deleteTask() { return true; }
export function filterTasks() { return []; }
`,
      "utf8"
    );
    fs.writeFileSync(path.join(proj, "style.css"), "@media (max-width: 600px) { body { padding: 8px; } }\n", "utf8");
    for (const rel of ["docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md"]) {
      fs.writeFileSync(path.join(proj, rel), `# ${rel}\n\nمحتوى كافٍ للفحص والتحقق من الهيكل المنظم للمشروع.\n`, "utf8");
    }
    fs.writeFileSync(path.join(proj, "package.json"), `{"name":"demo-todo","type":"module","scripts":{"test":"node tests/smoke.test.mjs"}}\n`, "utf8");
    fs.writeFileSync(path.join(proj, "tests", "smoke.test.mjs"), `console.log("PASS | demo test");\n`, "utf8");
    const message = "ابني لي تطبيق todo-pro: إضافة/تعديل/حذف/تصفية مهام مع حفظ محلي، هيكل منظم، واجهة responsive، واختبارات.";
    const verification = {
      latestProjectRun: { ok: true, revision: 3 },
      latestNodeRun: { ok: true, revision: 3 },
      latestAuditRun: { ok: true, revision: 3 },
      needsProjectTest: true,
      revision: 3,
    };
    const okCheck = buildAcceptanceChecklist({ message, rootDir: tmpRoot, projectSlugs: ["demo-todo"], verification });
    assert(okCheck.total === 5 && okCheck.passed === 5 && okCheck.allPassed, `Expected 5/5 acceptance, got ${JSON.stringify(okCheck)}`);
    assert(okCheck.items.some((i) => i.label.includes("إضافة/تعديل/حذف")), "CRUD acceptance item missing");
    assert(okCheck.items.some((i) => i.label.includes("تصفية")), "Filter UI acceptance item missing");

    fs.writeFileSync(path.join(proj, "index.html"), htmlWithFilter.replace(/<select[\s\S]*?<\/select>/, ""), "utf8");
    const badCheck = buildAcceptanceChecklist({ message, rootDir: tmpRoot, projectSlugs: ["demo-todo"], verification });
    assert(badCheck.total === 5 && badCheck.passed === 4 && !badCheck.allPassed, `Expected 4/5 after removing filter UI, got ${JSON.stringify(badCheck)}`);
    const filterItem = badCheck.items.find((i) => i.label.includes("تصفية"));
    assert(filterItem && filterItem.ok === false, "Filter UI item must be ❌ when UI filter control is removed");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("Engineer loop: test edited after failure warns and shows diff", async () => {
  const { runAutonomousEngineerLoop } = await import("../api/_joker-agent-loop.js");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-loop-tamper-"));
  try {
    const turns = [
      {
        done: false,
        thought: "write broken calc",
        tool_calls: [{ tool: "write_file", args: { path: "projects/tamper-calc/calc.js", content: "export function add(a, b) {\n  return a - b;\n}\n" } }],
      },
      {
        done: false,
        thought: "run real test",
        tool_calls: [{ tool: "run_test_script", args: { projectDir: "projects/tamper-calc", code: "import assert from 'node:assert/strict';\nimport { add } from './calc.js';\nassert.equal(add(2, 3), 5);\n" } }],
      },
      {
        done: false,
        thought: "weaken test to pass",
        tool_calls: [{ tool: "run_test_script", args: { projectDir: "projects/tamper-calc", code: "import assert from 'node:assert/strict';\nimport { add } from './calc.js';\nassert.equal(add(5, 2), 3);\n" } }],
      },
      { done: true, reply: "خلصت الاختبار.", projectSlug: "tamper-calc" },
    ];
    let calls = 0;
    const fakeLLM = async () => ({ text: JSON.stringify(turns[calls++] ?? { done: true, reply: "extra" }), model: "fake-test-llm" });
    const res = await runAutonomousEngineerLoop({ message: "ابني حاسبة", rootDir: tmpRoot, maxIterations: 5, llmCaller: fakeLLM });
    assert(calls === 4, `Expected 4 LLM turns, got ${calls}`);
    assert(res.details.includes("⚠️ الاختبار اتعدّل بعد الفشل"), "Warning missing from details");
    assert(res.reply.includes("⚠️ الاختبار اتعدّل بعد الفشل"), "Warning missing from reply");
    assert(res.details.includes("- assert.equal(add(2, 3), 5);"), "Diff must show removed original assertion");
    assert(res.details.includes("+ assert.equal(add(5, 2), 3);"), "Diff must show added weakened assertion");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("Engineer loop: auto-audits, auto-scaffolds Full-Stack, and runs project npm test", async () => {
  const { runAutonomousEngineerLoop } = await import("../api/_joker-agent-loop.js");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "joker-loop-auto-"));
  try {
    const turns = [
      {
        done: false,
        thought: "create tasks module",
        tool_calls: [{ tool: "write_file", args: { path: "projects/auto-demo/tasks.js", content: "export function add(a, b) {\n  return a + b;\n}\n" } }],
      },
      {
        done: false,
        thought: "create index page",
        tool_calls: [{ tool: "write_file", args: { path: "projects/auto-demo/index.html", content: `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>Auto Demo</title></head><body><div id="out"></div><script type="module" src="app.js"></script></body></html>\n` } }],
      },
      {
        done: false,
        thought: "create app wiring",
        tool_calls: [{ tool: "write_file", args: { path: "projects/auto-demo/app.js", content: `import { add } from './tasks.js';\ndocument.getElementById('out').textContent = String(add(2, 3));\n` } }],
      },
      {
        done: false,
        thought: "run real node test",
        tool_calls: [{ tool: "run_test_script", args: { projectDir: "projects/auto-demo", code: "import assert from 'node:assert/strict';\nimport { add } from './tasks.js';\nassert.equal(add(2, 3), 5);\nconsole.log('AUTO_TEST_OK');\n" } }],
      },
      { done: true, reply: "تم بناء auto-demo بنجاح.", projectSlug: "auto-demo" },
    ];
    let calls = 0;
    const fakeLLM = async () => ({ text: JSON.stringify(turns[calls++] ?? { done: true, reply: "extra" }), model: "fake-test-llm" });
    const res = await runAutonomousEngineerLoop({
      message: "ابني لي تطبيق auto-demo بسيط",
      rootDir: tmpRoot,
      maxIterations: 8,
      llmCaller: fakeLLM,
    });
    assert(calls === 5, `Loop should accept done after auto-verification without extra LLM calls (got ${calls})`);
    assert(!res.reply.startsWith(LOOP_FAIL_BANNER), `Auto-verified loop must not fail: ${res.reply}`);
    assert(!res.details.startsWith(LOOP_FAIL_BANNER), "Auto-verified details must not start with failure banner");
    for (const rel of ["package.json", "tests/smoke.test.mjs", "docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md"]) {
      assert(fs.existsSync(path.join(tmpRoot, "projects/auto-demo", rel)), `Auto scaffold missing ${rel}`);
    }
    assert(res.testRuns.some((r) => r.kind === "audit" && r.ok), "Auto audit_web_project run missing");
    const projectRun = res.testRuns.find((r) => r.kind === "project");
    assert(projectRun && projectRun.ok && projectRun.stdout.includes("All full-stack smoke tests passed for auto-demo"), `Auto npm test inside project failed: ${JSON.stringify(projectRun)}`);
    assert(res.details.includes("تشغيل تلقائي: audit_web_project"), "Auto audit step must be logged");
    assert(res.details.includes("تشغيل تلقائي: npm test"), "Auto project test step must be logged");
    assert(res.acceptance && res.acceptance.total === 5 && res.acceptance.passed === 5, `Acceptance checklist expected 5/5: ${JSON.stringify(res.acceptance)}`);
    assert(res.details.includes("قائمة القبول (5/5)"), "Acceptance 5/5 report missing from details");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

await checkAsync("inject_code preserves indentation/EOL: 2-line inject into landing.html adds only those 2 lines (rest hash unchanged)", async () => {
  const { default: engineerHandler } = await import("../api/joker-engineer.js");
  const landingPath = path.join(ROOT, "landing.html");
  const original = fs.readFileSync(landingPath);
  const originalHash = crypto.createHash("sha256").update(original).digest("hex");
  const beforeText = original.toString("utf8");
  const eol = beforeText.includes("\r\n") ? "\r\n" : "\n";
  const insertedCode = [
    "  <!-- smoke-test inject_code: 2026-12-19 -->",
    '  <div hidden data-smoke-inject="1"></div>',
  ].join(eol);

  let statusCode = 200;
  let responseBody = "";
  const mockRes = {
    status(c) { statusCode = c; return this; },
    json(o) { responseBody = JSON.stringify(o); return this; },
    setHeader() {},
    writeHead(c) { statusCode = c; },
    write() {},
    end() {},
  };

  try {
    await engineerHandler({
      method: "POST",
      url: "/api/joker-engineer",
      headers: { host: "localhost:3000", "content-type": "application/json" },
      socket: { remoteAddress: "127.0.0.1" },
      body: {
        action: "inject_code",
        slug: "main-website",
        path: "landing.html",
        code: insertedCode,
        instruction: "smoke test only",
      },
    }, mockRes);

    const parsed = JSON.parse(responseBody || "{}");
    assert(statusCode === 200 && parsed.ok === true, `inject_code failed: status=${statusCode} body=${responseBody.slice(0, 300)}`);

    const afterBuf = fs.readFileSync(landingPath);
    const afterText = afterBuf.toString("utf8");
    const block = insertedCode + eol;
    const at = afterText.indexOf(block);
    assert(at > 0, "Injected 2-line block not found verbatim (indentation/EOL corrupted)");
    assert(afterText.slice(at + block.length, at + block.length + 7).toLowerCase() === "</body>", "Injected block not placed immediately before </body>");

    const restoredText = afterText.slice(0, at) + afterText.slice(at + block.length);
    const restoredHash = crypto.createHash("sha256").update(Buffer.from(restoredText, "utf8")).digest("hex");
    assert(restoredText === beforeText, "Existing file content changed outside the 2 injected lines");
    assert(restoredHash === originalHash, "SHA-256 of the untouched remainder changed");

    if (eol === "\r\n") {
      assert(!/(^|[^\r])\n/.test(afterText), "CRLF file must not gain bare LF line endings");
    } else {
      assert(!afterText.includes("\r\n"), "LF file must not gain CRLF line endings");
    }

    // Measure only the delta introduced by inject_code (independent of pre-existing edits on landing.html).
    const tmpBefore = path.join(ROOT, ".engineer-backups", `smoke-before-${Date.now()}.html`);
    fs.mkdirSync(path.dirname(tmpBefore), { recursive: true });
    fs.writeFileSync(tmpBefore, original);
    try {
      let diffNumstat = "";
      try {
        execFileSync("git", ["--no-pager", "diff", "--no-index", "--numstat", "--", tmpBefore, landingPath], { cwd: ROOT, encoding: "utf8" });
      } catch (e) {
        diffNumstat = String(e.stdout || "");
      }
      assert(/^2\t0\t/m.test(diffNumstat), `Expected delta = 2 insertions(+), 0 deletions, got:\n${diffNumstat}`);
    } finally {
      try { fs.unlinkSync(tmpBefore); } catch (_) {}
    }
  } finally {
    fs.writeFileSync(landingPath, original);
  }
});

await checkAsync("LAN session exchange: user admin token -> scoped jks_ session for private LAN only; public peers rejected", async () => {
  const prevSecret = process.env.JOKER_ADMIN_SECRET;
  const prevToken = process.env.JOKER_ADMIN_TOKEN;
  const prevLocal = process.env.LOCAL_DEV_SERVER;
  process.env.JOKER_ADMIN_SECRET = "smoke-lan-secret-123";
  delete process.env.JOKER_ADMIN_TOKEN;
  process.env.LOCAL_DEV_SERVER = "1";
  try {
    const { default: sessionHandler } = await import("../api/joker-session.js");
    const guard = await import("../api/_guard.js");
    const lanHeaders = { host: "192.168.1.10:3000", origin: "http://192.168.1.10:3000", "content-type": "application/json" };
    const callSession = async (body, peer) => {
      let code = 0;
      let raw = "";
      const res = {
        status(c) { code = c; return this; },
        json(o) { raw = JSON.stringify(o); return this; },
        setHeader() {},
        end() {},
      };
      await sessionHandler({ method: "POST", url: "/api/joker-session", headers: lanHeaders, socket: { remoteAddress: peer }, body }, res);
      return { code, data: JSON.parse(raw || "{}") };
    };

    const wrong = await callSession({ token: "wrong-token" }, "192.168.1.25");
    assert(wrong.code === 401 && wrong.data.ok === false, `Wrong admin token must be rejected, got ${wrong.code}`);

    const issued = await callSession({ token: "smoke-lan-secret-123" }, "192.168.1.25");
    assert(issued.code === 200 && issued.data.ok === true && String(issued.data.token).startsWith("jks_") && issued.data.scope === "lan_ui",
      `Expected scoped LAN session, got ${issued.code} ${JSON.stringify(issued.data).slice(0, 200)}`);
    assert(!JSON.stringify(issued.data).includes("smoke-lan-secret-123"), "Response must never echo the raw admin token");

    let authCode = 0;
    const authRes = { status(c) { authCode = c; return this; }, json() { return this; } };
    const lanOk = guard.requireAdminSecret({
      headers: { ...lanHeaders, "x-joker-session": issued.data.token },
      socket: { remoteAddress: "192.168.1.25" },
    }, authRes);
    assert(lanOk === true, `LAN request with x-joker-session must authenticate (status ${authCode})`);

    const publicOk = guard.requireAdminSecret({
      headers: { host: "example.com", origin: "https://example.com", "x-joker-session": issued.data.token },
      socket: { remoteAddress: "8.8.8.8" },
    }, authRes);
    assert(publicOk === false, "LAN session token must be rejected from public/non-LAN peers");

    const publicDirect = await callSession({ token: "smoke-lan-secret-123" }, "8.8.8.8");
    assert(publicDirect.code === 403, `Public peer must not exchange admin token (got ${publicDirect.code})`);
  } finally {
    if (prevSecret === undefined) delete process.env.JOKER_ADMIN_SECRET; else process.env.JOKER_ADMIN_SECRET = prevSecret;
    if (prevToken === undefined) delete process.env.JOKER_ADMIN_TOKEN; else process.env.JOKER_ADMIN_TOKEN = prevToken;
    if (prevLocal === undefined) delete process.env.LOCAL_DEV_SERVER; else process.env.LOCAL_DEV_SERVER = prevLocal;
  }
});

await checkAsync("LAN session hardening: 5 failed attempts -> temporary lockout, TTL expiry, socket remoteAddress (not X-Forwarded-For)", async () => {
  const prevSecret = process.env.JOKER_ADMIN_SECRET;
  const prevToken = process.env.JOKER_ADMIN_TOKEN;
  const prevLocal = process.env.LOCAL_DEV_SERVER;
  const prevLock = process.env.JOKER_SESSION_LOCKOUT_MS;
  process.env.JOKER_ADMIN_SECRET = "smoke-lan-secret-456";
  delete process.env.JOKER_ADMIN_TOKEN;
  process.env.LOCAL_DEV_SERVER = "1";
  process.env.JOKER_SESSION_LOCKOUT_MS = "120";
  const SECRET = "smoke-lan-secret-456";
  try {
    const { default: sessionHandler, SESSION_TTL_MS, MAX_FAILURES, LOCKOUT_MS } = await import("../api/joker-session.js");
    const guard = await import("../api/_guard.js");
    assert(SESSION_TTL_MS === 12 * 60 * 60 * 1000, `SESSION_TTL_MS must be 12h, got ${SESSION_TTL_MS}`);
    assert(MAX_FAILURES === 5, `MAX_FAILURES must be 5, got ${MAX_FAILURES}`);
    assert(LOCKOUT_MS === 15 * 60 * 1000, `LOCKOUT_MS must be 15m, got ${LOCKOUT_MS}`);

    const lanHeaders = { host: "192.168.1.10:3000", origin: "http://192.168.1.10:3000", "content-type": "application/json" };
    const callSession = async (body, peer, extraHeaders = {}) => {
      let code = 0;
      let raw = "";
      const setHeaders = {};
      const res = {
        status(c) { code = c; return this; },
        json(o) { raw = JSON.stringify(o); return this; },
        setHeader(k, v) { setHeaders[String(k).toLowerCase()] = String(v); },
        end() {},
      };
      await sessionHandler({ method: "POST", url: "/api/joker-session", headers: { ...lanHeaders, ...extraHeaders }, socket: { remoteAddress: peer }, body }, res);
      return { code, data: JSON.parse(raw || "{}"), headers: setHeaders };
    };

    // 1) TTL expiry: a token issued with a past expiry must be rejected; a short-lived token expires on schedule.
    const expired = guard.issueLanSessionToken(-1);
    assert(guard.verifyLanSessionToken(expired) === false, "Expired LAN session token must be rejected");
    const shortLived = guard.issueLanSessionToken(60);
    assert(guard.verifyLanSessionToken(shortLived) === true, "Fresh short-lived LAN token should verify");
    await new Promise((r) => setTimeout(r, 90));
    assert(guard.verifyLanSessionToken(shortLived) === false, "Short-lived LAN token must expire after its TTL");

    // 2) Issued session carries the 12h expiry and is accepted from a private LAN socket.
    const issued = await callSession({ token: SECRET }, "192.168.1.77");
    assert(issued.code === 200 && issued.data.ok === true && String(issued.data.token).startsWith("jks_"), `Private LAN exchange failed: ${issued.code}`);
    assert(issued.data.expiresInSec === 12 * 60 * 60, `expiresInSec must be 43200, got ${issued.data.expiresInSec}`);
    assert(issued.headers["cache-control"] === "no-store", "Session response must be Cache-Control: no-store");
    const payloadParts = String(issued.data.token).slice(4).split(".");
    assert(payloadParts[0] === "lan_ui", "LAN token scope mismatch");
    const expDelta = Number(payloadParts[1]) - Date.now();
    assert(expDelta > SESSION_TTL_MS - 5000 && expDelta <= SESSION_TTL_MS, `Token exp not ~12h from now (delta=${expDelta})`);
    assert(guard.verifyLanSessionToken(issued.data.token) === true, "Issued LAN token must verify before TTL");

    // 3) Five failed attempts from one socket peer lock that peer out (even with the correct token) temporarily.
    const peer = "192.168.1.90";
    for (let i = 1; i <= 4; i++) {
      const bad = await callSession({ token: `wrong-${i}` }, peer);
      assert(bad.code === 401, `Attempt ${i} should return 401 before lockout, got ${bad.code}`);
    }
    const fifth = await callSession({ token: "wrong-5" }, peer);
    assert(fifth.code === 401, `5th failed attempt should return 401, got ${fifth.code}`);
    const locked = await callSession({ token: SECRET }, peer);
    assert(locked.code === 429 && locked.data.locked === true && locked.data.retryAfterSec >= 1, `Peer must be temporarily locked after 5 failures, got ${locked.code} ${JSON.stringify(locked.data)}`);
    assert(Number(locked.headers["retry-after"]) >= 1, "429 must include Retry-After header");

    // Lockout is per-peer: another private peer is not affected.
    const otherPeer = await callSession({ token: SECRET }, "192.168.1.91");
    assert(otherPeer.code === 200 && otherPeer.data.ok === true, `Other peer must not be locked out (got ${otherPeer.code})`);

    // Lockout is temporary: after the lockout window the same peer can exchange again.
    await new Promise((r) => setTimeout(r, 180));
    const afterLock = await callSession({ token: SECRET }, peer);
    assert(afterLock.code === 200 && afterLock.data.ok === true, `Lockout must be temporary (got ${afterLock.code} after window)`);

    // 4) Peer identity comes from socket.remoteAddress only — spoofed X-Forwarded-For cannot bypass or redirect lockout.
    // Public socket spoofing a private XFF must be rejected.
    const publicSpoof = await callSession({ token: SECRET }, "8.8.8.8", { "x-forwarded-for": "192.168.1.50" });
    assert(publicSpoof.code === 403, `Public socket with spoofed private XFF must be rejected, got ${publicSpoof.code}`);
    // Private socket sending X-Forwarded-For is treated as proxied and rejected by isPrivateLanRequest.
    const proxyHeader = await callSession({ token: SECRET }, "192.168.1.92", { "x-forwarded-for": "8.8.8.8" });
    assert(proxyHeader.code === 403, `Request carrying X-Forwarded-For must be rejected, got ${proxyHeader.code}`);
    const lanTokenAuth = guard.requireAdminSecret({
      headers: { ...lanHeaders, "x-forwarded-for": "192.168.1.77", "x-joker-session": issued.data.token },
      socket: { remoteAddress: "192.168.1.77" },
    }, { status() { return this; }, json() { return this; } });
    assert(lanTokenAuth === false, "LAN session must not authenticate when X-Forwarded-For is present");
    // Lockout of peer .90 must not leak to peer .93 despite identical XFF value sent.
    for (let i = 0; i < 5; i++) {
      const req = await callSession({ token: "bad" }, "192.168.1.90", { "x-forwarded-for": "192.168.1.93" });
      assert(req.code === 403, "Proxied failed attempts must not be counted as another peer");
    }
    const spoofVictim = await callSession({ token: SECRET }, "192.168.1.93", {});
    assert(spoofVictim.code === 200, `Unrelated peer must not inherit lockout through XFF (got ${spoofVictim.code})`);
  } finally {
    if (prevSecret === undefined) delete process.env.JOKER_ADMIN_SECRET; else process.env.JOKER_ADMIN_SECRET = prevSecret;
    if (prevToken === undefined) delete process.env.JOKER_ADMIN_TOKEN; else process.env.JOKER_ADMIN_TOKEN = prevToken;
    if (prevLocal === undefined) delete process.env.LOCAL_DEV_SERVER; else process.env.LOCAL_DEV_SERVER = prevLocal;
    if (prevLock === undefined) delete process.env.JOKER_SESSION_LOCKOUT_MS; else process.env.JOKER_SESSION_LOCKOUT_MS = prevLock;
  }
});

// 25. Background jobId + live SSE streaming for long /api/joker-engineer requests
await checkAsync("Engineer jobs: jobId + SSE order (step_start -> equation_trace -> file_written -> test_result -> done) + visible error", async () => {
  const jobs = await import("../api/_joker-jobs.js");
  const { default: engineerHandler } = await import("../api/joker-engineer.js");
  const { buildEquationTraces } = await import("../api/_shared.js");

  // Pricing extraction must compute the manual expected sell price 40,000 (100h * 200 + 6000 tools, 35% margin).
  const priceTraces = buildEquationTraces("احسب تسعير مشروع 100 ساعة بسعر 200 وتكاليف 6000 وهامش 35%");
  const pricing = priceTraces.find((t) => t.kind === "pricing");
  assert(pricing && pricing.inputs.hours === 100 && pricing.inputs.hourlyRate === 200 && pricing.inputs.toolsCost === 6000 && pricing.inputs.targetMargin === 35, `Pricing inputs mismatch: ${JSON.stringify(pricing && pricing.inputs)}`);
  assert(pricing.result.includes("40,000"), `Expected sell price 40,000 in trace result, got ${pricing.result}`);

  const makeSseRes = () => ({
    statusCode: 200, headers: null, chunks: [], ended: false, body: null,
    writeHead(c, h) { this.statusCode = c; this.headers = h; return this; },
    flushHeaders() {},
    setHeader() { return this; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; this.ended = true; return this; },
    write(c) { this.chunks.push(String(c)); return true; },
    end(c) { if (c) this.chunks.push(String(c)); this.ended = true; return this; },
    on() {},
  });

  // 1) Live job: replay buffered events then stream new events immediately until done.
  const job = jobs.createJob("test_stream", { prompt: "pricing" });
  jobs.emitJobEvent(job, { event: "step_start", step: "analyze", labelAr: "تحليل" });
  for (const tr of priceTraces) jobs.emitJobEvent(job, tr);
  const res = makeSseRes();
  jobs.streamJobToResponse(job, { on() {} }, res);
  assert(res.statusCode === 200 && String(res.headers["Content-Type"]).includes("text/event-stream"), "SSE response headers missing");
  const replayText = res.chunks.join("");
  assert(replayText.includes('"event":"step_start"') && replayText.includes('"event":"equation_trace"'), "Buffered step_start/equation_trace not replayed");
  assert(replayText.includes("40,000"), "Replayed equation trace missing computed 40,000 result");
  assert(!res.ended, "Stream must stay open while job is running");

  jobs.emitJobEvent(job, { event: "file_written", path: "index.html", bytes: 128 });
  jobs.emitJobEvent(job, { event: "test_result", ok: false, report: { ok: false, passedCount: 0, failedCount: 1, logs: ["FAIL | broken test"] } });
  jobs.completeJob(job, { ok: false, success: false, error: "broken test failed", qa: { ok: false, testReport: { ok: false, failedCount: 1, logs: ["FAIL | broken test"] } } }, 502);
  assert(res.ended, "SSE stream must close after done event");
  const fullText = res.chunks.join("");
  const events = fullText.split("\n\n").filter((b) => b.includes("data:")).map((b) => JSON.parse(b.split("\n").find((l) => l.startsWith("data:")).slice(5).trim()));
  const names = events.map((e) => e.event);
  const order = ["step_start", "equation_trace", "file_written", "test_result", "done"];
  const idxs = order.map((n) => names.indexOf(n));
  assert(idxs.every((i) => i >= 0), `Missing events in SSE stream: ${names.join(",")}`);
  assert(idxs.every((v, i) => i === 0 || v > idxs[i - 1]), `SSE out of order: ${names.join(",")}`);
  const doneEv = events[events.length - 1];
  assert(doneEv.event === "done" && doneEv.ok === false && doneEv.result.error === "broken test failed", "Failed done event must stay visible with ok=false + raw error");
  const testEv = events.find((e) => e.event === "test_result");
  assert(testEv.report && testEv.report.logs.includes("FAIL | broken test"), "test_result must carry raw logs");

  // 2) Error path emits error + terminal done so UI can render the failure.
  const errJob = jobs.createJob("test_error", {});
  jobs.failJob(errJob, "engine exploded", 500);
  const errRes = makeSseRes();
  jobs.streamJobToResponse(errJob, { on() {} }, errRes);
  const errText = errRes.chunks.join("");
  assert(errText.includes('"event":"error"') && errText.includes("engine exploded") && errText.includes('"event":"done"') && errText.includes('"ok":false'), "failJob must emit visible error + done ok=false");
  assert(errRes.ended, "Terminal job replay must end the SSE stream");

  // 3) HTTP GET snapshot / SSE endpoints on /api/joker-engineer (auth enforced).
  const job2 = jobs.createJob("test_get", {});
  jobs.emitJobEvent(job2, { event: "step_start", step: "analyze", labelAr: "x" });
  jobs.completeJob(job2, { ok: true, success: true, slug: "demo", filesCreated: ["index.html"] }, 200);
  const makeJsonRes = () => {
    const r = { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; return this; }, setHeader() {}, writeHead() {}, write() {}, end() {} };
    return r;
  };
  const getRes = makeJsonRes();
  const baseReq = { method: "GET", headers: { host: "localhost:3000", "x-joker-local": "1" }, socket: { remoteAddress: "127.0.0.1" } };
  await engineerHandler({ ...baseReq, url: "/api/joker-engineer?action=job&jobId=" + job2.id }, getRes);
  assert(getRes.statusCode === 200 && getRes.body.ok === true && getRes.body.jobId === job2.id && Array.isArray(getRes.body.events) && getRes.body.result.slug === "demo", "GET ?action=job snapshot failed");
  const missingRes = makeJsonRes();
  await engineerHandler({ ...baseReq, url: "/api/joker-engineer?action=job&jobId=job_missing" }, missingRes);
  assert(missingRes.statusCode === 404 && missingRes.body.ok === false, "Unknown jobId must return 404");
  const streamGetRes = makeSseRes();
  await engineerHandler({ ...baseReq, url: "/api/joker-engineer?action=job_stream&jobId=" + job2.id }, streamGetRes);
  assert(streamGetRes.statusCode === 200 && streamGetRes.ended && streamGetRes.chunks.join("").includes('"event":"done"'), "GET ?action=job_stream must replay completed job and end");

  // 4) Wiring invariants: async POST returns 202 + jobId; UI consumes SSE and renders raw results live.
  const engSrc = fs.readFileSync(path.join(ROOT, "api", "joker-engineer.js"), "utf8");
  assert(engSrc.includes("status(202)") && engSrc.includes("jobId: job.id") && engSrc.includes("action === 'job_stream'"), "joker-engineer.js missing async jobId/SSE wiring");
  assert(engSrc.includes("event: 'file_written'") && engSrc.includes("event: 'test_result'") && engSrc.includes("scheduleEngineerJob"), "joker-engineer.js missing live event emission");
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("runEngineerJob") && cc.includes("streamEngineerJobSse") && cc.includes("action=job_stream"), "command-center.html missing job SSE client");
  assert(cc.includes("data-live-log") && cc.includes("data-test-raw") && cc.includes("data-acceptance-list"), "command-center.html missing live log/raw test/acceptance UI");
});

// 25b. Phase E.1: ?action=job / job_stream ترفض الطلب بلا مصادقة + jobId عشوائي غير قابل للتخمين
await checkAsync("E.1: job/job_stream reject unauthenticated requests + unguessable jobId", async () => {
  const jobs = await import("../api/_joker-jobs.js");
  const { default: engineerHandler } = await import("../api/joker-engineer.js");
  const makeJsonRes = () => {
    const r = { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; return this; }, setHeader() {}, writeHead() {}, write() {}, end() {} };
    return r;
  };
  const j = jobs.createJob("test_auth", {});
  const unauthReq = { method: "GET", headers: { host: "localhost:3000" }, socket: { remoteAddress: "8.8.8.8" } };
  for (const url of [`/api/joker-engineer?action=job&jobId=${j.id}`, `/api/joker-engineer?action=job_stream&jobId=${j.id}`]) {
    const r = makeJsonRes();
    await engineerHandler({ ...unauthReq, url }, r);
    assert(r.statusCode !== 200 && [401, 403, 503].includes(r.statusCode), `${url} must fail closed for unauthenticated requests, got ${r.statusCode}`);
  }
  const a = jobs.createJob("test_rand", {}).id;
  const b = jobs.createJob("test_rand", {}).id;
  assert(/^job_[0-9a-f]{32}$/.test(a) && /^job_[0-9a-f]{32}$/.test(b), `jobId must be job_ + 32 hex chars (128-bit random), got ${a} / ${b}`);
  assert(a !== b, "two jobIds must differ (no sequential/predictable ids)");
});

// 25c. Phase E.3: كل caller لـ api/joker-engineer يتعامل مع 202+jobId أو sync:true
await checkAsync("E.3: every api/joker-engineer caller handles 202+jobId or sync:true", async () => {
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
  const engSrc = read("api/joker-engineer.js");
  const actions = read("js/joker-actions.js");
  const stream = read("api/joker-stream.js");
  const cc = read("command-center.html");
  const crm4 = read("crm-assets/crm-script-4.js");
  const monitor = read("api/joker-monitor.js");

  assert(cc.includes("runEngineerJob") && cc.includes("streamEngineerJobSse") && cc.includes("action=job_stream"), "command-center.html must consume 202+jobId via SSE stream");
  assert(/action:\s*["']build_project["']/.test(actions) && /sync:\s*true/.test(actions), "js/joker-actions.js must call build_project with sync:true");
  assert(/action:\s*["']build_project["']/.test(stream) && /action:\s*["']fix_code_error["']/.test(stream) && /sync:\s*true/.test(stream), "api/joker-stream.js must send sync:true for build_project and fix_code_error");
  assert(engSrc.includes("action === 'iterate_ui'"), "engine must handle iterate_ui synchronously");
  assert(engSrc.includes("action === 'build_from_image'") && engSrc.includes("previewHtml"), "engine must handle build_from_image synchronously with previewHtml (no 202)");
  assert(engSrc.includes("action === 'fix_code_error'"), "engine must handle fix_code_error synchronously (no fall-through to async build)");
  assert(crm4.includes("action=context"), "crm-script-4 must stay read-only via ?action=context");
  assert(monitor.includes("expectAny"), "joker-monitor must use an expectAny status allowlist probe");
});

// 26. Non-equation requests must NOT trigger equation_trace board
await checkAsync("Non-equation chat request does not show equation board", async () => {
  const { buildEquationTraces } = await import("../api/_shared.js");
  // A request without equation keywords should produce NO traces at all (no fake PERT fallback)
  const nonEqTraces = buildEquationTraces("مرحباً، كيف حالك؟");
  assert(nonEqTraces.length === 0, `Non-equation request produced traces: ${nonEqTraces.map((t) => t.kind).join(",")}`);
  const editTraces = buildEquationTraces("غيّر عنوان الصفحة الرئيسية في landing.html إلى: أهلاً بك");
  assert(editTraces.length === 0, `Non-equation edit request produced traces: ${editTraces.map((t) => t.kind).join(",")}`);

  // command-center.html routes equation requests via /api/joker-executor equation_trace only when equation keywords detected
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("/api/joker-executor") && cc.includes("equation_trace"), "command-center missing equation_trace executor route");
  assert(cc.includes("(احسب|حساب|معادلة|نقطة التعادل|هامش|تسعير|أرباح|ارباح|حاسبة"), "command-center missing equation keyword detection");
});

// 27. Chat failures must always display a clear Arabic reason (auth, timeout, model, network)
await checkAsync("Chat failures display clear classified Arabic reason instead of silence", async () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  const fnMatch = cc.match(/function classifyChatFailure\(err, status, rawBody\) \{[\s\S]*?\n    \}/);
  assert(fnMatch, "classifyChatFailure helper missing from command-center.html");
  // eslint-disable-next-line no-new-func
  const classify = new Function(`${fnMatch[0]}; return classifyChatFailure;`)();
  const authMsg = classify("Unauthorized", 401, "");
  assert(authMsg.includes("مصادقة") && authMsg.includes("401"), `Expected auth message, got: ${authMsg}`);
  const timeoutMsg = classify(new Error("AbortError: request timed out"), 0, "");
  assert(timeoutMsg.includes("مهلة"), `Expected timeout message, got: ${timeoutMsg}`);
  const modelMsg = classify("Gemini quota exceeded", 429, "");
  assert(modelMsg.includes("429"), `Expected quota/model message, got: ${modelMsg}`);
  const badModelMsg = classify("Model error", 502, "");
  assert(badModelMsg.includes("موديل") && badModelMsg.includes("502"), `Expected model message, got: ${badModelMsg}`);
  const netMsg = classify(new Error("Failed to fetch"), 0, "");
  assert(netMsg.includes("اتصال"), `Expected network message, got: ${netMsg}`);
  assert(cc.includes('addChatBubble("assistant", "❌ " + reason)'), "brain failure bubble missing in command-center.html");
});

// 28. Regression: agent timeline API contract — no calls to non-existent tl methods (appendLog bug class)
check("command-center agent timeline API contract (no tl.appendLog-style calls)", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(!cc.includes("appendLog"), "command-center.html must not contain appendLog (historical bug)");
  const fnBlock = cc.match(/function createAgentTimeline\(goalText, thoughtDetail\) \{[\s\S]*?return \{([\s\S]*?)\n      \};/);
  assert(fnBlock, "createAgentTimeline return object not found");
  const contractKeys = new Set(
    [...fnBlock[1].matchAll(/^\s{8}([A-Za-z_$][\w$]*)\s*(?::|,|\()/gm)].map((m) => m[1])
  );
  const expected = new Set([
    "card", "pushEquationTrace", "getTraces", "setAnalyzeDone", "setReadDone", "setEditRunning",
    "setEditDone", "setVerifyDone", "logEvent", "addWrittenFile", "setTestResult", "getWrittenFiles", "getLiveEvents",
  ]);
  for (const k of expected) assert(contractKeys.has(k), `timeline contract missing method: ${k}`);
  for (const k of contractKeys) assert(expected.has(k), `timeline contract has unexpected key: ${k}`);
  const usedMethods = new Set([...cc.matchAll(/\btl\.([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]));
  for (const m of usedMethods) {
    assert(expected.has(m), `command-center calls non-existent timeline method tl.${m}() — will trigger self-diag alert`);
  }
});

// 29. Build slug collisions: explicit replace/rename choice only (no silent random suffix) + model_serving recording
check("engine slug collision choice + model_serving recording invariants", () => {
  const eng = fs.readFileSync(path.join(ROOT, "api", "joker-engineer.js"), "utf8");
  assert(!/slug\s*=\s*`\$\{slug\}-\$\{Date\.now\(\)/.test(eng), "silent random-suffix slug clobbering still present in engine");
  assert(eng.includes("resolveBuildSlugCollision") && eng.includes("slugConflict") && eng.includes("slugChoice"), "explicit collision resolver missing from engine");
  assert(eng.includes("event: 'model_serving'") && eng.includes("getLastFreeLLMServingModel"), "model_serving recording missing from engine");
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("renderSlugConflictChoice") && cc.includes("ccSlugReplaceBtn") && cc.includes("ccSlugRenameBtn") && cc.includes("data-slug-choice"), "explicit conflict choice UI missing from command-center");
  assert(cc.includes('eventName === "model_serving"') && cc.includes("الموديل الفعلي"), "model_serving event rendering missing from command-center");
});

// 30. Build-path model routing: ENGINEER_MODEL honored, short first-model timeout, fallback recording
check("build path honors ENGINEER_MODEL with first-model timeout + fallback recording", () => {
  const eng = fs.readFileSync(path.join(ROOT, "api", "joker-engineer.js"), "utf8");
  const loop = fs.readFileSync(path.join(ROOT, "api", "_joker-agent-loop.js"), "utf8");
  assert(eng.includes("getEngineerModelPlan()") && eng.includes("modelPlan.configured"), "callFreeLLM must consult getEngineerModelPlan (configured flag)");
  assert(loop.includes("configured: Boolean(requested)") && loop.includes("configured: true"), "getEngineerModelPlan must expose configured");
  assert(eng.includes("ENGINEER_MODEL_TIMEOUT_MS") && eng.includes("getLastFreeLLMFallbacks"), "first-model timeout knob or fallback recording missing from engine");
  assert(eng.includes("fallbacks: planFallbacks") && eng.includes("modelFallbacks: planFallbacks"), "model_serving emit / payloads must carry fallbacks");
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("فالباك من"), "fallback display missing from command-center");
});

// 31. Intent-based build routing: routing must depend on clear intent, not one phrasing
check("command-center intent routing: build intent classifier + explicit path announcements", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  const ci = fs.readFileSync(path.join(ROOT, "cc-intent.js"), "utf8");
  assert(ci.includes("classifyCommandIntent") && ci.includes("build-needs-name") && ci.includes("ambiguous-edit"), "cc-intent.js classifier missing");
  assert(/src="\/cc-intent\.js(?:\?[^"]*)?"/.test(cc), "classifier script not wired into command-center");
  assert(cc.includes("classifyCommandIntent(p)"), "submit router does not consult the classifier");
  assert(cc.includes("ما اسم المشروع"), "ask-for-name flow missing");
  assert(cc.includes("ambiguous-edit") && cc.includes("تعديل داخل مشروع قائم"), "edit-inside-existing clarify flow missing");
  assert(cc.includes("سيُصمَّم") && cc.includes("سيُصدَّر"), "design/export path announcements missing");
});

if (failures > 0) {
  console.error(`\nSmoke test failed with ${failures} error(s).`);
  process.exit(1);
}
console.log("\nAll smoke tests passed!");
