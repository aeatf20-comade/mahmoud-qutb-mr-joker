import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();

const plan = [
  { path: 'index.html', purpose: 'واجهة المشروع الرئيسية القابلة للتشغيل' },
  { path: 'style.css', purpose: 'تنسيقات الواجهة' },
  { path: 'app.js', purpose: 'منطق التطبيق الحقيقي' },
  { path: 'tests/smoke.test.mjs', purpose: 'اختبارات تلقائية' }
];

console.log('بدء اختبارات النظام...');

// 1. Check existence of all planned files
for (const file of plan) {
  const filePath = path.join(rootDir, file.path);
  const exists = fs.existsSync(filePath);
  assert.strictEqual(exists, true, `الملف غير موجود: ${file.path}`);
  console.log(`PASS | الملف موجود: ${file.path}`);
}

// 2. Check index.html contains dir="rtl"
const indexPath = path.join(rootDir, 'index.html');
const indexContent = fs.readFileSync(indexPath, 'utf8');
const hasRtl = indexContent.includes('dir="rtl"') || indexContent.includes("dir='rtl'");
assert.strictEqual(hasRtl, true, 'index.html يجب أن يحتوي على الوسم dir="rtl"');
console.log('PASS | تم التحقق من وجود dir="rtl" في index.html');

// 3. Check syntax of all .js and .mjs files using node --check
const jsFiles = ['app.js', 'tests/smoke.test.mjs'];
for (const jsFile of jsFiles) {
  const jsPath = path.join(rootDir, jsFile);
  try {
    execSync(`node --check "${jsPath}"`, { stdio: 'inherit' });
    console.log(`PASS | سلامة صياغة الملف: ${jsFile}`);
  } catch (error) {
    assert.fail(`خطأ في صياغة الملف ${jsFile}`);
  }
}

console.log('جميع الاختبارات تمت بنجاح!');
process.exit(0);