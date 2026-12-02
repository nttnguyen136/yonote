importScripts('/offline-assets.js');
const CACHE_VERSION = 'yonote-shell-v12-' + self.yonoteOfflineAssets.revision;
const SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon-dark.svg',
  '/mark-light.svg',
  '/mark-dark.svg',
  '/maskable-192.png',
  '/maskable-512.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/plantuml/plantuml.js',
  '/plantuml/viz-global.js',
];

async function cacheAppShell() {
  const cache = await caches.open(CACHE_VERSION);
  await cache.addAll([...SHELL_URLS, ...self.yonoteOfflineAssets.urls]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('yonote-shell-') && key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // API calls are never intercepted, cached, replayed or queued.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_VERSION);
      return (await cache.match('/')) || Response.error();
    }));
    return;
  }

  event.respondWith(caches.open(CACHE_VERSION).then(async (cache) =>
    (await cache.match(request)) || fetch(request),
  ));
});
