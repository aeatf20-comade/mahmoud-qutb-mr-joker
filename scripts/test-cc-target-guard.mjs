// Regression: edit target-project guard (cc-edit-target-guard.js + server-side 409 guard).
// - Pure gate logic: a clear mention of a non-active project yields a two-button
//   choice instead of a rejection or a silent edit; no mention / active mention proceeds.
// - Real handler calls: explicit conflict without a choice returns 409 and executes
//   nothing; a confirmed choice or an unmentioned prompt proceeds to the edit path.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import "../cc-edit-target-guard.js"; // classic-script/ESM hybrid — sets globalThis.CcEditTargetGuard

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const G = globalThis.CcEditTargetGuard;
assert(G && typeof G.decideEditTargetGate === "function" && typeof G.detectMentionedProjectSlug === "function", "cc-edit-target-guard.js must expose the guard on globalThis");

const results = [];
const run = async (name, fn) => {
  try {
    await fn();
    results.push("PASS | " + name);
  } catch (e) {
    results.push("FAIL | " + name + ": " + (e?.message || e));
    process.exitCode = 1;
  }
};

const KNOWN = [
  { slug: "test-in", name: "test-in" },
  { slug: "main-website", name: "main-website" },
  { slug: "notes-pro", name: "notes-pro" },
  { slug: "notes-pro-7nsh", name: "notes-pro-7nsh" },
];

await run("gate: after build (active=test-in), edit mentioning landing.html -> choice main-website vs test-in", () => {
  const gate = G.decideEditTargetGate("غيّر عنوان الصفحة في landing.html إلى: أهلاً بك", "test-in", KNOWN);
  assert.equal(gate.status, "choice");
  assert.equal(gate.mentionedSlug, "main-website");
  assert.equal(gate.activeSlug, "test-in");
  assert.ok(gate.message.includes("main-website") && gate.message.includes("test-in"));
});

await run("gate: prompt with no project mention -> proceed on active project (current behavior)", () => {
  const gate = G.decideEditTargetGate("غيّر لون الخلفية إلى الأزرق الداكن", "test-in", KNOWN);
  assert.equal(gate.status, "proceed");
  assert.equal(gate.slug, "test-in");
});

await run("gate: prompt mentioning the active project -> proceed", () => {
  const gate = G.decideEditTargetGate("عدّل مشروع test-in: أضف زر مشاركة", "test-in", KNOWN);
  assert.equal(gate.status, "proceed");
  assert.equal(gate.slug, "test-in");
});

await run("gate: explicit alias (الصفحة الرئيسية) and projects/<slug> path both trigger choice", () => {
  assert.equal(G.decideEditTargetGate("عدّل الصفحة الرئيسية وأضف قسماً جديداً", "test-in", KNOWN).mentionedSlug, "main-website");
  assert.equal(G.decideEditTargetGate("عدّل projects/test-in/index.html", "notes-pro", KNOWN).mentionedSlug, "test-in");
  assert.equal(G.detectMentionedProjectSlug("عدّل مشروع notes-pro-7nsh", KNOWN), "notes-pro-7nsh");
});

await run("gate: no false positive on hyphenated compound like landing-page or unrelated words", () => {
  const gate = G.decideEditTargetGate("عدّل تصميم landing-page الخاص بالمشروع", "test-in", KNOWN);
  assert.equal(gate.status, "proceed");
  assert.equal(gate.slug, "test-in");
});

await run("command-center wiring: two-button target choice bubble, no old rejection text", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert.ok(/src="\/cc-edit-target-guard\.js(?:\?[^"]*)?"/.test(cc), "guard script not wired into command-center");
  assert.ok(cc.includes("decideEditTargetGate"), "verifyTargetProjectBeforeEdit must use CcEditTargetGuard");
  assert.ok(cc.includes("renderTargetChoiceBubble") && cc.includes('data-target-choice'), "choice bubble renderer missing");
  assert.ok(cc.includes("ccTargetChoiceMentionedBtn") && cc.includes("ccTargetChoiceActiveBtn"), "choice buttons missing");
  assert.ok(cc.includes("targetChoiceConfirmed"), "confirmed choice flag not sent to server");
  assert.ok(!cc.includes("تم رفض التعديل"), "old explicit rejection bubble must be gone");
});

// ---- Server-side handler checks (unreachable local upstream so any LLM call fails fast) ----
const ctxPath = path.join(ROOT, "project-context.json");
const origCtx = fs.existsSync(ctxPath) ? fs.readFileSync(ctxPath, "utf8") : null;
const landingPath = path.join(ROOT, "landing.html");
const landingBefore = fs.readFileSync(landingPath, "utf8");
const landingHash = crypto.createHash("sha256").update(landingBefore).digest("hex");
const backupsDir = path.join(ROOT, ".engineer-backups");
const backupsList = () => (fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).sort() : []);
const backupsBefore = backupsList();
const probeSlug = "tg-probe-" + Date.now().toString(36).slice(-5);
const probeDir = path.join(ROOT, "projects", probeSlug);
fs.mkdirSync(probeDir, { recursive: true });
const probeHtml = "<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>Probe</title></head><body><h1>Probe</h1></body></html>";
fs.writeFileSync(path.join(probeDir, "index.html"), probeHtml, "utf8");
fs.writeFileSync(path.join(probeDir, "style.css"), "body { color: #fff; }", "utf8");

process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;
process.env.GEMINI_API_KEY = "test-dummy-key-not-real";
delete process.env.GOOGLE_API_KEY;
delete process.env.GEMINI_API_KEY_2;
delete process.env.GEMINI_API_KEY_3;
delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
process.env.GEMINI_API_BASE_URL = "http://127.0.0.1:9";
process.env.OLLAMA_URL = "http://127.0.0.1:9";
process.env.ENGINEER_MODEL = "gemini-fake-guard-test";

let engineerHandler = null;
try {
  ({ default: engineerHandler } = await import("../api/joker-engineer.js"));
} catch (e) {
  results.push("FAIL | import api/joker-engineer.js: " + (e?.message || e));
  process.exitCode = 1;
}

function callEngineerMock(body) {
  let statusCode = 200;
  let payload = null;
  const req = {
    method: "POST",
    url: "/api/joker-engineer",
    headers: { host: "localhost:3000", "content-type": "application/json" },
    socket: { remoteAddress: "127.0.0.1" },
    body,
  };
  const res = {
    setHeader() {},
    writeHead(c) { statusCode = c; },
    status(c) { statusCode = c; return this; },
    json(o) { payload = o; return this; },
    write() {},
    end() {},
  };
  return engineerHandler(req, res).then(() => ({ statusCode, payload }));
}

try {
  if (engineerHandler) {
    await run("server: explicit conflict (landing.html vs selected probe project) without choice -> 409 and nothing executed", async () => {
      const t0 = Date.now();
      const { statusCode, payload } = await callEngineerMock({
        action: "edit_project",
        selectedSlug: probeSlug,
        prompt: "غيّر عنوان الصفحة في landing.html إلى: أهلاً بك",
        sync: true,
      });
      const ms = Date.now() - t0;
      assert.equal(statusCode, 409, "expected 409, got " + statusCode + " " + JSON.stringify(payload).slice(0, 200));
      assert.equal(payload?.ok, false);
      assert.equal(payload?.mentionedSlug, "main-website");
      assert.equal(payload?.selectedSlug, probeSlug);
      assert.ok(String(payload?.error || "").includes("تعارض في اسم المشروع"));
      assert.equal(crypto.createHash("sha256").update(fs.readFileSync(landingPath, "utf8")).digest("hex"), landingHash, "landing.html must stay untouched");
      assert.equal(fs.readFileSync(path.join(probeDir, "index.html"), "utf8"), probeHtml, "selected project must stay untouched");
      assert.deepEqual(backupsList(), backupsBefore, "no backup dir must be created on conflict");
      assert.ok(ms < 5000, "conflict must return before any LLM call (took " + ms + "ms)");
      console.log("      conflict response in " + ms + "ms; landing.html sha256 unchanged; backups unchanged");
    });

    await run("server: same prompt with targetChoiceConfirmed=true -> no 409 (choice honored, edit path reached)", async () => {
      const { statusCode, payload } = await callEngineerMock({
        action: "edit_project",
        selectedSlug: probeSlug,
        targetChoiceConfirmed: true,
        prompt: "غيّر عنوان الصفحة في landing.html إلى: أهلاً بك",
        sync: true,
      });
      assert.notEqual(statusCode, 409, "confirmed choice must not return 409");
      assert.equal(statusCode, 502, "with unreachable upstream the edit must fail at LLM stage: " + statusCode + " " + JSON.stringify(payload).slice(0, 200));
      assert.ok(!String(payload?.error || "").includes("تعارض"), "must not be a conflict error");
      assert.equal(crypto.createHash("sha256").update(fs.readFileSync(landingPath, "utf8")).digest("hex"), landingHash, "landing.html must stay untouched (chosen target was probe project)");
      assert.deepEqual(backupsList(), backupsBefore, "no backup dir on failed LLM call");
    });

    await run("server: prompt with no project mention -> current behavior (no 409, edit path on selected project)", async () => {
      const { statusCode, payload } = await callEngineerMock({
        action: "edit_project",
        selectedSlug: probeSlug,
        prompt: "غيّر لون الخلفية إلى الأزرق الداكن",
        sync: true,
      });
      assert.notEqual(statusCode, 409, "no mention must never trigger 409");
      assert.equal(statusCode, 502, "expected LLM-stage failure with unreachable upstream: " + statusCode + " " + JSON.stringify(payload).slice(0, 200));
    });
  }
} finally {
  try { fs.rmSync(probeDir, { recursive: true, force: true }); } catch (_) {}
  try { fs.rmSync(path.join(ROOT, "exports", probeSlug + ".zip"), { force: true }); } catch (_) {}
  if (origCtx !== null) { try { fs.writeFileSync(ctxPath, origCtx, "utf8"); } catch (_) {} }
  for (const b of backupsList()) {
    if (!backupsBefore.includes(b)) { try { fs.rmSync(path.join(backupsDir, b), { recursive: true, force: true }); } catch (_) {} }
  }
}

for (const line of results) console.log(line);
console.log(`TOTAL: ${results.length}, FAIL: ${results.filter((l) => l.startsWith("FAIL")).length}`);
