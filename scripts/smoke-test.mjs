import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { ensureFullStackFiles, runProjectSmokeTests } from "../api/_fullstack-scaffold.js";

const ROOT = process.cwd();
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
    return {
      get statusCode() { return statusCode; },
      set statusCode(v) { statusCode = v; },
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      writeHead(code, hdrs = {}) {
        statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) headers[k.toLowerCase()] = v;
      },
      write(chunk) { body += String(chunk); },
      end(chunk = "") { body += String(chunk); },
      jsonBody() { return JSON.parse(body); },
    };
  }

  try {
    // 1) GET /api/joker-hub?action=state
    const resGet1 = makeMockRes();
    await hubHandler({ method: "GET", url: "/api/joker-hub?action=state", headers: { host: "localhost:3000" } }, resGet1);
    assert(resGet1.statusCode === 200, `Expected 200 on GET state, got ${resGet1.statusCode}`);
    const dataGet1 = resGet1.jsonBody();
    assert(dataGet1.ok === true && dataGet1.state && Array.isArray(dataGet1.state.leads), "Invalid GET state response");

    // 2) POST set_project
    const resProj = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      headers: { host: "localhost:3000" },
      body: { type: "set_project", source: "/command-center", payload: { slug: "smoke-hub-proj" } },
    }, resProj);
    const dataProj = resProj.jsonBody();
    assert(resProj.statusCode === 200 && dataProj.ok && dataProj.state.activeProject === "smoke-hub-proj", "POST set_project failed");

    // 3) POST navigate
    const resNav = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      headers: { host: "localhost:3000" },
      body: { type: "navigate", source: "/meeting", payload: { route: "/crm" } },
    }, resNav);
    const dataNav = resNav.jsonBody();
    assert(resNav.statusCode === 200 && dataNav.ok && dataNav.state.activePage === "/crm", "POST navigate failed");

    // 4) POST add_lead
    const resLead = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      headers: { host: "localhost:3000" },
      body: { type: "add_lead", source: "/index.html", target: "/crm", payload: { name: "Smoke Hub Lead", phone: "01012345678" } },
    }, resLead);
    const dataLead = resLead.jsonBody();
    assert(resLead.statusCode === 200 && dataLead.ok && dataLead.state.leads.some((l) => l.name === "Smoke Hub Lead"), "POST add_lead failed");

    // 5) POST meeting_signal & sync_crm
    const resSig = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      headers: { host: "localhost:3000" },
      body: { type: "meeting_signal", source: "/meeting", payload: { room: "SmokeRoom-1" } },
    }, resSig);
    assert(resSig.statusCode === 200 && resSig.jsonBody().state.meeting?.room === "SmokeRoom-1", "POST meeting_signal failed");

    const resSync = makeMockRes();
    await hubHandler({
      method: "POST",
      url: "/api/joker-hub",
      headers: { host: "localhost:3000" },
      body: { type: "sync_crm", source: "/crm", payload: { action: "ping" } },
    }, resSync);
    assert(resSync.statusCode === 200 && Boolean(resSync.jsonBody().state.lastCrmSync), "POST sync_crm failed");

    // 6) Re-read GET /api/joker-hub?action=state to verify disk persistence
    const resGet2 = makeMockRes();
    await hubHandler({ method: "GET", url: "/api/joker-hub?action=state", headers: { host: "localhost:3000" } }, resGet2);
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

if (failures > 0) {
  console.error(`\nSmoke test failed with ${failures} error(s).`);
  process.exit(1);
}
console.log("\nAll smoke tests passed!");
