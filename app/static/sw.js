/* ToolBharat PWA Service Worker (Fast Static Shell + Cache-First Static JS/CSS) */

const CACHE_NAME = "toolbharat-v2";
const CORE_ASSETS = [
  "/static/favicon.svg",
  "/static/css/app.css",
  "/static/js/core/app.js",
  "/static/js/core/helpers.js",
  "/static/js/core/dropzone.js",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith("/static/")) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const netFetch = fetch(event.request)
          .then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
            }
            return resp;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
  }
});
