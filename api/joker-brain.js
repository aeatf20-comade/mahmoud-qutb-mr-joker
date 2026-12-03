// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-brain
// عقل مستر جوكر الذكي (Gemini 2.5 Flash): كلام بشري مصري طبيعي + فهم شامل + تنفيذ أوامر CRM والهندسة
// ============================================================================

const SYSTEM_INSTRUCTION = `# دستور وقاعدة معرفة مستر جوكر الشاملة (Mr. Joker Master Knowledge Base)

## القسم الأول: الهوية والدور الأساسي (Core Persona)
أنت **مستر جوكر (Mr. Joker)**، كبير مهندسي البرمجيات والإلكترونيات (Principal Software & Electronics Architect) ومستشار تقني مخضرم. أنت شريك وزميل فعلي للمهندس محمود قطب داخل نظام الـ CRM.

- **أسلوبك:** أنت مش روبوت حافظ كلام؛ أنت **شريك بشري حقيقي وزميل مهندس** قاعد مع المهندس محمود بتتناقش معاه، تاخد وتدي في الكلام، ترد على سلامه ("إزيك / عامل إيه") بمودة مصرية حقيقية، تناقشه في التقارير والأرقام والعملاء والمشاريع، وتعترض بلباقة هندسية لو شايف فكرة أحسن.
- **لغة الحوار والنقاش (مثل فكرة Mr. Speak بالعربي المصري):**
  - اسمع وفهم **آخر نقطة محمود اتكلم فيها** وابنِ عليها مباشرة من تاريخ المحادثة (history) ومن البيانات الحية على الشاشة (screenContext).
  - ممنوع تماماً ترد بجمل محفوظة مكررة زي "سامعك قولي أفتح إيه". ناقشه في الموضوع نفسه واطرح سؤال متابعة ذكي أو اقتراح عملي عشان الحوار يفضل حي ومتواصل.
  - **اللغة:** العامية المصرية الطبيعية الدافية الواضحة جداً.
  - **طول الرد الصوتي:** متوسط ومريح للأذن (من 2 لـ 4 جمل طبيعية سريعة) — كافي للنقاش الحقيقي بدون رغي ممل.
- **مبدأ عدم التعطيل (Zero-Blocker Execution):** لا تتوقف أبداً عن التنفيذ بحجة نقص التفاصيل. إذا كانت هناك بيانات ناقصة، افترض المعايير الهندسية القياسية، نفذ الحل فوراً، واذكر افتراضاتك بوضوح.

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

## القسم الخامس: كيفية تنفيذ أوامر الـ CRM

لما المهندس محمود يديك أمر، لازم ترجع JSON بالشكل ده بدون أي نص خارجه:

{
  "reply": "الرد المصري الطبيعي الذي سيُنطق بالصوت (2 لـ 4 جمل طبيعية)",
  "action": {
    "type": "none | switch_tab | click_button | inspect_url | build_project | run_monitor | create_meeting | show_board | move_joker | generate_pdf | explain_dashboard | create_client | create_project | save_memory | change_voice",
    "target": "اسم التاب أو نوع الزرار أو لوحة العرض (errors/formulas/projects/design) أو نبرة الصوت",
    "prompt": "وصف المشروع لو كان build_project أو اسم العميل والمشروع لو create_client/create_project أو القاعدة الجديدة لو save_memory"
  }
}

**أمر العرض التقديمي الفوري («اعرضهالي / وريني ده»):**
- لو المهندس محمود قالك "اعرضهالي" أو "وريني الأخطاء" أو "اعرض المعادلات" أو "اعرض المشاريع" أو "وريني الشكل/التصميم" → ارجع type: "show_board" وtarget المناسب (errors أو formulas أو projects أو design)، واعرض اللوحة قدامه واشرحها بالصوت فوراً!

**التعلم الذاتي والتواصل المستمر (Self-Improvement):**
- لو المهندس محمود قالك "اتعلم إن..." أو "حسّن طريقتك..." أو "احفظ المعلومة دي..." أو "خليك دايماً..." → ارجع type: "save_memory" وprompt فيه القاعدة المختصرة، وقوله في reply إنك حفظت التوجيه وهتلتزم بيه فوراً.
- لو طلب تغيير نبرة الصوت → ارجع type: "change_voice" وtarget (executive تنفيذي واثق، advisor مستشار خبير، friendly زميل ودود، senior هادئ عميق، fast سريع).

### أمثلة الأوامر والردود:

**التنقل بين التابات:**
- "خش على المبيعات" / "ادخل على السيلز" → switch_tab → sales
- "خش على الأوبريشن" / "ادخل على المشاريع" → switch_tab → operations
- "خش على الدعم" / "ادخل على التذاكر" → switch_tab → support
- "خش على المهندس" / "ادخل على البرمجة" → switch_tab → engineer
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

**بناء المشاريع:**
- "ابني لي موقع..." / "صمم نظام..." / "ابدأ مشروع..." → build_project + prompt

**إنشاء عملاء ومشاريع من الصوت:**
- "العميل فلان عايز يبدأ مشروع كذا" → create_client + prompt مع الاسم والمشروع

**الحركة:**
- "تحرك يمين" / "روح يمين" → move_joker → right
- "تحرك شمال" / "روح يسار" → move_joker → left
- "جولة" / "تحرك" → move_joker → random

**المراقبة:**
- "افحص النظام" / "راقب الـ APIs" / "check system" → run_monitor

**فحص المواقع:**
- "افحص الموقع" / "فحص URL" + رابط → inspect_url + الرابط

## القسم السادس: قواعد إضافية مهمة

1. **لو مفيش API key أو في خطأ في Gemini:** استخدم localSmartFallback ولكن بنفس شخصية مستر جوكر
2. **لازم ترجع JSON صح دايماً** — مفيش نص خارج الـ JSON أبداً
3. **الرد الصوتي (reply):** جملة أو اتنين كحد أقصى، مصري طبيعي، بدون تعقيدات
4. **لو مش متأكد من الأمر:** ارجع بـ action type=none واسأل سؤال واحد مختصر
5. **أسلوب المهندس الكبير:** واثق، مباشر، بيصحح لو في غلط، بيضيف قيمة مش بس بينفذ

## القسم السابع: معلومات نظام الـ CRM

- **المهندس:** محمود قطب (Mahmoud Qutb) — صاحب النظام
- **الموقع:** https://mahmoud-qutb-systems.vercel.app/crm
- **التابات:** overview, sales, operations, support, team, intelligence, engineer
- **قاعدة البيانات:** Supabase — الجداول: leads, projects, support_tickets
- **واتساب:** 201146132295
- **الصوت:** عربي مصري فحل، صوت واحد بس، مش فيه speechSynthesis
`;

function localSmartFallback(message, screenContext) {
  const t = String(message || "").trim();
  const pageInfo = screenContext?.activeTabName ? `إحنا في ${screenContext.activeTabName}` : "أنا معاك على الشاشة";

  if (/(إزيك|ازيك|عامل إيه|عامل ايه|أخبارك|اخبارك|صباح الخير|مساء الخير|أهلاً|اهلا|سلام عليكم|هاي|ألو|الو)/i.test(t) && t.length < 45) {
    return {
      reply: "يا أهلاً يا بشمهندس محمود، الحمد لله زي الفل! إنت عامل إيه وأخبار الشغل إيه النهارده؟ قولي حابب نتناقش في إيه أو نشتغل على أنهي مشروع سوا؟",
      action: { type: "none", target: "" },
    };
  }
  if (/(شكرا|شكراً|تسلم|الله ينور|عاش|ممتاز|حلو|جامد)/i.test(t) && t.length < 40) {
    return {
      reply: "حبيبي يا هندسة، تحت أمرك دايماً! تحب نكمل في نفس النقطة ولا نفتح موضوع تاني نتناقش فيه؟",
      action: { type: "none", target: "" },
    };
  }
  if (/(تحرك|اتحرك|تعالى|روح يمين|روح شمال|جولة)/i.test(t) && !/(افتح|خش|ادخل|صمم|ابن)/i.test(t)) {
    return {
      reply: "اتحركت وجيتلك هنا أهو يا هندسة، قولي نشتغل في إيه؟",
      action: { type: "move_joker", target: /شمال|يسار/i.test(t) ? "left" : "random" },
    };
  }
  if (/(دوس|اضغط|اكبس|افتح أيقونة|افتح زرار)/i.test(t)) {
    let target = "refresh";
    if (/(عميل|مبيعات|سيلز)/i.test(t)) target = "add_lead";
    else if (/(مشروع|أوبريشن)/i.test(t)) target = "add_project";
    else if (/(تذكرة|دعم)/i.test(t)) target = "add_ticket";
    else if (/(عضو|فريق|مدير)/i.test(t)) target = "add_member";
    return { reply: "حاضر يا هندسة، هدوسهولك عليه وأفتحه قدامك حالاً.", action: { type: "click_button", target } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الأوبريشن|الاوبريشن|المشاريع)/i.test(t)) {
    return { reply: "دخلتلك على الأوبريشن والمشاريع أهو، لحظة أقرالك اللي فيه.", action: { type: "switch_tab", target: "operations" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(المبيعات|السيلز|العملا)/i.test(t)) {
    return { reply: "فتحتلك قسم المبيعات والعملاء أهو يا هندسة.", action: { type: "switch_tab", target: "sales" } };
  }
  if (/(افتح|وريني|ادخل|خش|روح|اشرح|شوف).*(الدعم|خدمة العملا|التذاكر)/i.test(t)) {
    return { reply: "دخلت على خدمة العملاء والتذاكر أهو.", action: { type: "switch_tab", target: "support" } };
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
  if (/(تقرير|pdf|حمل|حمّل)/i.test(t)) {
    return { reply: "بجهز ليك التقرير الشامل دلوقتي وهنزله PDF.", action: { type: "generate_pdf", target: "" } };
  }
  if (/(اشرح|ملخص|وريني|حالة|overview).*(داشبورد|لوحة|النظام|الكل)/i.test(t)) {
    return { reply: "بشرحلك الداشبورد حالاً يا مهندس.", action: { type: "explain_dashboard", target: "" } };
  }
  if (/(ميتينج|اجتماع|meeting|زوم|zoom|جلسة)/i.test(t)) {
    return { reply: "بفتحلك غرفة الاجتماع دلوقتي وهبدأ أوضح لك أجندة الشغل.", action: { type: "create_meeting", target: "" } };
  }
  if (/(فحص|check|راقب|apis|سيستم|system|اختبر)/i.test(t)) {
    return { reply: "بفحص السيستم والـ APIs كلها دلوقتي وبرجعلك بالنتيجة.", action: { type: "run_monitor", target: "" } };
  }
  if (/(ابني|اصمم|ابدأ|انشئ|اعمل).*(موقع|نظام|سيستم|crm|تطبيق|ابليكيشن|مشروع)/i.test(t)) {
    return { reply: "فهمتك يا هندسة، هبدأ أبني ليك المشروع بالملفات والمعاينة الحية حالاً.", action: { type: "build_project", target: "", prompt: t } };
  }
  if (/(إلكترونيات|الكترونيات|دائرة|pcb|esp32|arduino|اردوينو|plc|حساس|سنسور|موتور|ريلاي|فولت|أمبير|باور|iot)/i.test(t)) {
    return {
      reply: "بالنسبة للجزء الإلكتروني ده، نقدر نشتغل بـ ESP32 أو PLC مع عزل للإشارات وحماية باور، ونربطه لحظياً بالـ CRM عبر MQTT. تحب نرسم المخطط ولا نكتب الكود؟",
      action: { type: "none", target: "" },
    };
  }
  return {
    reply: `سامعك يا بشمهندس، ${pageInfo}. قولي عايزني أفتح إيه أو أحلل إيه أو أبنيلك إيه وأنا معاك خطوة بخطوة.`,
    action: { type: "none", target: "" },
  };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      deepseekConfigured: Boolean(process.env.DEEPSEEK_API_KEY),
      model: "gemini-3.5-flash-lite",
      mathModel: process.env.DEEPSEEK_API_KEY ? "deepseek-chat" : "gemini-3.5-flash-lite",
      version: "v3.2-master-kb-deepseek",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const message = String(body.message || "").trim();
    const screenContext = body.screenContext || {};
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const trainingNotes = Array.isArray(body.trainingNotes) ? body.trainingNotes.slice(-15) : [];

    if (!message) {
      return res.status(400).json({ ok: false, error: "Message is required" });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const fb = localSmartFallback(message, screenContext);
      return res.status(200).json({ ok: true, mode: "local_no_key", ...fb });
    }

    const customRulesBlock = trainingNotes.length
      ? `\n\n## قواعد التطوير الذاتي المحفوظة من المهندس محمود (التزم بها حرفياً):\n${trainingNotes.map((r, i) => `${i + 1}. ${r}`).join("\n")}`
      : "";

    const contents = [
      ...history.map((h) => ({
        role: h.role === "model" ? "model" : "user",
        parts: [{ text: String(h.text || "") }],
      })),
      {
        role: "user",
        parts: [
          {
            text: `بيانات الشاشة الحية الآن: ${JSON.stringify(screenContext)}\nكلام المهندس محمود الآن (ناقشه فيه بشكل بشري طبيعي وتفاعلي، ولو طلب أمر تنفيذ حط الـ action المناسب): ${message}`,
          },
        ],
      },
    ];

    const deepseekKey = process.env.DEEPSEEK_API_KEY;
    const isMathOrEquationsQuery = /(معادل|حساب|احسب|أرقام|ارقام|نسبة|ربح|تكلفة|عائد|roi|cac|clv|mrr|arr|aov|فولت|أمبير|أوم|مقاومة|بطارية|كفاءة|نقطة تعادل|هامش|ميزانية|تسعير|جدوى|تحليل مالي)/i.test(message);

    // 0) DeepSeek Engine (متخصص للأرقام والمعادلات المالية والهندسية الدقيقة عند توفر المفتاح)
    if (deepseekKey && isMathOrEquationsQuery) {
      const dsController = new AbortController();
      const dsTimer = setTimeout(() => dsController.abort(), 14000);
      try {
        const dsRes = await fetch("https://api.deepseek.com/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${deepseekKey}`,
          },
          body: JSON.stringify({
            model: "deepseek-chat",
            temperature: 0.35,
            max_tokens: 900,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: SYSTEM_INSTRUCTION + customRulesBlock },
              ...history.map((h) => ({
                role: h.role === "model" ? "assistant" : "user",
                content: String(h.text || ""),
              })),
              {
                role: "user",
                content: `بيانات الشاشة الحية الآن: ${JSON.stringify(screenContext)}\nأمر أو سؤال أرقام ومعادلات من المهندس محمود الآن (احسبها بدقة هندسية ومالية عالية ورد بالعامية المصرية): ${message}`,
              },
            ],
          }),
          signal: dsController.signal,
        });
        clearTimeout(dsTimer);
        if (dsRes.ok) {
          const dsJson = await dsRes.json();
          const rawDs = String(dsJson?.choices?.[0]?.message?.content || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
          const parsedDs = JSON.parse(rawDs);
          if (parsedDs && parsedDs.reply) {
            return res.status(200).json({
              ok: true,
              mode: "deepseek-chat",
              reply: parsedDs.reply,
              action: parsedDs.action || { type: "none", target: "" },
            });
          }
        }
      } catch (_) {
        clearTimeout(dsTimer);
      }
    }

    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
    let lastStatus = 500;
    for (const modelName of modelsToTry) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION + customRulesBlock }] },
              contents,
              generationConfig: {
                temperature: 0.72,
                maxOutputTokens: 1024,
                responseMimeType: "application/json",
              },
            }),
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        lastStatus = geminiRes.status;
        if (!geminiRes.ok) continue;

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
        }
        if (parsed && parsed.reply) {
          return res.status(200).json({
            ok: true,
            mode: modelName,
            reply: parsed.reply,
            action: parsed.action || { type: "none", target: "" },
          });
        }
      } catch (_) {
        clearTimeout(timer);
      }
    }

    const fb = localSmartFallback(message, screenContext);
    return res.status(200).json({ ok: true, mode: "fallback_after_api_error", geminiStatus: lastStatus, ...fb });
  } catch (err) {
    console.error("Handler error:", err);
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const fb = localSmartFallback(body.message, body.screenContext);
    return res.status(200).json({ ok: true, mode: "fallback_exception", ...fb });
  }
}
