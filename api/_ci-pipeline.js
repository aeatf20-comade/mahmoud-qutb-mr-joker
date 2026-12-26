// ============================================================================
// 🚀 Mr. Joker CI/CD Pipeline — api/_ci-pipeline.js
// Deterministic, allowlisted stages: preflight -> unit -> security -> e2e -> build -> deploy
// No shell interpolation, no arbitrary commands, deploy strictly gated by env.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { ROOT_DIR } from "./_shared.js";
import { publishLiveEvent } from "./joker-hub.js";
import { runAllProjectsHealth } from "./_project-self-heal.js";

export const CI_STAGES = ["preflight", "unit", "security", "projects", "e2e", "build", "deploy"];
const MAX_HISTORY = 30;
const STAGE_TIMEOUT_MS = {
  preflight: 60 * 1000,
  unit: 6 * 60 * 1000,
  security: 2 * 60 * 1000,
  projects: 6 * 60 * 1000,
  e2e: 6 * 60 * 1000,
  build: 60 * 1000,
  deploy: 10 * 60 * 1000,
};

function getCiDir() {
  const base = process.env.JOKER_STORAGE_DIR
    ? path.resolve(process.env.JOKER_STORAGE_DIR)
    : path.join(ROOT_DIR, ".joker");
  return path.join(base, "ci");
}

function resolveNodeToolCli(tool) {
  const cliPath = path.join(
    path.dirname(process.execPath),
    "node_modules", "npm", "bin", `${tool}-cli.js`
  );
  return fs.existsSync(cliPath) ? { bin: process.execPath, prefix: [cliPath] } : { bin: tool, prefix: [] };
}

function runCommand(bin, args, timeoutMs) {
  const started = Date.now();
  try {
    const stdout = execFileSync(bin, args, {
      cwd: ROOT_DIR,
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      env: { ...process.env, CI: "1", LOCAL_DEV_SERVER: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, exitCode: 0, durationMs: Date.now() - started, output: String(stdout || "").trim().slice(-6000) };
  } catch (err) {
    const output = [String(err?.stdout || ""), String(err?.stderr || err?.message || "")].join("\n").trim().slice(-6000);
    return { ok: false, exitCode: typeof err?.status === "number" ? err.status : 1, durationMs: Date.now() - started, output };
  }
}

function stagePreflight() {
  const dirs = ["api", "scripts"];
  const files = [];
  for (const dir of dirs) {
    const fullDir = path.join(ROOT_DIR, dir);
    if (!fs.existsSync(fullDir)) continue;
    for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (dir === "api" && entry.name.endsWith(".js")) files.push(`${dir}/${entry.name}`);
      if (dir === "scripts" && entry.name.endsWith(".mjs")) files.push(`${dir}/${entry.name}`);
    }
  }
  const syntaxFiles = files.filter((f) => !f.endsWith(".test.mjs"));
  let checked = 0;
  const failures = [];
  for (const rel of syntaxFiles) {
    const r = runCommand(process.execPath, ["--check", path.join(ROOT_DIR, rel)], 15000);
    checked++;
    if (!r.ok) failures.push({ file: rel, output: r.output });
  }
  return {
    ok: failures.length === 0,
    data: { checked, failures: failures.slice(0, 10) },
    summaryAr: failures.length === 0
      ? `فحص الصياغة سليم (${checked}/${checked} ملف)`
      : `أخطاء صياغة في ${failures.length} ملف: ${failures.map((f) => f.file).join(", ")}`,
  };
}

function stageUnit() {
  const tool = resolveNodeToolCli("npm");
  const r = runCommand(tool.bin, [...tool.prefix, "test", "--silent"], STAGE_TIMEOUT_MS.unit);
  const passCount = (r.output.match(/^PASS\s*\|/gm) || []).length;
  return {
    ok: r.ok,
    data: { passCount, exitCode: r.exitCode, tail: r.output.slice(-2500) },
    summaryAr: r.ok ? `اختبارات الوحدة ناجحة (${passCount} فحص PASS · exit=0)` : `فشلت اختبارات الوحدة (exit=${r.exitCode})`,
  };
}

function stageSecurity() {
  const r = runCommand(process.execPath, ["scripts/test-security-hardening.mjs"], STAGE_TIMEOUT_MS.security);
  return {
    ok: r.ok,
    data: { tail: r.output.slice(-2000), exitCode: r.exitCode },
    summaryAr: r.ok ? "فحص الأمان (SSRF / Path Traversal / الأسرار) ناجح" : "فشل فحص الأمان",
  };
}

function stageProjects() {
  const summary = runAllProjectsHealth({ applyFixes: process.env.JOKER_CI_SELF_HEAL !== "0" });
  return {
    ok: summary.ok,
    data: {
      total: summary.total,
      healthy: summary.healthy,
      repaired: summary.repaired,
      failed: summary.failed,
      broken: summary.projects.filter((p) => !p.ok).map((p) => p.slug),
    },
    summaryAr: `فحص وإصلاح المشاريع الفرعية: ${summary.healthy}/${summary.total} سليم · ${summary.repaired} أُصلح ذاتياً`,
  };
}

function stageE2e() {
  const r = runCommand(process.execPath, ["scripts/e2e/e2e-minimal.mjs"], STAGE_TIMEOUT_MS.e2e);
  return {
    ok: r.ok,
    data: { tail: r.output.slice(-2000), exitCode: r.exitCode },
    summaryAr: r.ok ? "اختبار E2E الأساسي ناجح" : `فشل اختبار E2E (exit=${r.exitCode})`,
  };
}

function stageBuild() {
  const manifestFiles = [
    "package.json", "vercel.json", "dev-server.mjs",
    "command-center.html", "index.html", "crm.html",
    "api/joker-automation.js", "api/_joker-agent-loop.js", "api/_ci-pipeline.js", "api/_crm-automation.js",
  ];
  const files = [];
  for (const rel of manifestFiles) {
    const full = path.join(ROOT_DIR, rel);
    if (!fs.existsSync(full)) return { ok: false, data: { missing: rel }, summaryAr: `ملف أساسي مفقود للبناء: ${rel}` };
    const buf = fs.readFileSync(full);
    files.push({ file: rel, bytes: buf.length, sha256: crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16) });
  }
  const dir = getCiDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "build-manifest.json"), JSON.stringify({
    builtAt: new Date().toISOString(),
    node: process.version,
    files,
  }, null, 2), "utf8");
  return {
    ok: true,
    data: { filesCount: files.length, totalBytes: files.reduce((s, f) => s + f.bytes, 0), manifest: ".joker/ci/build-manifest.json" },
    summaryAr: `تم توليد حزمة البناء (${files.length} ملف أساسي + بصمة SHA-256)`,
  };
}

function stageDeploy() {
  if (process.env.JOKER_CI_DEPLOY !== "1" || !String(process.env.VERCEL_TOKEN || "").trim()) {
    return {
      ok: true,
      skipped: true,
      data: { gated: true, reason: "JOKER_CI_DEPLOY=1 و VERCEL_TOKEN مطلوبان للنشر الفعلي" },
      summaryAr: "تم تخطي النشر السحابي (الوضع الآمن — فعّل JOKER_CI_DEPLOY=1 + VERCEL_TOKEN)",
    };
  }
  const tool = resolveNodeToolCli("npx");
  const r = runCommand(tool.bin, [...tool.prefix, "vercel", "deploy", "--prod", "--yes"], STAGE_TIMEOUT_MS.deploy);
  return {
    ok: r.ok,
    data: { tail: r.output.slice(-2500), exitCode: r.exitCode },
    summaryAr: r.ok ? "تم النشر على Vercel بنجاح 🚀" : `فشل النشر على Vercel (exit=${r.exitCode})`,
  };
}

const STAGE_RUNNERS = {
  preflight: stagePreflight,
  unit: stageUnit,
  security: stageSecurity,
  projects: stageProjects,
  e2e: stageE2e,
  build: stageBuild,
  deploy: stageDeploy,
};

export function normalizeStages(input) {
  let stages = CI_STAGES;
  if (Array.isArray(input) && input.length) {
    stages = input.map((s) => String(s || "").trim().toLowerCase()).filter((s) => CI_STAGES.includes(s));
  } else if (typeof input === "string" && input.trim()) {
    stages = input.split(",").map((s) => s.trim().toLowerCase()).filter((s) => CI_STAGES.includes(s));
  }
  if (!stages.length) stages = ["preflight", "unit", "security", "projects", "e2e", "build"];
  return CI_STAGES.filter((s) => stages.includes(s));
}

export async function runCiPipeline({ stages: inputStages, dryRun = false, trigger = "manual" } = {}) {
  const stages = normalizeStages(inputStages);
  const runId = `ci_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const startedMs = Date.now();
  const results = [];
  let ok = true;
  if (!dryRun) {
    try {
      publishLiveEvent("live_step", { phase: "ci_pipeline_start", runId, stages, trigger, title: "🚀 بدء خط الاختبار والنشر الآلي" }, { source: "joker-ci-pipeline" });
    } catch (_) {}
  }
  for (const stage of stages) {
    const stageStart = Date.now();
    let res;
    if (dryRun) {
      res = { ok: true, skipped: true, data: { simulated: true }, summaryAr: `محاكاة آمنة لمرحلة (${stage})` };
    } else {
      try {
        res = STAGE_RUNNERS[stage]();
      } catch (err) {
        res = { ok: false, data: { error: String(err?.message || err) }, summaryAr: `استثناء في مرحلة (${stage}): ${err?.message || err}` };
      }
    }
    const record = {
      stage,
      ok: Boolean(res.ok),
      skipped: Boolean(res.skipped),
      durationMs: Date.now() - stageStart,
      summaryAr: res.summaryAr || "",
      data: res.data || null,
    };
    results.push(record);
    if (!record.ok) {
      ok = false;
      break;
    }
  }
  const executed = results.filter((r) => !r.skipped).length;
  const passed = results.filter((r) => r.ok && !r.skipped).length;
  const durationMs = Date.now() - startedMs;
  const report = {
    runId,
    trigger,
    ok,
    dryRun: Boolean(dryRun),
    startedAt: new Date(startedMs).toISOString(),
    durationMs,
    executed,
    passed,
    score: results.length ? Math.round((passed / results.length) * 100) : 100,
    stages: results,
  };
  if (!dryRun) {
    const dir = getCiDir();
    fs.mkdirSync(dir, { recursive: true });
    const historyFile = path.join(dir, "pipeline-runs.json");
    let history = [];
    try {
      const parsed = JSON.parse(fs.readFileSync(historyFile, "utf8"));
      if (Array.isArray(parsed)) history = parsed;
    } catch {}
    history.unshift(report);
    history = history.slice(0, MAX_HISTORY);
    fs.writeFileSync(historyFile, JSON.stringify(history, null, 2), "utf8");
    const md = `# تقرير CI/CD — مستر جوكر (${report.runId})
- **النتيجة:** ${ok ? "✅ ناجح" : "❌ فاشل"} · ${passed}/${results.length} مرحلة · ${durationMs}ms
${results.map((r) => `- ${r.ok ? "✅" : "❌"} **${r.stage}**: ${r.summaryAr} (${r.durationMs}ms)`).join("\n")}
`;
    fs.writeFileSync(path.join(dir, "pipeline-report.md"), md, "utf8");
    try {
      publishLiveEvent(
        ok ? "live_step" : "live_alert",
        ok
          ? { phase: "ci_pipeline_done", runId, passed, total: results.length, title: `✅ خط CI/CD ناجح (${passed}/${results.length})` }
          : { severity: "error", runId, title: "❌ فشل خط CI/CD", detail: results.find((r) => !r.ok)?.summaryAr || "" },
        { source: "joker-ci-pipeline" }
      );
    } catch (_) {}
  }
  return report;
}

export function getLastCiRun() {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(getCiDir(), "pipeline-runs.json"), "utf8"));
    return Array.isArray(parsed) && parsed.length ? parsed[0] : null;
  } catch {
    return null;
  }
}
