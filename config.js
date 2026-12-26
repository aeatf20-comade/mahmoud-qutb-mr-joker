// إعدادات الموقع والـ CRM (قابلة للتعديل في أي وقت)
window.SITE_CONFIG = {
  WHATSAPP_NUMBER: "201146132295",
  FACEBOOK_URL: "https://www.facebook.com/profile.php?id=61596682871837",
  SUPABASE_URL: "https://cdtmqkaxjoslteoodoou.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY",
  // رابط سيرفر Hugging Face Docker (مثال: "https://username-space.hf.space") — يُكتشف أيضاً تلقائياً من Supabase أو من زر 🔑 في الواجهة
  HF_BACKEND_URL: "",
  // لوحة التحكم لايف (تصميم وألوان) — القيم الافتراضية تُطبّق على landing.html و index.html.
  // الأسعار تُستمد حصراً من data/pricing.json + Supabase (لا تكرار هنا).
  // أي تعديل لايف للتصميم يُخزّن في Supabase مع fallback محلي.
  LIVE_CONFIG: {
    designPrimaryColor: "#22d3ee",
    designSecondaryColor: "#3b82f6",
    designBackground: "#050b16",
    designTextColor: "#f1f5f9",
    designCardBackground: "#0c172a",
    designBorderColor: "rgba(34, 211, 238, 0.24)",
    designGlow: "0 0 36px rgba(34, 211, 238, 0.22)",
  },
};
