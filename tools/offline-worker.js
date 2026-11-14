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

/* Push: a generic ping only. The message carries no names or text, just the kind of event. */
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let kind = 'dm';
    try { kind = event.data.json().t === 'reply' ? 'reply' : 'dm'; } catch { /* generic ping */ }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some(w => w.visibilityState === 'visible' && w.focused)) { windows.forEach(w => w.postMessage({ type: 'sg-open' })); return; }   // already looking at the app
    const reply = kind === 'reply';
    await self.registration.showNotification(reply ? 'New reply' : 'New message', {
      body: reply ? 'Someone replied to you on ScholarsGram.' : 'You have a new message on ScholarsGram.',
      icon: '/brand/mascot/mascot.webp', tag: 'sg-' + kind, renotify: true, data: { url: reply ? '/#/notifications' : '/#/messages' }
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find(w => new URL(w.url).origin === self.location.origin);
    if (open) { await open.focus(); open.postMessage({ type: 'sg-open' }); try { await open.navigate(url); } catch { /* same-page fallback below */ } }
    else await self.clients.openWindow(url);
  })());
});
