import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log("PASS | " + name);
  } catch (err) {
    failures++;
    console.error("FAIL | " + name + ": " + (err?.message || err));
  }
}

const eq = await import(pathToFileURL(path.join(ROOT, "equations.js")).href);

await check("calculateTotal (net: income - expenses)", () => {
  const txs = [
    { amount: 1000, type: "income" },
    { amount: 250.5, type: "expense" },
    { amount: 500, type: "income" },
    { amount: 49.5, type: "expense" },
  ];
  assert.equal(eq.calculateTotal(txs), 1200);
  assert.equal(eq.calculateTotal([]), 0);
  assert.equal(eq.calculateTotal(null), 0);
});

await check("calculateBalance (signed, deficit allowed)", () => {
  assert.equal(eq.calculateBalance(1000, 1200), -200);
  assert.equal(eq.calculateBalance(1500, 1200), 300);
  assert.equal(eq.calculateBalance("abc", 100), -100);
});

await check("calculateCategoryBreakdown (absolute per category)", () => {
  const txs = [
    { amount: 100, type: "expense", category: "طعام" },
    { amount: 50, type: "expense", category: "طعام" },
    { amount: 30, type: "expense", category: "مواصلات" },
    { amount: 500, type: "income", category: "راتب" },
    { amount: 25, type: "expense" },
  ];
  assert.deepEqual(eq.calculateCategoryBreakdown(txs), {
    "طعام": 150,
    "مواصلات": 30,
    "راتب": 500,
    "أخرى": 25,
  });
  assert.deepEqual(eq.calculateCategoryBreakdown(undefined), {});
});

await check("calculateTotalIncome (positive income only)", () => {
  const txs = [
    { amount: 1000, type: "income" },
    { amount: 500, type: "income" },
    { amount: 250, type: "expense" },
  ];
  assert.equal(eq.calculateTotalIncome(txs), 1500);
  assert.equal(eq.calculateTotalIncome(null), 0);
});

await check("calculateTotalExpenses (positive expenses only)", () => {
  const txs = [
    { amount: 1000, type: "income" },
    { amount: 250.5, type: "expense" },
    { amount: 49.5, type: "expense" },
  ];
  assert.equal(eq.calculateTotalExpenses(txs), 300);
  assert.equal(eq.calculateTotalExpenses(null), 0);
});

await check("UI wiring (form submit updates totals, list & negative balance)", async () => {
  const elements = new Map();
  const form = {
    handler: null,
    addEventListener(type, fn) {
      if (type === "submit") this.handler = fn;
    },
  };
  elements.set("transaction-form", form);
  elements.set("transaction-list", { innerHTML: "" });
  elements.set("amount", { value: "" });
  elements.set("type", { value: "income" });
  elements.set("category", { value: "أخرى" });
  elements.set("total-income", { textContent: "0" });
  elements.set("total-expenses", { textContent: "0" });
  elements.set("total-balance", { textContent: "0" });

  globalThis.document = {
    readyState: "complete",
    getElementById(id) {
      return elements.get(id) || null;
    },
  };

  const submit = (amount, type, category) => {
    elements.get("amount").value = String(amount);
    elements.get("type").value = type;
    elements.get("category").value = category;
    form.handler({ preventDefault() {} });
  };

  const origLog = console.log;
  console.log = () => {};
  try {
    await import(pathToFileURL(path.join(ROOT, "app.js")).href + "?t=" + Date.now());
    assert.equal(typeof form.handler, "function", "submit handler was not attached");
    submit(1000, "income", "راتب");
    submit(250, "expense", "طعام");
    submit(1000, "expense", "فواتير");
    submit(0, "expense", "أخرى");
  } finally {
    console.log = origLog;
  }

  assert.equal(elements.get("total-income").textContent, "1000");
  assert.equal(elements.get("total-expenses").textContent, "1250");
  assert.equal(elements.get("total-balance").textContent, "-250");

  const html = elements.get("transaction-list").innerHTML;
  assert.ok(html.includes("income: 1000"), "missing income row");
  assert.ok(html.includes("expense: 250"), "missing expense row");
  assert.ok(html.includes("راتب"), "missing income category");
  assert.ok(html.includes("طعام"), "missing expense category");
  assert.equal((html.match(/<li>/g) || []).length, 3, "zero amount must be ignored");
});

if (failures > 0) {
  console.error("\nEquation tests failed (" + failures + " error(s)).");
  process.exit(1);
}
console.log("\nAll 6 equation/UI checks passed.");
