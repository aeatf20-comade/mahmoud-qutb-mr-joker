# المعمارية المعتمدة (Locked Architecture) — Mr. Joker

## 1. التقنيات الثابتة (Fixed Stack)
- **الخادم المحلي والإنتاجي:** Node.js (ESM) عبر `dev-server.mjs` (منفذ `3000`، يشغّل مسارات `/api/*` ومسارات المشاريع الفرعية `/projects/<slug>/api/*` حياً) + Vercel Serverless Functions.
- **الواجهة الأمامية:** Vanilla HTML5 / ES6+ JavaScript + Tailwind CSS (بدون خطوة بناء معقدة لضمان التعديل والمعاينة الفورية، ومتوافقة 100% مع Electron بدون `window.prompt/confirm/alert`).
- **قاعدة البيانات والمصادقة:** Supabase PostgreSQL (`leads`, `projects`, `joker_rules`, Realtime) مع إلزامية `Row Level Security (RLS)` ومفاتيح `bigint generated always as identity` وفهارس العلاقات.
- **الذكاء الاصطناعي والصوت:** Gemini API (`GEMINI_MODELS` في `api/_shared.js`) + صوت مصري موحد عبر `api/joker-voice.js` حصرياً.

## 2. حدود الوحدات (Single Source of Truth)
| الوحدة | المسؤولية الوحيدة |
| :--- | :--- |
| `api/_shared.js` | الثوابت المشتركة، `slugify`، `callGeminiGenerate`، محرك المعادلات الحتمي `solveEquationIntent`، `nodeCheck`، و`sanitizeArabicOutput` |
| `api/_guard.js` | التحقق الأمني الموحد `verifyJokerRequest` وحراس البيئة المحلية والسر الإداري |
| `api/_fullstack-scaffold.js` | توليد واستكمال طبقات مشاريع الويب Full-Stack (`PRD`, `ARCHITECTURE`, `TASKS`, `api/handler.js`, `supabase/schema.sql`, `tests/smoke.test.mjs`) وتشغيل الاختبارات الفعلية `runProjectSmokeTests` |
| `api/joker-brain.js` | فهم النوايا الصوتية والنصية والبصرية وعقد الإخراج الموحد (دستور مخفف وسريع مرتبط بـ `.joker/rules/` و`.joker/skills/`) |
| `api/joker-engineer.js` | توليد 3 تصاميم (`designs`)، اعتماد التصميم وبناؤه كمشروع Full-Stack (`save_adopted_design`)، التعديل الجراحي مع قراءة `docs/PRD.md`، والبناء الكامل المفحوص |
| `api/joker-executor.js` | عمليات القرص، إدارة ملفات المشاريع، تشغيل الاختبارات (`test_project`)، استكمال الطبقات (`scaffold_fullstack`)، وحفظ نقاط التقدم (`git_commit` و`git_deploy`) |
| `api/joker-self-upgrade.js` | المحرك الوحيد المعتمد للتعديل البرمجي الذاتي (3 محاولات إصلاح + فحص صياغة + استرجاع تلقائي من `.self-upgrade-backups/`) |
| `api/joker-evolve.js` | محوّل موحّد خفيف لتدقيق وحفظ القواعد/المعادلات وتفويض أي تعديل برمجي إلى `api/joker-self-upgrade.js` |
| `api/joker-self-evolve.js` | الفحص التشخيصي الصادق لصحة النظام |
| `mr-joker-live.js` | النواة الصوتية والبصرية للأفاتار وقفل الصوت ومحادثة Gemini Live (`< 120 KB`) |
| `js/joker-actions.js` | تنفيذ أوامر العقل، أدوات Gemini Live، قراءة الشاشة، وربط أوامر الـ CRM |
| `js/joker-panels.js` | قاعدة بيانات المنافسين، لوحة قاعة الاجتماع، ونوافذ الاستلام والتعديل المساعدة |
| `assets/joker-stage.css` | أنماط مسرح شخصية مستر جوكر المفصولة للتخزين المؤقت السريع |

## 3. قواعد الأمان والاختبار وحفظ التقدم
- يُمنع منعاً باتاً لمس `api/joker-voice.js` أو `api/joker-live-token.js` أو ملفات `.env*`.
- أي تعديل على ملفات المشروع تسبقه نسخة احتياطية آمنة قبل الكتابة.
- كل مرحلة تُختبر عبر `npm test` (`scripts/smoke-test.mjs` للمنصة أو `tests/smoke.test.mjs` للمشاريع الفرعية) قبل حفظ `Git Commit`.
