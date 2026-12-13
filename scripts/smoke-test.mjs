import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { ensureFullStackFiles, runProjectSmokeTests } from "../api/_fullstack-scaffold.js";

const ROOT = process.cwd();
let failures = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`PASS | ${name}`);
  } catch (err) {
    failures++;
    console.error(`FAIL | ${name}: ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// 1. Docs & Engineering Methodology files
check("Docs (PRD, ARCHITECTURE, TASKS) exist", () => {
  for (const rel of ["docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md"]) {
    assert(fs.existsSync(path.join(ROOT, rel)), `Missing ${rel}`);
  }
});

// 2. .joker Skills & Rules
check(".joker/skills & .joker/rules integrity", () => {
  const rulesDir = path.join(ROOT, ".joker", "rules");
  const skillsDir = path.join(ROOT, ".joker", "skills");
  assert(fs.existsSync(path.join(rulesDir, "core-discipline.md")), "Missing core-discipline.md");
  assert(fs.existsSync(path.join(skillsDir, "full-stack-builder.md")), "Missing full-stack-builder.md");
  assert(fs.existsSync(path.join(skillsDir, "engineering-formulas-reference.md")), "Missing engineering-formulas-reference.md");
  const skills = fs.readdirSync(skillsDir).filter((f) => f.endsWith(".md"));
  assert(skills.length >= 6, `Expected >=6 skills, found ${skills.length}`);
});

// 3. Node JS syntax checks across api/*.js, js/*.js, dev-server.mjs, mr-joker-live.js
check("Backend & modular client JS syntax (node --check)", () => {
  const targets = [
    "dev-server.mjs",
    "mr-joker-live.js",
    ...fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => path.join("js", f)),
    ...fs.readdirSync(path.join(ROOT, "api")).filter((f) => f.endsWith(".js")).map((f) => path.join("api", f)),
  ];
  for (const rel of targets) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, rel)], { stdio: "pipe" });
  }
});

// 4. Modular Size & Linkage Invariants (mr-joker-live.js < 120 KB + VM mount check)
check("Modular mr-joker-live.js (<120 KB) & slimmed joker-brain.js invariants", () => {
  const liveBytes = fs.statSync(path.join(ROOT, "mr-joker-live.js")).size;
  assert(liveBytes < 120 * 1024, `Expected mr-joker-live.js < 120 KB, got ${Math.round(liveBytes / 1024)} KB`);
  assert(fs.existsSync(path.join(ROOT, "assets", "joker-stage.css")), "Missing assets/joker-stage.css");
  assert(fs.existsSync(path.join(ROOT, "js", "joker-panels.js")), "Missing js/joker-panels.js");
  assert(fs.existsSync(path.join(ROOT, "js", "joker-actions.js")), "Missing js/joker-actions.js");

  const brainTxt = fs.readFileSync(path.join(ROOT, "api", "joker-brain.js"), "utf8");
  assert(!brainTxt.includes("MR. JOKER Remote Master Controller"), "Legacy injected mobile prompt should not exist in joker-brain.js");
});

// 5. HTML inline <script> syntax checks on HTML pages
check("HTML inline <script> syntax", () => {
  for (const htmlFile of ["command-center.html", "crm.html", "index.html", "landing.html"]) {
    const html = fs.readFileSync(path.join(ROOT, htmlFile), "utf8");
    const re = /<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi;
    let m;
    let i = 0;
    while ((m = re.exec(html))) {
      if (m[1].trim()) {
        i++;
        new vm.Script(m[1], { filename: `${htmlFile}#script${i}` });
      }
    }
  }
});

// 6. Command Center Architecture & Full-Stack Pipeline Invariants
check("command-center.html invariants (Audio Lock, Paste, Switcher, Full-Stack/Test/Git Controls)", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("window.__jokerAudioLock"), "Missing Global Audio Lock");
  assert(cc.includes('addEventListener("paste"'), "Missing image paste listener");
  assert(cc.includes("ccDesignSwitcherBar"), "Missing unified design switcher bar");
  assert(!cc.includes('id="ccModeDesigns"'), "Legacy ccModeDesigns grid should not exist");
  assert(cc.includes("window.__ccExecuteVoiceCommand"), "Missing voice-to-execution bridge");
  assert(cc.includes("ccFullStackScaffoldBtn"), "Missing Full-Stack scaffold button");
  assert(cc.includes("ccRunTestsBtn"), "Missing automated test runner button");
  assert(cc.includes("ccGitCommitBar"), "Missing Electron-safe inline Git commit bar");
});

// 7. Full-Stack Web Builder & Smoke Test Runner E2E Check
check("Full-Stack Web Scaffolder (PRD + API + Supabase RLS + Smoke Runner)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "joker-smoke-fs-"));
  try {
    const files = {
      "index.html": '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Smoke</title></head><body><main>OK</main><script>const ready = true;</script></body></html>',
    };
    const added = ensureFullStackFiles(files, { slug: "smoke-app", projectName: "Smoke App", brief: "اختبار بناء مشروع Full-Stack" });
    assert(added.includes("docs/PRD.md") && added.includes("api/handler.js") && added.includes("supabase/schema.sql"), "Missing generated Full-Stack files");
    for (const [rel, txt] of Object.entries(files)) {
      const full = path.join(tmpDir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, txt, "utf8");
    }
    const rep = runProjectSmokeTests(tmpDir, "smoke-app");
    assert(rep.ok && rep.passedCount >= 5, `Generated project smoke tests failed: ${rep.logs.join(" | ")}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

if (failures > 0) {
  console.error(`\nSmoke test failed with ${failures} error(s).`);
  process.exit(1);
}
console.log("\nAll smoke tests passed!");
