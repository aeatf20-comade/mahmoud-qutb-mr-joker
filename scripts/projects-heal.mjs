// ============================================================================
// 🛠️ Mr. Joker Projects Self-Heal CLI — node scripts/projects-heal.mjs [--check-only]
// Runs real smoke tests on every projects/<slug> and repairs broken handlers,
// RLS schemas, and duplicate exports (with backups in .engineer-backups/).
// ============================================================================
import { runAllProjectsHealth } from "../api/_project-self-heal.js";

const applyFixes = !process.argv.includes("--check-only");
const summary = runAllProjectsHealth({ applyFixes });
console.log(`Projects: ${summary.healthy}/${summary.total} healthy · ${summary.repaired} self-healed · ${summary.failed} failing`);
for (const p of summary.projects) {
  const icon = p.ok ? (p.repaired.length ? "🛠️" : "✅") : "❌";
  const repairs = p.repaired.map((r) => r.type).join(", ");
  console.log(`  ${icon} ${p.slug} (${p.passedCount} pass / ${p.failedCount} fail)${repairs ? ` — repaired: ${repairs}` : ""}`);
}
if (!summary.ok) process.exitCode = 1;
