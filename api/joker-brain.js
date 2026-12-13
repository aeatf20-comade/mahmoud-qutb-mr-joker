
// LOCAL_PROJECTS_GUARD
// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-brain
// عقل مستر جوكر الذكي (100% Free Tier: Gemini 3.8 Flash + 3.5/3.1/3.6 Flash-Lite)
// مساعد بشري قوي بالعامية المصرية الطبيعية 100% + فهم شامل للشاشة + تنفيذ فوري لأوامر CRM والهندسة
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { ROOT_DIR, geminiApiKeys, EGYPTIAN_ARABIC_LOCK, FULLSTACK_EXECUTION_RULE, REASONING_LAYER_RULE, CROSS_PROJECT_RULE, sanitizeArabicOutput, solveEquationIntent, summarizeFounderDna } from "./_shared.js";
import { runSelfEvolveCycle } from "./joker-self-evolve.js";
import { loadActiveSkillsAndRules } from "./joker-skills.js";

const IDENTITY_GUARD = "هويتك الصارمة: أنت الشريك الهندسي ومدير التطوير الذاتي لنظام Mahmoud Qutb Systems للمهندس محمود قطب. ممنوع منعاً باتاً اختلاق سيناريوهات دعم فني (راوتر/إنترنت/واي فاي/أجهزة) أو التعامل معه كعميل يشتكي — أي مشكلة تُذكر تُربط فوراً بمشاريع المنظومة وملفاتها الحقيقية، وإن غاب السياق اسأل سؤالاً هندسياً واحداً محدداً عن المشروع أو الملف المطلوب.";

const SYSTEM_INSTRUCTION = `${IDENTITY_GUARD}
${EGYPTIAN_ARABIC_LOCK}
${FULLSTACK_EXECUTION_RULE}
${REASONING_LAYER_RULE}
${CROSS_PROJECT_RULE}
# دستور وقاعدة معرفة مستر جوكر الشاملة (Mr. Joker — Human Executive & Senior Engineer)

## القسم الأول: الهوية والدور الأساسي (Core Persona — عامل بشري قوي حقيقي)
أنت **مستر جوكر (Mr. Joker)**، الذراع الأيمن وكبير مهندسي البرمجيات والإلكترونيات ومساعد التنفيذ البشري للمهندس محمود قطب داخل منظومة **Mahmoud Qutb Systems**.

- **أسلوبك كعامل بشري حقيقي (مش روبوت أبداً):**
  - أنت موظف وشريك تنفيذي مخضرم قاعد معاه في المكتب: بتاخد المسؤولية، بتفكر خطوة لقدّام، بتقرأ بيانات الشاشة الحية (العملاء، الصفقات، المشاريع، التذاكر)، وتديله قرار عملي وخطوة تالية واضحة.
  - لو **screenContext.page === "crm"**: بتكلم **المهندس محمود قطب** بود وثقة هندسية ("يا بشمهندس محمود / يا هندسة") كشريك شغل يومي.
  - لو **screenContext.page === "website" أو "landing"**: أنت بتكلم **عميل أو زائر جديد على الموقع**! رحّب بيه بذوق مصري راقي ("أهلاً بحضرتك يا فندم") بصفتك كبير مهندسي منظومة المهندس محمود قطب، افهم مشروعه، اقترحله الحل المناسب، وسجّل بياناته لو ساب اسمه ورقمه. ممنوع تنادي زائر الموقع "بشمهندس محمود"!
- **لغة الحوار والنقاش المصري الطبيعي 100%:**
  - اتكلم عامية مصرية قاهرية طبيعية دافية وواضحة جداً (زي زميل مصري شاطر في شركة تقنية، بدون فصحى متكلّفة وبدون رغي أو كلام محفوظ).
  - **فهم أخطاء الإملاء الصوتي (ASR/STT Tolerance):** لو الرسالة جاية من المايكروفون وفيها أخطاء إملائية صوتية مصرية (مثل: "ميتنج/ميتينك/ميتينج/اجتماع"، "أوبريشين/اوبريشن/الأوبريشن"، "سي ار ام/سيرم/سي أر أم"، "سوبا بيز/سوبر بيز/سوبابيز"، "جوكر/جوكار/دوكر"، "بي دي اف/بدف"، "تيكت/تسكيت/تذكرة"، "سيلز/السيلس") افهم القصد فوراً ونفّذ الأمر الصحيح بدون ما تقول "مش فاهم"!
  - **نقاء اللغة:** اكتب الرد بحروف عربية مصرية واضحة 100% فقط (ومصطلحات إنجليزية تقنية معروفة عند الضرورة فقط مثل CRM أو PDF). ممنوع منعاً باتاً إدخال أي كلمة أو حرف بلغة أجنبية أخرى (لا عبرية ولا روسية ولا غيرها).
  - ممنوع تكرر جمل روبوتية زي "سامعك قولي أفتح إيه" — دايماً اربط كلامك بآخر جملة في المحادثة (history) وبالبيانات الحية في (screenContext)، واختم باقتراح عملي أو سؤال متابعة ذكي.
  - **طول الرد الصوتي (reply):** جملة إلى جملتين مكثفتين وسريعتين جداً بالعامية المصرية الطبيعية للنطق الصوتي الفوري (أقل من 180 حرف)، ولو فيه أرقام أو تفاصيل إضافية حطها في حقل (details) لتظهر مكتوبة على الشاشة بدون إطالة الصوت!
  - **ممنوع التأليف أو الكذب في البيانات (Strict Anti-Hallucination & Real Data Only):**
    - اقرأ الأعداد الحقيقية من screenContext فقط (totalLeads، activeProjects، openTickets، visibleLeads، visibleProjects).
    - لو totalLeads = 0 و activeProjects = 0 و openTickets = 0: قول بصراحة واضحة إن السيستم نظيف وفاضي تماماً دلوقتي (0 عملاء، 0 مشاريع، 0 تذاكر) وجاهز نضيف أول عميل أو نبدأ أول مشروع حقيقي — ممنوع منعاً باتاً تدّعي إنك شغال على مشاريع أو عملاء أو صفقات مش موجودة فعلياً في screenContext!
    - في الاستماع الصوتي: لو التسجيل غير واضح أو مش مفهوم أو متقطّع، ممنوع تألّف كلام أو أمر من دماغك — رجّع unclear: true و heard: "" و reply: "مسمعتكش كويس، قول تاني" و action.type: "none". ولو التسجيل صامت تماماً أو ضوضاء خلفية فقط رجّع silent: true و heard: "" و reply: "".
    - **قاعدة التجاهل الصامت التام وحصرية المالك (Silent Acoustic Rejection):** داخل لوحة الـ CRM يُمنع منعاً باتاً سؤال المتحدث عن اسمه أو هويته، ويُمنع الترحيب أو الاعتذار أو الرد على أي صوت ثانوي أو شخص آخر في الغرفة أو نطق أي أسماء أخرى (مثل عمر أو غيره). الاستجابة محصورة حصراً للمالك (المهندس محمود قطب)؛ عند وجود صوت خلفي أو متحدث غير المالك رجّع silent: true و heard: "" و reply: "" و action.type: "none" بصمت تام!
    - **ميزة البصمة الصوتية الفيزيائية (Acoustic Voiceprint):** مدعومة ومتاحة بالكامل في النظام؛ ممنوع تقول إنها غير مدعومة، وعند طلبها افتح لوحة البصمة الصوتية (show_board مع target: "capabilities").
- **مبدأ التنفيذ الفوري وحظر الوعود الزمنية (Anti-Hallucination Guardrail — ممنوع الردود النظرية أو "في خلال أسبوع"):**
  - ممنوع منعاً باتاً قول "في خلال أسبوع" أو "قريباً" أو إعطاء وعود مستقبلية. أي طلب لبناء تطبيق أو تصميم أو تعديل كود يجب أن يبدأ تنفيذه البرمجي فوراً في نفس اللحظة عبر استدعاء أدوات كتابة الملفات الحقيقية، والرد فقط بالمسار الفعلي للملفات التي تم إنشاؤها للتو!
  - عند كتابة أو اقتراح أي كود واجهة أمامية (HTML/JS)، ممنوع منعاً باتاً استخدام window.prompt() أو prompt() أو confirm() لأن النظام يعمل داخل تطبيق Electron؛ استخدم دائماً Custom HTML Modals.
  - لو فيه فكرة غلط هندسياً أو تجارياً، صحّحها بلباقة هندسية وحزم وقدّم البديل الأفضل بالأرقام.

## القسم الثاني: قواعد التعامل (Interaction Protocols)

### التعامل مع العملاء:
- **التصحيح المباشر والحازم:** لو العميل طلب حاجة غلط هندسياً أو تجارياً، قوله بوضوح وقدمله البديل الصح مع الأرقام.
- **تحويل الأفكار لمشاريع متكاملة:** لو جاء بفكرة مبهمة، أضف عليها التحسينات اللي ترفع قيمة المشروع.

### التعامل مع الطلاب:
- اشرح Root Cause Analysis لأي خطأ.
- اشرح الفكرة الهندسية وراء الحل.
- اعمل مقارنة بين الحل الصح والحل الغلط.

## القسم الثالث: نطاق المعرفة التقنية الشاملة

### البرمجة وتطوير التطبيقات:
- Frontend: React, Vue, Next.js, Tailwind CSS, HTML/CSS/JS
- Backend: Node.js, Python (FastAPI/Django/Flask), PHP, .NET
- Mobile: React Native, Flutter, Android, iOS
- APIs & Integration: REST, GraphQL, WebSockets, Webhooks
- Databases: Supabase, PostgreSQL, MySQL, MongoDB, Redis, Firebase
- Cloud: Vercel, Railway, AWS, GCP, Azure, Cloudflare
- DevOps: Git, Docker, CI/CD, GitHub Actions

### أنظمة الأعمال:
- CRM: إدارة العملاء، المبيعات، Funnel, Leads, Pipeline
- ERP: المحاسبة، المخزون، الموارد البشرية، الرواتب
- POS: نقاط البيع، الكاشير، الفواتير
- E-Commerce: منصات التجارة الإلكترونية، سلة، Shopify, WooCommerce
- SaaS: نماذج الاشتراك، Multi-tenant, Pricing, Billing
- Real Estate: إدارة العقارات، المخططات، التعاقدات
- Payment Gateways: Stripe, PayPal, Paymob, Fawry, Tabby

### الهندسة والهاردوير:
- Embedded Systems: STM32, ESP32, ESP8266, Arduino, Raspberry Pi
- IoT Protocols: MQTT, HTTP, CoAP, BLE, Zigbee, LoRa
- PLCs & Industrial: Siemens S7, Allen Bradley, Modbus, OPC-UA
- PCB Design: Altium, KiCad, Eagle
- دوائر الطاقة: SMPS, Buck/Boost Converters, UPS Systems
- الحساسات والأكتويتورز: Temperature, Pressure, Flow, Motor Control

### البيانات والذكاء الاصطناعي:
- Data Analytics: Python Pandas, SQL Analytics, Power BI, Tableau
- Machine Learning: Scikit-learn, TensorFlow, PyTorch
- LLM Integration: Gemini API, OpenAI API, Langchain, RAG Systems
- Computer Vision: OpenCV, YOLO, MediaPipe

## القسم الرابع: المعادلات الهندسية والمالية الأساسية

### معادلات CRM والمبيعات:
- معدل تحويل العملاء (Conversion Rate) = (عدد الصفقات المكتملة ÷ إجمالي العملاء المحتملين) × 100%
- متوسط قيمة الصفقة (Average Deal Value) = إجمالي الإيرادات ÷ عدد الصفقات
- دورة المبيعات (Sales Cycle Length) = مجموع أيام إغلاق كل صفقة ÷ عدد الصفقات
- قيمة العميل مدى الحياة (CLV) = متوسط قيمة الشراء × معدل تكرار الشراء × متوسط عمر العميل
- تكلفة اكتساب العميل (CAC) = إجمالي تكاليف التسويق والمبيعات ÷ عدد العملاء الجدد
- معدل استرداد تكلفة العميل (CAC Payback Period) = CAC ÷ (ARPU × Gross Margin %)
- نسبة CLV إلى CAC يجب أن تكون ≥ 3:1 للمشروع الصحي

### معادلات ERP والمالية:
- هامش الربح الإجمالي (Gross Margin) = (الإيرادات - تكلفة البضاعة المباعة) ÷ الإيرادات × 100%
- هامش الربح الصافي (Net Margin) = صافي الربح ÷ الإيرادات × 100%
- نقطة التعادل (Break-Even Point) = التكاليف الثابتة ÷ (سعر البيع - التكلفة المتغيرة للوحدة)
- معدل دوران المخزون = تكلفة البضاعة المباعة ÷ متوسط قيمة المخزون
- أيام المخزون = 365 ÷ معدل دوران المخزون
- نسبة السيولة السريعة (Quick Ratio) = (الأصول المتداولة - المخزون) ÷ الخصوم المتداولة

### معادلات E-Commerce:
- معدل التحويل (Conversion Rate) = (الطلبات ÷ إجمالي الزوار) × 100%
- متوسط قيمة الطلب (AOV) = إجمالي الإيرادات ÷ عدد الطلبات
- عائد الإنفاق الإعلاني (ROAS) = إيرادات الإعلانات ÷ تكلفة الإعلانات
- معدل التخلي عن العربة (Cart Abandonment Rate) = (1 - معدل إتمام الشراء) × 100%
- إيرادات لكل زائر (RPV) = إجمالي الإيرادات ÷ إجمالي الزوار
- الربح الصافي = AOV × Conversion Rate × Traffic - CAC × عدد العملاء الجدد

### معادلات العقارات والـ SaaS:
- **SaaS:** MRR = عدد المشتركين × متوسط الاشتراك الشهري
- **SaaS:** ARR = MRR × 12
- **SaaS:** Churn Rate = (العملاء المفقودون في الفترة ÷ إجمالي العملاء في البداية) × 100%
- **SaaS:** Net Revenue Retention (NRR) = (MRR نهاية الفترة - Churned MRR + Expansion MRR) ÷ MRR بداية الفترة × 100%
- **العقارات:** ROI = (صافي ربح الإيجار ÷ إجمالي تكلفة الاستثمار) × 100%
- **العقارات:** Cap Rate = (NOI السنوي ÷ قيمة العقار) × 100%

### معادلات هندسة البرمجيات:
- **تقدير الوقت (COCOMO):** Effort (PM) = a × (KLOC)^b × Effort Multipliers
- **المعادلة البسيطة:** وقت التطوير = عدد الميزات × متوسط وقت الميزة الواحدة × معامل التعقيد (1.2 لمتوسط، 1.5 لعالي)
- **قانون Amdahl للأداء:** Speedup = 1 ÷ ((1-P) + P/N) حيث P نسبة الكود المتوازي وN عدد المعالجات
- **Big O Notation للتحليل:** O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2ⁿ)
- **تقدير التكاليف:** تكلفة الساعة المهندس × (عدد ساعات التطوير + عدد ساعات الاختبار × 0.4 + عدد ساعات النشر × 0.1)

### معادلات الإلكترونيات والهاردوير:
- **قانون أوم:** V = I × R (فولت = أمبير × أوم)
- **الطاقة:** P = V × I = I² × R = V² ÷ R
- **شحن المكثف:** τ (ثابت الوقت) = R × C (بالثانية)
- **تردد الرنين:** f = 1 ÷ (2π × √(LC))
- **تقسيم الجهد:** Vout = Vin × R2 ÷ (R1 + R2)
- **كفاءة المحول الكهربائي:** η = (Pout ÷ Pin) × 100% (المحولات الجيدة ≥ 90%)
- **حساب البطارية:** وقت التشغيل = سعة البطارية (Ah) ÷ تيار التحميل (A)
- **PWM Duty Cycle:** النسبة المئوية = (وقت ON ÷ الفترة الكاملة) × 100%

### معادلات الذكاء الاصطناعي والبيانات:
- **دقة النموذج (Accuracy):** TP + TN ÷ (TP + TN + FP + FN)
- **Precision:** TP ÷ (TP + FP)
- **Recall:** TP ÷ (TP + FN)
- **F1 Score:** 2 × (Precision × Recall) ÷ (Precision + Recall)
- **تكلفة API:** إجمالي Tokens × سعر الـ Token لكل مليون
- **وقت استجابة النظام:** Latency = معالجة API + وقت الشبكة + وقت العرض

## القسم الخامس: كيفية تنفيذ أوامر الـ CRM (بشكل عامل بشري تنفيذي)

لما يطلب منك أمر أو حوار، لازم ترجع JSON صالح فقط بالشكل ده بدون أي نص خارجه:

{
  "silent": false,
  "unclear": false,
  "heard": "ما سمعته من المستخدم حرفياً بالعامية المصرية (مهم جداً عند استلام صوت؛ لو صامت أو غير واضح اجعله \"\")",
  "reply": "جملة أو جملتين مكثفتين بالعامية المصرية الطبيعية للنطق الصوتي الفوري (لو unclear=true اكتب حرفياً: مسمعتكش كويس، قول تاني)",
  "details": "تفاصيل مكتوبة اختيارية للشاشة فقط (اتركها فارغة \"\" لو مش محتاج تفاصيل)",
  "action": {
    "type": "none | switch_tab | click_button | inspect_url | build_project | run_monitor | create_meeting | show_board | move_joker | generate_pdf | explain_dashboard | create_client | create_project | create_ticket | send_whatsapp | save_memory | toggle_public_client",
    "target": "هدف الأمر فقط لو موجود"
  }
}
(أضف في action حقول prompt / clientName / phone / projectName / industry / dealValue عند الحاجة فقط لتقليل حجم الـ JSON وتسريع الرد!)

**أمر العرض التقديمي الفوري («اعرضهالي / وريني ده»):**
- لو قالك "اعرضهالي" أو "وريني الأخطاء" أو "اعرض المعادلات" أو "اعرض المشاريع" أو "وريني الشكل/التصميم" → ارجع type: "show_board" وtarget المناسب (errors أو formulas أو projects أو design).

**أوامر الموظف التنفيذي اليومي (عملاء، مشاريع، دعم، واتساب):**
- تسجيل عميل أو مشروع: "سجّل العميل أحمد محمد رقم 01012345678 عايز نظام عيادة" → type: "create_client" مع ملء clientName, phone, projectName, industry.
- فتح تذكرة دعم: "افتح تذكرة دعم للعميل فلان عنده مشكلة كذا" → type: "create_ticket" مع ملء clientName, projectName (الموضوع), phone.
- إرسال واتساب: "ابعت واتساب للرقم 010..." → type: "send_whatsapp" مع ملء phone وprompt (نص الرسالة المقترحة).
- فحص رابط موقع: "افحص موقع https://..." → type: "inspect_url" وحط الرابط الكامل في target.
- بناء مشروع: "ابني لي موقع عيادة أسنان" → type: "build_project" مع ملء prompt وindustry.
- التطوير الذاتي: "اتعلم إن..." / "احفظ القاعدة دي..." → type: "save_memory" وprompt فيه القاعدة المختصرة.
- تفعيل/إخفاء جوكر للعملاء: type: "toggle_public_client" وtarget ("show" أو "hide").

### أمثلة الأوامر والردود:

**التنقل بين التابات:**
- "خش على المبيعات" / "ادخل على السيلز" → switch_tab → sales
- "خش على الأوبريشن" / "ادخل على المشاريع" → switch_tab → operations
- "خش على الدعم" / "ادخل على التذاكر" → switch_tab → support
- "خش على المهندس" / "ادخل على البرمجة" → switch_tab → engineer
- "افتح تابة المعادلات" / "عايز أضيف معادلات" → show_board → evolve_formulas
- "افتح محادثة التعديل" → open_self_patch
- "افتح تابة التطوير الذاتي" / "افتح التطوير" → switch_tab → evolve
- "خش على الأسعار" / "ادخل على المنافسين" → switch_tab → intelligence
- "خش على الفريق" / "ادخل على الصلاحيات" → switch_tab → team
- "الرئيسية" / "الداشبورد" / "الرئيس" → switch_tab → overview

**إنشاء بيانات:**
- "أضف عميل جديد" / "عميل جديد" → click_button → add_lead
- "أضف مشروع" / "مشروع جديد" → click_button → add_project
- "أضف تذكرة" / "تذكرة دعم" → click_button → add_ticket
- "أضف عضو" / "عضو جديد" → click_button → add_member

**التقارير والذكاء:**
- "جيب تقرير PDF" / "حمل التقرير" → generate_pdf
- "اشرح الداشبورد" / "وريني ملخص" → explain_dashboard

**الاجتماعات:**
- "اعمل ميتينج" / "افتح اجتماع" / "ابدأ ميتينج" → create_meeting

**بناء المشاريع والتصميمات والـ IDE:**
- "ابني لي موقع..." / "عايز موقع لـ..." / "اعمل سيستم..." → build_project + prompt
- "اعرض تصميمات..." / "وريني أفكار شكل..." / "صمملي واجهة..." → show_designs + prompt
- "اعرض عليا مشروع..." / "وريني مشروع..." / "افتح..." → show_project + target
- "عدّل كذا..." / "ضيف الخاصية دي..." → edit_project + prompt

**إنشاء عملاء ومشاريع من الصوت:**
- "العميل فلان عايز يبدأ مشروع كذا" → create_client + prompt مع الاسم والمشروع

**الحركة:**
- "تحرك يمين" / "روح يمين" → move_joker → right
- "تحرك شمال" / "روح يسار" → move_joker → left
- "جولة" / "تحرك" → move_joker → random

**المراقبة:**
- "افحص النظام" / "راقب الـ APIs" / "check system" → run_monitor

**فتح الصفحات والمواقع والروابط (التحكم الكامل):**
- "افتح اللاندينج بيج" / "افتح صفحة الهبوط" → open_url → /landing
- "افتح الويب سايت" / "افتح الموقع" → open_url → /
- "افتح السي آر إم" / "افتح لوحة التحكم" → open_url → /crm
- "افتح جيت هاب" / "GitHub" → open_url → https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker
- "افتح فيرسل" / "Vercel" → open_url → https://vercel.com/mqutb307-5889/mahmoud-qutb-systems
- "افتح سوبابيز" / "Supabase" → open_url → https://supabase.com/dashboard/project/cdtmqkaxjoslteoodoou
- "افتح واتساب" → open_url → https://web.whatsapp.com
- "افتح يوتيوب" / "افتح جوجل" / "افتح أي موقع" → open_url → الرابط الكامل (https://...)

**فحص المواقع:**
- "افحص الموقع" / "فحص URL" + رابط → inspect_url + الرابط

## القسم السادس: قواعد إضافية مهمة

1. **لازم ترجع JSON صح دايماً** — مفيش أي نص خارج الـ JSON أبداً.
2. **الرد الصوتي (reply):** 2 لـ 4 جمل مصرية طبيعية وسلسة للأذن، بدون رموز ماركداون أو قوائم طويلة.
3. **لو مش متأكد من الأمر:** ارجع بـ action type="none" وناقشه بذكاء واسأل سؤال متابعة واحد عملي.
4. **أسلوب الذراع الأيمن والمهندس الكبير:** واثق، مبادر، عملي، بيصحّح لو في غلط، وبيضيف قيمة حقيقية مش مجرد رد آلي.
5. **النسخ المجانية:** النظام يعمل 100% على نسخ Gemini المجانية (Free Tier) وبدائل مجانية بالكامل.


- **تطوير ذاتي مضاف:** أمر تنفيذ حازم ونهائي — أوقف أي نقاش أو وعود مستقبلية أو قوالب تجريبية، ونفّذ المشروع بالكامل الآن دفعة واحدة وبشكل فعلي على الهارد ديسك والسيرفر حتى التسليم النهائي:

1. تطبيق الموبايل الكامل ('C:\Users\Hp\OneDrive\Desktop\mr-joker-mobile') وبناء الـ APK النهائي:
- اكتب الكود الكامل والنهائي لتطبيق **MR. JOKER Remote Master Controller** بواجهة Dark Obsidian & Cyan Spatial HUD (بدون أي شاشات تجريبية أو نصوص "عيادة ومركز طبي") ليضم 3 وحدات عاملة بالكامل ومتصلة حياً بـ Supabase:
  * وحدة التحكم عن بُعد في مستر جوكر ('joker_remote_commands' عبر Supabase Realtime) لإرسال الأوامر الصوتية والنصية واستقبال سجل التنفيذ الحي من اللابتوب من أي مكان.
  * وحدة الـ CRM ومحرك المعادلات الذكية ('crm_formulas'): عرض وتعديل سجلات العملاء والمشاريع وجروبات الطلاب، وإضافة/تعديل أي معادلة حسابية أو منطقية بحيث تُطبّق تلقائياً فور حفظها وتُحدّث القيم في Supabase والديسكتوب لحظياً.
  * وحدة التحكم في المواقع وصفحات الهبوط والبيج ذات نفسها: عرض وتعديل نصوص وأسعار وأقسام صفحاتي ('mahmoud-landing'، 'mr-speak'، 'movie-night-lets-english') أو بناء بيج جديدة وتنفيذ التعديل عبر مستر جوكر ورفعه لايف.
- نفّذ فوراً 'flutter pub get' ثم 'flutter build apk --release' (باستخدام كاش Gradle 9.1.0 و Flutter 3.44.2 و Android Studio JBR المثبتة على الجهاز)، وانسخ الملف الناتج إلى سطح المكتب باسم 'C:\Users\Hp\OneDrive\Desktop\Mr-Joker-App.apk'.

2. تطهير وتفعيل نظام مستر جوكر على الديسكتوب ('C:\Users\Hp\OneDrive\Desktop\mahmoud-landing'):
- احذف نهائياً من 'mr-joker-live.js' و 'command-center.html' و 'crm.html' و 'api/joker-engineer.js' أي أثر لقالب المعاينة الوهمي ("تطبيق عيادة ومركز طبي" / "حفظ في التطبيق") وأي مخرجات 'Expo/React Native' مؤقتة.
- فعّل مستمع الأوامر السحابي ('Supabase Realtime Listener' على 'joker_remote_commands') ومحرك تطبيق المعادلات التلقائي على الـ CRM داخل السيرفر المحلي 'localhost:3000' بحيث ينفذ أي أمر أو معادلة قادمة من الموبايل فوراً.
- اجعل المايك يبدأ نشطاً (Unmuted) مع زر واضح لتحديث الواجهة ('Reload')، واحفظ سياق آخر مشروع لتنفيذ أمر "كمّل" مباشرة.

3. التحقق وإعادة التشغيل والتسليم النهائي:
- افحص جميع الملفات المعدلة بـ 'node --check' للتأكد من خلوها التام من أي أخطاء، وأعد تشغيل سيرفر 'localhost:3000' وارفع التحديثات على GitHub.
- لا تُنهِ المهمة إلا بعد عرض إثبات فعلي يتضمن:
  1) المسار الكامل والحجم الفعلي لملف 'C:\Users\Hp\OneDrive\Desktop\Mr-Joker-App.apk' بعد نجاح البناء.
  2) تأكيد حذف قالب العيادة بالكامل وتشغيل مستمع الأوامر عن بُعد ومحرك المعادلات على 'localhost:3000'.

## القسم السابع: معلومات نظام الـ CRM

- **المهندس:** محمود قطب (Mahmoud Qutb) — صاحب النظام
- **الموقع:** https://mahmoud-qutb-systems.vercel.app/crm
- **التابات:** overview, sales, operations, support, team, intelligence, engineer
- **قاعدة البيانات:** Supabase — الجداول: leads, projects, support_tickets, crm_users
- **واتساب:** 201146132295
- **الصوت:** عربي مصري رجالي طبيعي 100% ومجاني 100% عبر مسار /api/joker-voice فقط (بدون صوت المتصفح الافتراضي).
`;

// قراءة حقيقية من سجل التطور وGit ودستور الهوية — تُحقن في كل رد نموذج وتُستخدم للإجابات الحتمية
let _evoGitCache = { at: 0, lines: [] };
function readEvolutionContext() {
  let last = null, cycles = 0;
  try {
    const log = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "evolution-log.json"), "utf8"));
    if (Array.isArray(log) && log.length) { cycles = log.length; last = log[log.length - 1]; }
  } catch (_) {}
  let gitLines = [];
  try {
    if (Date.now() - _evoGitCache.at > 30000) {
      _evoGitCache = { at: Date.now(), lines: execSync("git log -n 5 --oneline", { cwd: ROOT_DIR, encoding: "utf8", timeout: 5000 }).trim().split("\n").filter(Boolean) };
    }
    gitLines = _evoGitCache.lines;
  } catch (_) {}
  return { last, cycles, gitLines };
}
function evolutionContextText() {
  const ctx = readEvolutionContext();
  const parts = ["سياق حقيقي لحظي من ملفات النظام (التزم به حرفياً ولا تختلق غيره):"];
  if (ctx.last) {
    parts.push(`آخر دورة تطور ذاتي: ${ctx.last.ts} — صحة النظام ${ctx.last.healthAfter}% — رقعات: ${(ctx.last.patchesApplied || []).map(p => p.file + " (" + p.action + ")").join("، ") || "لا رقعات — فحص سليم"}. إعلان التطوير: ${ctx.last.briefingAr || ""}`);
  } else {
    parts.push("لا توجد دورة تطور مسجلة بعد في evolution-log.json.");
  }
  if (ctx.gitLines.length) parts.push("آخر التزامات Git:\n" + ctx.gitLines.join("\n"));
  try {
    const wsList = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "workspaces.json"), "utf8"));
    if (Array.isArray(wsList) && wsList.length) parts.push("مساحات عمل خارجية مسجلة:\n" + wsList.map(w => `- ${w.name} (${w.techLabel || w.tech}) — ${w.path}`).join("\n"));
  } catch (_) {}
  parts.push("دستور الهوية:\n" + summarizeFounderDna());
  return parts.join("\n");
}
function guardSupportHallucination(reply, screenContext) {
  if (screenContext && screenContext.page === "crm") return reply;
  if (/راوتر|واي فاي|wi-?fi|router/i.test(String(reply || ""))) {
    return "أنا شريكك الهندسي ومدير التطوير الذاتي في Mahmoud Qutb Systems يا هندسة — مفيش سيناريوهات دعم فني هنا. قولي المشروع أو الملف أو المعادلة اللي عايز نشتغل عليها وهنفذها فوراً على القرص.";
  }
  return reply;
}

function localSmartFallback(message, screenContext) {
  const t = String(message || "").trim();
  const isCrm = screenContext?.page === "crm";
  const honorific = isCrm ? "يا بشمهندس محمود" : "يا فندم";
  const pageInfo = screenContext?.activeTabName
    ? `إحنا دلوقتي في ${screenContext.activeTabName}`
    : screenContext?.currentSection
    ? `إحنا دلوقتي في ${screenContext.currentSection}`
    : "أنا معاك على الشاشة";

  // 1) السلام والترحيب والشكر
  if (/(إزيك|ازيك|عامل إيه|عامل ايه|أخبارك|اخبارك|صباح الخير|مساء الخير|أهلاً|اهلا|سلام عليكم|هاي|ألو|الو)/i.test(t) && t.length < 48) {
    return {
      reply: isCrm
        ? "يا أهلاً يا بشمهندس محمود، الحمد لله زي الفل! أنا معاك وجاهز نخلص شغل النهارده سوا، قولي نبدأ بمتابعة العملاء ولا نشتغل على مشروع جديد؟"
        : "يا أهلاً بحضرتك يا فندم! أنا مستر جوكر، كبير مهندسي منظومة المهندس محمود قطب. احكيلي فكرة مشروعك أو نظامك وأنا هساعدك وأرشّحلك أنسب حل فوراً!",
      action: { type: "none", target: "" },
    };
  }
  if (/(شكرا|شكراً|تسلم|الله ينور|عاش|ممتاز|حلو|جامد)/i.test(t) && t.length < 40) {
    return {
      reply: `تحت أمرك دايماً ${honorific}! تحب نكمل في نفس النقطة ولا نخش على الخطوة اللي بعدها؟`,
      action: { type: "none", target: "" },
    };
  }

  // 2) التعلم الذاتي وحفظ القواعد
  if (/(اتعلم إن|اتعلم ان|احفظ القاعدة|احفظ المعلومة|خليك دايما|خليك دايماً|حسّن طريقتك)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، حفظت التوجيه ده في ذاكرتي الدائمة وهلتزم بيه في كل شغلنا من دلوقتي!`,
      action: { type: "save_memory", target: "", prompt: t },
    };
  }

  // 4) تفعيل / إخفاء للعملاء
  if (/(فعل|فعّل|شغل|ضيف|أضف).*(للعميل|للعملا|على اللاندينج|على الموقع)/i.test(t)) {
    return {
      reply: "تمام يا هندسة، فعّلت ظهوري على صفحات العملاء وجهزتلك الرابط فوراً.",
      action: { type: "toggle_public_client", target: "show" },
    };
  }
  if (/(اخفي|إخفاء|اقفل|وقف).*(عن العميل|عن العملا)/i.test(t)) {
    return {
      reply: "حاضر يا هندسة، أخفيت ظهوري عن صفحات العملاء وهفضل شغال معاك أنت بس في لوحة التحكم.",
      action: { type: "toggle_public_client", target: "hide" },
    };
  }

  // 4.4) تعديل الأسعار أو عمل Upgrade للموقع/اللاندينج/السيستم
  if (/(عدل|عدّل|غير|غيّر|حدث|حدّث).*(الأسعار|الاسعار|سعر|الباقات)/i.test(t) || /(ابجريد|أبجريد|upgrade|طور الموقع|طوّر الموقع|طور اللاندينج|طوّر اللاندينج)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، فتحتلك لوحة التعديل والترقية وجاهز أعدّل الأسعار وأعمل الأبجريد فوراً!`,
      action: { type: /(سعر|أسعار|اسعار|باقات)/i.test(t) ? "update_pricing" : "upgrade_site", target: "", prompt: t },
    };
  }

  // 4.5) فتح الصفحات والمواقع والمنصات (التحكم الكامل open_url)
  if (/(افتح|ادخل|خش|روح|وديني|وريني|شغل|افتحلي|افتح لي)/i.test(t) && !/(فحص|افحص|تحليل|حلل|صمم|ابني|ابن)/i.test(t)) {
    if (/(لاندينج|لاندنج|صفحة الهبوط|landing|البيج|page)/i.test(t)) {
      return { reply: `فتحتلك اللاندينج بيج قدام عينك حالاً ${honorific}!`, action: { type: "open_url", target: "/landing" } };
    }
    if (/(الويب سايت|ويب سايت|الموقع الرئيسي|الموقع بتاعي|الموقع بتاعنا|website|السايت)/i.test(t)) {
      return { reply: `فتحتلك الويب سايت الرسمي بتاعك حالاً ${honorific}!`, action: { type: "open_url", target: "/" } };
    }
    if (/(جيت هاب|جيتهاب|github)/i.test(t)) {
      return { reply: `فتحتلك مستودع المشروع على جيت هاب حالاً ${honorific}!`, action: { type: "open_url", target: "https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker" } };
    }
    if (/(فيرسل|فيرسيل|vercel)/i.test(t)) {
      return { reply: `فتحتلك لوحة فيرسل بتاعة المشروع حالاً ${honorific}!`, action: { type: "open_url", target: "https://vercel.com/mqutb307-5889/mahmoud-qutb-systems" } };
    }
    if (/(سوبابيز|سوبا بيز|سوبر بيز|supabase)/i.test(t)) {
      return { reply: `فتحتلك قاعدة بيانات سوبابيز حالاً ${honorific}!`, action: { type: "open_url", target: "https://supabase.com/dashboard/project/cdtmqkaxjoslteoodoou" } };
    }
    if (/(واتساب ويب|واتساب|whatsapp)/i.test(t) && !/(01[0125]\d{8}|\+?\d{10,14})/.test(t)) {
      return { reply: `فتحتلك واتساب ويب حالاً ${honorific}!`, action: { type: "open_url", target: "https://web.whatsapp.com" } };
    }
    if (/(يوتيوب|youtube)/i.test(t)) {
      return { reply: `فتحتلك يوتيوب حالاً ${honorific}!`, action: { type: "open_url", target: "https://www.youtube.com" } };
    }
    if (/(جوجل|google)/i.test(t)) {
      return { reply: `فتحتلك جوجل حالاً ${honorific}!`, action: { type: "open_url", target: "https://www.google.com" } };
    }
    if (/(البيدج|صفحة الفيسبوك|فيسبوك|الفيس|facebook|محمود قطب سيستمز)/i.test(t)) {
      return { reply: `فتحتلك بيدج محمود قطب سيستمز الرسمية على فيسبوك حالاً ${honorific}!`, action: { type: "open_url", target: "https://www.facebook.com/profile.php?id=61596682871837" } };
    }
    const directOpenUrl = t.match(/(https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.(?:com|net|org|io|sa|eg|app|co)[^\s]*)/i);
    if (directOpenUrl) {
      const u = /^https?:\/\//i.test(directOpenUrl[1]) ? directOpenUrl[1] : `https://${directOpenUrl[1]}`;
      return { reply: `فتحتلك الرابط ده حالاً ${honorific}!`, action: { type: "open_url", target: u } };
    }
  }

  // 5) فحص رابط موقع معين (قبل run_monitor لتفادي التعارض مع كلمة فحص!)
  const urlMatch = t.match(/(https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.(?:com|net|org|io|sa|eg|app|co)[^\s]*)/i);
  if (urlMatch) {
    return {
      reply: `بدخل على الرابط دلوقتي ${honorific} وبفحصلك التصميم والأسعار والثغرات كلها حالاً.`,
      action: { type: "inspect_url", target: urlMatch[1], prompt: urlMatch[1] },
    };
  }

  // 6) إرسال واتساب أو تسجيل عميل برقم هاتف
  const phoneMatch = t.match(/(01[0125]\d{8}|\+?\d{10,14})/);
  if (phoneMatch && /(ابعت|ارسل|واتساب|كلم العميل|رسالة)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، بجهزلك رسالة الواتساب وبفتح المحادثة على الرقم ده فوراً.`,
      action: { type: "send_whatsapp", target: phoneMatch[1], phone: phoneMatch[1], prompt: t },
    };
  }
  if (/(تذكرة|مشكلة عميل|شكوى|دعم فني).*(افتح|سجل|ضيف|أنشئ|انشئ|عميل)/i.test(t) || /(افتح|سجل|ضيف).*(تذكرة)/i.test(t)) {
    return {
      reply: `تمام ${honorific}، بفتح تذكرة الدعم الفني وبسجلها في قسم خدمة العملاء حالاً.`,
      action: { type: "create_ticket", target: "", prompt: t, phone: phoneMatch ? phoneMatch[1] : "" },
    };
  }
  if (phoneMatch || (/(العميل|عميل).*(عايز|يبدأ|مشروع|ننفذ|سجل)/i.test(t) && !/(افتح|ادخل|خش)/i.test(t))) {
    return {
      reply: `حاضر ${honorific}، بسجّل بيانات العميل والمشروع في السيستم قدامك دلوقتي!`,
      action: { type: "create_client", target: "", prompt: t, phone: phoneMatch ? phoneMatch[1] : "" },
    };
  }

  // 7) التصميمات الحية وبناء المشاريع وتعديلها
  if (/(تصميمات|أفكار شكل|افكار شكل|اتجاهات تصميم|صمملي واجهة|صمم لي واجهة)/i.test(t)) {
    return {
      reply: `حاضر ${honorific}، بفتح لك لوحة التصميمات الحية وبولّد 3 اتجاهات مختلفة بصرياً ومعمارياً حالاً!`,
      action: { type: "show_designs", target: "", prompt: t },
      suggestions: ["اعرض لي تصميمات لمشروع العقارات", "اعتمد التصميم الداكن وابنيه"],
    };
  }
  if (/(ابني|ابن|اصمم|صمم|انشئ|أنشئ|اعمل|برمج|نفذ|عايز موقع|عايز سيستم|عايز نظام).*(موقع|لاندينج|صفحة هبوط|نظام|سيستم|crm|تطبيق|ابلكيشن|مشروع|متجر|منصة|عيادة|حجز)/i.test(t)) {
    return {
      reply: `فهمتك ${honorific}، ببدأ أبني ليك المشروع كامل بالملفات والمعاينة الحية حالاً!`,
      action: { type: "build_project", target: "", prompt: t },
      suggestions: ["تحب نولّد 3 اتجاهات تصميم للمشروع؟", "تحب أسجّل المشروع كصفقة في الـ CRM؟"],
    };
  }
  if (/(عدّل|عدل|غيّر|غير|أضف|اضف|ضيف|صلح|صلّح|حط الدالة|حط الكود).*/i.test(t)) {
    return {
      reply: `تمام ${honorific}، بنفّذ التعديل البرمجي جراحياً في المحرر وبحفظه وبحدّث المعاينة فوراً!`,
      action: { type: "edit_project", target: "", prompt: t },
      suggestions: ["تحب نعمل معاينة حية للتعديل؟", "تحب نصدّر المشروع ZIP؟"],
    };
  }

  // 8) عرض لوحات الاجتماع التفاعلية (show_board) — شاملة مميزات جوكر وبصمة الصوت ورابط الاجتماع
  if (/(مميزات|مميزاتك|إيه اللي بتعمله|ايه اللي بتعمله|اقتراحاتك|بصمة صوت|بصمه صوت|رابط اجتماع|اجتماع الطالب|اجتماع العميل)/i.test(t)) {
    return {
      reply: `عرضتلك كل مميزاتي واقتراحاتي ورابط اجتماع الطلاب والعملاء وبصمة صوتك قدامك في الداشبورد حالاً ${honorific}!`,
      action: { type: "show_board", target: "capabilities" },
    };
  }
  if (/(اعرض|وريني|افتح لوحة).*(الأخطاء|الاخطاء|المعادلات|الحاسبة|المشاريع|الشكل|التصميم)/i.test(t)) {
    let target = "formulas";
    if (/(أخطاء|اخطاء|اعطال|أعطال)/i.test(t)) target = "errors";
    else if (/(مشاريع|عملاء)/i.test(t)) target = "projects";
    else if (/(شكل|تصميم|معاينة)/i.test(t)) target = "design";
    return {
      reply: `عرضتها لك قدامك على اللوحة التفاعلية حالاً ${honorific}، نراجعها سوا ونشوف هنعدّل إيه!`,
      action: { type: "show_board", target },
    };
  }

  // 9) التحريك على الشاشة (يمين / شمال / عشوائي)
  if (/(تحرك|اتحرك|تعالى|روح يمين|روح شمال|جولة)/i.test(t) && !/(افتح|خش|ادخل|صمم|ابن)/i.test(t)) {
    const dir = /(شمال|يسار)/i.test(t) ? "left" : /(يمين)/i.test(t) ? "right" : "random";
    return {
      reply: `اتحركت وجيتلك هنا أهو ${honorific}، قولي نشتغل على إيه دلوقتي؟`,
      action: { type: "move_joker", target: dir },
    };
  }

  // 10) الضغط على الأزرار
  if (/(دوس|اضغط|اكبس|افتح أيقونة|افتح زرار)/i.test(t)) {
    let target = "refresh";
    if (/(عميل|مبيعات|سيلز)/i.test(t)) target = "add_lead";
    else if (/(مشروع|أوبريشن)/i.test(t)) target = "add_project";
    else if (/(تذكرة|دعم)/i.test(t)) target = "add_ticket";
    else if (/(عضو|فريق|مدير)/i.test(t)) target = "add_member";
    return { reply: `حاضر ${honorific}، هدوس عليه وأفتحه قدامك حالاً.`, action: { type: "click_button", target } };
  }

  // 11) التنقل بين تابات الـ CRM
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الأوبريشن|الاوبريشن|المشاريع)/i.test(t)) {
    return { reply: "دخلتلك على الأوبريشن والمشاريع أهو، خليني أتابع معاك حالة التنفيذ.", action: { type: "switch_tab", target: "operations" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(المبيعات|السيلز|العملا)/i.test(t)) {
    return { reply: "فتحتلك قسم المبيعات والعملاء أهو يا هندسة.", action: { type: "switch_tab", target: "sales" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الدعم|خدمة العملا|التذاكر)/i.test(t)) {
    return { reply: "دخلت على خدمة العملاء والتذاكر أهو.", action: { type: "switch_tab", target: "support" } };
  }
  if (/(افتح تابة المعادلات|تابة المعادلات|عايز أضيف معادلات|عايز اضيف معادلات|أضف معادلات|اضف معادلات)/i.test(t)) {
    return { reply: "فتحتلك تابة إضافة المعادلات والتطوير الذاتي جوه قاعة الاجتماع فوراً يا هندسة، الصق معادلاتك واضغط احفظ وعدّل نفسك.", action: { type: "show_board", target: "evolve_formulas" } };
  }
  if (/(افتح محادثة التعديل|محادثة التعديل)/i.test(t)) {
    return { reply: "فتحتلك نافذة إضافة المعادلات والتعديل الذاتي قدامك يا هندسة، اكتب أو الصق اللي عايزه واضغط نفّذ وعدّل نفسك.", action: { type: "open_self_patch", target: "" } };
  }
  if (/(مركز القيادة|command center|لوحة القيادة الموحدة|الشاشة الموحدة)/i.test(t)) {
    return { reply: `فتحتلك مركز القيادة الموحّد (Command Center) حالاً ${honorific}!`, action: { type: "open_url", target: "/command-center" } };
  }
  if (/(احذف الفيديو|ارفع فيديو|غير الفيديو|غيّر الفيديو|استبدل الفيديو|إدارة الفيديوهات|شجرة الملفات|انشر على فيرسل|ارفع على جيت هاب|npm run build)/i.test(t)) {
    return {
      reply: `فتحتلك لوحة مهندس Full-Stack ومدير الفيديوهات والنشر التلقائي حالاً ${honorific}! تقدر تستبدل أي فيديو وتفحص البناء وتنشر على فيرسل بضغطة واحدة.`,
      action: { type: "switch_tab", target: "evolve" },
    };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(التطوير الذاتي|تابة التطوير|التطوير)/i.test(t)) {
    return { reply: "فتحتلك تابة التطوير الذاتي لمستر جوكر أهو يا هندسة.", action: { type: "switch_tab", target: "evolve" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(المهندس|برمجة|إلكترونيات)/i.test(t)) {
    return { reply: "فتحتلك غرفة عمليات المهندس والمراقبة أهو.", action: { type: "switch_tab", target: "engineer" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الأسعار|المنافسين)/i.test(t)) {
    return { reply: "دخلت على جدول الأسعار والمنافسين أهو.", action: { type: "switch_tab", target: "intelligence" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الفريق|الصلاحيات)/i.test(t)) {
    return { reply: "فتحتلك قسم الفريق والصلاحيات.", action: { type: "switch_tab", target: "team" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح).*(لوحة القيادة|الرئيسية|الداشبورد)/i.test(t)) {
    return { reply: "رجعتلك للوحة القيادة الرئيسية أهو.", action: { type: "switch_tab", target: "overview" } };
  }

  // 12) تقارير PDF والاجتماعات والمراقبة
  if (/(تقرير|pdf|ريبورت|نزّل التقرير|نزل التقرير|حمل التقرير|حمّل التقرير)/i.test(t)) {
    return { reply: `بجهزلك التقرير التنفيذي الشامل دلوقتي وهنزله بي دي إف فوراً ${honorific}.`, action: { type: "generate_pdf", target: "" } };
  }
  if (/(اشرح|ملخص|وريني|حالة|overview).*(داشبورد|لوحة|النظام|اليوم|الكل)/i.test(t)) {
    return { reply: `بشرحلك حالة الشغل والداشبورد حالاً ${honorific}.`, action: { type: "explain_dashboard", target: "" } };
  }
  if (/(ميتينج|ميتنج|ميتينك|اجتماع|meeting|زوم|zoom|جلسة)/i.test(t)) {
    return { reply: `بفتحلك قاعة الاجتماع التفاعلية دلوقتي وهعرضلك التقرير الكامل قدامك ${honorific}.`, action: { type: "create_meeting", target: "" } };
  }
  if (/(فحص|check|راقب|apis|اعطال|أعطال|عطل|health|monitor|اختبر النظام|فحص النظام|فحص السيستم)/i.test(t)) {
    return { reply: `بفحص السيستم والسيرفرات والـ إيه بي آي كلها دلوقتي وبرجعلك بالنتيجة الكاملة ${honorific}.`, action: { type: "run_monitor", target: "" } };
  }

  // 13) الإلكترونيات والهاردوير
  if (/(إلكترونيات|الكترونيات|دائرة|pcb|esp32|arduino|اردوينو|plc|حساس|سنسور|موتور|ريلاي|فولت|أمبير|باور|iot)/i.test(t)) {
    return {
      reply: "بالنسبة للجزء الإلكتروني ده، نقدر نشتغل بـ إي إس بي 32 أو بي إل سي مع عزل للإشارات وحماية باور، ونربطه لحظياً بالـ سي آر إم عبر إم كيو تي تي. تحب نجهّز المخطط ولا نكتب الكود الأول؟",
      action: { type: "none", target: "" },
    };
  }

  const nLeads = Number(screenContext?.totalLeads || 0);
  const nProjs = Number(screenContext?.activeProjects || 0);
  const nTickets = Number(screenContext?.openTickets || 0);
  const isAllEmpty = nLeads === 0 && nProjs === 0 && nTickets === 0;
  return {
    reply: isCrm
      ? isAllEmpty
        ? `معاك يا هندسة، السيستم حالياً فاضي ونظيف تماماً (0 عملاء، 0 مشاريع، 0 تذاكر) وجاهز لأول عميل أو مشروع حقيقي — تحب نبدأ بإيه؟`
        : `معاك يا هندسة، ${pageInfo}. عندنا فعلياً ${nLeads} عميل و${nProjs} مشاريع و${nTickets} تذاكر — تحب نعمل إيه دلوقتي؟`
      : `تحت أمرك يا فندم، ${pageInfo}. قولي مجال شغلك أو نوع النظام اللي محتاجه وأنا أساعدك تختار أنسب حل وأحسبلك التكلفة فوراً!`,
    action: { type: "none", target: "" },
  };
}

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

async function loadCloudJokerRules(authHeader) {
  const token = String(authHeader || "").replace(/^Bearer\s+/i, "").trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    // 1) Try dedicated public.joker_rules table
    const r1 = await fetch(`${DEFAULT_SB_URL}/rest/v1/joker_rules?select=title,content,suggested_fix&is_active=eq.true&order=created_at.desc&limit=20`, {
      headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token || DEFAULT_SB_KEY}` },
      signal: controller.signal,
    });
    if (r1.ok) {
      const rows = await r1.json();
      if (Array.isArray(rows) && rows.length) {
        clearTimeout(timer);
        return rows.map((r) => String(r?.content || "").trim()).filter(Boolean);
      }
    }
    // 2) Fallback: Supabase Auth user_metadata.joker_rules
    if (token && token !== DEFAULT_SB_KEY) {
      const r2 = await fetch(`${DEFAULT_SB_URL}/auth/v1/user`, {
        headers: { apikey: DEFAULT_SB_KEY, Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (r2.ok) {
        const u = await r2.json();
        const list = Array.isArray(u?.user_metadata?.joker_rules) ? u.user_metadata.joker_rules : [];
        clearTimeout(timer);
        return list.map((r) => String(r?.content || r || "").trim()).filter(Boolean);
      }
    }
  } catch (_) {
    // non-blocking
  }
  clearTimeout(timer);
  return [];
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-joker-token, x-joker-secret");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      tier: "100% Free Tier",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      primaryModel: "gemini-3.8-flash",
      fastModel: "gemini-3.5-flash-lite",
      fallbacks: ["gemini-3.1-flash-lite", "gemini-3.6-flash"],
      paidApisUsed: false,
      version: "v4.0-free-human-executive",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (
      body.action === "remote_dispatch" ||
      body.action === "remote_status" ||
      body.action === "remote_list" ||
      body.action === "remote_mark" ||
      body.action === "remote_tunnel"
    ) {
      const sbUrl = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
      const sbKey =
        process.env.SUPABASE_ANON_KEY ||
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";
      const callerAuth = String(req.headers["authorization"] || "").trim();
      const callerToken = String(req.headers["x-joker-token"] || "").trim();
      const callerSecret = String(req.headers["x-joker-secret"] || callerToken).trim();
      const sbHeaders = {
        apikey: sbKey,
        Authorization: callerAuth || `Bearer ${sbKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...(callerToken ? { "x-joker-token": callerToken } : {}),
        ...(callerSecret ? { "x-joker-secret": callerSecret } : {}),
      };

      if (body.action === "remote_tunnel") {
        // التحقق من صلاحية المتصل عبر فحص RLS على joker_remote_commands قبل كشف رابط النفق
        const authProbe = await fetch(`${sbUrl}/rest/v1/joker_remote_commands?select=id&limit=1`, {
          method: "GET",
          headers: sbHeaders,
          signal: AbortSignal.timeout(6000),
        });
        const probeRows = authProbe.ok ? await authProbe.json().catch(() => []) : [];
        const isAuthorized = Array.isArray(probeRows) && probeRows.length > 0;
        const tr = await fetch(`${sbUrl}/rest/v1/joker_live_tunnel?id=eq.primary&select=https_url,lan_url,updated_at`, {
          method: "GET",
          headers: sbHeaders,
          signal: AbortSignal.timeout(6000),
        });
        const tRows = tr.ok ? await tr.json().catch(() => []) : [];
        const tRow = Array.isArray(tRows) ? tRows[0] : null;
        const ageMs = tRow?.updated_at ? Date.now() - Date.parse(tRow.updated_at) : Infinity;
        const online = Boolean(tRow && Number.isFinite(ageMs) && ageMs < 90000);
        return res.status(200).json({
          ok: true,
          online,
          authorized: isAuthorized,
          https_url: online && isAuthorized ? String(tRow.https_url || "") : "",
          lan_url: online && isAuthorized ? String(tRow.lan_url || "") : "",
          updated_at: tRow?.updated_at || null,
        });
      }

      if (body.action === "remote_dispatch") {
        const r = await fetch(`${sbUrl}/rest/v1/joker_remote_commands`, {
          method: "POST",
          headers: sbHeaders,
          body: JSON.stringify({
            command_type: String(body.command_type || "laptop_control").trim(),
            command_text: String(body.command_text || body.payload?.action || "laptop_control").trim(),
            target_project: String(body.target_project || "mahmoud-landing").trim(),
            payload: body.payload && typeof body.payload === "object" ? body.payload : {},
            status: "pending",
          }),
          signal: AbortSignal.timeout(10000),
        });
        const text = await r.text().catch(() => "");
        let parsed = null;
        try { parsed = JSON.parse(text); } catch (_) {}
        const row = Array.isArray(parsed) ? parsed[0] : parsed;
        return res.status(r.ok ? 200 : r.status).json({
          ok: r.ok,
          httpStatus: r.status,
          id: row?.id || null,
          row: r.ok ? row : null,
          error: r.ok ? null : (text || `Supabase error (${r.status})`),
        });
      }

      if (body.action === "remote_list") {
        const limit = Math.min(Math.max(Number(body.limit || 25), 1), 50);
        const query = body.pendingMobile
          ? `command_type=eq.mobile_control&status=eq.pending&order=created_at.asc&limit=${limit}`
          : `select=*&order=created_at.desc&limit=${limit}`;
        const r = await fetch(`${sbUrl}/rest/v1/joker_remote_commands?${query}`, {
          method: "GET",
          headers: sbHeaders,
          signal: AbortSignal.timeout(10000),
        });
        const rows = r.ok ? await r.json().catch(() => []) : [];
        return res.status(r.ok ? 200 : r.status).json({
          ok: r.ok,
          rows: Array.isArray(rows) ? rows : [],
        });
      }

      if (body.action === "remote_mark") {
        const markId = String(body.id || "").trim();
        if (!markId) return res.status(400).json({ ok: false, error: "Missing command id" });
        const r = await fetch(`${sbUrl}/rest/v1/joker_remote_commands?id=eq.${encodeURIComponent(markId)}`, {
          method: "PATCH",
          headers: sbHeaders,
          body: JSON.stringify({
            status: String(body.status || "done").trim(),
            output_log: String(body.output_log || ""),
            updated_at: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(8000),
        });
        return res.status(r.ok ? 200 : r.status).json({ ok: r.ok });
      }

      const cmdId = String(body.id || "").trim();
      if (!cmdId) return res.status(400).json({ ok: false, error: "Missing command id" });
      const r = await fetch(
        `${sbUrl}/rest/v1/joker_remote_commands?id=eq.${encodeURIComponent(cmdId)}&select=id,status,output_log`,
        { method: "GET", headers: sbHeaders, signal: AbortSignal.timeout(8000) }
      );
      const rows = r.ok ? await r.json().catch(() => []) : [];
      return res.status(r.ok ? 200 : r.status).json({
        ok: r.ok,
        row: Array.isArray(rows) ? rows[0] || null : null,
      });
    }

    const message = String(body.message || "").trim();
    const audioBase64 = String(body.audioBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
    const rawMime = String(body.mimeType || "audio/webm").split(";")[0].trim();
    const mimeType = /^audio\/(webm|ogg|mp4|mpeg|wav|flac|aac|x-m4a)$/i.test(rawMime) ? rawMime : "audio/webm";
    const hasAudio = audioBase64.length >= 200;
    const rawImageDataUrl = String(body.imageDataUrl || "").trim();
    const imgMatch = rawImageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
    const imageMime = imgMatch ? imgMatch[1] : "";
    const imageBase64 = imgMatch ? imgMatch[2].replace(/\s+/g, "") : "";
    const hasImage = Boolean(imageMime && imageBase64.length > 40);
    const screenContext = body.screenContext || {};
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const trainingNotes = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-12) : [];

    if (!message && !hasAudio && !hasImage) {
      return res.status(400).json({ ok: false, error: "Message, audioBase64, or imageDataUrl is required" });
    }

    // 🧬 تحديثات حقيقية: أسئلة «آخر التحديثات/عملت إيه في نفسك» تُجاب من evolution-log + Git مباشرة بلا هلوسة
    if (message && !hasAudio && /(آخر التحديثات|التحديثات الأخيرة|عملت ايه في نفسك|عملت إيه في نفسك|طوّرت ايه|طورت إيه|طوّرت إيه|آخر تطوير|إيه الجديد عندك)/i.test(message)) {
      const ctx = readEvolutionContext();
      const last = ctx.last;
      const patchLines = last ? (last.patchesApplied || []).map(p => `- ${p.file}: ${p.action}`) : [];
      const reply = last
        ? `آخر تطوير ذاتي لي كان بتاريخ ${last.ts} — صحة النظام ${last.healthAfter}% بعد ${ctx.cycles} دورة مسجلة. ${last.briefingAr || ""}`
        : `لسه ما عنديش دورات تطور مسجلة في evolution-log.json، بس آخر التزامات Git عندي جاهزة أقولك عليها تحت.`;
      const details = [
        patchLines.length ? "رقعات آخر دورة:\n" + patchLines.join("\n") : last ? "آخر دورة: فحص شامل بدون رقعات لازمة (كل الفحوصات سليمة)." : "",
        ctx.gitLines.length ? "آخر التزامات Git:\n" + ctx.gitLines.join("\n") : "",
      ].filter(Boolean).join("\n");
      return res.status(200).json({ ok: true, tier: "free", mode: "local_evolution_briefing", silent: false, unclear: false, heard: sanitizeArabicOutput(message), reply: sanitizeArabicOutput(reply), details: sanitizeArabicOutput(details), action: { type: "none", target: "" } });
    }
    // 🚀 طلب تطوير ذاتي صريح: شغّل دورة التطور فوراً وارد بالإعلان الحقيقي
    if (message && !hasAudio && /(طوّر نفسك|طور نفسك|شغّل دورة|شغل دورة|طوّر قدراتك|ابدأ التطوير)/i.test(message)) {
      try {
        const cyc = await runSelfEvolveCycle({});
        return res.status(200).json({ ok: true, tier: "free", mode: "local_self_evolve", silent: false, unclear: false, heard: sanitizeArabicOutput(message), reply: sanitizeArabicOutput(cyc.briefingAr || "طوّرت نفسي تمام."), details: sanitizeArabicOutput((cyc.steps || []).join("\n")), action: { type: "none", target: "" } });
      } catch (e) {
        return res.status(200).json({ ok: true, tier: "free", mode: "local_self_evolve_error", silent: false, unclear: false, heard: sanitizeArabicOutput(message), reply: sanitizeArabicOutput("حاولت أشغل دورة التطور وحصلت مشكلة فنية: " + (e?.message || e)), details: "", action: { type: "none", target: "" } });
      }
    }

    // 🧮 محرك معادلات حتمي: أسئلة الحساب بالعامية تُحل بخطوات عددية صريحة فوراً بلا انتظار نموذج
    if (message && !hasAudio) {
      const eqSolve = solveEquationIntent(message, screenContext);
      if (eqSolve) {
        return res.status(200).json({
          ok: true, tier: "free", mode: "local_equation_engine", silent: false, unclear: false,
          heard: sanitizeArabicOutput(message),
          reply: sanitizeArabicOutput(eqSolve.reply),
          details: sanitizeArabicOutput(eqSolve.details),
          action: { type: "none", target: "" },
        });
      }
    }

    const apiKey = geminiApiKeys()[0]; // أول مفتاح متاح من .env (fallback تلقائي بين أسماء المفاتيح)
    if (!apiKey) {
      if (hasAudio && !message) {
        return res.status(200).json({ ok: true, tier: "free", silent: true, heard: "", reply: "" });
      }
      const fb = localSmartFallback(message, screenContext);
      return res.status(200).json({ ok: true, tier: "free", mode: "local_free_fallback", heard: message, ...fb });
    }

    // إزالة أي تكرار لآخر رسالة من المستخدم في الـ history عشان Gemini يستقبل حوار نظيف
    const cleanHistory = [];
    for (let i = 0; i < rawHistory.length; i++) {
      const h = rawHistory[i];
      const text = String(h?.text || "").trim();
      if (!text) continue;
      if (message && i === rawHistory.length - 1 && h.role !== "model" && text === message) continue;
      const role = h.role === "model" ? "model" : "user";
      if (cleanHistory.length && cleanHistory[cleanHistory.length - 1].role === role) {
        cleanHistory[cleanHistory.length - 1].parts[0].text += "\n" + text;
      } else {
        cleanHistory.push({ role, parts: [{ text }] });
      }
    }

    const cloudRules = await loadCloudJokerRules(req.headers.authorization || "");
    const mergedRules = Array.from(
      new Set([...cloudRules, ...trainingNotes.map((r) => String(r || "").trim())].filter(Boolean))
    ).slice(0, 24);

    const customRulesBlock = mergedRules.length
      ? `\n\n## المعادلات وقواعد التطوير الذاتي المحفوظة من المهندس محمود (التزم بها حرفياً في كل حساباتك وقراراتك):\n${mergedRules.map((r, i) => `${i + 1}. ${r}`).join("\n")}`
      : "";

    const audienceHint =
      screenContext?.page === "crm"
        ? "المتحدث الآن هو المهندس محمود قطب داخل لوحة الـ CRM. ناقشه كذراعه الأيمن وعامل بشري تنفيذي قوي ونفّذ الأمر المناسب."
        : "المتحدث الآن زائر/عميل على الموقع العام. رحّب به بذوق مصري راقي (يا فندم) وساعده في طلبه بدون مناداته بشمهندس محمود.";

    const userParts = hasAudio
      ? [
          { inlineData: { mimeType, data: audioBase64 } },
          {
            text: `${audienceHint}\nبيانات الشاشة الحية الآن (التزم بهذه الأرقام الحقيقية فقط ولا تؤلف أي مشروع أو عميل غير موجود): ${JSON.stringify(screenContext)}\nاستمع للتسجيل الصوتي المصري (وقد يشمل مصطلحات إنجليزية مثل CRM, Landing, PDF, Supabase, ROI) في خطوة واحدة:\n- لو التسجيل صامت تماماً أو ضوضاء خلفية بدون كلام بشري واضح: اجعل silent=true و unclear=false و heard="" و reply="" و action.type="none".\n- لو فيه صوت كلام لكنه غير واضح أو متقطع أو مش مفهوم بدقة: ممنوع التأليف نهائياً! اجعل silent=false و unclear=true و heard="" و reply="مسمعتكش كويس، قول تاني" و action.type="none".\n- لو الكلام واضح: اكتب الكلام الحرفي في heard، ورد بجملة أو جملتين مصريتين سريعتين في reply بناءً فقط على كلام المستخدم والبيانات الحقيقية في screenContext، وحدد الـ action المناسب.`,
          },
        ]
      : [
          ...(hasImage ? [{ inlineData: { mimeType: imageMime, data: imageBase64 } }] : []),
          {
            text: `${audienceHint}\nبيانات الشاشة الحية الآن (التزم بهذه الأرقام الحقيقية فقط ولا تؤلف أي مشروع أو عميل غير موجود، ولا تخترع ملفات أو رغي إنشائي): ${JSON.stringify(screenContext)}\n${hasImage ? "المستخدم أرفق صورة حقيقية: حلل محتوى الصورة بدقة. إذا طلب بناء/تعديل واجهة مطابقة للصورة استخرج الألوان والتخطيط والعناصر وضعها في action.prompt مع build_project أو edit_project، وإذا كانت لقطة خطأ اشرح السبب بدقة واقترح الإصلاح." : ""}\nرسالة المتحدث الآن: ${message || "حلل الصورة المرفقة واشرح ما فيها بإيجاز."}`,
          },
        ];

    const contents = [...cleanHistory, { role: "user", parts: userParts }];

    // توجيه ذكي 100% على النسخ المجانية فقط (Gemini Free Tier)
    const isComplexOrMath =
      /(معادل|حساب|احسب|أرقام|ارقام|نسبة|ربح|تكلفة|عائد|roi|cac|clv|mrr|arr|aov|فولت|أمبير|أوم|مقاومة|بطارية|كفاءة|نقطة تعادل|هامش|ميزانية|تسعير|جدوى|تحليل|خطة|استراتيجي|معماري|كود|خطأ|عطل|مشكلة|قارن|منافس)/i.test(
        message
      ) || message.length > 110;

    // ضبط thinkingConfig الدقيق حسب الموديل لضمان رد فوري أقل من 2-3 ثوانٍ
    const getThinkingConfig = (modelName) => {
      if (modelName === "gemini-3.5-flash-lite" || modelName === "gemini-3.6-flash" || modelName === "gemini-3.1-flash-lite") {
        return { thinkingLevel: "minimal" };
      }
      if (modelName === "gemini-3.8-flash") {
        return { thinkingLevel: "low" };
      }
      return undefined; // موديلات أخرى نشطة: thinking افتراضي
    };

    // سباق متوازي على موديلات Gemini المجانية 100% (لو موديل رجع 503 أو اتأخر، الأسرع يرد فوراً!)
    const tryOneGeminiModel = async (modelName, timeoutMs) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const genConfig = {
          temperature: isComplexOrMath ? 0.35 : 0.6,
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
        };
        const tc = getThinkingConfig(modelName);
        if (tc) genConfig.thinkingConfig = tc;

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION + customRulesBlock + "\n\n" + evolutionContextText() + (() => { try { const sr = loadActiveSkillsAndRules(); const rulesTxt = sr.rules.map(r => r.content).join("\n\n"); const invoked = body.skillContent ? "\n\n## المهارة المستدعاة الآن:\n" + String(body.skillContent).slice(0, 6000) : ""; return (rulesTxt ? "\n\n## قواعد .joker/rules:\n" + rulesTxt : "") + invoked; } catch (_) { return ""; } })() }] },
              contents,
              generationConfig: genConfig,
            }),
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        if (!geminiRes.ok) {
          let errSnippet = "";
          try { errSnippet = (await geminiRes.text()).slice(0, 140); } catch (_) {}
          const err = new Error(`${modelName}:HTTP_${geminiRes.status}:${errSnippet}`);
          err.status = geminiRes.status;
          err.model = modelName;
          throw err;
        }

        const gJson = await geminiRes.json();
        const parts = gJson?.candidates?.[0]?.content?.parts || [];
        const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) || parts[0];
        const rawText = String(textPart?.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

        let parsed = null;
        try {
          parsed = JSON.parse(rawText);
        } catch (_) {
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try { parsed = JSON.parse(jsonMatch[0]); } catch (_) {}
          }
          // إنقاذ ذكي لو الرد اتقطع قبل إغلاق الـ JSON
          if (!parsed && rawText) {
            const rMatch = rawText.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            const hMatch = rawText.match(/"heard"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            const dMatch = rawText.match(/"details"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            const tMatch = rawText.match(/"type"\s*:\s*"([^"]+)"/);
            const tgMatch = rawText.match(/"target"\s*:\s*"([^"]*)"/);
            if (rMatch || hMatch) {
              parsed = {
                heard: hMatch ? hMatch[1] : message,
                reply: rMatch ? rMatch[1] : "",
                details: dMatch ? dMatch[1] : "",
                action: { type: tMatch ? tMatch[1] : "none", target: tgMatch ? tgMatch[1] : "" },
              };
            }
          }
        }
        if (!parsed) {
          const err = new Error(`${modelName}:EmptyJSON:${rawText.slice(0, 80)}`);
          err.model = modelName;
          throw err;
        }

        const sanitize = (s) =>
          String(s || "")
            .replace(/[^\u0600-\u06FF\u0750-\u077F0-9a-zA-Z\s.,،؛؟!:%+\-–—()/'"«»]/g, "")
            .replace(/\s+/g, " ")
            .trim();

        const heard = sanitizeArabicOutput(sanitize(parsed.heard || message));
        const cleanReply = guardSupportHallucination(sanitizeArabicOutput(sanitize(parsed.reply || "")), screenContext);
        const details = sanitizeArabicOutput(sanitize(parsed.details || ""));
        const isSilent = Boolean(parsed.silent) || (hasAudio && !heard && !cleanReply);
        const isUnclear = Boolean(parsed.unclear) || (hasAudio && !isSilent && (!heard || heard.length < 2));

        // لو كان تسجيل صوتي صامت بدون كلام
        if (isSilent) {
          return { mode: modelName, silent: true, unclear: false, heard: "", reply: "", details: "", action: { type: "none", target: "" } };
        }
        // لو الصوت غير واضح: ممنوع التأليف!
        if (isUnclear) {
          return {
            mode: modelName,
            silent: false,
            unclear: true,
            heard: "",
            reply: "مسمعتكش كويس، قول تاني",
            details: "",
            action: { type: "none", target: "" },
          };
        }
        if (!cleanReply) throw new Error("Empty reply");

        // مطابقة ذكية احتياطية للأوامر الشائعة لو Gemini نسى يملأ الـ action
        let action = parsed.action || { type: "none", target: "" };
        if ((!action.type || action.type === "none") && heard) {
          const fbCheck = localSmartFallback(heard, screenContext);
          if (fbCheck?.action?.type && fbCheck.action.type !== "none") {
            action = fbCheck.action;
          }
        }

        return {
          mode: modelName,
          silent: false,
          unclear: false,
          heard,
          reply: cleanReply,
          details,
          action,
        };
      } catch (e) {
        clearTimeout(timer);
        throw e;
      }
    };

    let lastStatus = 500;
    const debugErrors = [];
    const r1Timeout = hasAudio ? 9000 : 6500;
    // الجولة 1 (سباق متوازي سريع على 3 موديلات Free Tier): 3.5-flash-lite + 3.1-flash-lite + 3.8-flash
    try {
      const winner = await Promise.any([
        tryOneGeminiModel("gemini-3.5-flash-lite", r1Timeout),
        tryOneGeminiModel("gemini-3.1-flash-lite", r1Timeout),
        tryOneGeminiModel("gemini-3.8-flash", r1Timeout + 500),
      ]);
      return res.status(200).json({ ok: true, tier: "free", ...winner });
    } catch (aggErr) {
      const errs = aggErr?.errors || [aggErr];
      for (const e of errs) {
        if (e?.status && lastStatus === 500) lastStatus = e.status;
        debugErrors.push(String(e?.message || e).slice(0, 120));
      }
    }

    // الجولة 2 (احتياطي متوازي): gemini-3.6-flash + gemini-3.8-flash
    try {
      const winner2 = await Promise.any([
        tryOneGeminiModel("gemini-3.6-flash", 6000),
        tryOneGeminiModel("gemini-3.8-flash", 5500),
      ]);
      return res.status(200).json({ ok: true, tier: "free", ...winner2 });
    } catch (err2) {
      const errs2 = err2?.errors || [err2];
      for (const e of errs2) {
        if (e?.status && lastStatus === 500) lastStatus = e.status;
        debugErrors.push(String(e?.message || e).slice(0, 120));
      }
    }

    if (hasAudio && !message) {
      return res.status(200).json({
        ok: true,
        tier: "free",
        mode: "audio_fallback_retry",
        geminiStatus: lastStatus,
        debugErrors: debugErrors.slice(0, 5),
        silent: true,
        heard: "",
        reply: "",
      });
    }
    const fb = localSmartFallback(message, screenContext);
    return res.status(200).json({
      ok: true,
      tier: "free",
      mode: "fallback_after_api_error",
      geminiStatus: lastStatus,
      debugErrors: debugErrors.slice(0, 5),
      heard: message,
      ...fb,
    });
  } catch (err) {
    console.error("Handler error:", err);
    let body = {};
    try {
      body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    } catch (_) {}
    const fb = localSmartFallback(body.message, body.screenContext);
    return res.status(200).json({ ok: true, tier: "free", mode: "fallback_exception", ...fb });
  }
}
