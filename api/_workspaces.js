// ============================================================================
// 🌐 Universal Workspace Registry — سجل كل المشاريع (داخلية وخارجية)
// مستر جوكر مش محصور في mahmoud-landing: أي مجلد على الجهاز يقدر يكون
// مساحة عمل مسجلة (projects/ داخلياً أو أي مسار خارجي يختاره المستخدم).
// الملف workspaces.json وقت-تشغيل محلي (متجاهَل من Git).
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOT_DIR, slugify } from './_shared.js';
import { isWorkspacePathAllowed } from './_guard.js';

const FILE = path.join(ROOT_DIR, 'workspaces.json');

export function loadWorkspaces() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) { return []; }
}

export function saveWorkspaces(list) {
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8');
}

export function normalizeWorkspacePath(p) {
  const raw = String(p || '').trim().replace(/^~\//, os.homedir() + '/').replace(/^~\\/, os.homedir() + '\\');
  return path.resolve(raw);
}

export function detectTech(dir) {
  const names = new Set();
  const exts = new Map();
  const walk = (d, depth) => {
    if (depth > 2) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of entries) {
      if (['node_modules', '.git', 'build', 'dist', '.next'].includes(e.name)) continue;
      if (e.isDirectory()) walk(path.join(d, e.name), depth + 1);
      else {
        names.add(e.name);
        const ext = path.extname(e.name).toLowerCase();
        if (ext) exts.set(ext, (exts.get(ext) || 0) + 1);
      }
    }
  };
  walk(dir, 0);
  if (names.has('pubspec.yaml')) return { tech: 'flutter', label: 'Flutter' };
  if (names.has('package.json')) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.react || deps.next) return { tech: 'react', label: 'React/Next.js' };
      if (deps.vue || deps.nuxt) return { tech: 'vue', label: 'Vue' };
    } catch (_) {}
    return { tech: 'node', label: 'Node.js' };
  }
  if (names.has('requirements.txt') || names.has('pyproject.toml') || names.has('setup.py')) return { tech: 'python', label: 'Python' };
  if (exts.get('.py')) return { tech: 'python', label: 'Python' };
  if (names.has('index.html')) return { tech: 'static-web', label: 'Web ساكن (HTML)' };
  if (exts.get('.html')) return { tech: 'static-web', label: 'Web ساكن (HTML)' };
  return { tech: 'generic', label: 'عام' };
}

export function registerWorkspace({ name, path: wsPath } = {}) {
  const abs = normalizeWorkspacePath(wsPath);
  if (!isWorkspacePathAllowed(abs)) {
    throw Object.assign(new Error('مسار مساحة العمل خارج النطاق المسموح به أمنياً.'), { status: 403 });
  }
  let stat = null;
  try { stat = fs.statSync(abs); } catch (_) {}
  if (!stat || !stat.isDirectory()) {
    throw Object.assign(new Error('مجلد مساحة العمل غير موجود.'), { status: 400 });
  }
  const list = loadWorkspaces();
  const base = slugify(name || path.basename(abs));
  let slug = base;
  let n = 2;
  while (list.some(w => w.slug === slug && path.resolve(w.path) !== abs)) slug = base + '-' + (n++);
  const tech = detectTech(abs);
  const existingIdx = list.findIndex(w => path.resolve(w.path) === abs);
  const entry = {
    slug,
    name: String(name || path.basename(abs)).trim() || path.basename(abs),
    path: abs,
    tech: tech.tech,
    techLabel: tech.label,
    registeredAt: existingIdx >= 0 ? list[existingIdx].registeredAt : new Date().toISOString(),
    lastUsedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) list[existingIdx] = entry;
  else list.push(entry);
  saveWorkspaces(list);
  return entry;
}

export function findWorkspaceBySlug(slug) {
  return loadWorkspaces().find(w => w.slug === slug) || null;
}

export function findWorkspaceByPath(p) {
  const abs = normalizeWorkspacePath(p);
  return loadWorkspaces().find(w => path.resolve(w.path) === abs) || null;
}

export function touchWorkspace(slug) {
  const list = loadWorkspaces();
  const idx = list.findIndex(w => w.slug === slug);
  if (idx >= 0) {
    list[idx].lastUsedAt = new Date().toISOString();
    saveWorkspaces(list);
    return list[idx];
  }
  return null;
}
