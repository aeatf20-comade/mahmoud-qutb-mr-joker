import fs from 'node:fs';
import path from 'node:path';
import { verifyJokerRequest } from './_guard.js';
import { ROOT_DIR as ROOT, slugify } from './_shared.js';

const JOKER_DIR = path.join(ROOT, '.joker');
const SKILLS_DIR = path.join(JOKER_DIR, 'skills');
const RULES_DIR = path.join(JOKER_DIR, 'rules');
const REGISTRY_FILE = path.join(JOKER_DIR, 'registry.json');

function ensureDirs() {
  fs.mkdirSync(SKILLS_DIR, { recursive: true });
  fs.mkdirSync(RULES_DIR, { recursive: true });
}

function loadRegistry() {
  try {
    if (fs.existsSync(REGISTRY_FILE)) {
      return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8') || '{}');
    }
  } catch (_) {}
  return { disabled: [] };
}

function saveRegistry(reg) {
  ensureDirs();
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(reg, null, 2), 'utf8');
}

function dirForKind(kind) {
  return kind === 'rule' ? RULES_DIR : SKILLS_DIR;
}

function safeName(raw) {
  const base = String(raw || '').replace(/\.md$/i, '').trim();
  const s = slugify(base);
  if (!s) throw Object.assign(new Error('اسم المهارة غير صالح'), { status: 400 });
  return s;
}

function listItems(kind, disabledSet) {
  const dir = dirForKind(kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const name = f.replace(/\.md$/i, '');
      const full = path.join(dir, f);
      const content = fs.readFileSync(full, 'utf8');
      const titleMatch = content.match(/^#\s+(.+)$/m);
      const firstLine = content.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#')) || '';
      const key = `${kind}:${name}`;
      return {
        kind,
        name,
        file: `.joker/${kind === 'rule' ? 'rules' : 'skills'}/${f}`,
        title: titleMatch ? titleMatch[1].trim() : name,
        summary: firstLine.trim().slice(0, 120),
        enabled: !disabledSet.has(key),
        size: Buffer.byteLength(content, 'utf8'),
      };
    });
}

export function loadActiveSkillsAndRules() {
  ensureDirs();
  const reg = loadRegistry();
  const disabledSet = new Set(Array.isArray(reg.disabled) ? reg.disabled : []);
  const rules = listItems('rule', disabledSet).filter((r) => r.enabled).map((r) => ({
    ...r,
    content: fs.readFileSync(path.join(RULES_DIR, `${r.name}.md`), 'utf8'),
  }));
  const skills = listItems('skill', disabledSet).filter((s) => s.enabled).map((s) => ({
    ...s,
    content: fs.readFileSync(path.join(SKILLS_DIR, `${s.name}.md`), 'utf8'),
  }));
  return { rules, skills };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-joker-token, x-joker-secret');
  if (req.method === 'OPTIONS') return res.status(204).end();

  ensureDirs();

  if (req.method === 'GET') {
    const url = new URL(req.url || '/', 'http://localhost');
    const kind = url.searchParams.get('kind') === 'rule' ? 'rule' : 'skill';
    const name = url.searchParams.get('name');
    if (name) {
      try {
        const clean = safeName(name);
        const full = path.join(dirForKind(kind), `${clean}.md`);
        if (!fs.existsSync(full)) return res.status(404).json({ ok: false, error: 'الملف غير موجود' });
        const content = fs.readFileSync(full, 'utf8');
        return res.status(200).json({ ok: true, kind, name: clean, file: `.joker/${kind === 'rule' ? 'rules' : 'skills'}/${clean}.md`, content });
      } catch (e) {
        return res.status(e.status || 400).json({ ok: false, error: e.message });
      }
    }
    const reg = loadRegistry();
    const disabledSet = new Set(Array.isArray(reg.disabled) ? reg.disabled : []);
    return res.status(200).json({
      ok: true,
      skills: listItems('skill', disabledSet),
      rules: listItems('rule', disabledSet),
    });
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  if (!verifyJokerRequest(req, res)) return;

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || 'save').trim();
    const kind = body.kind === 'rule' ? 'rule' : 'skill';
    const clean = safeName(body.name || body.title);
    const full = path.join(dirForKind(kind), `${clean}.md`);

    if (action === 'save' || action === 'upload') {
      const content = String(body.content ?? '').trim();
      if (!content) return res.status(400).json({ ok: false, error: 'محتوى المهارة فارغ' });
      fs.writeFileSync(full, content + '\n', 'utf8');
      return res.status(200).json({ ok: true, action: 'save', kind, name: clean, file: `.joker/${kind === 'rule' ? 'rules' : 'skills'}/${clean}.md` });
    }

    if (action === 'delete') {
      if (fs.existsSync(full)) fs.unlinkSync(full);
      return res.status(200).json({ ok: true, action: 'delete', kind, name: clean });
    }

    if (action === 'toggle') {
      const reg = loadRegistry();
      const disabled = new Set(Array.isArray(reg.disabled) ? reg.disabled : []);
      const key = `${kind}:${clean}`;
      const enable = body.enabled !== undefined ? Boolean(body.enabled) : disabled.has(key);
      if (enable) disabled.delete(key);
      else disabled.add(key);
      saveRegistry({ disabled: Array.from(disabled) });
      return res.status(200).json({ ok: true, action: 'toggle', kind, name: clean, enabled: enable });
    }

    return res.status(400).json({ ok: false, error: 'إجراء غير مدعوم: ' + action });
  } catch (e) {
    return res.status(e.status || 500).json({ ok: false, error: e.message || 'Skills error' });
  }
}
