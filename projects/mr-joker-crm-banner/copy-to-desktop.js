import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function copyToDesktop() {
  const projectDir = __dirname;
  const desktopDir = path.join(process.env.HOME || process.env.USERPROFILE || '', 'Desktop');
  const destDir = path.join(desktopDir, path.basename(projectDir));

  await fs.promises.cp(projectDir, destDir, { recursive: true, force: true });
  return destDir;
}
