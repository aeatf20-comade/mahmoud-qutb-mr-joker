import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT_DIR as ROOT } from "../api/_shared.js";
import { isLightweightOnlyEdit, runLightweightFileChecks } from "../api/_fullstack-scaffold.js";
import engineerHandler, { resolveBuildSlugCollision } from "../api/joker-engineer.js";

process.env.LOCAL_DEV_SERVER = "1";
delete process.env.VERCEL;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "joker-light-check-"));
const results = [];
const run = async (name, fn) => {
  try {
    await fn();
    results.push(`PASS | ${name}`);
  } catch (e) {
    results.push(`FAIL | ${name}: ${e.message}`);
    process.exitCode = 1;
  }
};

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
  await run("isLightweightOnlyEdit true for html/css/md/txt/svg", () => {
    assert.equal(isLightweightOnlyEdit(["index.html"]), true);
    assert.equal(isLightweightOnlyEdit(["index.html", "style.css", "README.md", "note.txt", "assets/logo.svg"]), true);
  });

  await run("isLightweightOnlyEdit false for js/mjs/json/sql", () => {
    assert.equal(isLightweightOnlyEdit(["app.js"]), false);
    assert.equal(isLightweightOnlyEdit(["index.html", "app.js"]), false);
    assert.equal(isLightweightOnlyEdit(["api/handler.js"]), false);
    assert.equal(isLightweightOnlyEdit(["data/config.json"]), false);
    assert.equal(isLightweightOnlyEdit([]), false);
  });

  await run("lightweight pass on valid HTML + CSS + SVG", () => {
    fs.writeFileSync(path.join(tmp, "index.html"), "<!doctype html><html><head><title>OK</title></head><body><h1>Hi</h1><script>const x = 1 + 2;</script></body></html>");
    fs.writeFileSync(path.join(tmp, "style.css"), "body { color: #fff; } .card { padding: 8px; }");
    fs.writeFileSync(path.join(tmp, "logo.svg"), "<svg viewBox='0 0 10 10'><circle cx='5' cy='5' r='4'/></svg>");
    const r = runLightweightFileChecks(tmp, ["index.html", "style.css", "logo.svg"], "tmp-ok");
    assert.equal(r.ok, true);
    assert.equal(r.runner, "lightweight-file-checks");
    assert.equal(r.failedCount, 0);
  });

  await run("lightweight fail on broken inline JS inside HTML", () => {
    fs.writeFileSync(path.join(tmp, "bad.html"), "<!doctype html><html><head><title>Bad</title></head><body><script>const x = ;</script></body></html>");
    const r = runLightweightFileChecks(tmp, ["bad.html"], "tmp-bad-html");
    assert.equal(r.ok, false);
    assert.ok(r.failedCount >= 1);
    assert.ok(r.logs.some((l) => l.startsWith("FAIL |") && l.includes("inline scripts syntax")));
  });

  await run("lightweight fail on unbalanced CSS braces", () => {
    fs.writeFileSync(path.join(tmp, "bad.css"), "body { color: red; .x { margin: 0; }");
    const r = runLightweightFileChecks(tmp, ["bad.css"], "tmp-bad-css");
    assert.equal(r.ok, false);
    assert.ok(r.logs.some((l) => l.startsWith("FAIL |") && l.includes("balanced braces")));
  });

  await run("D: inject_code broken HTML triggers lightweight check + rollback + HTTP 422 (no silent 502)", async () => {
    const landingPath = path.join(ROOT, "landing.html");
    const beforeHash = crypto.createHash("sha256").update(fs.readFileSync(landingPath)).digest("hex");
    const { statusCode, payload } = await callEngineerMock({
      action: "inject_code",
      slug: "main-website",
      path: "landing.html",
      code: "<div id='d-unit-broken'><script>const broken = ;</script></div>",
      instruction: "unit rollback test",
    });
    const afterHash = crypto.createHash("sha256").update(fs.readFileSync(landingPath)).digest("hex");
    assert.equal(statusCode, 422, "Expected HTTP 422 (not 502), got " + statusCode);
    assert.equal(payload?.ok, false);
    assert.equal(payload?.rolledBack, true);
    assert.equal(payload?.qa?.lightweightCheck, true);
    assert.ok(String(payload?.error || "").includes("Rollback"), "Expected Rollback in error message: " + payload?.error);
    assert.equal(afterHash, beforeHash, "landing.html SHA-256 must match exactly after rollback");
  });

  await run("D: rollback failure -> explicit 'تم التطبيق لكن الفحص فشل' (no silent 502)", async () => {
    const target = path.join(ROOT, "projects", "todo-pro", "assets", "e2e-d2-broken.html");
    if (fs.existsSync(target)) fs.unlinkSync(target);
    const realUnlink = fs.unlinkSync;
    fs.unlinkSync = () => { throw new Error("simulated unlink failure"); };
    try {
      const { statusCode, payload } = await callEngineerMock({
        action: "inject_code",
        slug: "todo-pro",
        path: "assets/e2e-d2-broken.html",
        code: "<div id='d2-broken'><script>const broken = ;</script></div>",
        instruction: "unit applied-but-failed test",
      });
      assert.equal(statusCode, 422, "Expected HTTP 422 (not silent 502), got " + statusCode);
      assert.equal(payload?.rolledBack, false, "Rollback must be reported as failed");
      assert.ok(String(payload?.error || "").includes("تم التطبيق لكن الفحص فشل"), "Expected applied-but-check-failed message: " + payload?.error);
    } finally {
      fs.unlinkSync = realUnlink;
      try { if (fs.existsSync(target)) fs.unlinkSync(target); } catch (_) {}
    }
  });

  await run("slug collision: existing slug without choice -> conflict with replace/rename options", () => {
    const r = resolveBuildSlugCollision({ slug: "todo-pro", body: {} });
    assert.equal(r.conflict, true);
    assert.equal(r.existingSlug, "todo-pro");
    assert.deepEqual(r.options, ["replace", "rename"]);
  });

  await run("slug collision: explicit replace -> same slug with replace:true", () => {
    const r = resolveBuildSlugCollision({ slug: "todo-pro", body: { slugChoice: "replace" } });
    assert.equal(r.conflict, false);
    assert.equal(r.slug, "todo-pro");
    assert.equal(r.replace, true);
  });

  await run("slug collision: explicit rename to a free name -> renamed slug", () => {
    const fresh = "lc-rename-" + Date.now().toString(36);
    const r = resolveBuildSlugCollision({ slug: "todo-pro", body: { slugChoice: "rename", slugName: fresh } });
    assert.equal(r.conflict, false);
    assert.equal(r.slug, fresh);
    assert.equal(r.renamed, true);
  });

  await run("slug collision: rename to another existing name -> still conflict with clear error", () => {
    const r = resolveBuildSlugCollision({ slug: "todo-pro", body: { slugChoice: "rename", slugName: "todo-pro" } });
    assert.equal(r.conflict, true);
    assert.equal(r.existingSlug, "todo-pro");
    assert.ok(String(r.error || "").includes("موجود أيضاً"));
  });

  await run("slug collision: non-existing slug -> no conflict", () => {
    const fresh = "lc-free-" + Date.now().toString(36);
    const r = resolveBuildSlugCollision({ slug: fresh, body: {} });
    assert.equal(r.conflict, false);
    assert.equal(r.slug, fresh);
  });

  await run("C: edit_project rejects mismatched selectedSlug vs prompt slug with HTTP 409", async () => {
    const { statusCode, payload } = await callEngineerMock({
      action: "edit_project",
      selectedSlug: "profit-engine",
      prompt: "عدّل العنوان في مشروع todo-pro إلى مرحباً",
      sync: true,
    });
    assert.equal(statusCode, 409, "Expected HTTP 409 on target project mismatch, got " + statusCode);
    assert.equal(payload?.ok, false);
    assert.ok(String(payload?.error || "").includes("profit-engine") && String(payload?.error || "").includes("todo-pro"));
  });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

for (const line of results) console.log(line);
console.log(`TOTAL: ${results.length}, FAIL: ${results.filter((l) => l.startsWith("FAIL")).length}`);
