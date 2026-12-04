# 🤖 Mr. Joker Meeting Bot — دليل تشغيل بوت الدخول التلقائي

يدخل **مستر جوكر** كعضو مستقل داخل غرف **Jitsi / Zoom Web / Google Meet** باسم `Mr. Joker AI — Mahmoud Qutb`.

## 1. التثبيت لمرة واحدة
```powershell
npm install playwright
npx playwright install chromium
```

## 2. التشغيل (مرّر رابط الاجتماع مباشرة)
```powershell
node meeting-bot/joker-meeting-bot.mjs "https://meet.ffmuc.net/MahmoudQutb-12345"
# أو رابط Zoom:
node meeting-bot/joker-meeting-bot.mjs "https://zoom.us/j/1234567890"
# أو رابط Google Meet:
node meeting-bot/joker-meeting-bot.mjs "https://meet.google.com/xxx-xxxx-xxx"
```

## 3. توصيل صوت مستر جوكر داخل مايك المكالمة (مجاني 100%)
1. ثبّت برنامج **VB-Cable** المجاني على ويندوز (`https://vb-audio.com/Cable/`).
2. اجعل خرج الصوت (Output) لنافذة متصفح البوت هو **CABLE Input**.
3. اختار مايك المكالمة داخل Zoom / Meet / Jitsi هو **CABLE Output**.
كده أي كلمة ينطقها مستر جوكر هتتسمع مباشرة لكل الحاضرين في الاجتماع!
