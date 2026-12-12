import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { verifyJokerRequest } from './_guard.js';
import { ROOT_DIR, getDesktopDir, psQuote } from './_shared.js';

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const slug = String(body.slug || '').replace(/[^a-zA-Z0-9-_]/g, '');
    if (!slug) return res.status(400).json({ ok: false, error: 'حدد اسم المشروع للتصدير' });

    const srcDir = fs.existsSync(path.join(ROOT_DIR, 'projects', slug))
      ? path.join(ROOT_DIR, 'projects', slug)
      : path.join(ROOT_DIR, slug);

    if (!fs.existsSync(srcDir)) return res.status(404).json({ ok: false, error: 'المشروع غير موجود' });

    const outDir = path.join(ROOT_DIR, 'exports');
    fs.mkdirSync(outDir, { recursive: true });
    const zipFile = path.join(outDir, `${slug}.zip`);

    execSync(`powershell -NoProfile -Command "Compress-Archive -Path ${psQuote(path.join(srcDir, '*'))} -DestinationPath ${psQuote(zipFile)} -Force"`, { stdio: 'pipe', timeout: 180000 });

    // نسخة مباشرة على سطح المكتب (نفس سلوك joker-executor/export_desktop)
    const desktopDir = getDesktopDir();
    fs.mkdirSync(desktopDir, { recursive: true });
    const desktopZip = path.join(desktopDir, `${slug}.zip`);
    fs.copyFileSync(zipFile, desktopZip);

    return res.status(200).json({
      ok: true,
      downloadUrl: `/exports/${slug}.zip`,
      zipUrl: `/exports/${slug}.zip`,
      path: zipFile,
      desktopPath: desktopZip,
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
}
