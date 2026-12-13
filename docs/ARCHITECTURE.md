# المعمارية المعتمدة (Locked Architecture) — Mr. Joker

## 1. التقنيات الثابتة (Fixed Stack)
- **الخادم المحلي والإنتاجي:** Node.js (ESM) عبر `dev-server.mjs` (منفذ `3000`) + Vercel Serverless Functions في `api/*.js`.
- **الواجهة الأمامية:** Vanilla HTML5 / ES6+ JavaScript + Tailwind CSS (بدون Build Step معقد لضمان التعديل الفوري).
- **قاعدة البيانات والمصادقة:** Supabase (`leads`, `projects`, Realtime) عبر `SUPABASE_URL` و `SUPABASE_ANON_KEY`.
- **الذكاء الاصطناعي والصوت:** Gemini API (`GEMINI_MODELS` في `api/_shared.js`) + صوت مصري موحد (`ar-eg-concierge-6` / `ar-EG-ShakirNeural` عبر `api/joker-voice.js`).

## 2. حدود الوحدات (Single Source of Truth)
| الوحدة | المسؤولية الوحيدة |
| :--- | :--- |
| `api/_shared.js` | الثوابت المشتركة، `slugify`، `callGeminiGenerate` (نص + `inlineData`)، `nodeCheck`، و`sanitizeArabicOutput` |
| `api/_guard.js` | التحقق الأمني الموحد `verifyJokerRequest(req, res)` |
| `api/joker-brain.js` | فهم النوايا، الرؤية البصرية، والاستدلال (بحد أقصى 8 قواعد نشطة + قواعد `.joker/rules/`) |
| `api/joker-engineer.js` | توليد 3 تصاميم (`designs`)، حفظ التصميم المعتمد (`save_adopted_design`)، حقن الكود (`inject_code`)، التعديل الجراحي، والبناء الكامل |
| `api/joker-executor.js` | عمليات القرص للمشاريع (`list_projects`, `list_project_files`, `read_project_file`, `save_project_file`, `organize_crm`, `export_desktop`) |
| `api/joker-skills.js` | إدارة ملفات `.joker/skills/*.md` و `.joker/rules/*.md` |
| `api/joker-self-evolve.js` | الفحص التشخيصي الحقيقي (`.env`، الروابط، Syntax، DOM IDs، جاهزية الرؤية) |
| `api/joker-self-upgrade.js` | حلقة التطوير الذاتي ذات 3 محاولات إصلاح + نسخ احتياطية في `.self-upgrade-backups/` |
| `api/leads.js` | تسجيل العملاء والصفقات في Supabase CRM |

## 3. قواعد الأمان والاختبار
- أي تعديل على ملفات المشروع يجب أن تسبقه نسخة احتياطية (`.engineer-backups/` أو `.self-upgrade-backups/`).
- كل تغيير يُفحص عبر `npm test` (`scripts/smoke-test.mjs`) قبل عمل Commit على Git.
