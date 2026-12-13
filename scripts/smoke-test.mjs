import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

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
  const skills = fs.readdirSync(skillsDir).filter((f) => f.endsWith(".md"));
  assert(skills.length >= 5, `Expected >=5 skills, found ${skills.length}`);
});

// 3. Node JS syntax checks across api/*.js, dev-server.mjs, mr-joker-live.js
check("Backend & client JS syntax (node --check)", () => {
  const targets = [
    "dev-server.mjs",
    "mr-joker-live.js",
    ...fs.readdirSync(path.join(ROOT, "api")).filter((f) => f.endsWith(".js")).map((f) => path.join("api", f)),
  ];
  for (const rel of targets) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, rel)], { stdio: "pipe" });
  }
});

// 4. Inline <script> syntax checks on HTML pages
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

// 5. Command Center Architecture Invariants
check("command-center.html invariants (Audio Lock, Paste, Guard, Live Switcher)", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(cc.includes("window.__jokerAudioLock"), "Missing Global Audio Lock");
  assert(cc.includes('addEventListener("paste"'), "Missing image paste listener");
  assert(cc.includes("ccDesignSwitcherBar"), "Missing unified design switcher bar");
  assert(!cc.includes('id="ccModeDesigns"'), "Legacy ccModeDesigns grid should not exist");
  assert(cc.includes("window.__ccExecuteVoiceCommand"), "Missing voice-to-execution bridge");
});

if (failures > 0) {
  console.error(`\nSmoke test failed with ${failures} error(s).`);
  process.exit(1);
}
console.log("\nAll smoke tests passed!");
