const CACHE = "polytype-v1";
self.addEventListener("install", event => event.waitUntil((async () => {
  const files = await (await fetch("./offline-files.json", { cache: "no-cache" })).json();
  await (await caches.open(CACHE)).addAll(files.map(file => new Request(file, { cache: "no-cache" })));
  await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
/** The network comes first, so a new release shows at once. The saved copy is used only when it fails. */
self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
