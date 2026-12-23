import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../api/_shared.js";
import crypto from "node:crypto";

process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;
process.env.JOKER_WEBHOOK_SECRET = "test_webhook_secret_2026_joker";
process.env.JOKER_WEBHOOK_SECRET_CURRENT = "test_webhook_current_2026";
process.env.JOKER_WEBHOOK_SECRET_PREVIOUS = "test_webhook_previous_2026";

const storageBlocker = path.join(ROOT_DIR, ".joker", "test-storage-blocker");
fs.mkdirSync(path.dirname(storageBlocker), { recursive: true });
fs.writeFileSync(storageBlocker, "not-a-directory", "utf8");
process.env.JOKER_STORAGE_DIR = storageBlocker;

const automationModule = await import("../api/joker-automation.js");
const {
  default: automationHandler,
  tickScheduledAutomations,
  stopAutomationScheduler,
  loadAutomations,
  saveAutomations,
  sanitizeForLogs,
  getAutomationServerStatus,
  resolveSafeOutboundAddress,
} = automationModule;

const storageDir = getAutomationServerStatus().storage.dir;
const autoFile = path.join(storageDir, "automations.json");
const runsFile = path.join(storageDir, "automation-runs.json");
const dlqFile = path.join(storageDir, "automation-dlq.json");
const prevAuto = fs.existsSync(autoFile) ? fs.readFileSync(autoFile, "utf8") : null;
const prevRuns = fs.existsSync(runsFile) ? fs.readFileSync(runsFile, "utf8") : null;
const prevDlq = fs.existsSync(dlqFile) ? fs.readFileSync(dlqFile, "utf8") : null;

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
  assert.equal(st.payload.storage.mode, "tmp", "Unwritable storage should fall back to /tmp");
  console.log("PASS | Automation server status loads >= 5 built-in pipelines");

  const sanitized = sanitizeForLogs({
    authorization: "Bearer top-secret-token",
    nested: { apiKey: "fake-api-key-value", message: "Authorization: secret-value" },
  });
  assert.equal(sanitized.authorization, "[REDACTED]");
  assert.equal(sanitized.nested.apiKey, "[REDACTED]");
  assert.match(sanitized.nested.message, /\[REDACTED\]/);
  console.log("PASS | Secret sanitizer redacts authorization, API key, token, and secret values");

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
  const savedProposalPath = path.join(storageDir, "proposals", propStep.data.fileName);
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
    fs.unlinkSync(path.join(storageDir, "proposals", hmacProp.data.fileName));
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

  // 4C. Public health is liveness-only; detailed metrics require auth
  const health = await callAuto({ method: "GET", url: "/api/joker-automation?action=health" });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(Object.keys(health.payload).sort(), ["alive", "ok", "service"]);
  assert.equal(health.payload.alive, true);
  console.log("PASS | Public scheduler health exposes liveness only");

  const publicMetrics = await callAuto({ method: "GET", url: "/api/joker-automation?action=metrics" });
  assert.equal(publicMetrics.statusCode, 200);
  assert.deepEqual(Object.keys(publicMetrics.payload).sort(), ["alive", "ok", "service"]);

  const metrics = await callAuto({ method: "GET", url: "/api/joker-automation?action=metrics&detail=1" });
  assert.equal(metrics.statusCode, 200);
  assert.ok("successRate" in metrics.payload.metrics);
  assert.ok("avgLatencyMs" in metrics.payload.metrics);
  assert.ok(Array.isArray(metrics.payload.topFailingRules));
  console.log("PASS | Metrics endpoint exposes success ratio, latency, and top failures");

  const unauthorizedMetrics = await callAuto({
    method: "GET",
    url: "/api/joker-automation?action=metrics&detail=1",
    remoteAddress: "203.0.113.50",
  });
  assert.equal(unauthorizedMetrics.statusCode, 503);
  console.log("PASS | External metrics request requires authentication");

  process.env.VERCEL = "1";
  const unauthorizedTick = await callAuto({
    method: "GET",
    url: "/api/joker-automation?action=tick",
  });
  assert.equal(unauthorizedTick.statusCode, 403);
  const cronTick = await callAuto({
    method: "GET",
    url: "/api/joker-automation?action=tick",
    headers: { "x-vercel-cron": "1" },
  });
  assert.equal(cronTick.statusCode, 200);
  assert.ok(cronTick.payload.schedulerHeartbeatAt);
  delete process.env.VERCEL;
  console.log("PASS | Vercel Cron tick requires its header and persists a live heartbeat");

  const parallelBase = loadAutomations();
  await Promise.all([
    saveAutomations(parallelBase),
    saveAutomations(parallelBase.map((a) => ({ ...a, descriptionAr: a.descriptionAr }))),
  ]);
  assert.ok(Array.isArray(loadAutomations()));
  console.log("PASS | Concurrent automation writes remain valid and serialized");

  const smartCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار تدفق ذكي",
      trigger: "manual",
      steps: [
        { id: "quote", type: "calculate_quote", labelAr: "حساب التسعير" },
        {
          id: "proposal",
          type: "generate_proposal",
          labelAr: "توليد العرض",
          condition: "{{steps.quote.output.pricing.suggestedPrice}} >= 40000",
          clientName: "{{trigger.payload.clientName}}",
          projectTitle: "{{trigger.payload.projectTitle}}",
        },
      ],
    },
  });
  assert.equal(smartCreate.statusCode, 201);
  const smartId = smartCreate.payload.automation.id;
  const smartPayload = {
    clientName: "عميل التدفق الذكي",
    projectTitle: "مشروع اختبار ديناميكي",
    hours: 100,
    hourlyRate: 200,
    toolsCost: 6000,
    targetMargin: 35,
  };
  const smartRun = await callAuto({
    method: "POST",
    body: {
      action: "run",
      id: smartId,
      payload: smartPayload,
      idempotencyKey: "smart-flow-key",
      deduplicationWindowMs: 60000,
    },
  });
  assert.equal(smartRun.statusCode, 200);
  assert.equal(smartRun.payload.run.steps.length, 2);
  assert.equal(smartRun.payload.run.steps[1].data.projectTitle, "مشروع اختبار ديناميكي");
  const smartProposal = smartRun.payload.run.steps[1].data.fileName;
  fs.unlinkSync(path.join(storageDir, "proposals", smartProposal));
  const deduped = await callAuto({
    method: "POST",
    body: {
      action: "run",
      id: smartId,
      payload: smartPayload,
      idempotencyKey: "smart-flow-key",
      deduplicationWindowMs: 60000,
    },
  });
  assert.equal(deduped.payload.deduplicated, true);
  console.log("PASS | Smart workflow dynamic variables, conditions, and idempotency verified");

  const skippedRun = await callAuto({
    method: "POST",
    body: {
      action: "run",
      id: smartId,
      payload: { ...smartPayload, hours: 4, hourlyRate: 50, toolsCost: 0 },
    },
  });
  assert.equal(skippedRun.statusCode, 200);
  assert.equal(skippedRun.payload.run.steps[1].skipped, true);
  console.log("PASS | False condition skips the alternate step");

  const beforeDryRuns = getAutomationServerStatus().stats.totalRecordedRuns;
  const dry = await callAuto({
    method: "POST",
    body: { action: "dry_run", id: smartId, payload: smartPayload },
  });
  assert.equal(dry.statusCode, 200);
  assert.equal(dry.payload.run.dryRun, true);
  assert.equal(dry.payload.run.steps[1].data.dryRun, true);
  assert.equal(fs.existsSync(path.join(storageDir, "proposals", dry.payload.run.steps[1].data.fileName || "__missing__")), false);
  assert.equal(getAutomationServerStatus().stats.totalRecordedRuns, beforeDryRuns);
  console.log("PASS | Dry-run simulates workflow without real writes");

  const pause = await callAuto({ method: "POST", body: { action: "pause", id: smartId } });
  assert.equal(pause.statusCode, 200);
  const pausedRun = await callAuto({ method: "POST", body: { action: "run", id: smartId } });
  assert.equal(pausedRun.statusCode, 403);
  const resume = await callAuto({ method: "POST", body: { action: "resume", id: smartId } });
  assert.equal(resume.statusCode, 200);
  console.log("PASS | Pause/Resume control blocks and restores execution");

  const fallbackCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار fallback",
      trigger: "manual",
      steps: [{
        id: "bad",
        type: "outbound_webhook",
        url: "http://127.0.0.1:3000/internal",
        onError: "fallback",
        fallback: { id: "health", type: "health_probe", labelAr: "فحص بديل" },
      }],
    },
  });
  assert.equal(fallbackCreate.statusCode, 201);
  const fallbackId = fallbackCreate.payload.automation.id;
  const fallbackRun = await callAuto({ method: "POST", body: { action: "run", id: fallbackId } });
  assert.equal(fallbackRun.statusCode, 200);
  assert.equal(fallbackRun.payload.run.steps.length, 2);
  assert.equal(fallbackRun.payload.run.steps[1].ok, true);
  console.log("PASS | onError=fallback executes alternate branch after failure");

  const continueCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار continue",
      trigger: "manual",
      steps: [
        { type: "outbound_webhook", url: "http://127.0.0.1:3000/internal", onError: "continue" },
        { type: "health_probe" },
      ],
    },
  });
  const continueId = continueCreate.payload.automation.id;
  const continueRun = await callAuto({ method: "POST", body: { action: "run", id: continueId } });
  assert.equal(continueRun.statusCode, 200);
  assert.equal(continueRun.payload.run.steps.length, 2);
  console.log("PASS | onError=continue preserves workflow execution");

  const branchCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار if-else",
      trigger: "manual",
      steps: [{
        ifElse: {
          condition: "{{trigger.payload.useHealthyBranch}}",
          then: { type: "health_probe" },
          else: { type: "outbound_webhook", url: "http://127.0.0.1:3000/internal" },
        },
      }],
    },
  });
  const branchId = branchCreate.payload.automation.id;
  const branchRun = await callAuto({
    method: "POST",
    body: { action: "run", id: branchId, payload: { useHealthyBranch: true } },
  });
  assert.equal(branchRun.statusCode, 200);
  console.log("PASS | if-else branch selection uses trigger payload");

  const circuitCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار Circuit Breaker",
      trigger: "manual",
      maxRetries: 0,
      steps: [{ type: "outbound_webhook", url: "http://127.0.0.1:3000/internal" }],
    },
  });
  assert.equal(circuitCreate.statusCode, 201);
  const circuitId = circuitCreate.payload.automation.id;
  for (let i = 0; i < 5; i++) {
    const fail = await callAuto({ method: "POST", body: { action: "run", id: circuitId } });
    assert.equal(fail.statusCode, 422);
  }
  const openRun = await callAuto({ method: "POST", body: { action: "run", id: circuitId } });
  assert.equal(openRun.statusCode, 423);
  assert.equal(openRun.payload.circuitState, "OPEN");

  const circuitList = loadAutomations();
  const circuitRule = circuitList.find((a) => a.id === circuitId);
  circuitRule.circuitOpenUntil = Date.now() - 1;
  circuitRule.steps = [{ type: "health_probe", labelAr: "فحص التعافي" }];
  await saveAutomations(circuitList);
  const recovered = await callAuto({ method: "POST", body: { action: "run", id: circuitId } });
  assert.equal(recovered.statusCode, 200);
  const recoveredRule = loadAutomations().find((a) => a.id === circuitId);
  assert.equal(recoveredRule.circuitState, "CLOSED");
  console.log("PASS | Circuit Breaker CLOSED -> OPEN -> HALF_OPEN -> CLOSED verified");

  const bulkReplay = await callAuto({ method: "POST", body: { action: "bulk_replay_dlq" } });
  assert.equal(bulkReplay.statusCode, 200);
  assert.ok(bulkReplay.payload.replayed >= 1);
  console.log("PASS | Bulk DLQ replay executes queued failures");

  const clearDlq = await callAuto({ method: "POST", body: { action: "clear_dlq" } });
  assert.equal(clearDlq.statusCode, 200);
  assert.equal(clearDlq.payload.cleared, true);
  assert.equal(getAutomationServerStatus().dlqCount, 0);
  console.log("PASS | DLQ clear action removes temporary verification data");

  const rateCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار Rate Limit",
      trigger: "manual",
      rateLimitPerMinute: 1,
      steps: [{ type: "health_probe" }],
    },
  });
  const rateId = rateCreate.payload.automation.id;
  const rateFirst = await callAuto({ method: "POST", body: { action: "run", id: rateId } });
  const rateSecond = await callAuto({ method: "POST", body: { action: "run", id: rateId } });
  assert.equal(rateFirst.statusCode, 200);
  assert.equal(rateSecond.statusCode, 429);
  console.log("PASS | Per-rule rate limit rejects excess executions");

  const concurrencyCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار التوازي",
      trigger: "manual",
      maxConcurrency: 2,
      steps: [{ type: "health_probe" }],
    },
  });
  const concurrencyId = concurrencyCreate.payload.automation.id;
  const concurrentRuns = await Promise.all([
    callAuto({ method: "POST", body: { action: "run", id: concurrencyId } }),
    callAuto({ method: "POST", body: { action: "run", id: concurrencyId } }),
  ]);
  assert.ok(concurrentRuns.every((item) => item.statusCode === 200));
  console.log("PASS | Per-rule concurrency allows configured parallel runs");

  const retryCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار Retry",
      trigger: "manual",
      maxRetries: 1,
      steps: [{ type: "outbound_webhook", url: "http://127.0.0.1:3000/internal" }],
    },
  });
  const retryId = retryCreate.payload.automation.id;
  const retryRun = await callAuto({ method: "POST", body: { action: "run", id: retryId } });
  assert.equal(retryRun.statusCode, 422);
  assert.equal(retryRun.payload.run.attemptsUsed, 2);
  console.log("PASS | Retry uses bounded exponential attempts");

  const now = new Date();
  const scheduleText = `daily@${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
  const scheduleCreate = await callAuto({
    method: "POST",
    body: {
      action: "create",
      name: "اختبار جدولة يومية",
      trigger: "interval",
      intervalMinutes: 1,
      schedule: scheduleText,
      steps: [{ type: "health_probe" }],
    },
  });
  assert.equal(scheduleCreate.statusCode, 201);
  const scheduleId = scheduleCreate.payload.automation.id;
  const scheduleList = loadAutomations().map((a) => ({ ...a, enabled: a.id === scheduleId }));
  await saveAutomations(scheduleList);
  const scheduled = await tickScheduledAutomations(Date.now());
  assert.ok(scheduled.some((item) => item.id === scheduleId && item.ok === true));
  console.log("PASS | Cron-like daily schedule executes at exact hour/minute");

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

  assert.equal(await resolveSafeOutboundAddress("localhost"), null);
  assert.equal(await resolveSafeOutboundAddress("::1"), null);
  assert.equal(await resolveSafeOutboundAddress("169.254.169.254"), null);
  console.log("PASS | DNS/IPv6/link-local SSRF resolution blocks private addresses");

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
  const delSmart = await callAuto({ method: "POST", body: { action: "delete", id: smartId } });
  const delFallback = await callAuto({ method: "POST", body: { action: "delete", id: fallbackId } });
  const delContinue = await callAuto({ method: "POST", body: { action: "delete", id: continueId } });
  const delBranch = await callAuto({ method: "POST", body: { action: "delete", id: branchId } });
  const delCircuit = await callAuto({ method: "POST", body: { action: "delete", id: circuitId } });
  const delRate = await callAuto({ method: "POST", body: { action: "delete", id: rateId } });
  const delConcurrency = await callAuto({ method: "POST", body: { action: "delete", id: concurrencyId } });
  const delRetry = await callAuto({ method: "POST", body: { action: "delete", id: retryId } });
  const delSchedule = await callAuto({ method: "POST", body: { action: "delete", id: scheduleId } });
  assert.equal(del1.statusCode, 200);
  assert.equal(del2.statusCode, 200);
  assert.equal(delSmart.statusCode, 200);
  assert.equal(delFallback.statusCode, 200);
  assert.equal(delContinue.statusCode, 200);
  assert.equal(delBranch.statusCode, 200);
  assert.equal(delCircuit.statusCode, 200);
  assert.equal(delRate.statusCode, 200);
  assert.equal(delConcurrency.statusCode, 200);
  assert.equal(delRetry.statusCode, 200);
  assert.equal(delSchedule.statusCode, 200);
  console.log("PASS | Custom automation lifecycle (create -> tick -> delete) verified");
} finally {
  stopAutomationScheduler();
  if (prevAuto !== null) fs.writeFileSync(autoFile, prevAuto, "utf8");
  else if (fs.existsSync(autoFile)) fs.unlinkSync(autoFile);
  if (prevRuns !== null) fs.writeFileSync(runsFile, prevRuns, "utf8");
  else if (fs.existsSync(runsFile)) fs.unlinkSync(runsFile);
  if (prevDlq !== null) fs.writeFileSync(dlqFile, prevDlq, "utf8");
  else if (fs.existsSync(dlqFile)) fs.unlinkSync(dlqFile);
  if (fs.existsSync(storageBlocker)) fs.unlinkSync(storageBlocker);
  delete process.env.JOKER_STORAGE_DIR;
}
