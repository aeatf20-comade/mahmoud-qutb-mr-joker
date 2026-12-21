// ============================================================================
// 🃏 Mr. Joker CRM — Network-First Service Worker (PWA)
// يضمن وصول كل التحديثات من Vercel فوراً مع دعم التثبيت كتطبيق سطح مكتب
// ============================================================================
const CACHE_NAME = "mr-joker-pwa-v3-clean";
const CORE_ASSETS = ["/manifest.json", "/assets/logo.png", "/assets/mr_joker_avatar.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Network-First: دائماً يجلب أحدث نسخة من Vercel، ويرجع للكاش فقط لو الإنترنت فصل
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
