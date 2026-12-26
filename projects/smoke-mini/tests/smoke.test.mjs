import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;

function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => console.log("PASS | " + name))
    .catch((err) => {
      failures++;
      console.error("FAIL | " + name + ": " + (err?.message || err));
    });
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

await check("Spec docs (PRD, ARCHITECTURE, TASKS) exist", () => {
  for (const rel of ["docs/PRD.md", "docs/ARCHITECTURE.md", "docs/TASKS.md"]) {
    const full = path.join(ROOT, rel);
    assert(fs.existsSync(full) && fs.statSync(full).size > 40, "Missing or empty " + rel);
  }
});

await check("Frontend index.html & Electron-safe dialog guard", () => {
  const htmlPath = path.join(ROOT, "index.html");
  assert(fs.existsSync(htmlPath), "Missing index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  assert(/<\/html>/i.test(html), "Missing closing </html>");
  assert(!/\bwindow\.(prompt|confirm|alert)\s*\(/i.test(html), "Forbidden window.prompt/confirm/alert found");
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, idx = 0;
  while ((m = re.exec(html)) !== null) {
    if (m[1].trim()) {
      idx++;
      new vm.Script(m[1], { filename: "index.html#script" + idx });
    }
  }
});

await check("JavaScript syntax check (node --check)", () => {
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git") continue;
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(js|mjs)$/i.test(ent.name)) {
        execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
      }
    }
  };
  walk(ROOT);
});

await check("Calculator addition behavior", () => {
  const elements = {
    num1: { value: "2" },
    num2: { value: "3" },
    result: { innerText: "" },
    "test-status": { innerText: "", style: {} },
  };
  const context = vm.createContext({
    document: {
      getElementById(id) {
        return elements[id];
      },
    },
  });
  const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  vm.runInContext(appSource, context, { filename: "app.js" });
  context.calculate();
  assert(elements.result.innerText === "النتيجة: 5", "Addition result should be 5");
  assert(elements["test-status"].innerText === "اختبار التحقق: ناجح", "Addition verification should pass");
});

await check("Supabase PostgreSQL schema & RLS best practices", () => {
  const sqlPath = path.join(ROOT, "supabase", "schema.sql");
  assert(fs.existsSync(sqlPath), "Missing supabase/schema.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  assert(/enable\s+row\s+level\s+security/i.test(sql), "RLS not enabled in schema.sql");
  assert(/create\s+policy/i.test(sql), "Missing RLS policy in schema.sql");
  assert(/create\s+index/i.test(sql), "Missing index in schema.sql");
});

await check("Backend API handler (GET & POST smoke execution)", async () => {
  const apiPath = path.join(ROOT, "api", "handler.js");
  assert(fs.existsSync(apiPath), "Missing api/handler.js");
  const mod = await import(pathToFileURL(apiPath).href + "?t=" + Date.now());
  assert(typeof mod.default === "function", "api/handler.js must export default function");

  const callApi = async (method, body = {}) => {
    let statusCode = 200;
    let payload = null;
    const req = { method, headers: {}, body };
    const res = {
      setHeader() {},
      status(c) { statusCode = c; return this; },
      end() { return this; },
      json(obj) { payload = obj; return this; },
    };
    await mod.default(req, res);
    return { statusCode, payload };
  };

  const getRes = await callApi("GET");
  assert(getRes.statusCode === 200 && getRes.payload?.ok === true, "GET /api/handler failed");

  const badPost = await callApi("POST", { title: "" });
  assert(badPost.statusCode === 400 && badPost.payload?.ok === false, "POST validation should reject empty title");
});

if (failures > 0) {
  console.error("\nSmoke test failed for smoke-mini (" + failures + " error(s)).");
  process.exit(1);
}
console.log("\nAll full-stack smoke tests passed for smoke-mini!");
