importScripts('/offline-assets.js');

const CACHE_PREFIX = 'yonote-shell-';
const CACHE_VERSION = `${CACHE_PREFIX}v11-${self.yonoteOfflineAssets.revision}`;

async function cacheAppShell() {
  const cache = await caches.open(CACHE_VERSION);
  const requests = self.yonoteOfflineAssets.urls.map((url) => new Request(url, { cache: 'reload' }));
  await cache.addAll(requests);
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only a built application shell is ever cached.
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_VERSION);
      return (await cache.match('/')) || Response.error();
    }));
    return;
  }

  event.respondWith(caches.open(CACHE_VERSION).then(async (cache) => {
    // Preload and module requests can have different Origin headers. The cache
    // contains only fixed build assets, which are identical for every origin.
    return (await cache.match(request, { ignoreVary: true })) || fetch(request);
  }));
});
