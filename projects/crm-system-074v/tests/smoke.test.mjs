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

await check("Frontend DOM matches app.js IDs & zero forbidden dialogs", () => {
  const htmlPath = path.join(ROOT, "index.html");
  const appJsPath = path.join(ROOT, "app.js");
  assert(fs.existsSync(htmlPath) && fs.existsSync(appJsPath), "Missing index.html or app.js");

  const html = fs.readFileSync(htmlPath, "utf8");
  const appJs = fs.readFileSync(appJsPath, "utf8");

  assert(html.length > 2500, "index.html looks like a stub (" + html.length + " chars)");
  assert(!/مشروع مولّد تلقائياً وتم فحصه ذاتياً/.test(html), "index.html is still an autogen stub");
  assert(/<\/html>/i.test(html), "Missing closing </html>");
  assert(!/\b(window\.)?(prompt|confirm|alert)\s*\(/i.test(html), "Forbidden dialog in index.html");
  assert(!/\b(window\.)?(prompt|confirm|alert)\s*\(/i.test(appJs), "Forbidden dialog in app.js");
  assert(!/\.innerHTML\s*=/.test(appJs), "Unsafe innerHTML assignment found in app.js");
  assert(!/fetch\s*\(\s*['"]\/api\/handler/.test(appJs), "app.js must use relative 'api/handler' not root '/api/handler'");

  const htmlIds = new Set([...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]));
  const referencedIds = [...appJs.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert(referencedIds.length >= 15, "Expected >=15 DOM ID bindings in app.js");
  for (const id of referencedIds) {
    assert(htmlIds.has(id), `DOM ID '#${id}' referenced in app.js is missing from index.html`);
  }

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

await check("Supabase PostgreSQL schema (deals + tasks + cached RLS + indexes)", () => {
  const sqlPath = path.join(ROOT, "supabase", "schema.sql");
  assert(fs.existsSync(sqlPath), "Missing supabase/schema.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  assert(/create\s+table\s+if\s+not\s+exists\s+public\.deals/i.test(sql), "Missing public.deals table");
  assert(/create\s+table\s+if\s+not\s+exists\s+public\.tasks/i.test(sql), "Missing public.tasks table");
  assert(/enable\s+row\s+level\s+security/i.test(sql), "RLS not enabled in schema.sql");
  assert(/\(select\s+auth\.uid\(\)\)/i.test(sql), "RLS policy should cache (select auth.uid())");
  assert(/with\s+check/i.test(sql), "Missing WITH CHECK in RLS policy");
  assert(/create\s+index/i.test(sql), "Missing index in schema.sql");
});

await check("Backend API handler real CRUD persistence (tasks & deals)", async () => {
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

  const badPost = await callApi("POST", { entity: "task", title: "" });
  assert(badPost.statusCode === 400 && badPost.payload?.ok === false, "POST validation should reject empty title");

  // Create task -> verify via GET -> update -> delete -> verify clean
  const marker = "اختبار حفظ فعلي " + Date.now();
  const created = await callApi("POST", {
    entity: "task",
    action: "create",
    title: marker,
    category: "عمليات",
    priority: "عالية",
    status: "جديدة",
    dueDate: "2026-12-30",
  });
  assert(created.statusCode === 201 && created.payload?.ok === true && created.payload?.item?.id, "Task create failed");
  const createdId = created.payload.item.id;

  const afterCreate = await callApi("GET");
  assert(afterCreate.statusCode === 200 && afterCreate.payload?.data?.tasks?.some((t) => t.id === createdId && t.title === marker), "Created task did not persist across GET");

  const updated = await callApi("POST", {
    entity: "task",
    action: "update",
    id: createdId,
    title: marker + " - محدث",
    category: "عمليات",
    priority: "عالية",
    status: "مكتملة",
    dueDate: "2026-12-30",
  });
  assert(updated.statusCode === 200 && updated.payload?.item?.status === "مكتملة", "Task update failed");

  const deleted = await callApi("POST", { entity: "task", action: "delete", id: createdId });
  assert(deleted.statusCode === 200 && deleted.payload?.deleted === true, "Task delete failed");

  const afterDelete = await callApi("GET");
  assert(!afterDelete.payload?.data?.tasks?.some((t) => t.id === createdId), "Deleted task still present in GET");
});

if (failures > 0) {
  console.error("\nSmoke test failed for crm-system-074v (" + failures + " error(s)).");
  process.exit(1);
}
console.log("\nAll full-stack smoke tests passed for crm-system-074v!");
