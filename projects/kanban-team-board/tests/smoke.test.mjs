import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();

const expectedFiles = [
  'index.html',
  'style.css',
  'app.js',
  'tests/smoke.test.mjs'
];

for (const filePath of expectedFiles) {
  const fullPath = path.join(rootDir, filePath);
  const exists = fs.existsSync(fullPath);
  assert.strictEqual(exists, true, `الملف غير موجود: ${filePath}`);
  console.log(`PASS | الملف موجود: ${filePath}`);
}

const indexPath = path.join(rootDir, 'index.html');
const indexContent = fs.readFileSync(indexPath, 'utf8');
assert.match(indexContent, /dir\s*=\s*["']rtl["']/i, 'index.html يجب أن يحتوي على خاصية dir="rtl"');
console.log('PASS | تم التحقق من وجود اتجاه الواجهة RTL في index.html');

const jsFiles = ['app.js'];
for (const jsFile of jsFiles) {
  const fullPath = path.join(rootDir, jsFile);
  try {
    execSync(`node --check "${fullPath}"`, { stdio: 'pipe' });
    console.log(`PASS | سلامة صياغة ملف JavaScript: ${jsFile}`);
  } catch (err) {
    assert.fail(`خطأ في صياغة ملف ${jsFile}: ${err.stderr ? err.stderr.toString() : err.message}`);
  }
}

console.log('PASS | جميع اختبارات التحقق السريع تمت بنجاح تام');
process.exit(0);