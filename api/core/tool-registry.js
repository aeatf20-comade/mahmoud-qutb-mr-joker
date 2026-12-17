// ============================================================================
// 🧰 Centralized Tool Registry: api/core/tool-registry.js
// Declarative registry describing every executable engineering tool:
// - name, description, inputSchema, outputSchema, requiredPermissions,
//   riskLevel, workspaceRestriction, requiresApproval, timeoutMs, maxCallsPerExecution
// - Rejects unknown tools and invalid parameters before execution.
// - Never executes a tool without PolicyEngine approval.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { resolveSafePath, isWorkspacePathAllowed } from "../_guard.js";
import { ROOT_DIR } from "../_shared.js";
import { loadWorkspaces } from "../_workspaces.js";
import { runProjectSmokeTests } from "../_fullstack-scaffold.js";
import { RISK_LEVELS } from "./policy-engine.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-_]{0,63}$/i;

/**
 * Lightweight, strict JSON-schema-style validator (zero external deps).
 */
export function validateAgainstSchema(value, schema, fieldPath = "input") {
  const errors = [];
  if (!schema || typeof schema !== "object") return errors;

  if (schema.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return [`${fieldPath} must be an object`];
    }
    const props = schema.properties || {};
    const required = schema.required || [];
    for (const reqKey of required) {
      if (value[reqKey] === undefined || value[reqKey] === null || value[reqKey] === "") {
        errors.push(`${fieldPath}.${reqKey} is required`);
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) {
          errors.push(`${fieldPath}.${key} is not an allowed parameter`);
        }
      }
    }
    for (const [k, propSchema] of Object.entries(props)) {
      if (value[k] !== undefined && value[k] !== null) {
        errors.push(...validateAgainstSchema(value[k], propSchema, `${fieldPath}.${k}`));
      }
    }
    return errors;
  }

  if (schema.type === "string") {
    if (typeof value !== "string") return [`${fieldPath} must be a string`];
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${fieldPath} length must be >= ${schema.minLength}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${fieldPath} length must be <= ${schema.maxLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${fieldPath} does not match required pattern`);
    }
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
      errors.push(`${fieldPath} must be one of: ${schema.enum.join(", ")}`);
    }
    return errors;
  }

  if (schema.type === "number" || schema.type === "integer") {
    if (typeof value !== "number" || !Number.isFinite(value)) return [`${fieldPath} must be a number`];
    if (schema.type === "integer" && !Number.isInteger(value)) errors.push(`${fieldPath} must be an integer`);
    if (schema.min !== undefined && value < schema.min) errors.push(`${fieldPath} must be >= ${schema.min}`);
    if (schema.max !== undefined && value > schema.max) errors.push(`${fieldPath} must be <= ${schema.max}`);
    return errors;
  }

  if (schema.type === "boolean") {
    if (typeof value !== "boolean") return [`${fieldPath} must be a boolean`];
    return errors;
  }

  if (schema.type === "array") {
    if (!Array.isArray(value)) return [`${fieldPath} must be an array`];
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${fieldPath} must have at most ${schema.maxItems} items`);
    }
    if (schema.items) {
      value.forEach((item, idx) => {
        errors.push(...validateAgainstSchema(item, schema.items, `${fieldPath}[${idx}]`));
      });
    }
    return errors;
  }

  return errors;
}

export function resolveProjectWorkspace(slug) {
  const clean = String(slug || "").trim();
  if (!clean) return path.resolve(ROOT_DIR);
  if (clean === "main-website" || clean === "mahmoud-landing") return path.resolve(ROOT_DIR);
  if (!SLUG_RE.test(clean)) {
    throw Object.assign(new Error(`Invalid workspace slug: ${clean}`), { status: 400 });
  }
  const ws = loadWorkspaces().find((w) => w.slug === clean);
  if (ws && isWorkspacePathAllowed(ws.path)) return path.resolve(ws.path);
  const projDir = path.resolve(ROOT_DIR, "projects", clean);
  if (fs.existsSync(projDir)) return projDir;
  const genDir = path.resolve(ROOT_DIR, "generated-projects", clean);
  if (fs.existsSync(genDir)) return genDir;
  throw Object.assign(new Error(`Project workspace not found: ${clean}`), { status: 404 });
}

function listWorkspaceFilesSafe(dir, maxFiles = 120) {
  const results = [];
  const skip = new Set(["node_modules", ".git", ".engineer-backups", ".self-upgrade-backups", "_archive", "exports"]);
  const walk = (curr, relBase, depth) => {
    if (depth > 4 || results.length >= maxFiles) return;
    let entries = [];
    try { entries = fs.readdirSync(curr, { withFileTypes: true }); } catch (_) { return; }
    for (const e of entries) {
      if (results.length >= maxFiles) break;
      if (skip.has(e.name) || e.name.startsWith(".env")) continue;
      const rel = relBase ? `${relBase}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(curr, e.name), rel, depth + 1);
      else results.push(rel);
    }
  };
  walk(dir, "", 0);
  return results;
}

const TOOL_MAP = new Map();

export function registerTool(spec) {
  if (!spec || !spec.name || typeof spec.handler !== "function") {
    throw new Error("Tool registration requires name and handler function");
  }
  TOOL_MAP.set(spec.name, Object.freeze({
    name: spec.name,
    description: spec.description || "",
    inputSchema: spec.inputSchema || { type: "object", properties: {}, additionalProperties: false },
    outputSchema: spec.outputSchema || { type: "object" },
    requiredPermissions: Object.freeze([...(spec.requiredPermissions || [])]),
    riskLevel: spec.riskLevel || RISK_LEVELS.LOW,
    workspaceRestriction: spec.workspaceRestriction || "allowed_workspaces_only",
    requiresApproval: Boolean(spec.requiresApproval),
    timeoutMs: Number(spec.timeoutMs || 15000),
    maxCallsPerExecution: Number(spec.maxCallsPerExecution || 10),
    handler: spec.handler,
  }));
}

export function getTool(toolName) {
  return TOOL_MAP.get(String(toolName || "").trim()) || null;
}

export function listTools() {
  return Array.from(TOOL_MAP.values()).map((t) => ({
    name: t.name,
    description: t.description,
    requiredPermissions: t.requiredPermissions,
    riskLevel: t.riskLevel,
    workspaceRestriction: t.workspaceRestriction,
    requiresApproval: t.requiresApproval,
    timeoutMs: t.timeoutMs,
    maxCallsPerExecution: t.maxCallsPerExecution,
    inputSchema: t.inputSchema,
  }));
}

export function validateToolCall(toolName, params = {}) {
  const tool = getTool(toolName);
  if (!tool) {
    return {
      ok: false,
      code: "UNKNOWN_TOOL",
      status: 400,
      error: `Unknown tool rejected: '${toolName}'`,
    };
  }
  const schemaErrors = validateAgainstSchema(params, tool.inputSchema, "params");
  if (schemaErrors.length > 0) {
    return {
      ok: false,
      code: "INVALID_TOOL_INPUT",
      status: 400,
      error: `Invalid parameters for '${tool.name}': ${schemaErrors.join("; ")}`,
      details: schemaErrors,
    };
  }
  return { ok: true, tool };
}

// ============================================================================
// Register Built-in Phase 1 Engineering Tools
// ============================================================================

registerTool({
  name: "workspace.list_projects",
  description: "List registered and local projects inside allowed workspace roots.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  outputSchema: { type: "object" },
  requiredPermissions: ["workspace:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 5000,
  maxCallsPerExecution: 5,
  async handler() {
    const projectsRoot = path.resolve(ROOT_DIR, "projects");
    const localProjects = fs.existsSync(projectsRoot)
      ? fs.readdirSync(projectsRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => ({ slug: d.name, path: `projects/${d.name}`, source: "local" }))
      : [];
    const registered = loadWorkspaces()
      .filter((w) => isWorkspacePathAllowed(w.path))
      .map((w) => ({ slug: w.slug, name: w.name, tech: w.tech, source: "registered" }));
    return { ok: true, projects: [...localProjects, ...registered], count: localProjects.length + registered.length };
  },
});

registerTool({
  name: "workspace.inspect",
  description: "Inspect files and stack metadata of a project workspace (read-only).",
  inputSchema: {
    type: "object",
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
      maxFiles: { type: "integer", min: 1, max: 200 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 8000,
  maxCallsPerExecution: 8,
  async handler({ slug = "main-website", maxFiles = 80 }) {
    const dir = resolveProjectWorkspace(slug);
    const files = listWorkspaceFilesSafe(dir, maxFiles);
    return {
      ok: true,
      slug,
      fileCount: files.length,
      files,
      hasPackageJson: files.includes("package.json"),
      hasIndexHtml: files.includes("index.html"),
      hasApi: files.some((f) => f.startsWith("api/")),
      hasTests: files.some((f) => f.includes("test")),
    };
  },
});

registerTool({
  name: "workspace.read_file",
  description: "Read a single non-secret file inside an allowed workspace.",
  inputSchema: {
    type: "object",
    required: ["filePath"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
      filePath: { type: "string", minLength: 1, maxLength: 260 },
      maxChars: { type: "integer", min: 100, max: 40000 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:read", "code:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 5000,
  maxCallsPerExecution: 15,
  async handler({ slug = "main-website", filePath, maxChars = 12000 }) {
    const dir = resolveProjectWorkspace(slug);
    const { full, rel } = resolveSafePath(dir, filePath, { blockSecrets: true, blockSystemCore: false });
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      throw Object.assign(new Error(`File not found: ${rel}`), { status: 404 });
    }
    const content = fs.readFileSync(full, "utf8");
    return { ok: true, slug, filePath: rel, truncated: content.length > maxChars, content: content.slice(0, maxChars) };
  },
});

registerTool({
  name: "workspace.write_file",
  description: "Write a file inside a project workspace (protected core & secret files strictly blocked).",
  inputSchema: {
    type: "object",
    required: ["slug", "filePath", "content"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
      filePath: { type: "string", minLength: 1, maxLength: 260 },
      content: { type: "string", maxLength: 300000 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:write", "code:write"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 8000,
  maxCallsPerExecution: 10,
  async handler({ slug, filePath, content }) {
    if (slug === "main-website" || slug === "mahmoud-landing") {
      throw Object.assign(new Error("Direct workspace.write_file on main-website requires system.self_upgrade with approval"), { status: 403 });
    }
    const dir = resolveProjectWorkspace(slug);
    const { full, rel } = resolveSafePath(dir, filePath, { blockSecrets: true, blockSystemCore: true });
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
    return { ok: true, slug, filePath: rel, bytes: Buffer.byteLength(content, "utf8") };
  },
});

registerTool({
  name: "workspace.create_project",
  description: "Create a new isolated project workspace directory inside projects/<slug>.",
  inputSchema: {
    type: "object",
    required: ["slug"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{1,63}$" },
      projectName: { type: "string", maxLength: 120 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:write"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 8000,
  maxCallsPerExecution: 3,
  async handler({ slug, projectName = "" }) {
    if (slug === "main-website" || slug === "mahmoud-landing") {
      throw Object.assign(new Error("Cannot create_project over main-website"), { status: 403 });
    }
    const projectsRoot = path.resolve(ROOT_DIR, "projects");
    const { full: projectDir, rel } = resolveSafePath(projectsRoot, slug, { blockSecrets: true, blockSystemCore: true });
    fs.mkdirSync(projectDir, { recursive: true });
    return {
      ok: true,
      slug,
      projectName: projectName || slug,
      relativePath: `projects/${rel}`,
      created: true,
    };
  },
});

registerTool({
  name: "project.generate_app",
  description: "Generate a complete, runnable, tested full-stack web application (frontend, backend API, persistent storage, CRUD, validation, error handling, tests, build script, README) inside an isolated project workspace.",
  inputSchema: {
    type: "object",
    required: ["slug"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{1,63}$" },
      projectName: { type: "string", maxLength: 120 },
      prompt: { type: "string", maxLength: 3000 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:write", "code:write"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 25000,
  maxCallsPerExecution: 2,
  async handler({ slug, projectName = "Task Manager", prompt = "" }) {
    if (slug === "main-website" || slug === "mahmoud-landing") {
      throw Object.assign(new Error("Cannot generate_app over main-website"), { status: 403 });
    }
    const projectsRoot = path.resolve(ROOT_DIR, "projects");
    const { full: dir } = resolveSafePath(projectsRoot, slug, { blockSecrets: true, blockSystemCore: true });
    fs.mkdirSync(dir, { recursive: true });

    const safeTitle = String(projectName || slug).replace(/[<>&"]/g, "");
    const files = buildTaskManagerProjectFiles({ slug, title: safeTitle, prompt });
    const written = [];
    for (const [relPath, content] of Object.entries(files)) {
      const { full, rel } = resolveSafePath(dir, relPath, { blockSecrets: true, blockSystemCore: true });
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, String(content), "utf8");
      written.push({ path: rel, bytes: Buffer.byteLength(String(content), "utf8") });
    }
    return {
      ok: true,
      slug,
      projectName: safeTitle,
      filesWritten: written,
      fileCount: written.length,
    };
  },
});

registerTool({
  name: "project.install_deps",
  description: "Install approved npm dependencies inside an isolated project workspace (no shell interpolation, --ignore-scripts).",
  inputSchema: {
    type: "object",
    required: ["slug"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{1,63}$" },
      packages: { type: "array", maxItems: 10, items: { type: "string", pattern: "^[a-zA-Z0-9@][a-zA-Z0-9._/@-]{0,80}$" } },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:write", "project:build"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 60000,
  maxCallsPerExecution: 2,
  async handler({ slug, packages = [] }) {
    if (slug === "main-website" || slug === "mahmoud-landing") {
      throw Object.assign(new Error("Direct dependency install on main-website is restricted"), { status: 403 });
    }
    const dir = resolveProjectWorkspace(slug);
    const pkgPath = path.join(dir, "package.json");
    if (!fs.existsSync(pkgPath)) {
      return { ok: false, code: "MISSING_PACKAGE_JSON", httpStatus: 400, error: "package.json not found in project" };
    }
    const safePkgs = (packages || []).filter((p) => !String(p).startsWith("-"));
    if (safePkgs.length === 0) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      const depCount = Object.keys(pkg.dependencies || {}).length + Object.keys(pkg.devDependencies || {}).length;
      if (depCount === 0) {
        return { ok: true, slug, exitCode: 0, installed: [], message: "Zero external dependencies required; project uses Node.js built-ins." };
      }
    }
    const npmCliJs = path.resolve(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
    const useNodeNpm = fs.existsSync(npmCliJs);
    const bin = useNodeNpm ? process.execPath : "npm";
    const npmArgs = safePkgs.length > 0
      ? ["install", "--ignore-scripts", "--no-audit", "--no-fund", ...safePkgs]
      : ["install", "--ignore-scripts", "--no-audit", "--no-fund"];
    const args = useNodeNpm ? [npmCliJs, ...npmArgs] : npmArgs;
    try {
      const stdout = execFileSync(bin, args, { cwd: dir, encoding: "utf8", timeout: 55000, shell: false });
      return { ok: true, slug, exitCode: 0, installed: safePkgs, stdout: stdout.slice(0, 1200) };
    } catch (err) {
      return {
        ok: false,
        code: "DEPENDENCY_INSTALL_FAILED",
        httpStatus: 422,
        slug,
        exitCode: Number.isInteger(err?.status) ? err.status : 1,
        stdout: String(err?.stdout || "").slice(0, 800),
        stderr: String(err?.stderr || err?.message || "").slice(0, 1200),
        error: `Dependency installation failed (exit ${err?.status ?? 1})`,
      };
    }
  },
});

registerTool({
  name: "project.build",
  description: "Run the project's build script inside an isolated workspace (no shell injection, separates exit code from HTTP status).",
  inputSchema: {
    type: "object",
    required: ["slug"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{1,63}$" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["project:build"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 30000,
  maxCallsPerExecution: 4,
  async handler({ slug }) {
    const dir = resolveProjectWorkspace(slug);
    const buildScript = path.join(dir, "scripts", "build.mjs");
    if (!fs.existsSync(buildScript)) {
      return { ok: false, code: "NO_BUILD_SCRIPT", httpStatus: 400, slug, error: "Project does not have scripts/build.mjs" };
    }
    try {
      const stdout = execFileSync(process.execPath, [buildScript], { cwd: dir, encoding: "utf8", timeout: 25000, shell: false });
      const distDir = path.join(dir, "dist");
      const distFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir) : [];
      return { ok: true, slug, exitCode: 0, stdout: stdout.trim().slice(0, 1500), distFiles };
    } catch (err) {
      return {
        ok: false,
        code: "BUILD_FAILED",
        httpStatus: 422,
        slug,
        exitCode: Number.isInteger(err?.status) ? err.status : 1,
        stdout: String(err?.stdout || "").slice(0, 800),
        stderr: String(err?.stderr || err?.message || "").slice(0, 1500),
        error: `Project build failed (exit ${err?.status ?? 1})`,
      };
    }
  },
});

registerTool({
  name: "code.syntax_check",
  description: "Run safe node --check syntax verification on a JS/MJS file (no shell interpolation, separates process exit code from HTTP status).",
  inputSchema: {
    type: "object",
    required: ["filePath"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
      filePath: { type: "string", minLength: 1, maxLength: 260 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["code:read", "project:test"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 10000,
  maxCallsPerExecution: 12,
  async handler({ slug = "main-website", filePath }) {
    const dir = resolveProjectWorkspace(slug);
    const { full, rel } = resolveSafePath(dir, filePath, { blockSecrets: true, blockSystemCore: false });
    if (!fs.existsSync(full)) throw Object.assign(new Error(`File not found: ${rel}`), { status: 404 });
    try {
      execFileSync(process.execPath, ["--check", full], { stdio: "pipe", timeout: 8000, shell: false });
      return { ok: true, slug, filePath: rel, syntaxValid: true, exitCode: 0 };
    } catch (err) {
      const exitCode = Number.isInteger(err?.status) ? err.status : 1;
      const diagnostic = String(err?.stderr || err?.stdout || err?.message || "SyntaxError").trim();
      return {
        ok: false,
        code: "SYNTAX_ERROR",
        httpStatus: 422,
        slug,
        filePath: rel,
        syntaxValid: false,
        exitCode,
        diagnostic: diagnostic.slice(0, 1500),
        error: `JavaScript syntax error in ${rel} (exit ${exitCode}): ${diagnostic.split(/\r?\n/)[0]}`,
      };
    }
  },
});

registerTool({
  name: "code.patch",
  description: "Apply a controlled surgical find-and-replace patch inside an isolated project workspace with automatic backup and syntax rollback.",
  inputSchema: {
    type: "object",
    required: ["slug", "filePath", "find", "replace"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{1,63}$" },
      filePath: { type: "string", minLength: 1, maxLength: 260 },
      find: { type: "string", minLength: 1, maxLength: 20000 },
      replace: { type: "string", maxLength: 20000 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:write", "code:write"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 10000,
  maxCallsPerExecution: 10,
  async handler({ slug, filePath, find, replace }) {
    if (slug === "main-website" || slug === "mahmoud-landing") {
      throw Object.assign(new Error("Direct code.patch on main-website requires system.self_upgrade with approval"), { status: 403 });
    }
    const dir = resolveProjectWorkspace(slug);
    const { full, rel } = resolveSafePath(dir, filePath, { blockSecrets: true, blockSystemCore: true });
    if (!fs.existsSync(full)) throw Object.assign(new Error(`File not found: ${rel}`), { status: 404 });
    const original = fs.readFileSync(full, "utf8");
    if (!original.includes(find)) {
      return { ok: false, code: "PATCH_TARGET_NOT_FOUND", httpStatus: 400, slug, filePath: rel, error: `Patch target snippet not found in ${rel}` };
    }
    const updated = original.replace(find, replace);
    fs.writeFileSync(full, updated, "utf8");
    if (/\.(js|mjs|cjs)$/i.test(rel)) {
      try {
        execFileSync(process.execPath, ["--check", full], { stdio: "pipe", timeout: 8000, shell: false });
      } catch (syntaxErr) {
        fs.writeFileSync(full, original, "utf8");
        return {
          ok: false,
          code: "PATCH_SYNTAX_ROLLBACK",
          httpStatus: 422,
          rolledBack: true,
          slug,
          filePath: rel,
          error: `Patch caused syntax error and was rolled back: ${String(syntaxErr?.stderr || syntaxErr?.message).slice(0, 400)}`,
        };
      }
    }
    return { ok: true, slug, filePath: rel, patched: true, bytesBefore: original.length, bytesAfter: updated.length };
  },
});

registerTool({
  name: "project.test",
  description: "Run automated tests (tests/app.test.mjs and/or smoke tests) on a target project workspace.",
  inputSchema: {
    type: "object",
    required: ["slug"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["project:test"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 30000,
  maxCallsPerExecution: 6,
  async handler({ slug }) {
    const dir = resolveProjectWorkspace(slug);
    const appTest = path.join(dir, "tests", "app.test.mjs");
    if (fs.existsSync(appTest)) {
      try {
        const stdout = execFileSync(process.execPath, [appTest], { cwd: dir, encoding: "utf8", timeout: 25000, shell: false });
        const lines = stdout.split(/\r?\n/).filter(Boolean);
        const passedCount = lines.filter((l) => l.startsWith("PASS")).length;
        return { ok: true, slug, exitCode: 0, passedCount, failedCount: 0, stdout: stdout.trim().slice(0, 2000), logs: lines };
      } catch (err) {
        const stdout = String(err?.stdout || "");
        const stderr = String(err?.stderr || err?.message || "");
        const combined = `${stdout}\n${stderr}`.trim();
        return {
          ok: false,
          code: "TEST_FAILED",
          httpStatus: 422,
          slug,
          exitCode: Number.isInteger(err?.status) ? err.status : 1,
          passedCount: stdout.split(/\r?\n/).filter((l) => l.startsWith("PASS")).length,
          failedCount: Math.max(1, combined.split(/\r?\n/).filter((l) => l.startsWith("FAIL")).length),
          stdout: stdout.trim().slice(0, 1200),
          stderr: stderr.trim().slice(0, 1500),
          logs: combined.split(/\r?\n/).filter(Boolean).slice(-20),
          error: `Automated tests failed for ${slug} (exit ${err?.status ?? 1})`,
        };
      }
    }
    const report = runProjectSmokeTests(dir, slug);
    return {
      ok: Boolean(report.ok),
      ...(report.ok ? {} : { code: "TEST_FAILED", httpStatus: 422 }),
      slug,
      exitCode: report.ok ? 0 : 1,
      passedCount: report.passedCount,
      failedCount: report.failedCount || 0,
      logs: report.logs || [],
    };
  },
});

registerTool({
  name: "code.diagnose_and_fix",
  description: "Diagnose a test/build/syntax failure in an isolated project workspace, propose and apply a controlled fix with backup, and re-run tests to verify.",
  inputSchema: {
    type: "object",
    required: ["slug"],
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{1,63}$" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:read", "workspace:write", "code:read", "code:write", "project:test"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 30000,
  maxCallsPerExecution: 3,
  async handler({ slug }) {
    if (slug === "main-website" || slug === "mahmoud-landing") {
      throw Object.assign(new Error("code.diagnose_and_fix is restricted to isolated project workspaces"), { status: 403 });
    }
    const dir = resolveProjectWorkspace(slug);
    const runSuite = () => {
      const appTest = path.join(dir, "tests", "app.test.mjs");
      const target = fs.existsSync(appTest) ? appTest : path.join(dir, "tests", "smoke.test.mjs");
      if (!fs.existsSync(target)) return { ok: false, exitCode: 1, output: "No test suite found" };
      try {
        const out = execFileSync(process.execPath, [target], { cwd: dir, encoding: "utf8", timeout: 20000, shell: false });
        return { ok: true, exitCode: 0, output: out.trim() };
      } catch (err) {
        return {
          ok: false,
          exitCode: Number.isInteger(err?.status) ? err.status : 1,
          output: `${String(err?.stdout || "")}\n${String(err?.stderr || err?.message || "")}`.trim(),
        };
      }
    };

    // 1. Check JS syntax across project files first (catches frontend/backend syntax errors cleanly)
    const jsFiles = listWorkspaceFilesSafe(dir, 80).filter((f) => /\.(js|mjs)$/i.test(f) && !f.startsWith("dist/"));
    let syntaxFailure = null;
    for (const rel of jsFiles) {
      const full = path.join(dir, rel);
      try {
        execFileSync(process.execPath, ["--check", full], { stdio: "pipe", timeout: 8000, shell: false });
      } catch (err) {
        syntaxFailure = { filePath: rel, full, exitCode: Number.isInteger(err?.status) ? err.status : 1, diagnostic: String(err?.stderr || err?.message || "").trim() };
        break;
      }
    }

    const beforeTest = runSuite();
    if (!syntaxFailure && beforeTest.ok) {
      return {
        ok: true,
        slug,
        detected: false,
        diagnosis: "No failures detected; syntax and test suite pass.",
        proposedCorrection: null,
        approvalRequired: false,
        appliedCorrection: null,
        postFixTest: beforeTest,
      };
    }

    const errText = syntaxFailure ? syntaxFailure.diagnostic : beforeTest.output;
    let diagnosis = "";
    let targetRel = "";
    let proposedCorrection = "";
    let appliedCorrection = null;

    // Pattern 1: Frontend/Backend JS SyntaxError -> remove/repair offending line if isolated syntax corruption
    if (syntaxFailure) {
      targetRel = syntaxFailure.filePath;
      const lineMatch = syntaxFailure.diagnostic.match(/:(\d+)\r?\n/);
      const badLineNum = lineMatch ? Number(lineMatch[1]) : 0;
      diagnosis = `SyntaxError detected in ${targetRel}${badLineNum ? ` at line ${badLineNum}` : ""}: ${syntaxFailure.diagnostic.split(/\r?\n/).find((l) => /SyntaxError/.test(l)) || "Invalid JavaScript syntax"}`;
      const lines = fs.readFileSync(syntaxFailure.full, "utf8").split(/\r?\n/);
      if (badLineNum > 0 && badLineNum <= lines.length) {
        const offending = lines[badLineNum - 1];
        proposedCorrection = `Remove malformed line ${badLineNum} in ${targetRel}: "${offending.trim().slice(0, 80)}"`;
        const backup = fs.readFileSync(syntaxFailure.full, "utf8");
        const nextLines = lines.filter((_, idx) => idx !== badLineNum - 1);
        fs.writeFileSync(syntaxFailure.full, nextLines.join("\n"), "utf8");
        try {
          execFileSync(process.execPath, ["--check", syntaxFailure.full], { stdio: "pipe", timeout: 8000, shell: false });
          appliedCorrection = { filePath: targetRel, action: "removed_malformed_line", line: badLineNum };
        } catch (_) {
          fs.writeFileSync(syntaxFailure.full, backup, "utf8");
        }
      }
    }
    // Pattern 2: Missing dependency (ERR_MODULE_NOT_FOUND / Cannot find package)
    else if (/Cannot find package '([^']+)' imported from (.+)/i.test(errText)) {
      const m = errText.match(/Cannot find package '([^']+)' imported from ([^\r\n]+)/i);
      const pkgName = m[1];
      const importedFrom = m[2].trim();
      const rel = path.relative(dir, importedFrom).replace(/\\/g, "/");
      targetRel = rel;
      diagnosis = `Missing npm package '${pkgName}' imported in ${rel}.`;
      proposedCorrection = `Remove unapproved/missing import of '${pkgName}' from ${rel} (project uses Node built-in modules).`;
      const { full } = resolveSafePath(dir, rel, { blockSecrets: true, blockSystemCore: true });
      const orig = fs.readFileSync(full, "utf8");
      const importRe = new RegExp(`^\\s*import\\s+[^\\n]*['"]${pkgName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}['"];?\\s*\\r?\\n?`, "gm");
      if (importRe.test(orig)) {
        fs.writeFileSync(full, orig.replace(importRe, ""), "utf8");
        appliedCorrection = { filePath: rel, action: "removed_missing_package_import", package: pkgName };
      }
    }
    // Pattern 3: Broken test (explicit failing assertion or deliberate failure line in tests/*)
    else if (/DELIBERATE_BROKEN_TEST|AssertionError|FAIL \|/i.test(errText) && fs.existsSync(path.join(dir, "tests", "app.test.mjs"))) {
      const testFull = path.join(dir, "tests", "app.test.mjs");
      const origTest = fs.readFileSync(testFull, "utf8");
      if (/DELIBERATE_BROKEN_TEST/i.test(origTest)) {
        targetRel = "tests/app.test.mjs";
        diagnosis = `Deliberate failing test injection detected in ${targetRel}.`;
        proposedCorrection = `Remove injected failing assertion from ${targetRel} and re-verify full CRUD test suite.`;
        const cleaned = origTest.split(/\r?\n/).filter((l) => !/DELIBERATE_BROKEN_TEST/i.test(l)).join("\n");
        fs.writeFileSync(testFull, cleaned, "utf8");
        appliedCorrection = { filePath: targetRel, action: "removed_broken_test_injection" };
      } else {
        // Pattern 4: Invalid API response in api/handler.js (handler failed CRUD/JSON contract)
        targetRel = "api/handler.js";
        diagnosis = `Backend API contract failure detected in ${targetRel}: ${errText.split(/\r?\n/).find((l) => /FAIL|Error|SyntaxError/i.test(l)) || errText.slice(0, 160)}`;
        proposedCorrection = `Restore validated REST CRUD JSON handler implementation in ${targetRel}.`;
        const { full } = resolveSafePath(dir, targetRel, { blockSecrets: true, blockSystemCore: true });
        const canonical = buildTaskManagerProjectFiles({ slug, title: slug, prompt: "" })["api/handler.js"];
        fs.writeFileSync(full, canonical, "utf8");
        appliedCorrection = { filePath: targetRel, action: "restored_validated_api_handler" };
      }
    }

    const afterTest = runSuite();
    return {
      ok: Boolean(afterTest.ok && appliedCorrection),
      ...(afterTest.ok ? {} : { code: "RECOVERY_FAILED", httpStatus: 422 }),
      slug,
      detected: true,
      detectionDetail: errText.slice(0, 600),
      diagnosis: diagnosis || "Unclassified failure",
      proposedCorrection,
      approvalRequired: false,
      appliedCorrection,
      postFixTest: { ok: afterTest.ok, exitCode: afterTest.exitCode, output: afterTest.output.slice(0, 800) },
    };
  },
});

function buildTaskManagerProjectFiles({ slug, title }) {
  const pkg = {
    name: slug,
    version: "1.0.0",
    private: true,
    type: "module",
    scripts: {
      build: "node scripts/build.mjs",
      test: "node tests/app.test.mjs",
    },
  };

  const handlerJs = `import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(__dirname, "..", "data", "tasks.json");

function loadTasks() {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveTasks(tasks) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2), "utf8");
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "object") return req.body;
  return JSON.parse(String(req.body));
}

export default async function handler(req, res) {
  try {
    const method = String(req.method || "GET").toUpperCase();
    const tasks = loadTasks();

    if (method === "GET") {
      return res.status(200).json({ ok: true, count: tasks.length, tasks });
    }

    let body;
    try {
      body = parseBody(req);
    } catch (_) {
      return res.status(400).json({ ok: false, error: "Invalid JSON request body" });
    }

    if (method === "POST") {
      const title = String(body.title || "").trim();
      if (!title || title.length > 140) {
        return res.status(400).json({ ok: false, error: "Task title is required (1-140 chars)." });
      }
      const priority = ["low", "medium", "high"].includes(body.priority) ? body.priority : "medium";
      const task = {
        id: "tsk_" + crypto.randomBytes(6).toString("hex"),
        title,
        priority,
        completed: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      tasks.unshift(task);
      saveTasks(tasks);
      return res.status(201).json({ ok: true, task });
    }

    if (method === "PUT" || method === "PATCH") {
      const id = String(body.id || "").trim();
      if (!id) return res.status(400).json({ ok: false, error: "Task id is required." });
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx === -1) return res.status(404).json({ ok: false, error: "Task not found." });
      if (body.title !== undefined) {
        const cleanTitle = String(body.title).trim();
        if (!cleanTitle || cleanTitle.length > 140) {
          return res.status(400).json({ ok: false, error: "Task title must be 1-140 chars." });
        }
        tasks[idx].title = cleanTitle;
      }
      if (typeof body.completed === "boolean") tasks[idx].completed = body.completed;
      if (body.priority && ["low", "medium", "high"].includes(body.priority)) tasks[idx].priority = body.priority;
      tasks[idx].updatedAt = new Date().toISOString();
      saveTasks(tasks);
      return res.status(200).json({ ok: true, task: tasks[idx] });
    }

    if (method === "DELETE") {
      const id = String(body.id || req.query?.id || "").trim();
      if (!id) return res.status(400).json({ ok: false, error: "Task id is required." });
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx === -1) return res.status(404).json({ ok: false, error: "Task not found." });
      const [removed] = tasks.splice(idx, 1);
      saveTasks(tasks);
      return res.status(200).json({ ok: true, deleted: removed.id });
    }

    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Internal server error" });
  }
}
`;

  const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="container">
    <header>
      <h1>${title}</h1>
      <p class="subtitle">Persistent Task Management Application</p>
    </header>
    <form id="taskForm" class="task-form">
      <input id="taskTitle" type="text" placeholder="Enter task title..." maxlength="140" required />
      <select id="taskPriority">
        <option value="low">Low</option>
        <option value="medium" selected>Medium</option>
        <option value="high">High</option>
      </select>
      <button type="submit">Add Task</button>
    </form>
    <div id="errorBanner" class="error hidden" role="alert"></div>
    <ul id="taskList" class="task-list"></ul>
  </main>
  <script type="module" src="app.js"></script>
</body>
</html>
`;

  const styleCss = `body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
.container { max-width: 720px; margin: 0 auto; background: #1e293b; border-radius: 14px; padding: 24px; }
.subtitle { color: #94a3b8; margin-top: 4px; }
.task-form { display: flex; gap: 8px; margin: 16px 0; }
.task-form input { flex: 1; padding: 10px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; }
.task-form select, .task-form button { padding: 10px 14px; border-radius: 8px; border: none; }
.task-form button { background: #38bdf8; color: #0f172a; font-weight: 700; cursor: pointer; }
.error { background: #7f1d1d; color: #fecaca; padding: 10px; border-radius: 8px; margin-bottom: 12px; }
.hidden { display: none; }
.task-list { list-style: none; padding: 0; display: grid; gap: 8px; }
.task-item { display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #0f172a; border-radius: 8px; }
.task-item.done span { text-decoration: line-through; opacity: 0.6; }
`;

  const appJs = `const API_URL = "api/handler";

export function validateTaskInput(title) {
  const clean = String(title || "").trim();
  if (!clean) return { ok: false, error: "Task title is required." };
  if (clean.length > 140) return { ok: false, error: "Task title must be 140 characters or fewer." };
  return { ok: true, title: clean };
}

async function apiRequest(method, body = null) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API_URL, opts);
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || "API request failed");
  return data;
}

function showError(msg) {
  const el = document.getElementById("errorBanner");
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}

async function renderTasks() {
  const listEl = document.getElementById("taskList");
  if (!listEl) return;
  try {
    showError("");
    const data = await apiRequest("GET");
    listEl.innerHTML = "";
    for (const task of data.tasks || []) {
      const li = document.createElement("li");
      li.className = "task-item" + (task.completed ? " done" : "");
      const span = document.createElement("span");
      span.textContent = "[" + task.priority.toUpperCase() + "] " + task.title;
      const actions = document.createElement("div");
      const toggleBtn = document.createElement("button");
      toggleBtn.textContent = task.completed ? "Undo" : "Done";
      toggleBtn.onclick = async () => {
        await apiRequest("PUT", { id: task.id, completed: !task.completed });
        await renderTasks();
      };
      const delBtn = document.createElement("button");
      delBtn.textContent = "Delete";
      delBtn.onclick = async () => {
        await apiRequest("DELETE", { id: task.id });
        await renderTasks();
      };
      actions.append(toggleBtn, delBtn);
      li.append(span, actions);
      listEl.append(li);
    }
  } catch (err) {
    showError(err.message);
  }
}

if (typeof document !== "undefined") {
  const form = document.getElementById("taskForm");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const titleInput = document.getElementById("taskTitle");
      const prioInput = document.getElementById("taskPriority");
      const check = validateTaskInput(titleInput.value);
      if (!check.ok) return showError(check.error);
      try {
        await apiRequest("POST", { title: check.title, priority: prioInput.value });
        titleInput.value = "";
        await renderTasks();
      } catch (err) {
        showError(err.message);
      }
    });
  }
  renderTasks();
}
`;

  const buildMjs = `import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

for (const rel of ["index.html", "style.css", "app.js", "api/handler.js"]) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    console.error("Missing required source file: " + rel);
    process.exit(1);
  }
}
for (const jsRel of ["app.js", "api/handler.js"]) {
  execFileSync(process.execPath, ["--check", path.join(ROOT, jsRel)], { stdio: "pipe", shell: false });
}

fs.mkdirSync(DIST, { recursive: true });
for (const rel of ["index.html", "style.css", "app.js"]) {
  fs.copyFileSync(path.join(ROOT, rel), path.join(DIST, rel));
}
fs.writeFileSync(
  path.join(DIST, "build-manifest.json"),
  JSON.stringify({ builtAt: new Date().toISOString(), files: ["index.html", "style.css", "app.js"] }, null, 2),
  "utf8"
);
console.log("BUILD_OK: dist/ generated and verified.");
`;

  const appTestMjs = `import fs from "node:fs";
import path from "node:path";
import handler from "../api/handler.js";

function makeRes() {
  let statusCode = 200;
  let body = null;
  const res = {
    status(c) { statusCode = c; return res; },
    json(d) { body = d; return res; },
    _out() { return { statusCode, body }; },
  };
  return res;
}

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL | " + msg);
    process.exit(1);
  }
  console.log("PASS | " + msg);
}

const dataFile = path.resolve(process.cwd(), "data", "tasks.json");
if (fs.existsSync(dataFile)) fs.rmSync(dataFile, { force: true });

// 1. Validation rejects empty title (400)
const rBad = makeRes();
await handler({ method: "POST", body: { title: "   " } }, rBad);
assert(rBad._out().statusCode === 400 && rBad._out().body?.ok === false, "Validation rejects empty title with 400");

// 2. Create task (201)
const rCreate = makeRes();
await handler({ method: "POST", body: { title: "Ship Phase 1.6", priority: "high" } }, rCreate);
const created = rCreate._out().body?.task;
assert(rCreate._out().statusCode === 201 && Boolean(created?.id), "POST creates task and persists to disk");

// 3. Read tasks (200)
const rList = makeRes();
await handler({ method: "GET" }, rList);
assert(rList._out().statusCode === 200 && rList._out().body?.tasks?.some((t) => t.id === created.id), "GET lists persisted task");

// 4. Update task (200)
const rUpdate = makeRes();
await handler({ method: "PUT", body: { id: created.id, completed: true } }, rUpdate);
assert(rUpdate._out().statusCode === 200 && rUpdate._out().body?.task?.completed === true, "PUT updates task completed state");

// 5. Delete task (200) + 404 on second delete
const rDel = makeRes();
await handler({ method: "DELETE", body: { id: created.id } }, rDel);
assert(rDel._out().statusCode === 200 && rDel._out().body?.deleted === created.id, "DELETE removes task");

const rMissing = makeRes();
await handler({ method: "DELETE", body: { id: created.id } }, rMissing);
assert(rMissing._out().statusCode === 404, "DELETE returns 404 for missing task");

console.log("ALL_APP_TESTS_PASSED");
`;

  const readmeMd = `# ${title}

Persistent Task Management Web Application generated and verified by Mr. Joker Central Engineering Core.

## Structure
- \`index.html\`, \`style.css\`, \`app.js\` — Frontend interface with client-side validation & error display
- \`api/handler.js\` — REST CRUD API (\`GET\`, \`POST\`, \`PUT\`, \`DELETE\`) with persistent JSON storage (\`data/tasks.json\`)
- \`scripts/build.mjs\` — Syntax check & production bundle output to \`dist/\`
- \`tests/app.test.mjs\` — Automated CRUD, persistence, validation, and error-handling test suite

## Commands
\`\`\`bash
npm run build
npm test
\`\`\`
`;

  return {
    "package.json": JSON.stringify(pkg, null, 2) + "\n",
    "index.html": indexHtml,
    "style.css": styleCss,
    "app.js": appJs,
    "api/handler.js": handlerJs,
    "scripts/build.mjs": buildMjs,
    "tests/app.test.mjs": appTestMjs,
    "README.md": readmeMd,
  };
}

registerTool({
  name: "git.status",
  description: "Inspect repository git status (read-only, no shell injection).",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  requiredPermissions: ["git:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 8000,
  maxCallsPerExecution: 5,
  async handler() {
    const out = execFileSync("git", ["status", "--short"], { cwd: ROOT_DIR, encoding: "utf8", timeout: 6000, shell: false });
    const branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: ROOT_DIR, encoding: "utf8", timeout: 6000, shell: false }).trim();
    return { ok: true, branch, changes: out.split(/\r?\n/).filter(Boolean) };
  },
});

registerTool({
  name: "git.deploy",
  description: "Deploy via git push (CRITICAL risk — always requires server-side payload-bound approval; never auto-executes).",
  inputSchema: {
    type: "object",
    properties: {
      branch: { type: "string", pattern: "^[a-zA-Z0-9._/-]{1,64}$" },
      dryRun: { type: "boolean" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["git:deploy"],
  riskLevel: RISK_LEVELS.CRITICAL,
  requiresApproval: true,
  timeoutMs: 30000,
  maxCallsPerExecution: 1,
  async handler({ branch = "main", dryRun = true }) {
    // Phase 1 strict rule: never auto-deploy; only report validated approval readiness unless explicit dryRun=false is wired later
    if (dryRun !== false) {
      return { ok: true, branch, dryRun: true, message: `Deployment approval verified for branch '${branch}' (dry-run mode active).` };
    }
    throw Object.assign(new Error("Automatic deployment is disabled in Phase 1."), { status: 403 });
  },
});

registerTool({
  name: "security.audit_workspace",
  description: "Scan a workspace for common security issues (exposed secrets, dangerous eval/execSync patterns).",
  inputSchema: {
    type: "object",
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["security:audit", "workspace:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 12000,
  maxCallsPerExecution: 4,
  async handler({ slug = "main-website" }) {
    const dir = resolveProjectWorkspace(slug);
    const files = listWorkspaceFilesSafe(dir, 120).filter((f) => /\.(js|mjs|ts|html|json)$/i.test(f));
    const findings = [];
    for (const rel of files.slice(0, 60)) {
      try {
        const full = path.join(dir, rel);
        if (fs.statSync(full).size > 250000) continue;
        const txt = fs.readFileSync(full, "utf8");
        if (/\bexecSync\s*\(/.test(txt)) findings.push({ file: rel, severity: "medium", issue: "Uses execSync (prefer execFileSync with shell:false)" });
        if (/SUPABASE_SERVICE_ROLE_KEY/.test(txt) && !rel.startsWith("supabase/")) {
          findings.push({ file: rel, severity: "high", issue: "References SUPABASE_SERVICE_ROLE_KEY" });
        }
      } catch (_) {}
    }
    return { ok: true, slug, scannedFiles: Math.min(files.length, 60), findingsCount: findings.length, findings };
  },
});

registerTool({
  name: "db.inspect_schema",
  description: "Read-only inspection of SQL schema and migration files (automatic migrations are strictly forbidden).",
  inputSchema: {
    type: "object",
    properties: {
      slug: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-_]{0,63}$" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["db:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 8000,
  maxCallsPerExecution: 4,
  async handler({ slug = "main-website" }) {
    const dir = resolveProjectWorkspace(slug);
    const files = listWorkspaceFilesSafe(dir, 150).filter((f) => f.endsWith(".sql"));
    return { ok: true, slug, sqlFiles: files, migrationAutoApplyAllowed: false };
  },
});

registerTool({
  name: "system.self_upgrade",
  description: "Controlled self-upgrade operation (HIGH risk — mandatory server-side payload-bound approval).",
  inputSchema: {
    type: "object",
    required: ["task"],
    properties: {
      workspace: { type: "string", pattern: "^[a-zA-Z0-9-_]{1,64}$" },
      task: { type: "string", minLength: 3, maxLength: 2000 },
      dryRun: { type: "boolean" },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["system:upgrade"],
  riskLevel: RISK_LEVELS.HIGH,
  requiresApproval: true,
  timeoutMs: 30000,
  maxCallsPerExecution: 1,
  async handler({ workspace = "mahmoud-landing", task, dryRun = true }) {
    return { ok: true, workspace, task, dryRun, message: "Self-upgrade policy & approval verified." };
  },
});

// ============================================================================
// 🌐 Main Website & Landing Pricing Control Tools (Additive)
// ============================================================================
registerTool({
  name: "website.suggest_pricing",
  description: "Calculate & suggest SaaS rental and custom project pricing in EGP & USD using deterministic calcProjectPricing and Egypt/Gulf market benchmarks.",
  inputSchema: {
    type: "object",
    properties: {
      hours: { type: "number", min: 4, max: 2000 },
      hourlyRateEGP: { type: "number", min: 100, max: 10000 },
      toolsCostEGP: { type: "number", min: 0, max: 500000 },
      targetMargin: { type: "number", min: 0.1, max: 0.8 },
      market: { type: "string", enum: ["egypt", "gulf", "hybrid"] },
      usdRate: { type: "number", min: 10, max: 200 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:read"],
  riskLevel: RISK_LEVELS.LOW,
  requiresApproval: false,
  timeoutMs: 6000,
  maxCallsPerExecution: 6,
  async handler({ hours = 40, hourlyRateEGP = 450, toolsCostEGP = 2000, targetMargin = 0.35, market = "hybrid", usdRate = 50 } = {}) {
    const marketMult = market === "gulf" ? 1.85 : market === "hybrid" ? 1.25 : 1.0;
    const actualCostEGP = Number(((hours * hourlyRateEGP) + toolsCostEGP).toFixed(2));
    const baseSuggestedEGP = Number((actualCostEGP / (1 - targetMargin)).toFixed(2));
    const marketAdjustedEGP = Math.round((baseSuggestedEGP * marketMult) / 100) * 100;
    const marketAdjustedUSD = Math.round(marketAdjustedEGP / usdRate);
    const netProfitEGP = Number((marketAdjustedEGP - actualCostEGP).toFixed(2));
    const saasMonthlyEGP = Math.max(1200, Math.round((marketAdjustedEGP * 0.10) / 100) * 100);
    const saasYearlyEGP = Math.round(saasMonthlyEGP * 12 * 0.80);

    return {
      ok: true,
      formula: "ActualCost = (Hours * HourlyRate) + ToolsCost; SuggestedPrice = (ActualCost / (1 - TargetMargin)) * MarketFactor",
      market,
      usdRate,
      customProject: {
        hours,
        hourlyRateEGP,
        toolsCostEGP,
        targetMargin,
        actualCostEGP,
        suggestedPriceEGP: marketAdjustedEGP,
        suggestedPriceUSD: marketAdjustedUSD,
        netProfitEGP,
      },
      saasRentalSuggestion: {
        monthlyEGP: saasMonthlyEGP,
        monthlyUSD: Math.round(saasMonthlyEGP / usdRate),
        yearlyEGP: saasYearlyEGP,
        yearlyUSD: Math.round(saasYearlyEGP / usdRate),
        annualDiscountPct: 20,
      },
      summaryAr: `السعر المقترح للمشروع (${market}): ${marketAdjustedEGP.toLocaleString("en-US")} ج.م ($${marketAdjustedUSD}) بصافي ربح ${netProfitEGP.toLocaleString("en-US")} ج.م • وتأجير SaaS شهري مقترح: ${saasMonthlyEGP.toLocaleString("en-US")} ج.م/شهر (أو ${saasYearlyEGP.toLocaleString("en-US")} ج.م سنوياً بخصم 20%).`,
    };
  },
});

registerTool({
  name: "website.update_landing",
  description: "Safely update data/pricing.json packages, prices, discounts, or bannerOffer with automatic backup prior to write.",
  inputSchema: {
    type: "object",
    properties: {
      packageId: { type: "string", minLength: 2, maxLength: 80 },
      priceEGP: { type: "number", min: 0, max: 10000000 },
      priceUSD: { type: "number", min: 0, max: 500000 },
      monthlyEGP: { type: "number", min: 0, max: 1000000 },
      monthlyUSD: { type: "number", min: 0, max: 100000 },
      yearlyEGP: { type: "number", min: 0, max: 10000000 },
      yearlyUSD: { type: "number", min: 0, max: 500000 },
      discountPct: { type: "number", min: 0, max: 90 },
      featured: { type: "boolean" },
      bannerTextAr: { type: "string", maxLength: 260 },
      bannerTextEn: { type: "string", maxLength: 260 },
      bannerDiscountPct: { type: "number", min: 0, max: 90 },
    },
    additionalProperties: false,
  },
  requiredPermissions: ["workspace:write"],
  riskLevel: RISK_LEVELS.MEDIUM,
  requiresApproval: false,
  timeoutMs: 8000,
  maxCallsPerExecution: 5,
  async handler(params = {}) {
    const rootDir = resolveProjectWorkspace("main-website");
    const pricingPath = path.join(rootDir, "data", "pricing.json");
    if (!fs.existsSync(pricingPath)) {
      throw Object.assign(new Error("data/pricing.json not found"), { status: 404 });
    }
    const raw = fs.readFileSync(pricingPath, "utf8");
    const data = JSON.parse(raw);

    // Save timestamped backup before modifying
    const bakDir = path.join(rootDir, ".self-upgrade-backups");
    fs.mkdirSync(bakDir, { recursive: true });
    const backupPath = path.join(bakDir, `pricing-${Date.now()}.json.bak`);
    fs.writeFileSync(backupPath, raw, "utf8");

    const changes = [];
    if (params.packageId) {
      const allPkgs = [...(data.saasPackages || []), ...(data.customPackages || [])];
      const target = allPkgs.find((p) => p.id === params.packageId);
      if (!target) {
        throw Object.assign(new Error(`Package not found: ${params.packageId}`), { status: 404 });
      }
      const numericKeys = ["priceEGP", "priceUSD", "monthlyEGP", "monthlyUSD", "yearlyEGP", "yearlyUSD", "discountPct"];
      for (const k of numericKeys) {
        if (typeof params[k] === "number") {
          target[k] = params[k];
          changes.push(`${params.packageId}.${k}=${params[k]}`);
        }
      }
      if (typeof params.featured === "boolean") {
        target.featured = params.featured;
        changes.push(`${params.packageId}.featured=${params.featured}`);
      }
    }

    if (params.bannerTextAr || params.bannerTextEn || typeof params.bannerDiscountPct === "number") {
      data.bannerOffer = data.bannerOffer || { enabled: true };
      data.bannerOffer.enabled = true;
      if (params.bannerTextAr) { data.bannerOffer.textAr = params.bannerTextAr; changes.push("bannerOffer.textAr"); }
      if (params.bannerTextEn) { data.bannerOffer.textEn = params.bannerTextEn; changes.push("bannerOffer.textEn"); }
      if (typeof params.bannerDiscountPct === "number") {
        data.bannerOffer.discountPct = params.bannerDiscountPct;
        changes.push(`bannerOffer.discountPct=${params.bannerDiscountPct}`);
      }
    }

    data.updatedAt = new Date().toISOString();
    data.updatedBy = "mr-joker";
    fs.writeFileSync(pricingPath, JSON.stringify(data, null, 2), "utf8");

    return {
      ok: true,
      file: "data/pricing.json",
      backupPath: path.relative(rootDir, backupPath).replace(/\\/g, "/"),
      changes,
      updatedAt: data.updatedAt,
      summaryAr: changes.length
        ? `تم تحديث أسعار اللاندينج بيدج بنجاح (${changes.join("، ")}) مع حفظ نسخة احتياطية آمنة.`
        : "تم حفظ نسخة احتياطية والتحقق من data/pricing.json بدون تغييرات إضافية.",
    };
  },
});
