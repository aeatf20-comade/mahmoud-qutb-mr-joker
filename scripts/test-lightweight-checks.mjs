import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isLightweightOnlyEdit, runLightweightFileChecks } from "../api/_fullstack-scaffold.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "joker-light-check-"));
const results = [];
const run = (name, fn) => {
  try {
    fn();
    results.push(`PASS | ${name}`);
  } catch (e) {
    results.push(`FAIL | ${name}: ${e.message}`);
    process.exitCode = 1;
  }
};

try {
  run("isLightweightOnlyEdit true for html/css/md/txt/svg", () => {
    assert.equal(isLightweightOnlyEdit(["index.html"]), true);
    assert.equal(isLightweightOnlyEdit(["index.html", "style.css", "README.md", "note.txt", "assets/logo.svg"]), true);
  });

  run("isLightweightOnlyEdit false for js/mjs/json/sql", () => {
    assert.equal(isLightweightOnlyEdit(["app.js"]), false);
    assert.equal(isLightweightOnlyEdit(["index.html", "app.js"]), false);
    assert.equal(isLightweightOnlyEdit(["api/handler.js"]), false);
    assert.equal(isLightweightOnlyEdit(["data/config.json"]), false);
    assert.equal(isLightweightOnlyEdit([]), false);
  });

  run("lightweight pass on valid HTML + CSS + SVG", () => {
    fs.writeFileSync(path.join(tmp, "index.html"), "<!doctype html><html><head><title>OK</title></head><body><h1>Hi</h1><script>const x = 1 + 2;</script></body></html>");
    fs.writeFileSync(path.join(tmp, "style.css"), "body { color: #fff; } .card { padding: 8px; }");
    fs.writeFileSync(path.join(tmp, "logo.svg"), "<svg viewBox='0 0 10 10'><circle cx='5' cy='5' r='4'/></svg>");
    const r = runLightweightFileChecks(tmp, ["index.html", "style.css", "logo.svg"], "tmp-ok");
    assert.equal(r.ok, true);
    assert.equal(r.runner, "lightweight-file-checks");
    assert.equal(r.failedCount, 0);
  });

  run("lightweight fail on broken inline JS inside HTML", () => {
    fs.writeFileSync(path.join(tmp, "bad.html"), "<!doctype html><html><head><title>Bad</title></head><body><script>const x = ;</script></body></html>");
    const r = runLightweightFileChecks(tmp, ["bad.html"], "tmp-bad-html");
    assert.equal(r.ok, false);
    assert.ok(r.failedCount >= 1);
    assert.ok(r.logs.some((l) => l.startsWith("FAIL |") && l.includes("inline scripts syntax")));
  });

  run("lightweight fail on unbalanced CSS braces", () => {
    fs.writeFileSync(path.join(tmp, "bad.css"), "body { color: red; .x { margin: 0; }");
    const r = runLightweightFileChecks(tmp, ["bad.css"], "tmp-bad-css");
    assert.equal(r.ok, false);
    assert.ok(r.logs.some((l) => l.startsWith("FAIL |") && l.includes("balanced braces")));
  });

  run("rollback restores original file after failed lightweight check", () => {
    const target = path.join(tmp, "page.html");
    const backup = path.join(tmp, "page.html.bak");
    const original = "<!doctype html><html><head><title>Original</title></head><body>Safe</body></html>";
    fs.writeFileSync(target, original);
    fs.copyFileSync(target, backup);
    // Simulate broken edit
    fs.writeFileSync(target, "<!doctype html><html><head><title>Broken</title></head><body><script>function(</script></body></html>");
    const r = runLightweightFileChecks(tmp, ["page.html"], "tmp-rb");
    assert.equal(r.ok, false);
    // Rollback
    fs.copyFileSync(backup, target);
    assert.equal(fs.readFileSync(target, "utf8"), original);
  });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

for (const line of results) console.log(line);
console.log(`TOTAL: ${results.length}, FAIL: ${results.filter((l) => l.startsWith("FAIL")).length}`);
