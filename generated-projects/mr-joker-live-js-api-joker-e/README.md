# دليل التشغيل والنشر - عيادة ومركز طبي (Mr. Joker Engine)

### 3 خطوات مختصرة للنشر والتفعيل:

1. **إعداد قاعدة البيانات (Supabase):**
   - افتح لوحة تحكم Supabase الخاصة بمشروعك.
   - اذهب إلى SQL Editor وانسخ كود الـ SQL الموجود في قسم `<<<SQL>>>` لتوليد جداول (patients, medical_records, joker_remote_commands) وسياسات الحماية وصفوف البيانات التجريبية.

2. **ضبط متغيرات البيئة على Vercel:**
   - أضف المتغيرين التاليين في إعدادات المشروع على منصة Vercel:
     - `SUPABASE_URL` = رابط مشروع Supabase الخاص بك.
     - `SUPABASE_ANON_KEY` = المفتاح السري العام (Anon/Public Key).

3. **النشر والتنفيذ الحي:**
   - ارفع الملفات إلى مستودع GitHub أو قم بالتشغيل المحلي عبر Vercel CLI باستخدام أمر `vercel --prod`.
   - استمتع بتشغيل تطبيق الموبايل Flutter الحقيقي من مسار `C:\Users\Hp\OneDrive\Desktop\mr-joker-mobile` مع ميزات الاستمرارية الذكية (Stateful Task Continuation) وأمر "كمّل".