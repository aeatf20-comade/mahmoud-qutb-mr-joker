# Mahmoud Qutb CRM & Mr. Joker AI — Shared Multi-Agent Workspace

هذا الملف مشترك بين **Antigravity (Gemini)** و**Manus AI** و**GitHub / VS Code** لضمان توافق كل التعديلات بدون تعارض.

## البنية الأساسية للمشروع
- `crm.html` — لوحة تحكم الـ CRM الكاملة (Sales, Operations, Support, Team, Market Intelligence, Engineer)
- `index.html` — الموقع الرئيسي (تصميم 2026 الحديث + Mr. Joker Live)
- `landing.html` — صفحة الهبوط السريعة
- `mr-joker-live.js` — محرك مستر جوكر البشري (Voice State Machine + قاعة الاجتماع Live Boardroom + غرفة التواصل والتطوير الذاتي)
- `api/joker-brain.js` — عقل مستر جوكر (Gemini 3.5/3.1 Flash Lite + دستور المعرفة الشامل + أوامر CRM + `show_board` + `save_memory`)
- `api/joker-voice.js` — محرك الصوت المصري الاستوديو (Gemini 3.8 Flash-Lite TTS `ar-eg-concierge-6` + 5 نبرات + Edge fallback)
- `api/joker-engineer.js` — محرك بناء المشاريع والمعاينة الحية
- `api/joker-monitor.js` — المراقبة الذاتية وفحص الأعطال 24/7
- `api/joker-intel.js` — فحص المواقع والمنافسين
- `api/leads.js` — ربط العملاء مع Supabase

## قواعد العمل المشترك (GitHub + Manus + Antigravity)
1. قبل أي تعديل جديد: `git pull origin main`
2. بعد التعديل: `git add -A && git commit -m "..." && git push origin main`
3. للنشر الفوري على السيرفر الحي: `npx vercel --prod --yes`
4. ممنوع استخدام `window.speechSynthesis` كبديل صوت — الصوت دائماً عبر `/api/joker-voice`.
5. ممنوع رفع `node_modules/` أو `.vercel/` أو مفاتيح سرية (المفاتيح في Vercel Env فقط).
