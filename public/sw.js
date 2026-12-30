const CACHE = 'arcane-text-v6';
const SHELL = ['/', '/index.html', '/manifest.json', '/favicon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('arcane-text-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Live API, local AI, and ComfyUI endpoints must never be served from SW cache.
  if (
    url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/comfy')
    || url.pathname.startsWith('/llm')
    || url.pathname.startsWith('/img')
    || url.pathname.startsWith('/v1/')
    || url.pathname === '/health'
  ) return;

  // Navigations stay network-first so rebuilt apps are picked up immediately.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok && !/no-store/i.test(res.headers.get('cache-control') || '')) {
            const clone = res.clone();
            caches.open(CACHE).then(c => c.put('/index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => (await caches.match('/index.html')) || caches.match('/') || new Response('Offline', { status: 503 })),
    );
    return;
  }

  // Only Vite's immutable hashed /assets/ are cache-first.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        if (res.ok && !/no-store/i.test(res.headers.get('cache-control') || '')) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(req, clone)).catch(() => {});
        }
        return res;
      }).catch(() => new Response('', { status: 503 }))),
    );
    return;
  }

  // Unhashed public assets use network-first with cache fallback.
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && !/no-store/i.test(res.headers.get('cache-control') || '')) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || new Response('', { status: 503 })),
  );
});
