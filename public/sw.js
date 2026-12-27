// Offline copy of the game. The page always asks the server first, so a new version arrives at the next visit.
const CACHE = 'ages';
/** Old builds leave files behind. The oldest ones go first. */
const LIMIT = 60;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function keep(request, response) {
  if (!response.ok) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - LIMIT)).map((key) => cache.delete(key)));
}

async function answer(event, isAsset) {
  const { request } = event;
  const saved = () => caches.match(request, { ignoreSearch: !isAsset }).catch(() => undefined);
  // The name of an asset changes with its content, so the copy is always right.
  if (isAsset) { const copy = await saved(); if (copy) return copy; }
  try {
    const response = await fetch(request);
    // The page itself comes from `keepOffline`, after all its files arrived.
    if (request.mode !== 'navigate') event.waitUntil(keep(request, response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const copy = await saved();
    if (copy) return copy;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(answer(event, url.pathname.startsWith('/assets/')));
});
