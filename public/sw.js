const CACHE_PREFIX = "myteck-docs-";
const CACHE_VERSION = "v5";
const STATIC_CACHE = CACHE_PREFIX + CACHE_VERSION + "-static";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await cache.addAll([OFFLINE_URL, "/manifest.webmanifest", "/icon.svg?v=20261207"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== STATIC_CACHE)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache navigations: authenticated pages may contain private user data.
  // When offline, serve only the generic, non-personal offline page.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(request, { cache: "no-store" });
      } catch {
        return (await caches.match(OFFLINE_URL)) || Response.error();
      }
    })());
    return;
  }

  // Cache only immutable build assets and explicitly public app-shell assets.
  const isStaticAsset = url.pathname.startsWith("/_next/static/");
  const isPublicAsset = ["/icon.svg", "/manifest.webmanifest"].includes(url.pathname);
  if (!isStaticAsset && !isPublicAsset) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
      const cache = await caches.open(STATIC_CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
