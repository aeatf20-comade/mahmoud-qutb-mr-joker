# وثيقة مواصفات المنتج (PRD) — todo-pro

## 1. فكرة المشروع والهدف
الآن الحالة واضحة. الـ ENGINEER_MODEL مدعوم ومختبر (الاختبار يمر). الـ fallback الافتراضي بيستخدم gemini-3.6-flash أولاً، واللي عدلته في _shared.js هو GEMINI_MODELS بتاع callGeminiGenerate (مختلف عن اللي بيستخدمه المهندس).

خطوات تالية (بحتاج منك):

1. المفاتيح الجديدة — محتاج منك:

- GEMINI_API_KEY جديد
- SUPABASE_ANON_KEY جديد (و SUPABASE_SERVICE_ROLE_KEY لو مستخدم)
- JOKER_ADMIN_TOKEN / JOKER_ADMIN_SECRET جديد

من غيرهم أي اختبار موبايل أو كتابة حقيقية هيفشل أو يتخبط.

2. شغّل السيرفر والسطح المكتب للاختبارات اليدوية:

# Terminal 1
cd C:\Users\Hp\OneDrive\Desktop\mahmoud-landing
node dev-server.mjs

# Terminal 2  
cd C:\Users\Hp\OneDrive\Desktop\mahmoud-landing\desktop
npm start

3. الاختبارات اللي هعملها لما المفتاح الجديد يجهز:

- ✏️ تعديل عربي على landing.html → git diff يطلع التعديل بس
- 🧮 تسعير 100h×200+6000 margin 35% → المعادلات تظهر في الشات، النتيجة 40,000
- 🏗️ todo-pro بناء كامل → ملفات على القرص، npm test، acceptance list، console نظيفة

القرار عندك: ابعتلي المفاتيح الجديدة (أو قلّي "استخدم الحاليين للاختبار المحلي فقط") وأبدأ أشغّل الاختبارات على سطح المكتب.

## 2. أنواع المستخدمين والصلاحيات
| الدور | الصلاحيات المسموحة | آلية الحماية |
| :--- | :--- | :--- |
| **مدير النظام (Admin / Owner)** | إدارة كاملة للسجلات، الإعدادات، التقارير، وتصدير البيانات | مصادقة Supabase Auth + سياسات RLS (`(select auth.uid()) = user_id`) |
| **المستخدم / العميل (Authenticated / Visitor)** | استعراض الواجهة التفاعلية، إرسال الطلبات/البيانات عبر `POST /projects/todo-pro/api/handler` | تحقق الخادم (Input Validation) + عزل السجلات عبر Row-Level Security |

## 3. نطاق النسخة الأساسية (MVP Scope)
1. **واجهة مستخدم تفاعلية متجاوبة (`index.html`, `style.css`, `app.js`):** تجربة عربية واضحة بدون نوافذ متصفح محظورة (`window.prompt/confirm/alert`).
2. **واجهة برمجية خلفية (`api/handler.js`):** نقاط نهاية `GET` (قراءة وفحص الحالة) و`POST` (إضافة وتحقق وحفظ في Supabase أو التخزين المحلي الاحتياطي).
3. **قاعدة بيانات مؤمّنة (`supabase/schema.sql`):** جدول رئيسي بمفتاح `bigint generated always as identity` وفهارس مفاتيح وسياسات RLS محسّنة الأداء.
4. **اختبارات تحقق آلية (`tests/smoke.test.mjs`):** فحص الصياغة، وثائق المشروع، أمان SQL RLS، وتشغيل فعلي للـ API قبل الحفظ في Git.
