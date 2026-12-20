import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT_DIR as ROOT } from "../api/_shared.js";
import { ensureFullStackFiles, buildDefaultApiHandlerJs, buildDefaultSupabaseSchemaSql, runProjectSmokeTests } from "../api/_fullstack-scaffold.js";
import { executeBuildProject } from "../api/joker-engineer.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "joker-handler-repair-"));
const ctxPath = path.join(ROOT, "project-context.json");
const origCtx = fs.existsSync(ctxPath) ? fs.readFileSync(ctxPath, "utf8") : null;
const createdSlugs = [];

try {
  // 1) Broken LLM handler.js fails smoke tests, and repaired handler.js passes 5/5
  const filesMap = {
    "index.html": "<!doctype html><html><head><title>Repair Test</title></head><body><h1>Test</h1></body></html>",
    "style.css": "body { color: #fff; }",
    "app.js": "console.log('ok');",
    "api/handler.js": "export default async function handler(req, res) { return res.status(200).json({ status: 'success' }); }",
  };
  ensureFullStackFiles(filesMap, { slug: "repair-test", projectName: "Repair Test", brief: "Regression test" });
  for (const [rel, content] of Object.entries(filesMap)) {
    const full = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, String(content), "utf8");
  }
  const before = runProjectSmokeTests(tmp, "repair-test");
  assert.equal(before.ok, false, "Broken handler.js must fail smoke tests");
  console.log("PASS | broken api/handler.js fails smoke tests");

  fs.writeFileSync(path.join(tmp, "api", "handler.js"), buildDefaultApiHandlerJs("repair-test", "Repair Test"), "utf8");
  const after = runProjectSmokeTests(tmp, "repair-test");
  assert.equal(after.ok, true, "Repaired handler.js must pass smoke tests: " + (after.logs || []).join("; "));
  console.log("PASS | repaired api/handler.js passes smoke tests (" + after.passedCount + " passed, " + after.failedCount + " failed)");

  // 2) Broken supabase/schema.sql (missing RLS) fails smoke tests, proving gate is not tied only to handler.js
  fs.writeFileSync(path.join(tmp, "supabase", "schema.sql"), "create table notes (id int primary key, title text);", "utf8");
  const badSql = runProjectSmokeTests(tmp, "repair-test");
  assert.equal(badSql.ok, false, "Schema without RLS must fail smoke tests");
  console.log("PASS | broken supabase/schema.sql (missing RLS) fails smoke tests");

  fs.writeFileSync(path.join(tmp, "supabase", "schema.sql"), buildDefaultSupabaseSchemaSql("repair-test", "Repair Test"), "utf8");
  const fixedSql = runProjectSmokeTests(tmp, "repair-test");
  assert.equal(fixedSql.ok, true, "Repaired schema.sql must pass smoke tests");
  console.log("PASS | repaired supabase/schema.sql passes smoke tests");

  // 3) Full executeBuildProject regression with mock LLM writing broken handler.js + broken schema.sql -> auto-repaired -> ok=true
  const slugOk = "mock-repair-ok-" + Date.now().toString(36).slice(-4);
  createdSlugs.push(slugOk);
  const emittedEvents = [];
  const resRepaired = await executeBuildProject({
    body: { projectName: slugOk },
    prompt: "ابنِ مشروع اختبار إصلاح تلقائي",
    emit: (ev) => emittedEvents.push(ev),
    llmRunner: async () => ({
      slug: slugOk,
      projectName: "Mock Repair App",
      domain: "custom",
      files: {
        "index.html": "<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>Mock App</title><link rel='stylesheet' href='style.css'></head><body><h1 id='hdr'>مرحباً</h1><script src='app.js'></script></body></html>",
        "style.css": "body { background: #0b0d12; color: #f8fafc; }",
        "app.js": "document.addEventListener('DOMContentLoaded', () => { const h = document.getElementById('hdr'); const items = JSON.parse(localStorage.getItem('mock_items_v1') || '[]'); function render() { if (h) h.textContent = 'العناصر المحفوظة: ' + items.length; } function addItem(title) { items.push({ id: Date.now(), title }); localStorage.setItem('mock_items_v1', JSON.stringify(items)); render(); } window.addItem = addItem; render(); });",
        "api/handler.js": "export default async function handler(req, res) { return res.status(200).json({ status: 'broken' }); }",
        "supabase/schema.sql": "create table items (id int);",
      },
    }),
  });
  if (resRepaired.payload?.slug && !createdSlugs.includes(resRepaired.payload.slug)) createdSlugs.push(resRepaired.payload.slug);
  assert.equal(resRepaired.status, 200, "Auto-repaired build must return 200: " + JSON.stringify(resRepaired.payload?.qa));
  assert.equal(resRepaired.payload.ok, true, "Auto-repaired build must set ok=true");
  assert.equal(resRepaired.payload.qa.testReport.ok, true, "Auto-repaired build testReport must pass");
  assert.ok(emittedEvents.some((e) => e.event === "model_serving"), "model_serving event must be emitted during build");
  assert.ok("model" in resRepaired.payload && "modelMode" in resRepaired.payload, "build payload must record model + modelMode");
  console.log("PASS | executeBuildProject with mock broken handler.js + schema.sql auto-repairs and passes 5/5 (+ model_serving recorded)");

  // 4) Full executeBuildProject regression with unrepairable failing test (non-handler/non-template failure) -> MUST return ok=false (422)
  const slugFail = "mock-repair-fail-" + Date.now().toString(36).slice(-4);
  createdSlugs.push(slugFail);
  const resUnrepaired = await executeBuildProject({
    body: { projectName: slugFail },
    prompt: "ابنِ مشروع اختبار بوابة الفشل العام",
    emit: () => {},
    llmRunner: async () => ({
      slug: slugFail,
      projectName: "Mock Unrepaired Fail App",
      domain: "custom",
      files: {
        "index.html": "<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>Fail App</title><link rel='stylesheet' href='style.css'></head><body><h1 id='hdr'>اختبار</h1><script src='app.js'></script></body></html>",
        "style.css": "body { color: #fff; }",
        "app.js": "document.addEventListener('DOMContentLoaded', () => { const h = document.getElementById('hdr'); const items = JSON.parse(localStorage.getItem('mock_items_v1') || '[]'); function render() { if (h) h.textContent = 'العناصر المحفوظة: ' + items.length; } function addItem(title) { items.push({ id: Date.now(), title }); localStorage.setItem('mock_items_v1', JSON.stringify(items)); render(); } window.addItem = addItem; render(); });",
        "tests/smoke.test.mjs": "console.error('FAIL | Custom domain invariant: missing required business logic'); process.exit(1);",
      },
    }),
  });
  if (resUnrepaired.payload?.slug && !createdSlugs.includes(resUnrepaired.payload.slug)) createdSlugs.push(resUnrepaired.payload.slug);
  assert.equal(resUnrepaired.payload.ok, false, "Build with failing smoke test MUST NOT return ok=true");
  assert.equal(resUnrepaired.status, 422, "Build with failing smoke test must return 422 (not 200 or silent 502)");
  assert.ok(String(resUnrepaired.payload.message || "").includes("❌"), "Failure message must include ❌ banner");
  console.log("PASS | executeBuildProject with unrepairable failing check returns ok=false (422) with ❌ reason");

  // 5) Build into an existing project slug without an explicit choice -> 409 slugConflict, existing dir untouched (no silent suffix)
  const todoDir = path.join(ROOT, "projects", "todo-pro");
  const todoHtml = path.join(todoDir, "index.html");
  const todoHash = fs.readFileSync(todoHtml, "utf8");
  const resConflict = await executeBuildProject({
    body: { projectName: "todo-pro" },
    prompt: "ابنِ مشروع بنفس اسم todo-pro",
    emit: () => {},
    llmRunner: async () => ({ slug: "todo-pro", projectName: "Todo Pro", domain: "custom", files: {} }),
  });
  assert.equal(resConflict.status, 409, "Existing slug without choice must return 409: " + JSON.stringify(resConflict.payload));
  assert.equal(resConflict.payload.slugConflict, true, "Conflict payload must set slugConflict=true");
  assert.equal(resConflict.payload.existingSlug, "todo-pro", "Conflict payload must name the existing slug");
  assert.deepEqual(resConflict.payload.options, ["replace", "rename"], "Conflict payload must offer replace/rename options");
  assert.equal(fs.readFileSync(todoHtml, "utf8"), todoHash, "Existing todo-pro/index.html must remain untouched on conflict");
  console.log("PASS | executeBuildProject on existing slug returns 409 slugConflict with options, existing project untouched");

  // 6) Explicit rename choice builds under the new slug; existing project stays untouched
  const renameSlug = "rename-e2e-" + Date.now().toString(36);
  const resRename = await executeBuildProject({
    body: { projectName: "todo-pro", slugChoice: "rename", slugName: renameSlug },
    prompt: "ابنِ مشروع باسم جديد عبر خيار إعادة التسمية",
    emit: () => {},
    llmRunner: async () => ({
      slug: "todo-pro",
      projectName: "Renamed Build",
      domain: "custom",
      files: {
        "index.html": "<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>Renamed</title><link rel='stylesheet' href='style.css'></head><body><h1 id='hdr'>مرحباً</h1><script src='app.js'></script></body></html>",
        "style.css": "body { background: #0b0d12; color: #f8fafc; }",
        "app.js": "document.addEventListener('DOMContentLoaded', () => { const h = document.getElementById('hdr'); const items = JSON.parse(localStorage.getItem('rn_items_v1') || '[]'); function render() { if (h) h.textContent = 'العناصر: ' + items.length; } function addItem(t) { items.push({ id: Date.now(), title: t }); localStorage.setItem('rn_items_v1', JSON.stringify(items)); render(); } window.addItem = addItem; render(); });",
        "api/handler.js": "export default async function handler(req, res) { return res.status(200).json({ status: 'broken' }); }",
        "supabase/schema.sql": "create table items (id int);",
      },
    }),
  });
  if (resRename.payload?.slug && !createdSlugs.includes(resRename.payload.slug)) createdSlugs.push(resRename.payload.slug);
  assert.equal(resRename.status, 200, "Rename-choice build must succeed: " + JSON.stringify(resRename.payload?.error || resRename.payload?.qa));
  assert.equal(resRename.payload.slug, renameSlug, "Renamed build must use the chosen slug, got " + resRename.payload.slug);
  assert.equal(fs.readFileSync(todoHtml, "utf8"), todoHash, "Existing todo-pro/index.html must remain untouched after rename build");
  console.log("PASS | explicit slugChoice=rename builds under the new slug, original project untouched");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const s of createdSlugs) {
    fs.rmSync(path.join(ROOT, "projects", s), { recursive: true, force: true });
    fs.rmSync(path.join(ROOT, "exports", `${s}.zip`), { force: true });
  }
  if (origCtx !== null) fs.writeFileSync(ctxPath, origCtx, "utf8");
}
