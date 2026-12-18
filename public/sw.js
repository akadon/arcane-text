const CACHE = 'arcane-text-v4';
const SHELL = ['/', '/index.html', '/manifest.json', '/favicon.svg', '/crossing.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('arcane-text-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Local AI & image generation traffic is live state, never a cached asset.
  if (
    url.pathname.startsWith('/llm')
    || url.pathname.startsWith('/comfy')
    || url.pathname.startsWith('/img')
    || url.pathname.startsWith('/v1/')
    || url.pathname === '/health'
  ) return;

  // Navigations stay fresh so a rebuilt app is picked up on the next load.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then(c => c.put('/index.html', clone));
          }
          return res;
        })
        .catch(async () => (await caches.match('/index.html')) || caches.match('/'))
    );
    return;
  }

  // Hashed build assets are immutable: cache-first, then fill the cache.
  e.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res.ok) {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(req, clone));
      }
      return res;
    }))
  );
});
