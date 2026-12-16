# Mr. Joker — VS Code

إضافة VS Code بتربطك بسيرفر مستر جوكر المحلي (`mahmoud-landing`).

## بتعمل إيه

- شات بالمصري جوه الـ Sidebar، مربوط بنفس عقل مستر جوكر (`/api/joker-brain`).
- بتقرأ الملف الحالي والتحديد وأخطاء VS Code وتبعتها كسياق مع كل رسالة.
- أوامر سريعة: صلّح الملف، اشرح الملف، اسأل عن التحديد، راجع المشروع.
- أي بلوك كود بيرجعه مستر جوكر تقدر **تطبّقه على الملف** أو تفتحه في ملف جديد أو تنسخه.
- فتح مركز القيادة في المتصفح.
- مؤشر اتصال في الـ Status Bar + تشغيل السيرفر بضغطة لو كان مقفول.

## التشغيل

1. شغّل السيرفر:

```powershell
cd C:\Users\Hp\OneDrive\Desktop\mahmoud-landing
node dev-server.mjs
```

2. ثبّت الإضافة:

```powershell
code --install-extension exports\mr-joker-vscode-1.0.0.vsix --force
```

3. اعمل Reload لـ VS Code، وهتلاقي شات **مستر جوكر** في مكانين:
   - جوه Sidebar بتاع **Antigravity** تحت البانل بتاعه.
   - أو من أيقونة **MQ** في الـ Activity Bar تحت أيقونة Antigravity.

   ولربط أدوات مستر جوكر بعقل Antigravity نفسه: `node scripts\setup-antigravity-mcp.mjs` (التفاصيل في `VSCODE.md`).

## الإعدادات

| الإعداد | الافتراضي | المعنى |
|---|---|---|
| `mrJoker.serverUrl` | `http://localhost:3000` | عنوان السيرفر المحلي |
| `mrJoker.repoPath` | فاضي | مسار مستودع `mahmoud-landing` (فيه `dev-server.mjs`) |
| `mrJoker.nodePath` | فاضي | مسار Node.js لو مش في PATH |
| `mrJoker.autoStart` | `false` | تشغيل السيرفر تلقائياً |
| `mrJoker.includeContext` | `true` | إرفاق سياق الملف الحالي |
| `mrJoker.maxCodeChars` | `24000` | أقصى كود يتبعت للشرح/الإصلاح |

## الأمان

الإضافة بتتكلم مع `localhost` بس. السيرفر المحلي بيقبل طلبات loopback فقط، ومش بيتعرض على الإنترنت.
