import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSafeExternalUrl, resolveSafePath } from "../api/_guard.js";
import { getAutomationPublicHealth } from "../api/joker-automation.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function test(name, fn) {
  try {
    fn();
    console.log(`PASS | ${name}`);
  } catch (err) {
    console.error(`FAIL | ${name}`);
    throw err;
  }
}

await test("Path traversal and secret file access are blocked", () => {
  assert.throws(() => resolveSafePath(ROOT, "../.env"), /Path traversal/);
  assert.throws(() => resolveSafePath(ROOT, ".env"), /protected\/secret/);
  assert.throws(() => resolveSafePath(ROOT, "api/_guard.js"), /protected\/secret/);
});

await test("SSRF private IPv4 and IPv6 literals are rejected", async () => {
  await assert.rejects(() => assertSafeExternalUrl("http://127.0.0.1"), /blocked/);
  await assert.rejects(() => assertSafeExternalUrl("http://169.254.169.254"), /blocked/);
  await assert.rejects(() => assertSafeExternalUrl("http://[::1]"), /blocked/);
  await assert.rejects(() => assertSafeExternalUrl("http://[fc00::1]"), /blocked/);
  await assert.rejects(() => assertSafeExternalUrl("http://[fe90::1]"), /blocked/);
  await assert.rejects(() => assertSafeExternalUrl("http://[::ffff:127.0.0.1]"), /blocked/);
});

await test("Public automation health exposes liveness only", () => {
  const health = getAutomationPublicHealth();
  assert.deepEqual(Object.keys(health).sort(), ["alive", "ok", "service"]);
  assert.equal(health.alive, true);
  assert.equal(JSON.stringify(health).includes("path"), false);
  assert.equal(JSON.stringify(health).includes("stack"), false);
});

await test("Command-center preview is opaque-sandboxed and sanitized", () => {
  const html = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert.match(html, /<iframe[^>]+id="ccUnifiedFrame"[^>]+sandbox=""[^>]*>/);
  assert.match(html, /function sanitizePreviewHtml/);
  assert.match(html, /querySelectorAll\("script,iframe,object,embed,base,meta,link,form"/);
  assert.match(html, /name\.startsWith\("on"\)/);
  // sanitizePreviewHtml must be callable from both refreshLivePreview and selectDesignPreview
  // (shared outer scope), never nested inside a sibling function.
  const lines = html.split(/\r?\n/);
  const indentOf = (fnName) => {
    const line = lines.find((l) => new RegExp(`^\\s*function ${fnName}\\b`).test(l));
    assert.ok(line, `Missing function ${fnName} in command-center.html`);
    return line.match(/^\s*/)[0].length;
  };
  assert.equal(indentOf("sanitizePreviewHtml"), indentOf("refreshLivePreview"), "sanitizePreviewHtml must share scope with refreshLivePreview");
  assert.equal(indentOf("sanitizePreviewHtml"), indentOf("selectDesignPreview"), "sanitizePreviewHtml must be reachable from selectDesignPreview");
});

await test("Sensitive mr-speak handler uses centralized auth/CORS", () => {
  const source = fs.readFileSync(path.join(ROOT, "projects", "mr-speak", "api", "handler.js"), "utf8");
  assert.match(source, /verifyJokerRequest/);
  assert.doesNotMatch(source, /Access-Control-Allow-Origin["']?\s*,\s*["']\*/);
});

await test("Frontend files contain no API credentials", () => {
  const frontend = [
    fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8"),
    fs.readFileSync(path.join(ROOT, "config.js"), "utf8"),
  ].join("\n");
  assert.doesNotMatch(frontend, /\b(?:GROQ|GEMINI|ELEVENLABS|SUPABASE_SERVICE_ROLE|GOOGLE_DRIVE)_?(?:API_)?KEY\s*[:=]/i);
  assert.doesNotMatch(frontend, /\b(?:sk-[a-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})/i);
});

console.log("Security hardening tests passed!");
