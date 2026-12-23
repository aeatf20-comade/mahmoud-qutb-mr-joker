// Regression: build-path model routing (callFreeLLM) honors ENGINEER_MODEL.
// global fetch is mocked entirely — zero API quota consumed, no real keys used.
import assert from "node:assert";
import {
  callFreeLLM,
  getLastFreeLLMServingModel,
  getLastFreeLLMFallbacks,
} from "../api/joker-engineer.js";
import { callEngineerLLM } from "../api/_joker-agent-loop.js";
import { configuredModelAttempted } from "./e2e/e2e-asserts.mjs";

const OK_PLAN_JSON = '{"slug":"ok-proj","projectName":"ok-proj","files":{"index.html":"<h1>ok</h1>"}}';
const OK_BODY = { candidates: [{ content: { parts: [{ text: OK_PLAN_JSON }] } }] };
const okResponse = () => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(OK_BODY),
  json: async () => OK_BODY,
});

const OLLAMA_MODELS_RESPONSE = {
  ok: true,
  status: 200,
  json: async () => ({ models: [{ name: "deepseek-r1:7b" }] }),
};

function modelFromUrl(url) {
  const m = String(url).match(/\/models\/([^:/]+):/);
  return m ? m[1] : "";
}

function installFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    if (String(url).includes("/api/tags")) return OLLAMA_MODELS_RESPONSE;
    return handler(String(url), opts, calls.length);
  };
  return {
    calls,
    restore() { globalThis.fetch = original; },
  };
}

const SAVED = {};
function saveEnv(name) { SAVED[name] = process.env[name]; }
function restoreEnv() {
  for (const [k, v] of Object.entries(SAVED)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (e) {
    console.log(`FAIL | ${name}\n      ${e?.message || e}`);
    failed++;
  }
}

for (const k of ["ENGINEER_MODEL", "JOKER_ENGINEER_MODEL", "ENGINEER_MODEL_TIMEOUT_MS", "GEMINI_API_KEY", "GROQ_API_KEY", "GROQ_MODEL"]) saveEnv(k);

try {
  process.env.GEMINI_API_KEY = "test-key-not-real";
  process.env.GROQ_API_KEY = "test-groq-key-not-real";
  process.env.GROQ_MODEL = "test-groq-fast";

  await test("(a) ENGINEER_MODEL set -> first request targets the configured model", async () => {
    delete process.env.JOKER_ENGINEER_MODEL;
    delete process.env.ENGINEER_MODEL_TIMEOUT_MS;
    process.env.ENGINEER_MODEL = "gemini-3.6-flash";
    const mock = installFetch(() => okResponse());
    try {
      const plan = await callFreeLLM("sys", "build me");
      assert.equal(plan.slug, "ok-proj", "plan must parse");
      assert.equal(mock.calls.length, 1, "exactly one model request expected");
      assert.equal(modelFromUrl(mock.calls[0].url), "gemini-3.6-flash", "first request must target ENGINEER_MODEL");
      assert.equal(getLastFreeLLMServingModel(), "gemini:gemini-3.6-flash", "serving model must match configured");
      assert.deepEqual(getLastFreeLLMFallbacks(), [], "no fallbacks expected on success");
    } finally { mock.restore(); }
  });

  await test("(b) configured model hangs -> falls through after ENGINEER_MODEL_TIMEOUT_MS", async () => {
    delete process.env.JOKER_ENGINEER_MODEL;
    process.env.ENGINEER_MODEL = "gemini-3.6-flash";
    process.env.ENGINEER_MODEL_TIMEOUT_MS = "600";
    const t0 = Date.now();
    const mock = installFetch((url, opts, n) => {
      if (n === 1) {
        return new Promise((_resolve, reject) => {
          const fail = () => reject(new Error("The operation was aborted due to timeout"));
          opts.signal?.addEventListener("abort", fail);
          // AbortSignal.timeout's timer is unref'd, so with fetch mocked nothing
          // would keep the loop alive; this ref'd net both does and trips if the
          // real abort never comes (e.g. a regression back to the 90s timeout).
          setTimeout(fail, 3000);
        });
      }
      return okResponse();
    });
    try {
      const plan = await callFreeLLM("sys", "build me");
      const elapsed = Date.now() - t0;
      assert.ok(plan, "plan must be produced by the fallback model");
      assert.equal(mock.calls.length, 2, "expected first hang then fallback attempt");
      assert.equal(modelFromUrl(mock.calls[0].url), "gemini-3.6-flash", "first attempt must target configured model");
      assert.ok(elapsed >= 500, `short timeout must be honored (elapsed ${elapsed}ms < 500ms)`);
      assert.ok(elapsed < 2500, `fallback must not wait 90s (elapsed ${elapsed}ms)`);
      const fallbacks = getLastFreeLLMFallbacks();
      assert.deepEqual(fallbacks, [{ model: "gemini:gemini-3.6-flash", reason: "timeout" }], "hang must be recorded as timeout fallback");
      assert.equal(getLastFreeLLMServingModel(), "gemini:gemini-3.8-flash", "next model in chain must serve");
    } finally { mock.restore(); }
  });

  await test("(c) ENGINEER_MODEL unset -> old behavior (GEMINI_MODELS order, 3.8-flash first)", async () => {
    delete process.env.ENGINEER_MODEL;
    delete process.env.JOKER_ENGINEER_MODEL;
    delete process.env.ENGINEER_MODEL_TIMEOUT_MS;
    const mock = installFetch(() => okResponse());
    try {
      await callFreeLLM("sys", "build me");
      assert.equal(mock.calls.length, 1, "exactly one model request expected");
      assert.equal(modelFromUrl(mock.calls[0].url), "gemini-3.8-flash", "unset must keep GEMINI_MODELS order (3.8-flash first)");
      assert.equal(getLastFreeLLMServingModel(), "gemini:gemini-3.8-flash", "serving model must match first list entry");
      assert.deepEqual(getLastFreeLLMFallbacks(), [], "no fallbacks expected on success");
    } finally { mock.restore(); }
  });

  await test("(d) configured model rejected (high demand) -> reason recorded, fallback serves", async () => {
    delete process.env.JOKER_ENGINEER_MODEL;
    delete process.env.ENGINEER_MODEL_TIMEOUT_MS;
    process.env.ENGINEER_MODEL = "gemini-3.6-flash";
    const mock = installFetch((_url, _opts, n) => {
      if (n === 1) throw new Error("This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.");
      return okResponse();
    });
    try {
      await callFreeLLM("sys", "build me");
      const fallbacks = getLastFreeLLMFallbacks();
      assert.deepEqual(fallbacks, [{ model: "gemini:gemini-3.6-flash", reason: "high demand" }], "high-demand rejection must be classified");
      assert.equal(getLastFreeLLMServingModel(), "gemini:gemini-3.8-flash", "fallback model must serve");
    } finally { mock.restore(); }
  });

  await test("(e) e2e model-attempt assertion FAILS when the configured model was never tried", async () => {
    const CFG = "gemini-3.5-flash-lite";
    const LBL = "gemini:" + CFG;
    assert.equal(configuredModelAttempted("🧠 الموديل الفعلي: gemini:gemini-3.5-flash-lite (الوضع: auto)", CFG, LBL), true,
      "configured model serving must pass");
    assert.equal(configuredModelAttempted("🧠 الموديل الفعلي: gemini:gemini-3.8-flash (فالباك من: gemini:gemini-3.5-flash-lite (high demand)، gemini:gemini-3.6-flash (timeout))", CFG, LBL), true,
      "configured model recorded in fallbacks must pass");
    assert.equal(configuredModelAttempted("🧠 الموديل الفعلي: gemini:gemini-3.8-flash (فالباك من: gemini:gemini-3.6-flash (timeout)، gemini:gemini-3.1-flash-lite (timeout))", CFG, LBL), false,
      "configured model absent from serving AND fallbacks must FAIL");
    assert.equal(configuredModelAttempted("✅ تم بناء المشروع بنجاح", CFG, LBL), false,
      "missing model line must FAIL");
    assert.equal(configuredModelAttempted("الموديل الفعلي: gemini:gemini-3.8-flash (فالباك من: gemini:gemini-3.6-flash (timeout)) · وصف طلبك يذكر gemini-3.5-flash-lite", CFG, LBL), false,
      "configured name outside the fallback segment must not count");
  });

  await test("(f) direct edit routing prefers Groq then falls back to Gemini", async () => {
    const mock = installFetch((url) => {
      if (String(url).includes("api.groq.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }),
        };
      }
      return okResponse();
    });
    try {
      const out = await callEngineerLLM("sys", "عدل زر الحفظ في landing.html");
      assert.equal(out.model, "groq:test-groq-fast");
      assert.equal(mock.calls[0].url.includes("api.groq.com"), true);
    } finally { mock.restore(); }
  });

  await test("(g) architecture task routes to Gemini, not Groq", async () => {
    delete process.env.ENGINEER_MODEL;
    delete process.env.JOKER_ENGINEER_MODEL;
    const mock = installFetch((url) => {
      if (String(url).includes("api.groq.com")) throw new Error("Groq must not be used for architecture");
      return okResponse();
    });
    try {
      const out = await callEngineerLLM("sys", "إعادة هيكلة معمارية كاملة للنظام");
      assert.equal(out.model, "gemini-3.6-flash");
      assert.equal(mock.calls[0].url.includes("generativelanguage.googleapis.com"), true);
    } finally { mock.restore(); }
  });
} finally {
  restoreEnv();
}

console.log(`TOTAL: ${passed + failed}, FAIL: ${failed}`);
if (failed > 0) process.exit(1);
