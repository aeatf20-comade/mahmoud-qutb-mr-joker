# ربط مستر جوكر بـ VS Code

فيه طريقتين شغالين مع بعض:

1. **إضافة VS Code** — شات مستر جوكر جوه الـ Sidebar، بيقرأ الملف اللي قدامك ويطبّق الكود بضغطة.
2. **MCP Server** — يخلّي Copilot Chat (Agent Mode) نفسه يستخدم أدوات مستر جوكر.

---

## ١) إضافة VS Code

### التثبيت

من جوه مستودع `mahmoud-landing`:

```powershell
code --install-extension exports\mr-joker-vscode-1.0.0.vsix --force
```

أو من VS Code: `Extensions` → `...` → `Install from VSIX...` → اختار `exports\mr-joker-vscode-1.0.0.vsix`.

### التشغيل

1. شغّل سيرفر مستر جوكر (لو مش شغال):

```powershell
cd C:\Users\Hp\OneDrive\Desktop\mahmoud-landing
node dev-server.mjs
```

أو من VS Code: `Ctrl+Shift+P` → `Tasks: Run Task` → **مستر جوكر: تشغيل السيرفر**.
أو من الإضافة نفسها: اضغط على **شغّله دلوقتي** في شريط التنبيه لو السيرفر مقفول.

2. هتلاقي شات **مستر جوكر** في مكانين:
   - جوه Sidebar بتاع **Antigravity** تحت البانل بتاعه (قسم **مستر جوكر**).
   - أيقونة **MQ** في الـ Activity Bar تحت أيقونة Antigravity مباشرةً.
   أو `Ctrl+Shift+P` → `مستر جوكر: افتح الشات`.

### بتعمل إيه

- شات بالمصري مربّط بنفس عقل مستر جوكر (`/api/joker-brain`).
- بيبعت مع كل رسالة سياق الملف الحالي: المسار، اللغة، التحديد، وأخطاء VS Code.
- أزرار سريعة: **صلّح الملف الحالي**، **اشرح الملف الحالي**، **اسأل عن التحديد**، **راجع المشروع**.
- أي بلوك كود في الرد فيه ٣ أزرار:
  - **طبّق** → يستبدل التحديد الحالي أو يلصق عند المؤشر في الملف النشط.
  - **ملف جديد** → يفتح الكود في Untitled document بنفس اللغة.
  - **نسخ** → ينسخ الكود.
- زرار **↗** بيفتح مركز القيادة في المتصفح.
- مؤشر اتصال في الـ Status Bar (أخضر = متصل، أحمر = السيرفر مقفول).

### الأوامر

| الأمر | الوظيفة |
|---|---|
| `مستر جوكر: افتح الشات` | يفتح الشات في الـ Sidebar |
| `مستر جوكر: اسأل عن التحديد` | يبعت الكود المحدد لمستر جوكر (موجود كمان في right-click) |
| `مستر جوكر: اشرح الملف الحالي` | يشرح الملف المفتوح |
| `مستر جوكر: صلّح الملف الحالي` | يراجع الملف ويقترح نسخة مصلّحة جاهزة للتطبيق |
| `مستر جوكر: راجع المشروع` | يلخّص الملفات والأخطاء ويقترح أهم ٥ إصلاحات |
| `مستر جوكر: افتح مركز القيادة` | يفتح `http://localhost:3000/command-center` |
| `مستر جوكر: افحص الاتصال` | يتأكد إن السيرفر شغال |
| `مستر جوكر: شغّل السيرفر` | يشغّل `node dev-server.mjs` ويستنى لحد ما يرد |
| `مستر جوكر: محادثة جديدة` | يصفّر الشات والذاكرة المؤقتة |

### الإعدادات

`Ctrl+,` → ابحث عن `mrJoker`:

| الإعداد | الافتراضي | المعنى |
|---|---|---|
| `mrJoker.serverUrl` | `http://localhost:3000` | عنوان السيرفر المحلي |
| `mrJoker.repoPath` | فاضي | مسار `mahmoud-landing` لو مش مفتوح في VS Code |
| `mrJoker.nodePath` | فاضي | مسار `node.exe` لو مش في PATH |
| `mrJoker.autoStart` | `false` | يشغّل السيرفر تلقائياً مع VS Code |
| `mrJoker.includeContext` | `true` | إرفاق سياق الملف الحالي |
| `mrJoker.maxCodeChars` | `24000` | أقصى كود يتبعت في الشرح/الإصلاح |

---

## ٢) التكامل مع Google Antigravity

مستر جوكر متوصّل بـ Antigravity بطريقتين:

1. **شات مستر جوكر جوه Antigravity نفسه** — بعد تثبيت الإضافة و Reload لـ VS Code، هتلاقي قسم **مستر جوكر** جوه الـ Sidebar بتاع Antigravity تحت البانل بتاعه على طول، وكمان أيقونة **MQ** في الـ Activity Bar تحت أيقونة Antigravity.
2. **أدوات MCP جوه عقل Antigravity** — Antigravity يقدر ينادي `joker_chat` و`joker_equations` و`joker_projects` وغيرهم أثناء أي محادثة.

### إعداد MCP لـ Antigravity

شغّل مرة واحدة:

```powershell
node scripts\setup-antigravity-mcp.mjs
```

بيعمل ملفين:

- `~/.gemini/config/mcp_config.json` (عام لكل المشاريع)
- `.agents/mcp_config.json` (جوه المشروع الحالي)

وفيهم سيرفر `mr-joker` بنفس أدوات الـ MCP (شغّال على `http://localhost:3000`).

للتأكد إن Antigravity شايفه:

```powershell
agy mcp list
```

المفروض يظهر: `mr-joker  stdio  enabled  ...node.exe ...mcp-server.mjs`

ولو Antigravity كان مفتوح: من **...** فوق البانل → **MCP Servers** → **mr-joker** → **Restart** (أو اعمل Reload للنافذة).

> `joker_save_file` و`joker_self_evolve` بيعدّلوا ملفات، وAntigravity بيطلب موافقتك قبل تشغيل أي أداة MCP افتراضياً.
>
> لما تطلب من Antigravity صراحةً «طوّر نفسك» أو «شغّل دورة التطوير الذاتي»، هو بينادي `joker_self_evolve` بـ `confirmed: true` فالدورة تتنفذ كاملة في نداء واحد (نسخة احتياطية → فحص → إصلاح → تسجيل في `evolution-log.json` → رد بالنتيجة). ونفس الأمر لو كتبت «طوّر نفسك» في شات مستر جوكر نفسه (في الـ Sidebar أو الـ Command Center) بيتنفّذ فوراً على الجهاز المحلي.

---

## ٣) MCP Server مع Copilot Chat

الملف `.vscode/mcp.json` جاهز في المستودع:

```json
{
  "servers": {
    "mr-joker": {
      "type": "stdio",
      "command": "node",
      "args": ["${workspaceFolder}/mcp-server.mjs"],
      "env": { "JOKER_SERVER_URL": "http://localhost:3000" }
    }
  }
}
```

### الخطوات

1. شغّل سيرفر مستر جوكر (`node dev-server.mjs`).
2. افتح مجلد `mahmoud-landing` في VS Code.
3. افتح Copilot Chat → بدّل لـ **Agent Mode**.
4. من أيقونة الأدوات (Tools) فعّل سيرفر **mr-joker** (أو `Ctrl+Shift+P` → `MCP: List Servers` → `mr-joker` → Start).
5. اطلب من Copilot عادي، وهو هينادي مستر جوكر.

### أدوات MCP المتاحة

| الأداة | الوظيفة |
|---|---|
| `joker_chat` | اسأل عقل مستر جوكر (ردود بالمصري + بلوكات كود) |
| `joker_equations` | PERT، تسعير، EVM، نقطة التعادل بخطوات الحل والتحذيرات |
| `joker_projects` | قائمة المشاريع المسجلة |
| `joker_read_file` | قراءة ملف من مشروع مسجل |
| `joker_save_file` | حفظ ملف في مشروع مسجل (نسخة احتياطية + فحص صياغة) |
| `joker_status` | حالة المنفّذ + التطور الذاتي + العقل |
| `joker_self_evolve` | دورة تطوير ذاتي كاملة: `confirmed: true` لما المستخدم يطلب التطوير الذاتي صراحةً، أو `confirmToken` من النداء الأول |

> `joker_save_file` و`joker_self_evolve` بيعدّلوا ملفات — Copilot بيطلب موافقتك قبل كل نداء، و`joker_self_evolve` بيقبل `confirmed: true` (تنفيذ فوري في نداء واحد) أو `confirmToken` من نداء أول.

### تجربة سريعة بدون Copilot

```powershell
node -e "console.log('use Copilot Chat agent mode or run: node scripts/mcp-smoke.mjs')"
```

---

## بناء الـ VSIX من المصدر

```powershell
cd vscode-extension
npx --yes @vscode/vsce package --no-dependencies --allow-missing-repository
```

الملف الناتج `mr-joker-vscode-1.0.0.vsix` انقله لـ `exports\` لو عايز توزّعه.

للتجربة أثناء التطوير: افتح مجلد `vscode-extension` في VS Code واضغط `F5` يفتح Extension Development Host.

---

## حل المشاكل

| المشكلة | الحل |
|---|---|
| Status Bar أحمر / "مش متصل" | شغّل `node dev-server.mjs` من `mahmoud-landing` أو استخدم أمر `مستر جوكر: شغّل السيرفر` |
| "مش لاقي dev-server.mjs" | ظبط `mrJoker.repoPath` على مسار `mahmoud-landing` |
| `node` مش معروف | ظبط `mrJoker.nodePath` على `C:\Program Files\nodejs\node.exe` |
| Copilot مش شايف الأدوات | افتح مجلد المستودع نفسه (عشان `.vscode/mcp.json` يتحمّل) وشغّل `MCP: List Servers` |
| الرد بطيء | أول نداء بيسخّن الموديل؛ لو استمر، اتأكد إن `GEMINI_API_KEY` في `.env.local` أو السيرفر بيستخدم الـ proxy |
| الكود اتطبّق في مكان غلط | `Ctrl+Z` في الملف (التطبيق بيعدّل الملف بدون حفظ تلقائي) |

## الأمان

- الإضافة والـ MCP بيتكلموا مع `localhost` بس.
- السيرفر المحلي بيقبل جلسات loopback فقط (`/api/joker-local-session`) ومش بيقبل طلبات من الشبكة.
- متشغّلش السيرفر على `0.0.0.0` ولا تشارك بورت `3000` على شبكة عامة.
