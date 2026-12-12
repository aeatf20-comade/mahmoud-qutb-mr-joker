import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { verifyJokerRequest } from './_guard.js';

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const slug = String(body.slug || '').replace(/[^a-zA-Z0-9-_]/g, '');
    if (!slug) return res.status(400).json({ ok: false, error: 'حدد اسم المشروع للتصدير' });

    const srcDir = fs.existsSync(path.join(process.cwd(), 'projects', slug))
      ? path.join(process.cwd(), 'projects', slug)
      : path.join(process.cwd(), slug);

    if (!fs.existsSync(srcDir)) return res.status(404).json({ ok: false, error: 'المشروع غير موجود' });

    const outDir = path.join(process.cwd(), 'exports');
    fs.mkdirSync(outDir, { recursive: true });
    const zipFile = path.join(outDir, `${slug}.zip`);

    execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${zipFile}' -Force"`);
    return res.status(200).json({ ok: true, downloadUrl: `/exports/${slug}.zip`, path: zipFile });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
}
