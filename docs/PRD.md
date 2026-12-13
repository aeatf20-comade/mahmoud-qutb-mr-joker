# وثيقة مواصفات المنتج (PRD) — منظومة Mr. Joker الشاملة

## 1. الرؤية والهدف
تحويل **Mr. Joker** إلى **بيئة هندسة برمجيات ذكية موحدة وشاملة (Spec-Driven Full-Stack AI IDE)** تعمل بالعامية المصرية: تخطط عبر وثائق مواصفات (`PRD`)، تثبّت المعمارية، تقسّم المهام، تبني مشاريع ويب Full-Stack متكاملة (واجهة + Backend API + قاعدة بيانات Supabase RLS)، تشغّل الاختبارات الآلية لإصلاح السبب الجذري، وتحفظ التقدم في `Git` خطوة بخطوة.

## 2. أنواع المستخدمين والصلاحيات
| الدور | النطاق المسموح | آلية التحقق |
| :--- | :--- | :--- |
| **المؤسس / الأدمن (محمود قطب)** | صلاحية كاملة: `command-center.html`، `crm.html`، قراءة/تعديل وبناء مشاريع Full-Stack في `projects/`، إدارة المهارات في `.joker/`، تشغيل الاختبارات، التطوير الذاتي، و`Git Commit/Deploy` | `x-joker-token` أو جلسة Loopback المحلية (`/api/joker-local-session`) |
| **العميل / الزائر** | الواجهات العامة فقط: `index.html`، `landing.html`، `meeting.html?joker=1`، وإرسال طلب عبر `POST /api/leads` | بدون صلاحية على ملفات القرص أو Executor أو Self-Upgrade |

## 3. نطاق المنظومة الشاملة (Core Capabilities)
1. **واجهة القيادة الموحدة (`command-center.html`):**
   - 3 أعمدة صافية (`100vh`): سايدبار المشاريع والمنصة + شات ومراحل تنفيذ مع ضيف مستر جوكر المدمج + مساحة العمل (محرر الكود، المعاينة الحية، حاسبة المعادلات، والمهارات) + شريط أدوات **🏗️ Full-Stack** و**🧪 اختبار** و**📦 Git Commit** المدمج بدون `window.prompt`.
2. **دورة بناء مشاريع الويب المتكاملة (6-Step Full-Stack Pipeline):**
   - كل مشروع ويب جديد أو تصميم معتمد يُزوَّد تلقائياً بـ:
     - `docs/PRD.md` + `docs/ARCHITECTURE.md` + `docs/TASKS.md` (لحفظ سياق المشروع الدائم أثناء التعديلات الجراحية).
     - الواجهة الأمامية (`index.html`, `style.css`, `app.js`).
     - الواجهة الخلفية `api/handler.js` (تعمل حياً ومباشرة عبر `/projects/<slug>/api/handler`).
     - مخطط قاعدة البيانات `supabase/schema.sql` بأفضل ممارسات Supabase (`bigint generated always as identity`, فهارس الأداء، وسياسات RLS بـ `(select auth.uid())`).
     - اختبارات التحقق الآلية `tests/smoke.test.mjs` + `package.json`.
3. **مسار صوتي ورؤية بصرية موحّدة:**
   - قناة صوتية حصرية (`window.__jokerAudioLock`) ونواة خفيفة (`mr-joker-live.js` أقل من 120 كيلوبايت) مع وحدات مفصولة (`js/joker-panels.js` و`js/joker-actions.js`) ولصق الصور المباشر (`Ctrl+V`).
4. **نظام المهارات والقواعد الموحّد (`.joker/skills/` و `.joker/rules/`):**
   - استدعاء المهارات بـ `@` ومحدد سياسة التنفيذ (`⚡ تنفيذ تلقائي` / `🛡️ مراجعة قبل الحفظ`)، مع مرجع معادلات مستقل (`engineering-formulas-reference.md`).
5. **تشخيص صادق وتطوير ذاتي موحّد وآمن:**
   - مصدر واحد للتعديل البرمجي الذاتي (`api/joker-self-upgrade.js` بـ 3 محاولات إصلاح + استرجاع تلقائي)، وفحص تشخيصي حقيقي عبر `api/joker-self-evolve.js`.
