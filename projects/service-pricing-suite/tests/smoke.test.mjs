import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const rootDir = process.cwd();

const planFiles = [
  { path: 'index.html' },
  { path: 'style.css' },
  { path: 'app.js' },
  { path: 'tests/smoke.test.mjs' }
];

// 1. Check existence of all planned files
for (const file of planFiles) {
  const fullPath = path.join(rootDir, file.path);
  const exists = fs.existsSync(fullPath);
  assert.strictEqual(exists, true, `الملف غير موجود: ${file.path}`);
  console.log(`PASS | الملف موجود: ${file.path}`);
}

// 2. Check presence of dir="rtl" in index.html
const indexPath = path.join(rootDir, 'index.html');
const indexContent = fs.readFileSync(indexPath, 'utf8');
const hasRtl = /dir\s*=\s*["']rtl["']/i.test(indexContent);
assert.strictEqual(hasRtl, true, 'الملف index.html يجب أن يحتوي على dir="rtl"');
console.log('PASS | تم التحقق من وجود الاتجاه RTL في index.html');

// 3. Check syntax of all .js/.mjs files using node --check
const jsFiles = planFiles.filter(f => f.path.endsWith('.js') || f.path.endsWith('.mjs'));
for (const file of jsFiles) {
  const fullPath = path.join(rootDir, file.path);
  const result = spawnSync(process.execPath, ['--check', fullPath]);
  assert.strictEqual(result.status, 0, `خطأ في صياغة الملف: ${file.path}`);
  console.log(`PASS | سلامة الصياغة صحيحة للملف: ${file.path}`);
}

console.log('PASS | كافة اختبارات الدخان تمت بنجاح.');
process.exit(0);