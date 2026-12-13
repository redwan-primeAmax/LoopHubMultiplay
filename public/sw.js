const CACHE_VERSION = 'lanplay-arcade-v3';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;

const BASE_PATH = new URL('./', self.registration.scope).pathname.replace(/\/+$/, '');
const withBase = (path) => (path === '/' ? `${BASE_PATH}/` : `${BASE_PATH}${path}`);

const PRECACHE_URLS = [
  withBase('/'),
  withBase('/manifest.webmanifest'),
  withBase('/icon.svg'),
  withBase('/pwa-192x192.png'),
  withBase('/pwa-512x512.png'),
  withBase('/pwa-maskable-512x512.png'),
  withBase('/apple-touch-icon.png'),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !k.startsWith(CACHE_VERSION))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept cross-origin signaling (PeerJS / WebRTC / STUN) or API routes
  if (url.origin !== self.location.origin) return;
  const relPath =
    BASE_PATH && url.pathname.startsWith(BASE_PATH)
      ? url.pathname.slice(BASE_PATH.length) || '/'
      : url.pathname;
  if (relPath.startsWith('/api/')) return;

  // Navigation requests (HTML pages): Network-first with full offline fallback to cached page or shell root
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          const rootFallback = await caches.match(withBase('/'));
          return rootFallback || new Response('Offline — please reload once online.', { status: 503 });
        })
    );
    return;
  }

  // Static Next.js chunks, 3D GLB models, images, fonts, icons: Cache-first + background refresh
  const isStaticAsset =
    relPath.startsWith('/_next/static/') ||
    relPath.startsWith('/models/') ||
    relPath.startsWith('/assets/') ||
    /\.(?:js|css|glb|gltf|png|jpg|jpeg|webp|svg|ico|woff|woff2|webmanifest)$/i.test(relPath);

  if (isStaticAsset) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          return cached;
        }
        const netRes = await networkPromise;
        return netRes || new Response('', { status: 504 });
      })
    );
    return;
  }

  // Other same-origin GETs (RSC payloads, JSON): Stale-while-revalidate
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.status === 200) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch {
        return cached || new Response('', { status: 504 });
      }
    })
  );
});
