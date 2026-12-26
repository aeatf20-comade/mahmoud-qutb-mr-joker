// ============================================================================
// 🚀 Mr. Joker CI/CD CLI — node scripts/ci-cd-pipeline.mjs [--stages a,b] [--deploy] [--dry-run]
// Uses the same allowlisted pipeline engine as /api/joker-automation (action=pipeline_run).
// ============================================================================
import { runCiPipeline, CI_STAGES } from "../api/_ci-pipeline.js";

const argv = process.argv.slice(2);
const getArg = (flag) => {
  const idx = argv.indexOf(flag);
  return idx !== -1 ? argv[idx + 1] : undefined;
};
const dryRun = argv.includes("--dry-run");
const allowDeploy = argv.includes("--deploy");
const stagesArg = getArg("--stages");
const stages = stagesArg ? stagesArg.split(",") : allowDeploy ? CI_STAGES : undefined;
const effectiveStages = allowDeploy ? stages : Array.isArray(stages) ? stages.filter((s) => s !== "deploy") : stages;

if (argv.includes("--help")) {
  console.log(`Mr. Joker CI/CD Pipeline\nStages: ${CI_STAGES.join(", ")}\nUsage: node scripts/ci-cd-pipeline.mjs [--stages preflight,unit,security,build] [--deploy] [--dry-run]`);
  process.exit(0);
}

const report = await runCiPipeline({
  stages: effectiveStages,
  dryRun,
  trigger: "cli",
});
for (const stage of report.stages) {
  const icon = stage.skipped ? "⏭️" : stage.ok ? "✅" : "❌";
  console.log(`${icon} ${stage.stage}: ${stage.summaryAr} (${stage.durationMs}ms)`);
}
console.log(`\n${report.ok ? "✅ CI/CD PASSED" : "❌ CI/CD FAILED"} — ${report.passed}/${report.stages.length} stages · score ${report.score}% · ${report.durationMs}ms`);
if (!report.ok) process.exitCode = 1;
