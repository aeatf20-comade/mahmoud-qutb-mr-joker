// Regression: command-center build/design/export intent routing (cc-intent.js).
// The router must depend on clear intent, never on one exact phrasing.
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../cc-intent.js"; // classic-script/ESM hybrid — sets globalThis.CcIntent

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Cc = globalThis.CcIntent;
assert(Cc && typeof Cc.classifyCommandIntent === "function", "cc-intent.js must expose classifyCommandIntent on globalThis");

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (e) {
    console.log(`FAIL | ${name}\n      ${e?.message || e}`);
    failed++;
  }
}

const buildCases = [
  ["ابنِ notes-pro: تطبيق ملاحظات", "notes-pro"],
  ["ابنِ test-app: تطبيق قائمة مهام", "test-app"],
  ["ابنِ مشروع جديد باسم my-cafe موقع تعريفي", "my-cafe"],
  ["ابنِ مشروع جديد باسمه crm-x لشركة", "crm-x"],
  ["اعمل لي تطبيق todo-list لحفظ المهام", "todo-list"],
  ["أنشئ مشروع crm-pro", "crm-pro"],
  ["ابنِ موقع school-portal للطلاب", "school-portal"],
  ["create project landing-page", "landing-page"],
  ["make a todo app", "todo"],
  // في/داخل/فيه inside the FEATURE text of a named build must never demote it
  ["ابنِ todo-pro: تطبيق يحفظ المهام في المتصفح ويعرض الإحصائيات في صفحة واحدة", "todo-pro"],
  ["ابنِ shop-x: متجر صغير فيه سلة وبحث وتصفية", "shop-x"],
  ["ابنِ notes-pro: تطبيق ملاحظات بإضافة وتعديل وحذف وبحث وحفظ محلي وتصميم responsive واختبارات", "notes-pro"],
  ["ابنِ test-in: تطبيق يحفظ المهام في المتصفح ويعرض الإحصائيات في صفحة واحدة", "test-in"],
  // previous e2e/live prompts verbatim
  ["ابنِ مشروع جديد باسم intent-e2e-mxw62la3: تطبيق قائمة مهام بإضافة وحذف وحفظ محلي", "intent-e2e-mxw62la3"],
  ["ابنِ mc-model-e2e-mxw4qtbd: تطبيق قائمة مهام بإضافة وحذف وحفظ محلي", "mc-model-e2e-mxw4qtbd"],
  ["ابنِ test-final: تطبيق قائمة مهام بإضافة وحذف وحفظ محلي", "test-final"],
];
test("build intent: 16 phrasings all extract the project name", () => {
  for (const [prompt, slug] of buildCases) {
    const r = Cc.classifyCommandIntent(prompt);
    assert(r && r.kind === "build", `expected build intent for: ${prompt} — got ${JSON.stringify(r)}`);
    assert.equal(r.slug, slug, `wrong slug extracted from: ${prompt}`);
  }
});

const designCases = [
  ["اعرض لي تصميمات لمشروع المقهى", "design"],
  ["صمم لي تصميم لموقع عيادة", "design"],
  ["وريني أفكار شكل لصفحة هبوط", "design"],
];
test("design intent: 3 phrasings classify as design", () => {
  for (const [prompt, kind] of designCases) {
    const r = Cc.classifyCommandIntent(prompt);
    assert(r && r.kind === kind, `expected ${kind} for: ${prompt} — got ${JSON.stringify(r)}`);
  }
});

const exportCases = [
  ["صدّر المشروع ZIP", "export"],
  ["حمّل نسخة من المشروع", "export"],
  ["تصدير المشروع", "export"],
  ["export project", "export"],
];
test("export intent: 4 phrasings classify as export", () => {
  for (const [prompt, kind] of exportCases) {
    const r = Cc.classifyCommandIntent(prompt);
    assert(r && r.kind === kind, `expected ${kind} for: ${prompt} — got ${JSON.stringify(r)}`);
  }
});

const askCases = [
  "اعمل لي تطبيق ملاحظات ذكية",
  "ابنِ موقع للشركة",
  "أنشئ مشروع جديد",
  "ابنِ مشروع",
];
test("ambiguous build intent: 4 phrasings ask for a name instead of executing", () => {
  for (const prompt of askCases) {
    const r = Cc.classifyCommandIntent(prompt);
    assert(r && r.kind === "build-needs-name", `expected build-needs-name for: ${prompt} — got ${JSON.stringify(r)}`);
  }
});

// Edit-inside-existing phrasings: build verb + project/app/site words, but the
// target is an existing project — must never create a new project (asked, not executed)
const editCases = [
  "ابنِ قسماً جديداً في تطبيق الملاحظات",
  "اعمل زراً في الموقع",
  "أنشئ صفحة تواصل داخل المشروع الحالي",
  "ابنِ فيه قائمة",
  "ابنِ قسم في notes-pro",
  "create a section in the website",
  "أنشئ مشروع داخل notes-pro",
  "اعملي صفحة جديدة في الموقع",
];
test("edit-inside-existing: 8 phrasings classify as ambiguous-edit (never a new build)", () => {
  for (const prompt of editCases) {
    const r = Cc.classifyCommandIntent(prompt);
    assert(r && r.kind === "ambiguous-edit", `expected ambiguous-edit for: ${prompt} — got ${JSON.stringify(r)}`);
  }
});

// The reverse risk: في/داخل/فيه inside the FEATURE description of a new project
// must never claim edit-inside-existing. Only a named slug or a definite (الـ)
// entity right after the preposition is an existing target.
const featureCases = [
  ["ابنِ موقع فيه صفحة تواصل", "build-needs-name"],
  ["ابنِ متجر فيه صفحة تواصل", "build-needs-name"],
  ["ابنِ تطبيق يعرض الإحصائيات في صفحة واحدة", "build-needs-name"],
  ["ابنِ تطبيق فيه سلة", "build-needs-name"],
  ["ابنِ تطبيق يحفظ المهام في المتصفح", "build-needs-name"],
  ["ابنِ حاجة فيها بحث وتصفية", null],
  // definite existing target after the preposition stays an edit
  ["ابنِ تطبيق داخل الموقع", "ambiguous-edit"],
];
test("في/داخل in feature text: 7 cases obey the target rule (no false ambiguous-edit)", () => {
  for (const [prompt, expected] of featureCases) {
    const r = Cc.classifyCommandIntent(prompt);
    if (expected === null) {
      assert.equal(r, null, `expected null for: ${prompt} — got ${JSON.stringify(r)}`);
    } else {
      assert(r && r.kind === expected, `expected ${expected} for: ${prompt} — got ${JSON.stringify(r)}`);
    }
  }
});

const nonBuildCases = [
  "عدّل landing.html وضيف قسم تواصل",
  "افتح المشروع الحالي",
  "احسب هامش الربح للمشروع",
  "ابن آدم خلق من تراب",
  "ابنِ تطبيق لتصدير التقارير",
];
test("non-build phrasings: 5 cases do not trigger build intent", () => {
  for (const prompt of nonBuildCases) {
    const r = Cc.classifyCommandIntent(prompt);
    assert(!r || r.kind !== "build", `must not be build for: ${prompt} — got ${JSON.stringify(r)}`);
  }
});

test("command-center.html wires the classifier and the explicit announcements", () => {
  const cc = fs.readFileSync(path.join(ROOT, "command-center.html"), "utf8");
  assert(/src="\/cc-intent\.js(?:\?[^"]*)?"/.test(cc), "cc-intent.js script tag missing");
  assert(cc.includes("classifyCommandIntent(p)"), "build intent classifier not consulted in the submit router");
  assert(cc.includes("build-needs-name") && cc.includes("ما اسم المشروع"), "ask-for-name flow missing");
  assert(cc.includes("ambiguous-edit") && cc.includes("تعديل داخل مشروع قائم"), "edit-inside-existing clarify flow missing");
  assert(cc.includes("سيُصمَّم"), "design-path announcement missing");
  assert(cc.includes("سيُصدَّر"), "export-path announcement missing");
  assert(!cc.includes("appendLog"), "appendLog must stay absent");
});

console.log(`TOTAL: ${passed + failed}, FAIL: ${failed}`);
if (failed > 0) process.exit(1);
