/* ToolBharat Upgraded PWA Service Worker (v4 - i18n-Safe) */
/* Network-First for HTML pages (respects tb_lang cookie), Cache-First for JS/CSS & CDNs, Offline Fallback */

const CACHE_NAME = "toolbharat-v4-i18n";
const PRECACHE_ASSETS = [
  "/offline",
  "/static/css/app.min.css",
  "/static/favicon.svg",
  "/static/js/core/app.js",
  "/static/js/core/helpers.js",
  "/static/js/core/dropzone.js",
  "/static/js/core/vitals.js",
  "/api/i18n/en",
  "/api/i18n/mr",
  "/api/i18n/hi",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS).catch(() => {}))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_HTML_CACHE") {
    event.waitUntil(
      caches.open(CACHE_NAME).then(async (cache) => {
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((r) => {
              const p = new URL(r.url).pathname;
              return !p.startsWith("/static/") && !p.startsWith("/api/i18n/") && p !== "/offline";
            })
            .map((r) => cache.delete(r))
        );
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // 1. Static Assets & Pinned CDNs: Cache-First
  const isStatic =
    (url.origin === self.location.origin && url.pathname.startsWith("/static/")) ||
    url.hostname === "cdn.jsdelivr.net";

  if (isStatic) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return resp;
          })
          .catch(() => cached);
      })
    );
    return;
  }

  // 2. HTML Navigation Requests: Network-First so language cookie (tb_lang) always works, with Cache & /offline Fallback
  const isNavigation =
    req.mode === "navigate" ||
    (req.headers.get("accept") && req.headers.get("accept").includes("text/html"));

  if (isNavigation && url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((networkResp) => {
          if (networkResp && networkResp.ok) {
            const copy = networkResp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return networkResp;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          const offlineResp = await caches.match("/offline");
          return offlineResp || new Response("Offline", { status: 503, statusText: "Offline" });
        })
    );
  }
});
