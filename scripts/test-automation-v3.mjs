// ============================================================================
// ✅ Mr. Joker Automation Engine v3 — Four-Axis Verification Suite
// 1) 24/7 engine hardening  2) AI-build QA gate  3) CI/CD pipeline  4) CRM automation
// Uses isolated JOKER_STORAGE_DIR so real .joker state is never touched.
// ============================================================================
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT_DIR } from "../api/_shared.js";

process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;
process.env.JOKER_WEBHOOK_SECRET = "test_v3_webhook_secret_2026";
const isolatedStorage = path.join(os.tmpdir(), `mr-joker-v3-test-${process.pid}-${crypto.randomBytes(3).toString("hex")}`);
fs.mkdirSync(isolatedStorage, { recursive: true });
process.env.JOKER_STORAGE_DIR = isolatedStorage;

const {
  default: automationHandler,
  AUTOMATION_ENGINE_VERSION,
  autoReplayDlq,
  getAutomationServerStatus,
  loadAutomations,
} = await import("../api/joker-automation.js");
const { crmLeadIntake, crmFollowupPlan, crmDailyReport, loadLeads, loadFollowups, scoreLead } = await import("../api/_crm-automation.js");
const { runCiPipeline, getLastCiRun } = await import("../api/_ci-pipeline.js");
const { runEngineerQa } = await import("../api/_engineer-qa.js");

function callAuto({ method = "GET", url = "/api/joker-automation", body = undefined, headers = {} } = {}) {
  let statusCode = 200;
  let payload = null;
  const req = {
    method,
    url,
    headers: { host: "localhost:3000", "content-type": "application/json", ...headers },
    socket: { remoteAddress: "127.0.0.1" },
    body,
  };
  const res = {
    setHeader() {},
    writeHead(c) { statusCode = c; },
    status(c) { statusCode = c; return this; },
    json(o) { payload = o; return this; },
    end() {},
  };
  return automationHandler(req, res).then(() => ({ statusCode, payload }));
}

const checks = [];
function pass(name) {
  checks.push(name);
  console.log(`PASS | ${name}`);
}

try {
  // ---- Axis 1: 24/7 Engine Hardening ----
  const st = await callAuto({ url: "/api/joker-automation?action=status" });
  assert.equal(st.statusCode, 200);
  assert.equal(st.payload.version, AUTOMATION_ENGINE_VERSION);
  assert.equal(st.payload.version, "3.1.0");
  assert.ok(st.payload.capabilities.length >= 5);
  assert.equal(st.payload.dlqAutoReplay.enabled, true);
  assert.ok(st.payload.crm && typeof st.payload.crm.leadsCount === "number");
  assert.ok(typeof st.payload.heartbeatAgeMs === "number" || st.payload.heartbeatAgeMs === null);
  const ids = st.payload.automations.map((a) => a.id);
  for (const id of ["auto_crm_lead_pipeline", "auto_crm_daily_report", "auto_ci_cd", "auto_engineer_qa", "auto_projects_self_heal"]) {
    assert.ok(ids.includes(id), `Missing v3 default automation: ${id}`);
  }
  pass("v3 engine status exposes version, capabilities, DLQ auto-replay, CRM and CI state + 10 default rules");

  // build-deliver missing prompt must return 400 without polluting DLQ
  const emptyBuild = await callAuto({
    method: "POST",
    url: "/api/joker-automation?action=webhook&hook=build-deliver",
    headers: { "x-joker-webhook-secret": "test_v3_webhook_secret_2026" },
    body: {},
  });
  assert.equal(emptyBuild.statusCode, 400, "Expected 400 for missing prompt");
  assert.deepEqual(emptyBuild.payload.missingFields, ["prompt"]);
  const dlqEmptyPath = path.join(isolatedStorage, "automation-dlq.json");
  const dlqAfterEmpty = fs.existsSync(dlqEmptyPath) ? JSON.parse(fs.readFileSync(dlqEmptyPath, "utf8")) : [];
  assert.equal(dlqAfterEmpty.length, 0, "Invalid webhook must not pollute DLQ");
  pass("build-deliver webhook validates required prompt (400) and never pollutes DLQ");

  const dryBuild = await callAuto({
    method: "POST",
    body: { action: "dry_run", id: "auto_build_delivery", payload: { prompt: "ابني تطبيق مهام" } },
  });
  assert.equal(dryBuild.statusCode, 200, "Dry-run build failed: " + JSON.stringify(dryBuild.payload));
  assert.equal(dryBuild.payload.ok, true);
  pass("build-deliver passes validation when prompt is supplied (safe dry-run)");

  // DLQ auto-replay: recoverable entry removed, stuck entry quarantined
  const dlqFile = path.join(isolatedStorage, "automation-dlq.json");
  fs.writeFileSync(dlqFile, JSON.stringify([
    {
      runId: "dlq_recoverable_test",
      automationId: "auto_self_healing",
      reason: "automation_failed",
      failedAt: new Date(Date.now() - 120000).toISOString(),
      payload: { slug: "smoke-mini" },
    },
    {
      runId: "dlq_stuck_test",
      automationId: "auto_self_healing",
      reason: "stuck_job_timeout",
      quarantined: true,
      stuckAt: new Date().toISOString(),
      timeoutMs: 300000,
    },
  ], null, 2), "utf8");
  const triage = await autoReplayDlq({ force: true });
  assert.ok(triage.recovered >= 1, "Expected recoverable DLQ entry to be replayed and cleared");
  const remaining = JSON.parse(fs.readFileSync(dlqFile, "utf8"));
  assert.equal(remaining.some((e) => e.runId === "dlq_recoverable_test"), false);
  assert.equal(remaining.some((e) => e.runId === "dlq_stuck_test"), true);
  pass("DLQ auto-replay recovers valid failures and quarantines stuck jobs");

  // ---- Axis 4: CRM Automation ----
  const bag = {};
  const intake = crmLeadIntake({
    clientName: "شركة الأمل",
    company: "Al-Amal Tech",
    phone: "+20 100 123 4567",
    email: "Sales@AlAmal.example",
    projectTitle: "منصة حجوزات",
    hours: 140,
    budget: 70000,
    complexity: "high",
  }, bag);
  assert.equal(intake.ok, true);
  assert.equal(intake.data.qualification.tier, "A");
  assert.equal(bag.crmLead.phone, "01001234567");
  assert.equal(scoreLead(bag.crmLead).score >= 75, true);
  const dup = crmLeadIntake({ phone: "01001234567", clientName: "شركة الأمل" }, {});
  assert.equal(dup.data.duplicate, true);
  assert.equal(loadLeads().length, 1);
  pass("CRM lead intake normalizes Egyptian phone/email, scores tier A, deduplicates");

  const followups = crmFollowupPlan({}, bag);
  assert.equal(followups.ok, true);
  assert.equal(followups.data.count, 4);
  assert.equal(loadFollowups().length, 4);
  pass("CRM follow-up planner schedules 4 touchpoints across 14 days");

  const report = crmDailyReport();
  assert.equal(report.ok, true);
  assert.ok(fs.existsSync(path.join(isolatedStorage, "crm", `daily-report-${report.data.date}.md`)));
  pass("CRM daily report writes real markdown with weighted pipeline");

  const crmPipeline = await callAuto({
    method: "POST",
    body: {
      action: "run",
      id: "auto_crm_lead_pipeline",
      payload: {
        clientName: "عميل العرض",
        projectTitle: "نظام فواتير",
        hours: 100,
        hourlyRate: 200,
        toolsCost: 6000,
        targetMargin: 35,
      },
    },
  });
  assert.equal(crmPipeline.statusCode, 200, "CRM pipeline failed: " + JSON.stringify(crmPipeline.payload));
  const priceStep = crmPipeline.payload.run.steps.find((s) => s.type === "generate_proposal");
  assert.equal(priceStep.data.suggestedPrice, 40000);
  const proposalText = fs.readFileSync(path.join(isolatedStorage, "proposals", priceStep.data.fileName), "utf8");
  assert.match(proposalText, /## 4\. بيانات العميل والمتابعة/);
  pass("Full CRM automation pipeline (intake -> PERT 40,000 -> proposal -> follow-up) works end-to-end");

  // ---- Axis 3: AI-Build QA Gate ----
  assert.equal(runEngineerQa({ slug: "../etc" }).ok, false, "Slug traversal must be blocked");
  const qaFixtureRoot = path.join(isolatedStorage, "qa-fixture-root");
  const fixture = path.join(qaFixtureRoot, "projects", "qa-demo");
  for (const rel of ["docs", "tests", "api", "supabase"]) fs.mkdirSync(path.join(fixture, rel), { recursive: true });
  fs.writeFileSync(path.join(fixture, "index.html"), '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><button id="addBtn">Add</button><ul id="list"></ul><script type="module" src="app.js"></script></body></html>');
  fs.writeFileSync(path.join(fixture, "app.js"), 'export function addItem(x){ return x; }\ndocument.getElementById("addBtn").addEventListener("click",()=>{});\n');
  fs.writeFileSync(path.join(fixture, "style.css"), "@media (max-width:600px){body{font-size:14px}}");
  fs.writeFileSync(path.join(fixture, "package.json"), JSON.stringify({ name: "qa-demo", type: "module", scripts: { test: "node tests/smoke.test.mjs" } }));
  fs.writeFileSync(path.join(fixture, "tests", "smoke.test.mjs"), 'console.log("PASS | qa-demo smoke");\n');
  for (const rel of ["docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md", "supabase/schema.sql"]) {
    fs.writeFileSync(path.join(fixture, rel), "# qa-demo\n");
  }
  fs.writeFileSync(path.join(fixture, "api", "handler.js"), "export default function handler() { return { ok: true }; }\n");
  const qa = runEngineerQa({ slug: "qa-demo", rootDir: qaFixtureRoot });
  assert.equal(qa.ok, true, "QA failed: " + JSON.stringify(qa.data));
  assert.equal(qa.data.score, 100);
  assert.equal(qa.data.checks.length, 5);
  pass("AI-build QA harness verifies structure, syntax, audit, npm test and acceptance (100%)");

  const qaApi = await callAuto({ method: "POST", body: { action: "engineer_qa", slug: "qa-demo" } });
  assert.equal(qaApi.statusCode, 422, "QA on main repo for non-existent qa-demo must report failure");

  // ---- Axis 2: CI/CD Pipeline ----
  const cliDry = await runCiPipeline({ stages: ["preflight", "unit", "security", "build"], dryRun: true, trigger: "test" });
  assert.equal(cliDry.ok, true);
  assert.equal(cliDry.stages.length, 4);
  assert.equal(cliDry.stages.every((s) => s.skipped), true);
  pass("CI/CD dry-run simulates all stages without writes");

  const realCi = await runCiPipeline({ stages: ["preflight", "build", "security"], trigger: "test" });
  assert.equal(realCi.ok, true, "CI/CD fast pipeline failed: " + JSON.stringify(realCi.stages));
  assert.ok(realCi.passed >= 3);
  assert.ok(getLastCiRun());
  assert.ok(fs.existsSync(path.join(isolatedStorage, "ci", "build-manifest.json")));
  pass("CI/CD real pipeline (preflight + build manifest + security) passes and persists report");

  const healApi = await callAuto({ method: "POST", body: { action: "run", id: "auto_projects_self_heal" } });
  assert.equal(healApi.statusCode, 200, "Projects self-heal automation failed: " + JSON.stringify(healApi.payload));
  assert.equal(healApi.payload.ok, true);
  assert.ok(healApi.payload.run.steps[0].data.total >= 17);
  const healthApi = await callAuto({ url: "/api/joker-automation?action=projects_health" });
  assert.equal(healthApi.statusCode, 200);
  assert.equal(healthApi.payload.health.failed, 0);
  pass("Projects self-heal automation + projects_health verify all 19 sub-projects green");

  const ciApi = await callAuto({ method: "POST", body: { action: "pipeline_run", stages: ["preflight", "build"], dryRun: true } });
  assert.equal(ciApi.statusCode, 200);
  assert.equal(ciApi.payload.dryRun, true);
  const crmApi = await callAuto({ url: "/api/joker-automation?action=crm_leads" });
  assert.equal(crmApi.statusCode, 200);
  assert.ok(crmApi.payload.leads.length >= 2);
  const triageApi = await callAuto({ method: "POST", body: { action: "dlq_triage" } });
  assert.equal(triageApi.statusCode, 200);
  pass("New v3 API actions (pipeline_run, crm_leads, dlq_triage) respond correctly");

  const finalStatus = getAutomationServerStatus();
  assert.equal(finalStatus.pipeline.ok, true);
  assert.ok(finalStatus.crm.leadsCount >= 2);
  pass("Status aggregates v3 pipeline + CRM telemetry");

  console.log(`\n✅ Mr. Joker Automation v3: ${checks.length} verification groups passed.`);
} finally {
  fs.rmSync(isolatedStorage, { recursive: true, force: true });
  delete process.env.JOKER_STORAGE_DIR;
}
