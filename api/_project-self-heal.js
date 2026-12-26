// ============================================================================
// 🛠️ Mr. Joker Project Self-Healing Harness — api/_project-self-heal.js
// Runs real smoke tests across all projects/<slug> and deterministically repairs
// broken handlers, missing Supabase RLS/index/policy, and duplicated exports.
// Every overwrite is backed up to .engineer-backups/<slug>-<timestamp>/.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT_DIR, nodeCheck } from "./_shared.js";
import {
  buildDefaultApiHandlerJs,
  buildDefaultSupabaseSchemaSql,
  runProjectSmokeTests,
} from "./_fullstack-scaffold.js";
import { publishLiveEvent } from "./joker-hub.js";

function backupFile(projectDir, rel, slug) {
  const src = path.join(projectDir, rel);
  if (!fs.existsSync(src)) return "";
  const backupRoot = path.join(ROOT_DIR, ".engineer-backups", `${slug}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`);
  const dest = path.join(backupRoot, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return path.relative(ROOT_DIR, dest).replace(/\\/g, "/");
}

/**
 * Remove later duplicate `export function <name>` blocks (keeps the first definition).
 * Uses brace counting so only the duplicate function body is removed.
 */
function dedupeExportedFunctions(source) {
  const lines = String(source || "").split(/\r?\n/);
  const seen = new Set();
  const out = [];
  let i = 0;
  let removed = 0;
  while (i < lines.length) {
    const m = lines[i].match(/^export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)\b/);
    if (!m) {
      out.push(lines[i]);
      i++;
      continue;
    }
    const name = m[1];
    // Find end of function block by counting braces from declaration line.
    let depth = 0;
    let end = i;
    let started = false;
    for (let j = i; j < lines.length; j++) {
      for (const ch of lines[j]) {
        if (ch === "{") { depth++; started = true; }
        else if (ch === "}") depth--;
      }
      end = j;
      if (started && depth <= 0) break;
    }
    if (seen.has(name)) {
      removed++;
      // Skip trailing blank lines attached to duplicate block.
      let next = end + 1;
      while (next < lines.length && !lines[next].trim()) next++;
      i = next;
      continue;
    }
    seen.add(name);
    for (let j = i; j <= end; j++) out.push(lines[j]);
    i = end + 1;
  }
  return { text: out.join("\n"), removed };
}

function fixDuplicateExports(projectDir, slug, repairs) {
  const walk = (dir, prefix = "") => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (["node_modules", ".git", "dist"].includes(entry.name)) continue;
        walk(path.join(dir, entry.name), rel);
      } else if (/\.(js|mjs)$/i.test(entry.name)) {
        const full = path.join(dir, entry.name);
        if (nodeCheck(full)) continue;
        const source = fs.readFileSync(full, "utf8");
        const fixed = dedupeExportedFunctions(source);
        if (fixed.removed > 0) {
          const backup = backupFile(projectDir, rel, slug);
          fs.writeFileSync(full, fixed.text, "utf8");
          if (nodeCheck(full)) {
            repairs.push({ type: "dedupe_exports", file: rel, removed: fixed.removed, backup });
          } else if (backup) {
            // Restore if the heuristic did not resolve the syntax error.
            fs.copyFileSync(path.join(ROOT_DIR, backup), full);
          }
        }
      }
    }
  };
  walk(projectDir);
}

export function healProject(projectDir, slug, { applyFixes = true } = {}) {
  const repairs = [];
  if (applyFixes) fixDuplicateExports(projectDir, slug, repairs);
  let report = runProjectSmokeTests(projectDir, slug);
  const logs = report.logs || [];

  if (applyFixes && !report.ok) {
    const handlerFailed = logs.some((l) => /Backend API handler.*failed|api\/handler\.js/i.test(l));
    if (handlerFailed) {
      const backup = backupFile(projectDir, "api/handler.js", slug);
      fs.mkdirSync(path.join(projectDir, "api"), { recursive: true });
      fs.writeFileSync(path.join(projectDir, "api", "handler.js"), buildDefaultApiHandlerJs(slug, slug), "utf8");
      repairs.push({ type: "restore_handler", file: "api/handler.js", backup });
      report = runProjectSmokeTests(projectDir, slug);
    }
    const schemaFailed = (report.logs || []).some((l) => /RLS not enabled|Missing RLS policy|Missing index/i.test(l));
    if (schemaFailed) {
      const backup = backupFile(projectDir, "supabase/schema.sql", slug);
      fs.mkdirSync(path.join(projectDir, "supabase"), { recursive: true });
      fs.writeFileSync(path.join(projectDir, "supabase", "schema.sql"), buildDefaultSupabaseSchemaSql(slug, slug), "utf8");
      repairs.push({ type: "restore_schema", file: "supabase/schema.sql", backup });
      report = runProjectSmokeTests(projectDir, slug);
    }
  }
  return {
    slug,
    ok: Boolean(report.ok),
    passedCount: Number(report.passedCount || 0),
    failedCount: Number(report.failedCount || 0),
    repaired: repairs,
    logs: (report.logs || []).slice(-12),
  };
}

function getCiDir() {
  const base = process.env.JOKER_STORAGE_DIR
    ? path.resolve(process.env.JOKER_STORAGE_DIR)
    : path.join(ROOT_DIR, ".joker");
  return path.join(base, "ci");
}

export function runAllProjectsHealth({ applyFixes = true } = {}) {
  const projectsDir = path.join(ROOT_DIR, "projects");
  if (!fs.existsSync(projectsDir)) {
    return { ok: true, total: 0, healthy: 0, repaired: 0, failed: 0, projects: [] };
  }
  const slugs = fs.readdirSync(projectsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(projectsDir, d.name, "tests", "smoke.test.mjs")))
    .map((d) => d.name)
    .sort();
  const results = [];
  for (const slug of slugs) {
    results.push(healProject(path.join(projectsDir, slug), slug, { applyFixes }));
  }
  const healthy = results.filter((r) => r.ok).length;
  const repaired = results.filter((r) => r.repaired.length).length;
  const failed = results.length - healthy;
  const summary = {
    checkedAt: new Date().toISOString(),
    ok: failed === 0,
    total: results.length,
    healthy,
    repaired,
    failed,
    projects: results,
  };
  const dir = getCiDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "projects-health.json"), JSON.stringify(summary, null, 2), "utf8");
  if (repaired > 0) {
    try {
      publishLiveEvent(
        "live_step",
        { phase: "projects_self_healed", repaired, title: `🛠️ إصلاح ذاتي لـ ${repaired} مشروع فرعي` },
        { source: "joker-project-self-heal" }
      );
    } catch (_) {}
  }
  return summary;
}
