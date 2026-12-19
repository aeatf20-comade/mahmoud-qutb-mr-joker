// VS Code extension routing verification + live server equation test (no token printed)
import Module from "node:module";
import assert from "node:assert/strict";
import path from "node:path";

const require = Module.createRequire(import.meta.url);
const extPath = "C:/Users/Hp/OneDrive/Desktop/mahmoud-landing/vscode-extension/extension.js";

// Minimal mock for `vscode` module so we can test extension.js routing directly in Node
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") {
    return {
      workspace: {
        getConfiguration: () => ({ get: (k) => (k === "serverUrl" ? "http://127.0.0.1:3000" : "") }),
        workspaceFolders: [],
        name: "mahmoud-landing",
      },
      window: {
        activeTextEditor: null,
        showInformationMessage: () => {},
        showWarningMessage: () => {},
        showErrorMessage: () => {},
      },
      languages: { getDiagnostics: () => [] },
    };
  }
  return origLoad.apply(this, arguments);
};

const { classifyIntent, friendlyError, JokerClient } = require(extPath);

// 1. Routing unit checks
const eqRoute = classifyIntent("احسب تسعير مشروع 100 ساعة بسعر 200 وتكاليف 6000 وهامش 35%");
assert.equal(eqRoute.route, "executor", "Equation must route to /api/joker-executor");
assert.equal(eqRoute.action, "equation_trace");

const editRoute = classifyIntent("غيّر عنوان الصفحة الرئيسية في landing.html إلى: أهلاً بك");
assert.equal(editRoute.route, "engineer", "Edit must route to /api/joker-engineer");
assert.equal(editRoute.action, "edit_project");

const buildRoute = classifyIntent("ابنِ todo-pro: إضافة وتعديل وحذف مهام");
assert.equal(buildRoute.route, "engineer", "Build must route to /api/joker-engineer");
assert.equal(buildRoute.action, "build_project");
assert.equal(buildRoute.projectName, "todo-pro");

const chatRoute = classifyIntent("مرحباً، كيف حالك؟");
assert.equal(chatRoute.route, "brain", "General chat must route to /api/joker-brain");

// 2. Error classification checks
assert.ok(friendlyError(new Error("HTTP 401 Unauthorized")).includes("مصادقة"));
assert.ok(friendlyError(new Error("AbortError timeout")).includes("مهلة"));
assert.ok(friendlyError(new Error("HTTP 429 quota exceeded")).includes("429"));
assert.ok(friendlyError(new Error("HTTP 502 gemini model error")).includes("موديل"));

// 3. Live call to /api/joker-executor equation_trace via JokerClient (uses /api/joker-local-session internally, never prints token)
const client = new JokerClient({});
const res = await client.executor({
  action: "equation_trace",
  prompt: "احسب تسعير مشروع 100 ساعة بسعر 200 وتكاليف 6000 وهامش 35%",
});
assert.equal(res.ok, true, "Live executor call failed: " + JSON.stringify(res));
const traces = res.traces || res.equation_traces || [];
const pricing = traces.find((t) => t.kind === "pricing");
assert.ok(pricing && String(pricing.result).includes("40,000"), "Expected 40,000 in live VS Code executor result, got: " + JSON.stringify(pricing));

console.log("VSCODE_ROUTING_PASS");
console.log("LIVE_EQUATION_RESULT:", pricing.result);
