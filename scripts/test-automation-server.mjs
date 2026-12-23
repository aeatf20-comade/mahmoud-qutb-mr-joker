import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../api/_shared.js";
import automationHandler, {
  tickScheduledAutomations,
  stopAutomationScheduler,
  loadAutomations,
  saveAutomations,
} from "../api/joker-automation.js";
import crypto from "node:crypto";

process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;
process.env.JOKER_WEBHOOK_SECRET = "test_webhook_secret_2026_joker";
process.env.JOKER_WEBHOOK_SECRET_CURRENT = "test_webhook_current_2026";
process.env.JOKER_WEBHOOK_SECRET_PREVIOUS = "test_webhook_previous_2026";

const autoFile = path.join(ROOT_DIR, ".joker", "automations.json");
const runsFile = path.join(ROOT_DIR, ".joker", "automation-runs.json");
const prevAuto = fs.existsSync(autoFile) ? fs.readFileSync(autoFile, "utf8") : null;
const prevRuns = fs.existsSync(runsFile) ? fs.readFileSync(runsFile, "utf8") : null;

function callAuto({ method = "GET", url = "/api/joker-automation", body = undefined, remoteAddress = "127.0.0.1", headers = {} } = {}) {
  let statusCode = 200;
  let payload = null;
  const req = {
    method,
    url,
    headers: { host: "localhost:3000", "content-type": "application/json", ...headers },
    socket: { remoteAddress },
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

try {
  // 1. Status returns the 5 default production automations
  const st = await callAuto({ method: "GET", url: "/api/joker-automation?action=status" });
  assert.equal(st.statusCode, 200);
  assert.equal(st.payload?.ok, true);
  assert.ok(st.payload.automations.length >= 5, "Expected >= 5 built-in automations");
  console.log("PASS | Automation server status loads >= 5 built-in pipelines");

  // 2. Run self-healing pipeline manually (health_probe + active_project_smoke)
  const heal = await callAuto({
    method: "POST",
    body: { action: "run", id: "auto_self_healing" },
  });
  assert.equal(heal.statusCode, 200, "Self-healing failed: " + JSON.stringify(heal.payload));
  assert.equal(heal.payload?.ok, true);
  assert.equal(heal.payload?.run?.steps?.length, 2);
  console.log("PASS | Self-healing pipeline (health_probe + active_project_smoke) executes cleanly");

  // 3. External unauthenticated webhook call MUST be rejected (401/403)
  const unauthHook = await callAuto({
    method: "POST",
    url: "/api/joker-automation?action=webhook&hook=lead-quote",
    remoteAddress: "203.0.113.50",
    body: { hours: 100 },
  });
  assert.ok(unauthHook.statusCode === 401 || unauthHook.statusCode === 403, "Expected 401/403 for unauthenticated public webhook, got " + unauthHook.statusCode);
  console.log("PASS | Unauthenticated external webhook rejected (" + unauthHook.statusCode + ")");

  // 4. Authenticated external webhook (x-joker-webhook-secret) runs lead-quote pipeline (40,000 EGP + PROPOSAL.md)
  const authHook = await callAuto({
    method: "POST",
    url: "/api/joker-automation?action=webhook&hook=lead-quote",
    remoteAddress: "203.0.113.50",
    headers: { "x-joker-webhook-secret": "test_webhook_secret_2026_joker" },
    body: {
      clientName: "شركة النيل الذكية",
      projectTitle: "منصة إدارة الحجوزات",
      hours: 100,
      hourlyRate: 200,
      toolsCost: 6000,
      targetMargin: 35,
    },
  });
  assert.equal(authHook.statusCode, 200, "Authenticated webhook failed: " + JSON.stringify(authHook.payload));
  assert.equal(authHook.payload?.ok, true);
  const propStep = authHook.payload.run.steps.find((s) => s.type === "generate_proposal");
  assert.equal(propStep?.data?.suggestedPrice, 40000);
  const savedProposalPath = path.join(ROOT_DIR, ".joker", "proposals", propStep.data.fileName);
  assert.ok(fs.existsSync(savedProposalPath), "Proposal markdown file must exist on disk");
  fs.unlinkSync(savedProposalPath);
  console.log("PASS | Authenticated webhook lead-quote computes 40,000 EGP & generates real PROPOSAL.md");

  // 4B. HMAC key rotation + replay protection
  const hmacBody = {
    clientName: "عميل HMAC",
    projectTitle: "اختبار توقيع",
    hours: 40,
    hourlyRate: 300,
    toolsCost: 1000,
    targetMargin: 35,
  };
  const hmacTimestamp = String(Math.floor(Date.now() / 1000));
  const hmacEventId = "hmac_test_event_2026";
  const hmacPayload = `${hmacTimestamp}.${JSON.stringify(hmacBody)}`;
  const hmacSignature = crypto.createHmac("sha256", "test_webhook_previous_2026").update(hmacPayload).digest("hex");
  const hmacHook = await callAuto({
    method: "POST",
    url: "/api/joker-automation?action=webhook&hook=lead-quote",
    remoteAddress: "203.0.113.50",
    headers: {
      "x-joker-signature": `sha256=${hmacSignature}`,
      "x-joker-timestamp": hmacTimestamp,
      "x-joker-event-id": hmacEventId,
    },
    body: hmacBody,
  });
  assert.equal(hmacHook.statusCode, 200, "Previous-key HMAC webhook failed");
  const hmacProp = hmacHook.payload.run.steps.find((s) => s.type === "generate_proposal");
  if (hmacProp?.data?.fileName) {
    fs.unlinkSync(path.join(ROOT_DIR, ".joker", "proposals", hmacProp.data.fileName));
  }
  const replayTimestamp = String(Number(hmacTimestamp) + 1);
  const replaySignature = crypto.createHmac("sha256", "test_webhook_previous_2026")
    .update(`${replayTimestamp}.${JSON.stringify(hmacBody)}`)
    .digest("hex");
  const replayHook = await callAuto({
    method: "POST",
    url: "/api/joker-automation?action=webhook&hook=lead-quote",
    remoteAddress: "203.0.113.50",
    headers: {
      "x-joker-signature": `sha256=${replaySignature}`,
      "x-joker-timestamp": replayTimestamp,
      "x-joker-event-id": hmacEventId,
    },
    body: hmacBody,
  });
  assert.equal(replayHook.statusCode, 401, "Replay HMAC request must be rejected");
  console.log("PASS | HMAC previous-key rotation + replay protection verified");

  // 4C. Health/Metrics endpoint exposes scheduler heartbeat and counters
  const health = await callAuto({ method: "GET", url: "/api/joker-automation?action=health" });
  assert.equal(health.statusCode, 200);
  assert.ok(health.payload.metrics);
  assert.ok("schedulerHeartbeatAt" in health.payload);
  assert.ok("queueDepth" in health.payload);
  console.log("PASS | Scheduler health + metrics endpoint exposes live counters");

  // 5. Create custom automation + SSRF block check on internal outbound_webhook + schedule tick + delete
  const created = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "فحص SSRF وحارس الجدولة",
      trigger: "interval",
      intervalMinutes: 10,
      steps: [{ type: "outbound_webhook", url: "http://127.0.0.1:3000/internal" }],
    },
  });
  assert.equal(created.statusCode, 201);
  const customId = created.payload.automation.id;

  const ssrfRun = await callAuto({ method: "POST", body: { action: "run", id: customId } });
  assert.equal(ssrfRun.statusCode, 422, "Loopback outbound webhook must fail SSRF guard");
  assert.equal(ssrfRun.payload?.ok, false);
  console.log("PASS | Outbound webhook SSRF guard blocks internal/loopback URLs");

  // Test scheduler tick due detection on a fast valid custom rule
  const createdValid = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "فحص صحة مجدول",
      trigger: "interval",
      intervalMinutes: 5,
      steps: [{ type: "code_health_audit" }],
    },
  });
  const validId = createdValid.payload.automation.id;
  // Disable other interval rules temporarily so tick only runs validId
  const all = loadAutomations().map((a) => ({
    ...a,
    enabled: a.id === validId,
  }));
  await saveAutomations(all);
  const triggered = await tickScheduledAutomations(Date.now());
  assert.ok(triggered.some((t) => t.id === validId && t.ok === true), "Expected tickScheduledAutomations to execute due rule");
  console.log("PASS | Background scheduler tick detects and executes due interval automation");

  const del1 = await callAuto({ method: "POST", body: { action: "delete", id: customId } });
  const del2 = await callAuto({ method: "POST", body: { action: "delete", id: validId } });
  assert.equal(del1.statusCode, 200);
  assert.equal(del2.statusCode, 200);
  console.log("PASS | Custom automation lifecycle (create -> tick -> delete) verified");
} finally {
  stopAutomationScheduler();
  if (prevAuto !== null) fs.writeFileSync(autoFile, prevAuto, "utf8");
  else if (fs.existsSync(autoFile)) fs.unlinkSync(autoFile);
  if (prevRuns !== null) fs.writeFileSync(runsFile, prevRuns, "utf8");
  else if (fs.existsSync(runsFile)) fs.unlinkSync(runsFile);
}
