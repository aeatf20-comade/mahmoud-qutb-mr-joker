// ============================================================================
// 🚀 API Route: GET/POST /api/joker-fullstack
// مهندس برمجيات Full-Stack كامل الصلاحيات (Mr. Joker Autonomous Software Engineer)
// 1) سجل المشاريع المتصلة (managed_projects في Supabase + projects-registry.json)
// 2) قراءة شجرة الملفات الكاملة وفحص وتعديل/حذف أي مكونات أو أقسام بأمان
// 3) التحقق من البناء (npm run build + node --check) + Git Push + Vercel Deploy تلقائياً
// 🔒 حماية صارمة: ممنوع منعاً باتاً تعديل api/joker-voice.js أو الأسرار (.env)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, execSync } from "node:child_process";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret, resolveSafePath, isWorkspacePathAllowed, requireApprovalToken } from "./_guard.js";
import { enforcePolicy, RISK_LEVELS } from "./core/policy-engine.js";

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const PROTECTED_PATTERNS = [
  /api\/joker-voice\.js$/i,
  /api\/joker-live-token\.js$/i,
  /\.env/i,
  /\.git(\/|$)/i,
];

const IGNORE_DIRS = new Set(["node_modules", ".git", ".vercel", "dist", ".next", "build", ".evolve-backups"]);

function isWritableLocalEnv() {
  if (process.env.LOCAL_DEV_SERVER === "1") return true;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
  try {
    const testFile = path.join(process.cwd(), ".fs_write_probe");
    fs.writeFileSync(testFile, "ok");
    fs.unlinkSync(testFile);
    return true;
  } catch (_) {
    return false;
  }
}

function isProtectedPath(relPath) {
  const norm = String(relPath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  return PROTECTED_PATTERNS.some((re) => re.test(norm));
}

function loadLocalRegistry() {
  const regPath = path.join(process.cwd(), "projects-registry.json");
  try {
    if (fs.existsSync(regPath)) {
      const parsed = JSON.parse(fs.readFileSync(regPath, "utf8"));
      if (Array.isArray(parsed?.projects)) return parsed.projects;
    }
  } catch (_) {}
  return [
    {
      slug: "mahmoud-qutb",
      name: "Mahmoud Qutb Systems Developer (الموقع الرسمي + CRM + Mr. Joker)",
      local_path: process.cwd(),
      github_repo: "https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker",
      vercel_url: "https://mahmoud-qutb-systems.vercel.app",
      build_cmd: "",
      default_branch: "main",
      is_active: true,
    },
  ];
}

async function loadManagedProjects(authHeader) {
  const localProjects = loadLocalRegistry();
  const token = String(authHeader || "").replace(/^Bearer\s+/i, "").trim();
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 2500);
    const r = await fetch(`${DEFAULT_SB_URL}/rest/v1/managed_projects?select=*&is_active=eq.true&order=created_at.asc`, {
      headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token || DEFAULT_SB_KEY}` },
      signal: controller.signal,
    });
    clearTimeout(t);
    if (r.ok) {
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length) {
        const bySlug = new Map(localProjects.map((p) => [p.slug, p]));
        for (const row of rows) bySlug.set(row.slug, { ...(bySlug.get(row.slug) || {}), ...row });
        return { source: "supabase+local", projects: Array.from(bySlug.values()) };
      }
    }
  } catch (_) {}
  return { source: "local_registry", projects: localProjects };
}

function resolveProjectRoot(projects, slug) {
  const proj = projects.find((p) => p.slug === slug) || projects[0];
  if (!proj) return { proj: null, root: process.cwd() };
  const candidate = proj.local_path && fs.existsSync(proj.local_path) ? proj.local_path : process.cwd();
  return { proj, root: path.resolve(candidate) };
}

function walkTree(dir, root, depth = 0, maxDepth = 4, out = []) {
  if (depth > maxDepth || out.length >= 250) return out;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (_) {
    return out;
  }
  for (const ent of entries) {
    if (IGNORE_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    const rel = path.relative(root, full).replace(/\\/g, "/");
    if (ent.isDirectory()) {
      out.push({ path: rel, type: "dir", protected: isProtectedPath(rel) });
      walkTree(full, root, depth + 1, maxDepth, out);
    } else {
      let size = 0;
      try { size = fs.statSync(full).size; } catch (_) {}
      out.push({ path: rel, type: "file", size, protected: isProtectedPath(rel) });
    }
    if (out.length >= 250) break;
  }
  return out;
}

function safeResolveInside(root, relPath) {
  const { rel, full } = resolveSafePath(root, relPath, { blockSecrets: true, blockSystemCore: true });
  return { norm: rel, full };
}

function verifyFileSyntax(fullPath, content) {
  if (fullPath.endsWith(".js") || fullPath.endsWith(".mjs")) {
    execFileSync(process.execPath, ["--check", fullPath], { stdio: "pipe", timeout: 10000 });
    return "JS syntax verified (node --check)";
  }
  if (fullPath.endsWith(".json")) {
    JSON.parse(content);
    return "JSON syntax verified";
  }
  if (fullPath.endsWith(".html")) {
    if (!/<\/html>/i.test(content)) throw new Error("Missing closing </html> tag");
    const scriptRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    let idx = 0;
    while ((m = scriptRe.exec(content)) !== null) {
      const code = (m[1] || "").trim();
      if (!code) continue;
      idx++;
      const tmp = path.join(os.tmpdir(), `joker_fs_chk_${Date.now()}_${idx}.js`);
      try {
        fs.writeFileSync(tmp, code, "utf8");
        execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe", timeout: 10000 });
      } finally {
        try { fs.unlinkSync(tmp); } catch (_) {}
      }
    }
    return `HTML + ${idx} inline scripts verified`;
  }
  return "File verified";
}

async function generateSectionEditWithGemini(filePath, currentContent, prompt, apiKey) {
  const sys = `أنت كبير مهندسي البرمجيات Full-Stack (Mr. Joker).
مهمتك تعديل الملف (${filePath}) بدقة عالية بناءً على طلب المهندس محمود (إضافة قسم، حذف قسم، تعديل منطق، تحديث تصميم أو أسعار).
قواعد صارمة:
- ممنوع لمس أو تعديل أي كود متعلق بالصوت أو api/joker-voice.js.
- أرجع JSON فقط بدون أي نص خارجه بالشكل:
{
  "summaryAr": "ملخص قصير للتعديل بالعربي",
  "patches": [
    { "find": "النص الأصلي المطابق تماماً من الملف", "replace": "النص الجديد (أو نص فارغ للحذف)" }
  ]
}`;

  for (const model of ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sys }] },
            contents: [{ role: "user", parts: [{ text: `الطلب: ${prompt}\n\nمحتوى الملف (${filePath}):\n${currentContent.slice(0, 65000)}` }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 3500, responseMimeType: "application/json" },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const tp = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
      const raw = String(tp?.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.patches) && parsed.patches.length) {
        return { ...parsed, model };
      }
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

function runVerifyAndDeploy(root, commitMsg, branch = "main", runVercel = true) {
  const steps = [];
  // 1) Check npm run build if defined in package.json
  const pkgPath = path.join(root, "package.json");
  let hasBuildScript = false;
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      hasBuildScript = Boolean(pkg?.scripts?.build);
    } catch (_) {}
  }

  if (hasBuildScript) {
    try {
      execSync("npm run build", { cwd: root, stdio: "pipe", timeout: 120000 });
      steps.push({ step: "npm run build", status: "done", detail: "تم التحقق من البناء بنجاح بدون أي أخطاء." });
    } catch (e) {
      const errOut = String(e?.stderr || e?.stdout || e?.message || "").slice(0, 400);
      steps.push({ step: "npm run build", status: "failed", detail: errOut });
      return { ok: false, steps, error: `فشل فحص البناء (npm run build): ${errOut}` };
    }
  } else {
    // Static/Serverless Vercel project: run node --check on all api/*.js and root *.js
    try {
      const apiDir = path.join(root, "api");
      let checked = 0;
      if (fs.existsSync(apiDir)) {
        for (const f of fs.readdirSync(apiDir)) {
          if (f.endsWith(".js") || f.endsWith(".mjs")) {
            execFileSync(process.execPath, ["--check", path.join(apiDir, f)], { stdio: "pipe", timeout: 10000 });
            checked++;
          }
        }
      }
      steps.push({ step: "build_check", status: "done", detail: `تم فحص جميع ملفات الـ API (${checked} ملف) عبر node --check بنجاح.` });
    } catch (e) {
      const errOut = String(e?.stderr || e?.message || "").slice(0, 300);
      steps.push({ step: "build_check", status: "failed", detail: errOut });
      return { ok: false, steps, error: `فشل فحص الكود: ${errOut}` };
    }
  }

  // 2) Git add, commit, push (execFileSync — zero shell command injection)
  try {
    const safeBranch = /^[a-zA-Z0-9._/-]+$/.test(String(branch || "main")) ? String(branch || "main") : "main";
    const status = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim();
    if (status) {
      execFileSync("git", ["add", "-A"], { cwd: root, stdio: "pipe", timeout: 30000 });
      const safeMsg = String(commitMsg || "chore(joker-fullstack): autonomous update").replace(/[\r\n]/g, " ").slice(0, 140);
      execFileSync("git", ["commit", "-m", safeMsg], { cwd: root, stdio: "pipe", timeout: 30000 });
      execFileSync("git", ["push", "origin", safeBranch], { cwd: root, stdio: "pipe", timeout: 60000 });
      steps.push({ step: "git_push", status: "done", detail: `تم رفع التعديلات إلى GitHub (${safeBranch}) بنجاح.` });
    } else {
      steps.push({ step: "git_push", status: "done", detail: "لا توجد ملفات جديدة للـ commit — الكود متزامن مع GitHub." });
    }
  } catch (e) {
    const errOut = String(e?.stderr || e?.stdout || e?.message || "").slice(0, 300);
    steps.push({ step: "git_push", status: "failed", detail: errOut });
    return { ok: false, steps, error: `فشل الرفع على GitHub: ${errOut}` };
  }

  // 3) Vercel Production Deploy
  let deployUrl = "";
  if (runVercel) {
    try {
      const out = execSync("npx vercel --prod --yes", { cwd: root, encoding: "utf8", timeout: 150000 });
      const m = out.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/gi);
      deployUrl = m ? m[m.length - 1] : "https://mahmoud-qutb-systems.vercel.app";
      steps.push({ step: "vercel_deploy", status: "done", detail: `تم النشر لايف على Vercel: ${deployUrl}` });
    } catch (e) {
      const errOut = String(e?.stderr || e?.stdout || e?.message || "").slice(0, 350);
      steps.push({ step: "vercel_deploy", status: "failed", detail: errOut });
      return { ok: false, steps, error: `تم الرفع على GitHub لكن فشل نشر Vercel: ${errOut}` };
    }
  }

  return { ok: true, steps, deployUrl };
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireAdminSecret(req, res)) return;

  const authHeader = req.headers.authorization || "";
  const writable = isWritableLocalEnv();
  const { source, projects } = await loadManagedProjects(authHeader);

  if (req.method === "GET") {
    const action = String(req.query?.action || "list_projects");
    if (action === "list_projects") {
      return res.status(200).json({ ok: true, writable, source, projects });
    }
    if (action === "tree") {
      if (!requireLocalExecutionEnv(res)) return;
      if (!requireAdminSecret(req, res)) return;
      const slug = String(req.query?.project || "mahmoud-qutb");
      const { proj, root } = resolveProjectRoot(projects, slug);
      const files = walkTree(root, root);
      return res.status(200).json({ ok: true, writable, project: proj, root, count: files.length, files });
    }
    return res.status(400).json({ ok: false, error: "Unsupported GET action" });
  }

  if (!requireLocalExecutionEnv(res)) return;
  if (!requireAdminSecret(req, res)) return;

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "").trim();
    const slug = String(body.project || "mahmoud-qutb");
    const { proj, root } = resolveProjectRoot(projects, slug);

    if (action === "register_project") {
      const requestedLocalPath = String(body.local_path || "").trim();
      if (requestedLocalPath && !isWorkspacePathAllowed(requestedLocalPath)) {
        return res.status(403).json({ ok: false, error: "local_path is outside allowed workspace roots." });
      }
      const newProj = {
        slug: String(body.slug || "").replace(/[^a-z0-9-_]/gi, "").toLowerCase(),
        name: String(body.name || "").trim(),
        local_path: String(body.local_path || "").trim(),
        github_repo: String(body.github_repo || "").trim(),
        vercel_url: String(body.vercel_url || "").trim(),
        build_cmd: String(body.build_cmd || "").trim(),
        default_branch: String(body.default_branch || "main").trim(),
        is_active: true,
      };
      if (!newProj.slug || !newProj.name) {
        return res.status(400).json({ ok: false, error: "slug و name مطلوبين لتسجيل المشروع." });
      }
      // Save to Supabase managed_projects if table exists
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      let storedIn = "local_registry";
      try {
        const sr = await fetch(`${DEFAULT_SB_URL}/rest/v1/managed_projects`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: DEFAULT_SB_KEY,
            Authorization: `Bearer ${token || DEFAULT_SB_KEY}`,
            Prefer: "resolution=merge-duplicates,return=representation",
          },
          body: JSON.stringify(newProj),
        });
        if (sr.ok) storedIn = "supabase_managed_projects";
      } catch (_) {}

      if (writable) {
        const regPath = path.join(process.cwd(), "projects-registry.json");
        const cur = loadLocalRegistry().filter((p) => p.slug !== newProj.slug);
        cur.push(newProj);
        fs.writeFileSync(regPath, JSON.stringify({ version: "1.0.0", projects: cur }, null, 2), "utf8");
      }
      return res.status(200).json({ ok: true, storedIn, project: newProj });
    }

    if (action === "read_file") {
      const { norm, full } = safeResolveInside(root, body.filePath);
      if (isProtectedPath(norm)) {
        return res.status(403).json({ ok: false, error: "ملف محمي وممنوع قراءته أو تعديله." });
      }
      if (!fs.existsSync(full)) return res.status(404).json({ ok: false, error: `الملف غير موجود: ${norm}` });
      const content = fs.readFileSync(full, "utf8");
      return res.status(200).json({ ok: true, filePath: norm, size: content.length, content: content.slice(0, 80000) });
    }

    if (action === "edit_section") {
      const { norm, full } = safeResolveInside(root, body.filePath);
      if (isProtectedPath(norm)) {
        return res.status(403).json({ ok: false, error: "محظور تماماً لمس api/joker-voice.js أو الملفات المحمية." });
      }
      if (!writable) {
        return res.status(200).json({
          ok: true,
          mode: "cloud_readonly_notice",
          summaryAr: "التعديل البرمجي المباشر لملفات الكود والنشر عبر Git/Vercel يعمل من السيرفر المحلي (dev-server.mjs) لحماية سيرفر Vercel؛ شغّل dev-server.mjs محلياً لتنفيذ التعديل والنشر التلقائي.",
        });
      }
      if (!fs.existsSync(full)) return res.status(404).json({ ok: false, error: `الملف غير موجود: ${norm}` });
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) return res.status(500).json({ ok: false, error: "GEMINI_API_KEY غير مفعّل." });

      const original = fs.readFileSync(full, "utf8");
      const hasCrlf = original.includes("\r\n");
      const normOriginal = original.replace(/\r\n/g, "\n");
      const ai = await generateSectionEditWithGemini(norm, normOriginal, String(body.prompt || ""), apiKey);
      if (!ai) return res.status(502).json({ ok: false, error: "تعذر توليد التعديل عبر Gemini Free Tier." });

      // Backup before edit
      const bakDir = path.join(root, ".evolve-backups");
      fs.mkdirSync(bakDir, { recursive: true });
      const bakPath = path.join(bakDir, `${norm.replace(/[\\/]/g, "_")}.${Date.now()}.bak`);
      fs.writeFileSync(bakPath, original, "utf8");

      let updated = normOriginal;
      let appliedCount = 0;
      for (const p of ai.patches) {
        const f = String(p.find || "").replace(/\r\n/g, "\n");
        const r = String(p.replace ?? "").replace(/\r\n/g, "\n");
        if (f && updated.includes(f)) {
          updated = updated.replace(f, r);
          appliedCount++;
        }
      }
      if (!appliedCount) {
        return res.status(422).json({ ok: false, error: "لم يتم العثور على الجزء المستهدف داخل الملف بدقة." });
      }
      const finalText = hasCrlf ? updated.replace(/\n/g, "\r\n") : updated;
      fs.writeFileSync(full, finalText, "utf8");

      try {
        const checkDetail = verifyFileSyntax(full, finalText);
        let deployResult = null;
        if (body.autoDeploy) {
          deployResult = runVerifyAndDeploy(root, `feat(joker-fullstack): ${ai.summaryAr || norm}`, proj?.default_branch || "main", true);
        }
        return res.status(200).json({
          ok: true,
          filePath: norm,
          model: ai.model,
          summaryAr: ai.summaryAr,
          backupPath: path.relative(root, bakPath),
          checkDetail,
          deployResult,
        });
      } catch (syntaxErr) {
        fs.writeFileSync(full, original, "utf8");
        return res.status(422).json({
          ok: false,
          rolledBack: true,
          error: `تم اكتشاف خطأ في الفحص وتم الاسترجاع التلقائي (Auto-Rollback): ${syntaxErr.message}`,
        });
      }
    }

    if (action === "verify_and_deploy") {
      if (!enforcePolicy(req, res, { operation: "verify_and_deploy", requiredPermissions: ["git:deploy"], scope: slug, riskLevel: RISK_LEVELS.CRITICAL, requiresApproval: true, allowLegacyScopeOnlyToken: true, params: { slug, branch: String(body.branch || "main") }, approvalPreview: `فحص ورفع المشروع (${slug}) إلى GitHub / Vercel الإنتاجي.` })) return;
      const deployHook = String(body.deployHookUrl || process.env.VERCEL_DEPLOY_HOOK_URL || "").trim();
      if (!writable) {
        if (deployHook && /^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\//i.test(deployHook)) {
          const hr = await fetch(deployHook, { method: "POST" });
          const hj = await hr.json().catch(() => ({}));
          return res.status(hr.ok ? 200 : 500).json({
            ok: hr.ok,
            mode: "vercel_deploy_hook",
            steps: [
              {
                step: "vercel_deploy_hook",
                status: hr.ok ? "done" : "failed",
                detail: hr.ok
                  ? `تم إطلاق النشر التلقائي على Vercel بنجاح! Job ID: ${hj?.job?.id || "PENDING"}`
                  : `فشل إطلاق Deploy Hook (HTTP ${hr.status})`,
              },
            ],
            job: hj?.job || null,
          });
        }
        return res.status(200).json({
          ok: true,
          mode: "cloud_readonly_notice",
          steps: [{ step: "env_check", status: "done", detail: "أضف متغير VERCEL_DEPLOY_HOOK_URL في إعدادات Vercel (أو شغّل dev-server.mjs محلياً) للنشر التلقائي بضغطة زر." }],
        });
      }
      const result = runVerifyAndDeploy(root, body.commitMessage, proj?.default_branch || "main", body.runVercel !== false && !deployHook);
      if (result.ok && deployHook && /^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\//i.test(deployHook)) {
        const hr = await fetch(deployHook, { method: "POST" });
        const hj = await hr.json().catch(() => ({}));
        result.steps.push({
          step: "vercel_deploy_hook",
          status: hr.ok ? "done" : "failed",
          detail: hr.ok ? `تم إطلاق Deploy Hook بنجاح! Job: ${hj?.job?.id || "PENDING"}` : `فشل Hook (${hr.status})`,
        });
      }
      return res.status(result.ok ? 200 : 500).json(result);
    }

    return res.status(400).json({ ok: false, error: `Unknown action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Full-Stack Engineer API error" });
  }
}
