// ============================================================================
// 🧪 Mr. Joker AI-Build QA CLI — node scripts/engineer-qa-cli.mjs [project-slug]
// ============================================================================
import { runEngineerQa, resolveLatestProjectSlug } from "../api/_engineer-qa.js";

const slug = process.argv[2] || resolveLatestProjectSlug();
if (!slug) {
  console.error("No project slug provided and no project found in projects/");
  process.exit(1);
}
const qa = runEngineerQa({ slug });
console.log(`${qa.ok ? "✅" : "❌"} ${qa.summaryAr}`);
for (const check of qa.data?.checks || []) {
  console.log(`  ${check.ok ? "✅" : "❌"} ${check.label}`);
}
for (const item of qa.data?.acceptance || []) {
  console.log(`  ${item.ok ? "✅" : "❌"} [قبول] ${item.label}${item.detail ? ` — ${item.detail}` : ""}`);
}
if (!qa.ok) process.exitCode = 1;
