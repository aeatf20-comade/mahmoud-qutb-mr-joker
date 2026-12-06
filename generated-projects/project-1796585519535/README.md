# دليل التشغيل والنشر - CRM شركة أعمال متكاملة

1. **إعداد قاعدة البيانات على Supabase**:
   - أنشئ مشروعاً جديداً على [Supabase](https://supabase.com).
   - توجه إلى قسم **SQL Editor**، انسخ محتوى قسم `<<<SQL>>>` كاملًا والصقه ثم اضغط **Run**.

2. **ضبط متغيرات البيئة على Vercel**:
   - ارفع المشروع إلى مستودع GitHub.
   - اربط المشروع بمنصة [Vercel](https://vercel.com).
   - أضف متغيرات البيئة التالية في إعدادات المشروع بـ Vercel:
     - `SUPABASE_URL`: رابط مشروع Supabase الخاص بك.
     - `SUPABASE_ANON_KEY`: مفتاح الـ Anon/Public الخاص بـ Supabase.

3. **التشغيل والنشر الفوري**:
   - سيقوم Vercel ببناء ونشر ملف السيرفر `api/app.js` تلقائياً كـ Serverless Function مدعوم بكافة مسارات GET و POST و PATCH و DELETE مع تطبيق معايير الأمان وقواعد محمود قطب.