/* The static build injects a version and a list of public app assets. */
const prefix = 'scholarsgram-shell-';
const cacheName = prefix + SHELL_VERSION;
const assetPaths = new Set(SHELL_ASSETS);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(SHELL_ASSETS.map(path => new Request(path, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const navigation = request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html');
  if (!navigation && (url.search || !assetPaths.has(url.pathname))) return;
  // Keep a matching HTML/script set. Auth, RPCs and user files never enter this cache.
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(navigation ? '/index.html' : url.pathname);
    return response || fetch(request);
  })());
});
