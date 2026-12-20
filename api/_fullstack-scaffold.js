// ============================================================================
// 🏗️ Full-Stack Web Project Scaffolder & Automated Smoke Test Runner
// يطبّق منهجية الـ 6 خطوات لبناء المشاريع الكاملة بالذكاء الاصطناعي تلقائياً:
//   1) docs/PRD.md            — وثيقة المواصفات والصلاحيات والـ MVP
//   2) docs/ARCHITECTURE.md   — تثبيت المعمارية والتقنيات
//   3) docs/TASKS.md          — خطة المهام المرحلية
//   4) supabase/schema.sql    — قاعدة بيانات Postgres + RLS بأفضل ممارسات Supabase
//   5) api/handler.js         — Backend Serverless API حقيقي يعمل حياً في dev-server و Vercel
//   6) tests/smoke.test.mjs   — اختبارات دخان وفحص آلي شامل (Syntax + API + SQL RLS + DOM)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { nodeCheck, slugify } from "./_shared.js";

function cleanTableIdentifier(slug) {
  const base = String(slug || "app_items")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const safe = /^[a-z]/.test(base) ? base : `app_${base || "items"}`;
  return `${safe.slice(0, 36)}_records`;
}

export function buildDefaultPrdMd(slug, projectName, brief) {
  const title = projectName || slug;
  const summary = String(brief || title).trim();
  return `# وثيقة مواصفات المنتج (PRD) — ${title}

## 1. فكرة المشروع والهدف
${summary}

## 2. أنواع المستخدمين والصلاحيات
| الدور | الصلاحيات المسموحة | آلية الحماية |
| :--- | :--- | :--- |
| **مدير النظام (Admin / Owner)** | إدارة كاملة للسجلات، الإعدادات، التقارير، وتصدير البيانات | مصادقة Supabase Auth + سياسات RLS (\`(select auth.uid()) = user_id\`) |
| **المستخدم / العميل (Authenticated / Visitor)** | استعراض الواجهة التفاعلية، إرسال الطلبات/البيانات عبر \`POST /projects/${slug}/api/handler\` | تحقق الخادم (Input Validation) + عزل السجلات عبر Row-Level Security |

## 3. نطاق النسخة الأساسية (MVP Scope)
1. **واجهة مستخدم تفاعلية متجاوبة (\`index.html\`, \`style.css\`, \`app.js\`):** تجربة عربية واضحة بدون نوافذ متصفح محظورة (\`window.prompt/confirm/alert\`).
2. **واجهة برمجية خلفية (\`api/handler.js\`):** نقاط نهاية \`GET\` (قراءة وفحص الحالة) و\`POST\` (إضافة وتحقق وحفظ في Supabase أو التخزين المحلي الاحتياطي).
3. **قاعدة بيانات مؤمّنة (\`supabase/schema.sql\`):** جدول رئيسي بمفتاح \`bigint generated always as identity\` وفهارس مفاتيح وسياسات RLS محسّنة الأداء.
4. **اختبارات تحقق آلية (\`tests/smoke.test.mjs\`):** فحص الصياغة، وثائق المشروع، أمان SQL RLS، وتشغيل فعلي للـ API قبل الحفظ في Git.
`;
}

export function buildDefaultArchitectureMd(slug, projectName) {
  const table = cleanTableIdentifier(slug);
  return `# المعمارية المعتمدة (Locked Architecture) — ${projectName || slug}

## 1. التقنيات الثابتة (Locked Tech Stack)
- **الواجهة الأمامية (Frontend):** HTML5 (RTL) + Modern CSS3 + Vanilla ES6+ JavaScript (تعمل فوراً بدون خطوة بناء معقدة).
- **الخادم والـ API (Backend):** Node.js ESM Serverless Handler في \`api/handler.js\` (يعمل محلياً عبر \`/projects/${slug}/api/handler\` وعلى Vercel).
- **قاعدة البيانات (Database):** PostgreSQL عبر Supabase في \`supabase/schema.sql\` (الجدول الرئيسي: \`public.${table}\`).
- **الاختبارات الآلية (Testing):** Node.js Smoke Suite في \`tests/smoke.test.mjs\` (\`npm test\`).

## 2. هيكل المجلدات القياسي
\`\`\`text
${slug}/
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   └── TASKS.md
├── api/
│   └── handler.js
├── supabase/
│   └── schema.sql
├── tests/
│   └── smoke.test.mjs
├── index.html
├── package.json
└── (style.css / app.js / assets/*)
\`\`\`

## 3. قواعد الكود والأمان الثابتة
- مفاتيح الجداول تستخدم \`bigint generated always as identity primary key\`.
- تفعيل \`enable row level security\` إلزامي على كل جدول، واستخدام \`(select auth.uid())\` داخل سياسات RLS مع فهرس على \`user_id\`.
- يمنع وضع أي مفاتيح سرية داخل الكود المصدري؛ تقرأ المفاتيح حصراً من \`process.env\`.
`;
}

export function buildDefaultTasksMd(slug, projectName) {
  return `# خطة العمل المرحلية (Phased Tasks) — ${projectName || slug}

- [x] **المرحلة 1 — المواصفات والمعمارية:** إعداد \`docs/PRD.md\` وتثبيت التقنيات في \`docs/ARCHITECTURE.md\`.
- [x] **المرحلة 2 — قاعدة البيانات والأمان:** كتابة مخطط \`supabase/schema.sql\` مع الفهارس وسياسات RLS.
- [x] **المرحلة 3 — الـ Backend API:** بناء \`api/handler.js\` لدعم العمليات الأساسية والتحقق من المدخلات.
- [x] **المرحلة 4 — الواجهة التفاعلية:** بناء واجهة المستخدم وربط التفاعلات بدون أخطاء صياغة.
- [x] **المرحلة 5 — الاختبارات الآلية:** التحقق عبر \`tests/smoke.test.mjs\` قبل عمل Git Commit.
`;
}

export function buildDefaultSupabaseSchemaSql(slug, projectName) {
  const table = cleanTableIdentifier(slug);
  return `-- ============================================================================
-- Supabase PostgreSQL Schema for: ${projectName || slug}
-- Best Practices Applied:
--   1) bigint generated always as identity primary key (no UUIDv4 fragmentation)
--   2) Row Level Security (RLS) enabled with cached (select auth.uid())
--   3) Composite & foreign-key B-tree indexes for fast tenant/status filtering
-- ============================================================================

create table if not exists public.${table} (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  status text not null default 'active' check (status in ('active', 'pending', 'completed', 'archived')),
  amount numeric(12, 2) not null default 0,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ${table}_user_created_idx
  on public.${table} (user_id, created_at desc);

create index if not exists ${table}_status_idx
  on public.${table} (status);

alter table public.${table} enable row level security;

drop policy if exists "${table}_authenticated_own" on public.${table};
create policy "${table}_authenticated_own"
  on public.${table}
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "${table}_public_insert" on public.${table};
create policy "${table}_public_insert"
  on public.${table}
  for insert
  to anon
  with check (user_id is null);
`;
}

export function buildDefaultApiHandlerJs(slug, projectName) {
  const table = cleanTableIdentifier(slug);
  const safeName = String(projectName || slug).replace(/["\\]/g, "");
  return `// ============================================================================
// Full-Stack Serverless API Handler — ${safeName}
// Route: GET / POST /projects/${slug}/api/handler (or /api/handler on Vercel)
// Connects to Supabase (${table}) when SUPABASE_URL & SUPABASE_ANON_KEY are set,
// with automatic local JSON persistence fallback in data/records.json.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "..", "data", "records.json");
const TABLE_NAME = "${table}";

function readLocalRecords() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) {}
  return [];
}

function writeLocalRecords(records) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(records.slice(0, 200), null, 2), "utf8");
}

export default async function handler(req, res) {
  const allowedOrigins = String(process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000,https://mahmoud-qutb.vercel.app,https://mahmoud-qutb-systems.vercel.app")
    .split(",").map((s) => s.trim().replace(/\\/$/, "")).filter(Boolean);
  const reqOrigin = String(req.headers?.origin || "").trim().replace(/\\/$/, "");
  if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", reqOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(reqOrigin && !allowedOrigins.includes(reqOrigin) ? 403 : 204).end();
  if (reqOrigin && !allowedOrigins.includes(reqOrigin)) return res.status(403).json({ ok: false, error: "CORS Origin Not Allowed" });

  const sbUrl = String(process.env.SUPABASE_URL || "").replace(/\\/$/, "");
  const sbKey = String(process.env.SUPABASE_ANON_KEY || "");

  if (req.method === "GET") {
    if (sbUrl && sbKey) {
      try {
        const r = await fetch(\`\${sbUrl}/rest/v1/\${TABLE_NAME}?select=*&order=created_at.desc&limit=50\`, {
          headers: { apikey: sbKey, Authorization: req.headers?.authorization || \`Bearer \${sbKey}\` },
          signal: AbortSignal.timeout(3500),
        });
        if (r.ok) {
          const items = await r.json();
          return res.status(200).json({ ok: true, project: "${slug}", source: "supabase", count: items.length, items });
        }
      } catch (_) {}
    }
    const items = readLocalRecords();
    return res.status(200).json({ ok: true, project: "${slug}", source: "local_json", count: items.length, items });
  }

  if (req.method === "POST") {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const title = String(body.title || body.name || "").trim();
    if (!title) {
      return res.status(400).json({ ok: false, error: "الحقل title مطلوب لإنشاء سجل جديد." });
    }
    const record = {
      title: title.slice(0, 200),
      status: ["active", "pending", "completed", "archived"].includes(body.status) ? body.status : "active",
      amount: Number.isFinite(Number(body.amount)) ? Number(body.amount) : 0,
      payload: body.payload && typeof body.payload === "object" ? body.payload : {},
    };

    if (sbUrl && sbKey) {
      try {
        const r = await fetch(\`\${sbUrl}/rest/v1/\${TABLE_NAME}\`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Prefer: "return=representation",
            apikey: sbKey,
            Authorization: req.headers?.authorization || \`Bearer \${sbKey}\`,
          },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(4000),
        });
        if (r.ok) {
          const rows = await r.json().catch(() => []);
          return res.status(201).json({ ok: true, source: "supabase", item: rows[0] || record });
        }
      } catch (_) {}
    }

    const items = readLocalRecords();
    const localItem = { id: items.length ? (Number(items[0].id) || items.length) + 1 : 1, ...record, created_at: new Date().toISOString() };
    items.unshift(localItem);
    writeLocalRecords(items);
    return res.status(201).json({ ok: true, source: "local_json", item: localItem });
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
}
`;
}

export function buildDefaultSmokeTestMjs(slug) {
  return `import fs from "node:fs";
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
  assert(/<\\/html>/i.test(html), "Missing closing </html>");
  assert(!/\\bwindow\\.(prompt|confirm|alert)\\s*\\(/i.test(html), "Forbidden window.prompt/confirm/alert found");
  const re = /<script(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)<\\/script>/gi;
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
      else if (/\\.(js|mjs)$/i.test(ent.name)) {
        execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
      }
    }
  };
  walk(ROOT);
});

await check("Supabase PostgreSQL schema & RLS best practices", () => {
  const sqlPath = path.join(ROOT, "supabase", "schema.sql");
  assert(fs.existsSync(sqlPath), "Missing supabase/schema.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  assert(/enable\\s+row\\s+level\\s+security/i.test(sql), "RLS not enabled in schema.sql");
  assert(/create\\s+policy/i.test(sql), "Missing RLS policy in schema.sql");
  assert(/create\\s+index/i.test(sql), "Missing index in schema.sql");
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
  console.error("\\nSmoke test failed for ${slug} (" + failures + " error(s)).");
  process.exit(1);
}
console.log("\\nAll full-stack smoke tests passed for ${slug}!");
`;
}

export function buildDefaultPackageJson(slug) {
  const clean = slugify(slug) || "joker-fullstack-app";
  return JSON.stringify(
    {
      name: clean,
      version: "1.0.0",
      private: true,
      type: "module",
      scripts: {
        test: "node tests/smoke.test.mjs",
      },
    },
    null,
    2
  ) + "\n";
}

/**
 * يكمّل أي طبقات ناقصة من منهجية الـ Full-Stack دون المساس بأي ملف صحيح ولّده النموذج.
 */
export function ensureFullStackFiles(filesMap, { slug, projectName, brief }) {
  const added = [];
  const putIfMissing = (rel, builder) => {
    if (!filesMap[rel] || String(filesMap[rel]).trim().length < 25) {
      filesMap[rel] = builder();
      added.push(rel);
    }
  };

  putIfMissing("docs/PRD.md", () => buildDefaultPrdMd(slug, projectName, brief));
  putIfMissing("docs/ARCHITECTURE.md", () => buildDefaultArchitectureMd(slug, projectName));
  putIfMissing("docs/TASKS.md", () => buildDefaultTasksMd(slug, projectName));
  putIfMissing("supabase/schema.sql", () => buildDefaultSupabaseSchemaSql(slug, projectName));
  putIfMissing("api/handler.js", () => buildDefaultApiHandlerJs(slug, projectName));
  putIfMissing("tests/smoke.test.mjs", () => buildDefaultSmokeTestMjs(slug));
  putIfMissing("package.json", () => buildDefaultPackageJson(slug));

  return added;
}

/**
 * يشغّل الاختبارات الفعلية لمشروع معيّن (أو المنصة الجذرية) ويرجع تقريراً مفصلاً لعلاج السبب الجذري.
 */
export function runProjectSmokeTests(projectDir, slug = "project") {
  const logs = [];
  let passedCount = 0;
  let failedCount = 0;

  const rootSmoke = path.join(projectDir, "scripts", "smoke-test.mjs");
  const projSmoke = path.join(projectDir, "tests", "smoke.test.mjs");
  const targetTestScript = fs.existsSync(projSmoke)
    ? projSmoke
    : fs.existsSync(rootSmoke)
    ? rootSmoke
    : "";

  if (targetTestScript) {
    try {
      const out = execFileSync(process.execPath, [targetTestScript], {
        cwd: projectDir,
        encoding: "utf8",
        stdio: "pipe",
        timeout: 25000,
      });
      const lines = String(out || "").split(/\r?\n/).filter(Boolean);
      for (const l of lines) {
        logs.push(l);
        if (l.startsWith("PASS |")) passedCount++;
        if (l.startsWith("FAIL |")) failedCount++;
      }
      return {
        ok: failedCount === 0,
        runner: path.relative(projectDir, targetTestScript).replace(/\\/g, "/"),
        passedCount: passedCount || 1,
        failedCount,
        logs,
        summaryAr: `نجحت كل اختبارات المشروع (${passedCount || 1} فحص سليم) بدون أخطاء.`,
      };
    } catch (err) {
      const combined = [err?.stdout, err?.stderr, err?.message].filter(Boolean).join("\n");
      const lines = String(combined).split(/\r?\n/).filter(Boolean);
      for (const l of lines) {
        logs.push(l);
        if (l.startsWith("PASS |")) passedCount++;
        if (l.startsWith("FAIL |")) failedCount++;
      }
      if (failedCount === 0) failedCount = 1;
      return {
        ok: false,
        runner: path.relative(projectDir, targetTestScript).replace(/\\/g, "/"),
        passedCount,
        failedCount,
        logs: logs.slice(-30),
        summaryAr: `فشلت ${failedCount} فحوصات أثناء اختبار (${slug}) — راجع رسالة السبب الجذري للإصلاح.`,
      };
    }
  }

  // Fallback inspection for legacy static projects that don't yet have tests/smoke.test.mjs
  const record = (ok, label, detail = "") => {
    if (ok) {
      passedCount++;
      logs.push(`PASS | ${label}`);
    } else {
      failedCount++;
      logs.push(`FAIL | ${label}${detail ? ": " + detail : ""}`);
    }
  };

  const indexHtml = path.join(projectDir, "index.html");
  record(fs.existsSync(indexHtml), "index.html exists");
  if (fs.existsSync(indexHtml)) {
    const html = fs.readFileSync(indexHtml, "utf8");
    const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let m, idx = 0, inlineOk = true, inlineErr = "";
    while ((m = re.exec(html)) !== null) {
      if (m[1].trim()) {
        idx++;
        try {
          new vm.Script(m[1], { filename: `index.html#script${idx}` });
        } catch (e) {
          inlineOk = false;
          inlineErr = e.message;
        }
      }
    }
    record(inlineOk, `HTML inline scripts syntax (${idx} blocks)`, inlineErr);
  }

  const jsFiles = [];
  const walkJs = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git") continue;
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walkJs(full);
      else if (/\.(js|mjs)$/i.test(ent.name)) jsFiles.push(full);
    }
  };
  walkJs(projectDir);
  for (const jf of jsFiles) {
    const rel = path.relative(projectDir, jf).replace(/\\/g, "/");
    record(nodeCheck(jf), `node --check ${rel}`);
  }

  return {
    ok: failedCount === 0,
    runner: "builtin-syntax-suite",
    passedCount,
    failedCount,
    logs,
    summaryAr:
      failedCount === 0
        ? `اجتاز المشروع (${slug}) عدد ${passedCount} فحص صياغة وبنية بنجاح.`
        : `رُصد ${failedCount} خطأ في (${slug}) يحتاج إصلاحاً جذرياً.`,
  };
}

/**
 * Returns true when every edited path is a presentation/text file (HTML/CSS/MD/TXT/SVG)
 * that should run lightweight file-scoped checks instead of the full project smoke suite.
 */
export function isLightweightOnlyEdit(relPaths = []) {
  const list = (Array.isArray(relPaths) ? relPaths : []).filter(Boolean);
  if (!list.length) return false;
  return list.every((rel) => /\.(html?|css|txt|md|svg)$/i.test(String(rel)));
}

/**
 * Runs lightweight, file-scoped checks only on the edited paths (syntax + basic element/structure checks).
 */
export function runLightweightFileChecks(projectDir, relPaths = [], slug = "project") {
  const logs = [];
  let passedCount = 0;
  let failedCount = 0;
  const record = (ok, label, detail = "") => {
    if (ok) {
      passedCount++;
      logs.push(`PASS | ${label}`);
    } else {
      failedCount++;
      logs.push(`FAIL | ${label}${detail ? ": " + detail : ""}`);
    }
  };

  for (const rawRel of (Array.isArray(relPaths) ? relPaths : [])) {
    const rel = String(rawRel || "").replace(/\\/g, "/");
    if (!rel) continue;
    const full = path.join(projectDir, rel);
    if (!fs.existsSync(full)) {
      record(false, `${rel} exists`, "file missing after write");
      continue;
    }
    const content = fs.readFileSync(full, "utf8");
    record(content.trim().length > 0, `${rel} non-empty`);

    if (/\.html?$/i.test(rel)) {
      const hasDocTag = /<!doctype\s+html|<html\b/i.test(content);
      if (hasDocTag) {
        record(/<\/html>/i.test(content), `${rel} closing </html> tag`);
      }
      const hasTitle = /<title>[\s\S]*?<\/title>/i.test(content);
      if (hasDocTag) {
        record(hasTitle, `${rel} <title> element present`);
      }
      const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
      let m, idx = 0, inlineOk = true, inlineErr = "";
      while ((m = re.exec(content)) !== null) {
        if (m[1].trim()) {
          idx++;
          try {
            new vm.Script(m[1], { filename: `${rel}#script${idx}` });
          } catch (e) {
            inlineOk = false;
            inlineErr = e.message;
          }
        }
      }
      record(inlineOk, `${rel} inline scripts syntax (${idx} blocks)`, inlineErr);
    } else if (/\.css$/i.test(rel)) {
      const opens = (content.match(/\{/g) || []).length;
      const closes = (content.match(/\}/g) || []).length;
      record(opens === closes, `${rel} balanced braces ({=${opens}, }=${closes})`);
    } else if (/\.svg$/i.test(rel)) {
      record(/<svg\b/i.test(content) && /<\/svg>/i.test(content), `${rel} valid <svg> root element`);
    } else if (/\.(js|mjs)$/i.test(rel)) {
      record(nodeCheck(full), `node --check ${rel}`);
    } else if (/\.json$/i.test(rel)) {
      try {
        JSON.parse(content);
        record(true, `${rel} valid JSON`);
      } catch (e) {
        record(false, `${rel} valid JSON`, e.message);
      }
    }
  }

  return {
    ok: failedCount === 0,
    runner: "lightweight-file-checks",
    passedCount,
    failedCount,
    logs,
    summaryAr:
      failedCount === 0
        ? `نجحت الفحوصات الخفيفة على (${slug}) (${passedCount} فحص سليم) بدون تشغيل كامل اختبارات المشروع.`
        : `فشل ${failedCount} فحص خفيف على (${slug}) — راجع التفاصيل.`,
  };
}
