// ============================================================================
// 🧩 Shared helpers for Mr. Joker local APIs — single source of truth.
// ROOT resolution, slugify, Founder DNA loading/summary, node --check, PS quoting.
// (Auth/CORS stay in _guard.js — import from there, not from here.)
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Project root derived from this file's location (api/..) — stable on localhost
// regardless of process.cwd(); falls back to cwd only if DNA is not found there.
export const ROOT_DIR = (() => {
  const byFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return fs.existsSync(path.join(byFile, 'Founder_DNA.json')) ? byFile : process.cwd();
})();

export function slugify(text, fallback) {
  const result = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return result || fallback || 'project';
}

export function loadFounderDnaRaw() {
  for (const p of [path.join(ROOT_DIR, 'Founder_DNA.json'), path.join(process.cwd(), 'Founder_DNA.json')]) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    } catch (_) {}
  }
  return '{}';
}

export function loadFounderDna() {
  try { return JSON.parse(loadFounderDnaRaw()); } catch (_) { return {}; }
}

// Compact DNA summary for LLM prompts (~500 chars instead of raw JSON slice)
export function summarizeFounderDna(dna = loadFounderDna()) {
  const palette = dna?.design_constitution?.palette || {};
  const projects = (dna?.core_projects || []).map((p) => p.name).filter(Boolean).join('، ');
  const bans = (dna?.design_constitution?.strict_bans || []).join('؛ ');
  return [
    `الهوية: ${dna?.founder || 'المهندس محمود قطب'} — ${dna?.organization || 'Mahmoud Qutb Systems | Dev'}`,
    projects ? `المشاريع المرجعية: ${projects}` : '',
    `الألوان: bg=${palette.bg_primary || '#0B0D12'} surface=${palette.bg_surface || '#121722'} accent=${palette.accent_primary || '#22D3EE'}/${palette.accent_secondary || '#A855F7'} text=${palette.text_primary || '#F8FAFC'} muted=${palette.text_muted || '#94A3B8'}`,
    bans ? `ممنوعات الدستور: ${bans}` : '',
  ].filter(Boolean).join('. ');
}

export function nodeCheck(filePath) {
  try {
    execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe', timeout: 30000 });
    return true;
  } catch (_) { return false; }
}

export function psQuote(p) {
  return `'${String(p).replace(/'/g, "''")}'`;
}

// Desktop folder that actually exists on this machine (OneDrive redirect aware)
export function getDesktopDir() {
  const candidates = [
    path.join(os.homedir(), 'OneDrive', 'Desktop'),
    path.join(os.homedir(), 'Desktop'),
  ];
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c; } catch (_) {}
  }
  return candidates[0];
}
