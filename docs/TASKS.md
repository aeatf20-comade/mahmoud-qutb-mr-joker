# خطة العمل المرحلية (Phased Tasks) — Mr. Joker الشامل

## المرحلة 1: التوثيق والاختبارات التأسيسية
- [x] كتابة وثيقة المواصفات `docs/PRD.md` وتحديد الصلاحيات ونطاق الـ MVP.
- [x] تثبيت المعمارية `docs/ARCHITECTURE.md` وحدود كل ملف في `api/`.
- [x] إضافة اختبارات التحقق الآلي `scripts/smoke-test.mjs` وتفعيل `npm test` في `package.json`.

## المرحلة 2: فك الزحمة وتنظيف التراكمات (Cleanup & Deduplication)
- [x] تقليص `evolution-log.json` من السجلات القديمة المتراكمة والاحتفاظ بآخر 10 دورات فقط (مع أرشفة السجل الكامل في `_archive/`).
- [x] توحيد `api/joker-evolve.js` كمحوّل خفيف يفوّض تعديلات الكود إلى `api/joker-self-upgrade.js` ويمنع حقن النصوص الخام داخل الكود.
- [x] أرشفة النسخ التجريبية المكررة من `projects/` و`exports/` بأمان داخل `_archive/`.

## المرحلة 3: تقسيم `mr-joker-live.js` وتخفيف `api/joker-brain.js`
- [x] فصل منطق الأفاتار والصوت في `mr-joker-live.js` (انخفض من 414 KB إلى **108 KB**) واستخراج `js/joker-panels.js` و`js/joker-actions.js` و`assets/joker-stage.css`.
- [x] تخفيف `api/joker-brain.js` وإزالة النصوص المحقونة قديماً ونقل مرجع المعادلات إلى `.joker/skills/engineering-formulas-reference.md`.

## المرحلة 4: ترقية محرك بناء مشاريع الويب Full-Stack المتكاملة
- [x] تحديث `.joker/skills/full-stack-builder.md` بالمنهجية السداسية وأفضل ممارسات Supabase PostgreSQL & RLS.
- [x] بناء `api/_fullstack-scaffold.js` وربطه بـ `api/joker-engineer.js` و`api/joker-executor.js` لتوليد (`docs/PRD.md`, `ARCHITECTURE.md`, `TASKS.md`, `api/handler.js`, `supabase/schema.sql`, `tests/smoke.test.mjs`) تلقائياً وتزويد التعديل الجراحي بسياق المشروع الدائم.
- [x] دعم تشغيل مسارات الـ Backend الخاصة بالمشاريع حياً عبر `/projects/<slug>/api/<name>` في `dev-server.mjs`.

## المرحلة 5: دمج أدوات الاختبار وGit وFull-Stack في واجهة القيادة
- [x] إضافة أزرار **🏗️ Full-Stack** و**🧪 اختبار** و**📦 Git Commit** (مع شريط الحفظ المدمج بدون `window.prompt`) وأوامرها الصوتية والنصية داخل `command-center.html`.
- [x] توسيع `scripts/smoke-test.mjs` لفحص كافة الوحدات المقسمة ومولد مشاريع الـ Full-Stack والواجهة الموحدة.
