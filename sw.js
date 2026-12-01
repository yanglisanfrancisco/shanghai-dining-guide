const BUILD = "6de0a3e51d6fd1fc";
const BASE = new URL("./", self.location.href);
const PREFIX = `shanghai-dining:${BASE.href}:`;
const CACHE = PREFIX + BUILD;
const ASSETS = ["index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
const ASSET_URLS = ASSETS.map(path => new URL(path, BASE).href);
const INDEX = new URL("index.html", BASE).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSET_URLS.map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type !== "offline-status" || !event.ports[0]) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      let page = await cache.match(INDEX);
      if (!page && event.data.repair === true) {
        await cache.addAll(ASSET_URLS.map(url => new Request(url, { cache: "reload" })));
        page = await cache.match(INDEX);
      }
      event.ports[0].postMessage({ ready: Boolean(page), version: BUILD });
    } catch (error) {
      event.ports[0].postMessage({ ready: false, error: error.message, version: BUILD });
    }
  })());
});

async function pageResponse(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.ok) return response;
    const cache = await caches.open(CACHE);
    return await cache.match(INDEX) || response;
  } catch (error) {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(INDEX);
    if (saved) return saved;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== BASE.origin) return;
  const path = url.origin + url.pathname;
  if (request.mode === "navigate" && (path === BASE.href || path === INDEX)) {
    event.respondWith(pageResponse(request));
  } else if (ASSET_URLS.includes(path)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return await cache.match(path) || fetch(request);
    })());
  }
});
