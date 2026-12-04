// ============================================================================
// 🤖 Mr. Joker Autonomous Meeting Bot (Local Desktop Runner)
// يدخل فعلياً جوه غرف Jitsi / Zoom Web / Google Meet كعضو مستقل باسم "Mr. Joker AI"
// يعتمد على: Playwright Chromium + /api/joker-brain + /api/joker-voice (بدون لمس كود الصوت!)
//
// التشغيل:
//   node meeting-bot/joker-meeting-bot.mjs "https://meet.ffmuc.net/MahmoudQutb-12345"
//   node meeting-bot/joker-meeting-bot.mjs "https://zoom.us/wc/join/1234567890"
//   node meeting-bot/joker-meeting-bot.mjs "https://meet.google.com/xxx-xxxx-xxx"
// ============================================================================
import { chromium } from "playwright";

const MEETING_URL = process.argv[2];
const BOT_NAME = process.env.JOKER_BOT_NAME || "Mr. Joker AI — Mahmoud Qutb";
const API_BASE = (process.env.JOKER_API_BASE || "https://mahmoud-qutb-systems.vercel.app").replace(/\/$/, "");

if (!MEETING_URL || !/^https?:\/\//i.test(MEETING_URL)) {
  console.error("❌ الاستخدام الصحيح:\n  node meeting-bot/joker-meeting-bot.mjs \"<رابط Zoom أو Google Meet أو Jitsi>\"");
  process.exit(1);
}

function normalizeJoinUrl(rawUrl) {
  // تحويل رابط Zoom العادي zoom.us/j/123456 إلى Zoom Web Client للدخول من المتصفح
  const zoomMatch = rawUrl.match(/https?:\/\/[^/]*zoom\.us\/j\/(\d+)(\?.*)?/i);
  if (zoomMatch) {
    return `https://app.zoom.us/wc/join/${zoomMatch[1]}${zoomMatch[2] || ""}`;
  }
  return rawUrl;
}

async function runBot() {
  const joinUrl = normalizeJoinUrl(MEETING_URL);
  console.log(`🤖 جاري إدخال ${BOT_NAME} إلى الاجتماع: ${joinUrl}`);

  const browser = await chromium.launch({
    headless: false,
    args: [
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      "--disable-blink-features=AutomationControlled",
    ],
  });

  const context = await browser.newContext({
    permissions: ["microphone", "camera"],
    viewport: { width: 1280, height: 800 },
  });

  const page = await context.newPage();
  await page.goto(joinUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForTimeout(3000);

  // محاولة كتابة اسم Mr. Joker AI والضغط على زر الانضمام تلقائياً في Jitsi / Zoom Web / Google Meet
  const nameSelectors = [
    'input[placeholder*="name" i]',
    'input[placeholder*="الاسم"]',
    'input#input-for-name',
    'input[aria-label*="name" i]',
    'input[data-testid="prejoin.displayNameInput"]',
  ];
  for (const sel of nameSelectors) {
    const el = page.locator(sel).first();
    if (await el.isVisible().catch(() => false)) {
      await el.fill(BOT_NAME);
      console.log(`✅ تم إدخال الاسم: ${BOT_NAME}`);
      break;
    }
  }

  const joinButtons = [
    'button:has-text("Join meeting")',
    'button:has-text("Join now")',
    'button:has-text("Ask to join")',
    'button:has-text("Join")',
    'button:has-text("الانضمام")',
    'button:has-text("طلب الانضمام")',
    'div[data-testid="prejoin.joinMeeting"]',
  ];
  for (const sel of joinButtons) {
    const btn = page.locator(sel).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click().catch(() => {});
      console.log(`✅ تم الضغط على زر الدخول: ${sel}`);
      break;
    }
  }

  // حقن لوحة التحكم الصوتي المصغرة لمستر جوكر داخل نافذة البوت للتفاعل والرد عبر /api/joker-brain + /api/joker-voice
  await page.evaluate((apiBase) => {
    if (document.getElementById("jokerBotHud")) return;
    const hud = document.createElement("div");
    hud.id = "jokerBotHud";
    hud.style.cssText =
      "position:fixed;bottom:14px;right:14px;z-index:2147483647;background:#050b16;border:2px solid #22d3ee;border-radius:14px;padding:10px 12px;color:#f8fafc;font-family:Tahoma,sans-serif;direction:rtl;display:flex;gap:8px;align-items:center;box-shadow:0 10px 30px rgba(0,0,0,0.6);";
    hud.innerHTML = `
      <strong style="color:#22d3ee;font-size:12px;">🤖 Mr. Joker Bot</strong>
      <input id="jokerBotAsk" placeholder="اكتب رد أو سؤال لينطقه جوكر في الاجتماع..." style="padding:6px 9px;border-radius:8px;border:1px solid #22d3ee;background:#0c172a;color:#fff;width:230px;font-size:12px;" />
      <button id="jokerBotSpeakBtn" style="padding:6px 12px;border-radius:8px;border:none;background:#22c55e;color:#04101f;font-weight:900;cursor:pointer;font-size:12px;">🗣️ انطق في الاجتماع</button>
    `;
    document.body.appendChild(hud);
    document.getElementById("jokerBotSpeakBtn").onclick = async () => {
      const inp = document.getElementById("jokerBotAsk");
      const msg = inp.value.trim();
      if (!msg) return;
      inp.value = "";
      try {
        const br = await fetch(apiBase + "/api/joker-brain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: msg, screenContext: { page: "meeting" } }),
        });
        const data = await br.json();
        const reply = data?.reply || msg;
        const vr = await fetch(apiBase + "/api/joker-voice?text=" + encodeURIComponent(reply));
        if (vr.ok) {
          const blob = await vr.blob();
          const audio = new Audio(URL.createObjectURL(blob));
          audio.play().catch(() => {});
        }
      } catch (e) {
        console.error("Joker Bot error:", e);
      }
    };
  }, API_BASE);

  console.log("🟢 مستر جوكر جاهز داخل الاجتماع! (لو عايز صوته يدخل أوتوماتيك في مايك Zoom/Meet، فعّل VB-Cable كجهاز Output للمتصفح وInput للمكالمة).");
}

runBot().catch((err) => {
  console.error("❌ خطأ في تشغيل بوت الاجتماع:", err?.message || err);
  process.exit(1);
});
