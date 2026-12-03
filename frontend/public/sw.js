/*
 * Ledgerly service worker (PRD §8.1, §8.5).
 *
 * Strategy:
 *  - App shell / navigations: network-first, cached copies serve as offline
 *    fallback, with /offline as the last resort.
 *  - Build assets (/_next/static, icons, manifest, fonts/images): cache-first
 *    (content-addressed / immutable).
 *  - API responses are NEVER cached here — business data lives in IndexedDB
 *    (scoped per user+business) and is cleared on logout. This keeps shared
 *    devices safe.
 *
 * Bump the CACHE version whenever this file's logic changes so clients
 * pick up the new worker on the next visit.
 */
const CACHE = "ledgerly-shell-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/manifest.webmanifest"]))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isImmutableAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/offline" ||
    /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$/.test(pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API traffic (session-scoped business data).
  if (url.pathname.startsWith("/api/")) return;

  // Pages: network-first with cache fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((hit) => hit || caches.match(OFFLINE_URL)),
        ),
    );
    return;
  }

  // Static assets: cache-first (immutable after build).
  if (isImmutableAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((hit) => {
        if (hit) return hit;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        });
      }),
    );
  }
  // Everything else: default network behavior.
});
