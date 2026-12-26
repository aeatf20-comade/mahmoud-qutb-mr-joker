# المعمارية المعتمدة (Locked Architecture) — freelance-offer-pricer

## 1. التقنيات الثابتة (Locked Tech Stack)
- **الواجهة الأمامية (Frontend):** HTML5 (RTL) + Modern CSS3 + Vanilla ES6+ JavaScript (تعمل فوراً بدون خطوة بناء معقدة).
- **الخادم والـ API (Backend):** Node.js ESM Serverless Handler في `api/handler.js` (يعمل محلياً عبر `/projects/freelance-offer-pricer/api/handler` وعلى Vercel).
- **قاعدة البيانات (Database):** PostgreSQL عبر Supabase في `supabase/schema.sql` (الجدول الرئيسي: `public.freelance_offer_pricer_records`).
- **الاختبارات الآلية (Testing):** Node.js Smoke Suite في `tests/smoke.test.mjs` (`npm test`).

## 2. هيكل المجلدات القياسي
```text
freelance-offer-pricer/
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   └── TASKS.md
├── api/
│   └── handler.js
├── supabase/
│   └── schema.sql
├── tests/
│   └── smoke.test.mjs
├── index.html
├── package.json
└── (style.css / app.js / assets/*)
```

## 3. قواعد الكود والأمان الثابتة
- مفاتيح الجداول تستخدم `bigint generated always as identity primary key`.
- تفعيل `enable row level security` إلزامي على كل جدول، واستخدام `(select auth.uid())` داخل سياسات RLS مع فهرس على `user_id`.
- يمنع وضع أي مفاتيح سرية داخل الكود المصدري؛ تقرأ المفاتيح حصراً من `process.env`.
