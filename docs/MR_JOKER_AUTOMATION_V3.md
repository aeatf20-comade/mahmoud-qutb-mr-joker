# 🤖 Mr. Joker Automation Engine v3.1

نظام أتمتة موحّد يغطي 4 محاور: **24/7 محرك الأتمتة** + **أتمتة بناء المشاريع بالذكاء الاصطناعي** + **CI/CD** + **CRM والعملاء**.

## التشغيل
```powershell
npm run dev                       # السيرفر + المجدول 24/7 على http://localhost:3000
powershell -File scripts\start-automation-server.ps1 -InstallStartup   # بدء تلقائي عند تسجيل الدخول
npm run ci                        # خط CI/CD الكامل (preflight → unit → security → projects → e2e → build → deploy)
npm run projects:heal             # فحص وإصلاح ذاتي لكل مشاريع projects/ (مع نسخ احتياطية)
npm run engineer:qa <project-slug> # بوابة فحص جودة مشروع مبني
npm test                          # كل الاختبارات بما فيها v3.1
```

## المحاور الأربعة

### 1) محرك 24/7 (`api/joker-automation.js`)
- 10 قواعد أساسية (صحة ذاتية، تسعير، بناء+QA، جودة كود، تقرير يومي، CRM lead، تقرير CRM، CI/CD، فحص/إصلاح المشاريع، فحص بناء AI).
- **إعادة معالجة DLQ تلقائياً** في كل tick: يُعاد تشغيل الإخفاقات القابلة للاسترداد بحد أقصى 3 محاولات و Cooldown، بينما تُعزل `stuck_job_timeout` ولا يُعاد تشغيلها أبداً.
- **إحباط المهام المعلّقة (AbortController)** بدلاً من تركها تعمل بعد انتهاء مهلة الـ watchdog.
- **فحص حيوية النبض (heartbeat staleness)** مع إعادة تشغيل تلقائية للمجدول.
- **التحقق من الحقول الإلزامية** قبل التشغيل (`requires`) — webhook `build-deliver` بدون `prompt` يرجع `400` ولا يلوّث DLQ.
- Circuit breaker + Rate limit + Per-rule concurrency + HMAC webhook replay protection + SSRF guard + secret redaction (كلها محفوظة).

### 2) أتمتة بناء المشاريع بالذكاء الاصطناعي (`api/_engineer-qa.js`, `api/_joker-agent-loop.js`)
- خطوة `build_project` أصبحت بوابة مزدوجة: **البناء ← فحص QA مستقل** قبل اعتبارها ناجحة.
- فحص QA يغطي 5 فحوصات: الهيكل الكامل، صياغة JS، `audit_web_project`، `npm test` داخل المشروع، قائمة القبول.
- تُحفظ نتيجة `qaScore` و`qaProof` داخل سجل التشغيل كـ «إثبات بناء» حقيقي.
- **إصلاح ذاتي لكل المشاريع الفرعية** (`api/_project-self-heal.js` + قاعدة `auto_projects_self_heal`): يشغّل `npm test` على كل `projects/<slug>` ويصلح تلقائياً معالجات API المكسورة، غياب RLS/السياسات/الفهارس، وتكرار تعريفات الدوال — مع نسخ احتياطية في `.engineer-backups/` قبل أي تعديل.

### 3) خط الاختبار والنشر الآلي (`api/_ci-pipeline.js`, `scripts/ci-cd-pipeline.mjs`)
- مراحل ثابتة مسموح بها فقط (بدون أي تنفيذ أوامر من مدخلات المستخدم): `preflight`, `unit`, `security`, `projects`, `e2e`, `build`, `deploy`.
- `unit` يشغّل `npm test`، `security` يشغّل اختبارات الحماية، `e2e` يشغّل `e2e-minimal.mjs`، `build` يولّد `.joker/ci/build-manifest.json` ببصمات SHA-256.
- **النشر مُغلق افتراضياً**: يتطلب `JOKER_CI_DEPLOY=1` و`VERCEL_TOKEN`.
- التقارير: `.joker/ci/pipeline-runs.json` و`.joker/ci/pipeline-report.md` + بث حي عبر SSE.

### 4) أتمتة الأعمال والعملاء (`api/_crm-automation.js`)
- `crm_lead_intake`: توحيد رقم الهاتف المصري/البريد، تقييم 0–100 وتصنيف A/B/C، منع التكرار.
- `calculate_quote` + `generate_proposal`: PERT + التسعير + عرض فني/مالي يتضمن بيانات العميل وصلاحية 14 يوم.
- `crm_followup_plan`: 4 نقاط متابعة (يوم 0 / 2 / 7 / 14) برسائل عربية جاهزة.
- `crm_daily_report`: تقرير يومي بالعملاء الجدد والقيمة المرجّحة للخط (Weighted Pipeline) في `.joker/crm/`.

## نقاط API الجديدة (تتطلب صلاحية الأدمن)
| الإجراء | الوصف |
|---|---|
| `GET /api/joker-automation?action=status` | حالة v3 + الإمكانيات + DLQ auto-replay + CRM + آخر CI |
| `GET /api/joker-automation?action=crm_leads` | العملاء وخطة المتابعة |
| `GET /api/joker-automation?action=pipeline_status` | آخر تشغيل CI/CD |
| `POST { action: "dlq_triage", force }` | إعادة معالجة DLQ يدوياً |
| `POST { action: "pipeline_run", stages, dryRun }` | تشغيل خط CI/CD |
| `POST { action: "engineer_qa", slug }` | فحص جودة مشروع |
| `GET /api/joker-automation?action=projects_health` | تقرير صحة كل المشاريع الفرعية |
| `POST { action: "crm_report" }` | توليد التقرير التجاري اليومي |
| `POST { action: "upgrade_defaults" }` | مزامنة القواعد الأساسية الجديدة |

## Webhooks
```bash
# عميل جديد ← تأهيل ← تسعير ← عرض ← متابعة
curl -X POST "http://localhost:3000/api/joker-automation?action=webhook&hook=crm-lead" \
  -H "Content-Type: application/json" -H "x-joker-webhook-secret: YOUR_SECRET" \
  -d '{"payload":{"clientName":"شركة النيل","phone":"01001234567","projectTitle":"منصة حجوزات","hours":100,"hourlyRate":200,"toolsCost":6000,"targetMargin":35}}'

# بناء مشروع ← QA مستقل ← نسخة احتياطية (prompt إلزامي)
curl -X POST "http://localhost:3000/api/joker-automation?action=webhook&hook=build-deliver" \
  -H "Content-Type: application/json" -H "x-joker-webhook-secret: YOUR_SECRET" \
  -d '{"payload":{"prompt":"ابني تطبيق todo-pro: إضافة/تعديل/حذف/تصفية مع حفظ محلي"}}'
```

## متغيرات البيئة الجديدة
انظر `.env.example` (`JOKER_AUTOMATION_DLQ_REPLAY_MAX`, `JOKER_AUTOMATION_DLQ_REPLAY_COOLDOWN_MS`, `JOKER_CI_DEPLOY`, `VERCEL_TOKEN`, `ENGINEER_MODEL`).
