# وثيقة مواصفات المنتج (PRD) — competitor-pricing-analyzer

## 1. فكرة المشروع والهدف
اعمل سيرش بشركات المنافسين اللي حوالينا عشان تجيب الأسعار

## 2. أنواع المستخدمين والصلاحيات
| الدور | الصلاحيات المسموحة | آلية الحماية |
| :--- | :--- | :--- |
| **مدير النظام (Admin / Owner)** | إدارة كاملة للسجلات، الإعدادات، التقارير، وتصدير البيانات | مصادقة Supabase Auth + سياسات RLS (`(select auth.uid()) = user_id`) |
| **المستخدم / العميل (Authenticated / Visitor)** | استعراض الواجهة التفاعلية، إرسال الطلبات/البيانات عبر `POST /projects/competitor-pricing-analyzer/api/handler` | تحقق الخادم (Input Validation) + عزل السجلات عبر Row-Level Security |

## 3. نطاق النسخة الأساسية (MVP Scope)
1. **واجهة مستخدم تفاعلية متجاوبة (`index.html`, `style.css`, `app.js`):** تجربة عربية واضحة بدون نوافذ متصفح محظورة (`window.prompt/confirm/alert`).
2. **واجهة برمجية خلفية (`api/handler.js`):** نقاط نهاية `GET` (قراءة وفحص الحالة) و`POST` (إضافة وتحقق وحفظ في Supabase أو التخزين المحلي الاحتياطي).
3. **قاعدة بيانات مؤمّنة (`supabase/schema.sql`):** جدول رئيسي بمفتاح `bigint generated always as identity` وفهارس مفاتيح وسياسات RLS محسّنة الأداء.
4. **اختبارات تحقق آلية (`tests/smoke.test.mjs`):** فحص الصياغة، وثائق المشروع، أمان SQL RLS، وتشغيل فعلي للـ API قبل الحفظ في Git.
