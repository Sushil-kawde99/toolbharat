/* ToolBharat Upgraded PWA Service Worker (Phase 1) */
/* Stale-While-Revalidate for HTML pages, Cache-First for JS/CSS & CDNs, Offline Fallback */

const CACHE_NAME = "toolbharat-v3-phase1";
const PRECACHE_ASSETS = [
  "/offline",
  "/static/css/app.min.css",
  "/static/favicon.svg",
  "/static/js/core/app.js",
  "/static/js/core/helpers.js",
  "/static/js/core/dropzone.js",
  "/static/js/core/vitals.js",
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

  // 2. HTML Navigation Requests: Stale-While-Revalidate with /offline Fallback
  const isNavigation =
    req.mode === "navigate" ||
    (req.headers.get("accept") && req.headers.get("accept").includes("text/html"));

  if (isNavigation && url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netPromise = fetch(req)
          .then((networkResp) => {
            if (networkResp && networkResp.ok) {
              const copy = networkResp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return networkResp;
          })
          .catch(async () => {
            if (cached) return cached;
            const offlineResp = await caches.match("/offline");
            return offlineResp || new Response("Offline", { status: 503, statusText: "Offline" });
          });

        return cached || netPromise;
      })
    );
  }
});
