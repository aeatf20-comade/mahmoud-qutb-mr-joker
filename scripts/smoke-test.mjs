import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { ensureFullStackFiles, runProjectSmokeTests } from "../api/_fullstack-scaffold.js";
import { isLoopbackSocketRequest, hasVerifiedLoopbackMarker } from "../api/_guard.js";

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
    assert(html.includes('<script src="/joker-bridge.js"></script>'), `Missing /joker-bridge.js in ${htmlFile}`);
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

if (failures > 0) {
  console.error(`\nSmoke test failed with ${failures} error(s).`);
  process.exit(1);
}
console.log("\nAll smoke tests passed!");
