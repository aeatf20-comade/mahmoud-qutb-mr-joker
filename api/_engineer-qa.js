// ============================================================================
// 🧪 Mr. Joker AI-Build QA Harness — api/_engineer-qa.js
// Independent verification of any projects/<slug> output:
// structure + syntax + audit_web_project + npm test + acceptance checklist + proof score
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR, nodeCheck, slugify } from "./_shared.js";
import { runProjectSmokeTests } from "./_fullstack-scaffold.js";
import { executeAgentTool, buildAcceptanceChecklist } from "./_joker-agent-loop.js";

const REQUIRED_STRUCTURE = [
  "index.html",
  "app.js",
  "package.json",
  "tests/smoke.test.mjs",
  "docs/PRD.md",
  "docs/ARCHITECTURE.md",
  "docs/TASKS.md",
];

export function runEngineerQa({ slug, rootDir = ROOT_DIR, message = "" } = {}) {
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{0,60}$/.test(cleanSlug)) {
    return { ok: false, summaryAr: `اسم مشروع غير صالح للفحص: ${slug || "(فارغ)"}`, data: { slug: cleanSlug } };
  }
  const projDir = path.join(rootDir, "projects", cleanSlug);
  if (!fs.existsSync(projDir) || !fs.statSync(projDir).isDirectory()) {
    return { ok: false, summaryAr: `مجلد المشروع (${cleanSlug}) غير موجود`, data: { slug: cleanSlug } };
  }

  const missing = REQUIRED_STRUCTURE.filter((rel) => !fs.existsSync(path.join(projDir, rel)));
  const jsFiles = [];
  const walk = (dir, prefix = "") => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
        walk(path.join(dir, entry.name), rel);
      } else if (/\.(js|mjs|cjs)$/i.test(entry.name)) {
        jsFiles.push(rel);
      }
    }
  };
  walk(projDir);
  const syntaxErrors = jsFiles.filter((rel) => !nodeCheck(path.join(projDir, rel)));
  const audit = executeAgentTool("audit_web_project", { projectDir: `projects/${cleanSlug}` }, { rootDir, touchedFiles: [], testRuns: [], readFiles: new Set(), revision: 0 });
  const smoke = runProjectSmokeTests(projDir, cleanSlug);

  const verification = {
    needsProjectTest: true,
    revision: 0,
    latestAuditRun: { ok: Boolean(audit?.ok), revision: 0 },
    latestProjectRun: { ok: Boolean(smoke?.ok), revision: 0 },
  };
  const acceptance = buildAcceptanceChecklist({
    message: message || `ابني مشروع ${cleanSlug} مع اختبارات وهيكل منظم وواجهة responsive`,
    rootDir,
    projectSlugs: [cleanSlug],
    verification,
  });

  const checks = [
    { id: "structure", ok: missing.length === 0, label: "الهيكل الكامل (index + app + docs + tests)" },
    { id: "syntax", ok: syntaxErrors.length === 0, label: "فحص صياغة JavaScript" },
    { id: "audit", ok: Boolean(audit?.ok), label: "audit_web_project (DOM + Zero-Mock)" },
    { id: "smoke", ok: Boolean(smoke?.ok), label: "npm test داخل المشروع" },
    { id: "acceptance", ok: Boolean(acceptance.allPassed), label: "قائمة القبول" },
  ];
  const passed = checks.filter((c) => c.ok).length;
  const score = Math.round((passed / checks.length) * 100);
  const ok = passed === checks.length;
  const proof = {
    slug: cleanSlug,
    checkedAt: new Date().toISOString(),
    jsFilesChecked: jsFiles.length,
    missing,
    syntaxErrors,
    auditIssues: Array.isArray(audit?.issues) ? audit.issues.slice(0, 12) : [],
    smokePassed: Number(smoke?.passedCount || 0),
    smokeFailed: Number(smoke?.failedCount || 0),
    smokeLogs: Array.isArray(smoke?.logs) ? smoke.logs.slice(-10) : [],
    acceptance: acceptance.items || [],
    checks,
    score,
    ok,
  };
  return {
    ok,
    summaryAr: `جودة بناء (${cleanSlug}): ${score}% · ${passed}/${checks.length} فحوصات · ${proof.smokePassed} اختبار ناجح`,
    data: proof,
  };
}

export function resolveLatestProjectSlug(rootDir = ROOT_DIR) {
  const projectsDir = path.join(rootDir, "projects");
  if (!fs.existsSync(projectsDir)) return "";
  const dirs = fs.readdirSync(projectsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z0-9]/i.test(d.name))
    .map((d) => ({ name: d.name, mtime: fs.statSync(path.join(projectsDir, d.name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return dirs[0]?.name || "";
}

export { slugify };
