/**
 * Freedom AI — Cross-Origin Isolation & Static Shell Stale-While-Revalidate Service Worker.
 * 1. Applies COOP: same-origin + COEP: credentialless to ALL same-origin responses so
 *    SharedArrayBuffer + Atomics WASM SIMD threads work on static hosts like GitHub Pages.
 * 2. Caches static app-shell assets (HTML, CSS, JS, fonts, icons, WASM, manifest) in
 *    `freedom-ai-shell-v2` using stale-while-revalidate for instant repeat loads.
 * 3. Strictly bypasses third-party origins and binary model shards (.gguf / .bin).
 */

const CACHE_NAME = 'freedom-ai-shell-v2';
const SHELL_EXTENSIONS = [
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.woff2',
  '.ttf',
  '.png',
  '.svg',
  '.wasm',
  '.json',
];

function isShellAsset(pathname) {
  if (pathname.endsWith('/') || pathname.endsWith('/inference')) return true;
  if (pathname.endsWith('.bin') || pathname.endsWith('.gguf')) return false;
  return SHELL_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

function withCoiHeaders(response) {
  if (!response || response.status === 0 || response.type === 'opaque') {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  // Null-body statuses (204, 205, 304) must not receive a body stream
  const body =
    response.status === 204 || response.status === 205 || response.status === 304
      ? null
      : response.body;
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  const url = new URL(req.url);
  // Strictly bypass third-party hosts and large binary model shards
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('.bin') || url.pathname.endsWith('.gguf')) return;

  // Non-GET same-origin requests: pass through with COI headers, never cache
  if (req.method !== 'GET') {
    event.respondWith(fetch(req).then(withCoiHeaders));
    return;
  }

  // Dynamic/non-shell same-origin GETs: network only with COI headers
  if (!isShellAsset(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then(withCoiHeaders)
        .catch((err) => {
          console.warn('[coi-sw] fetch error:', err);
          throw err;
        })
    );
    return;
  }

  // Static shell assets: stale-while-revalidate with COI headers always enforced
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);

      const networkPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok && networkRes.status === 200) {
            cache.put(req, networkRes.clone()).catch(() => {});
          }
          return withCoiHeaders(networkRes);
        })
        .catch((err) => {
          if (cached) return null;
          console.warn('[coi-sw] network error (no cache):', err);
          throw err;
        });

      if (cached) {
        event.waitUntil(networkPromise);
        return withCoiHeaders(cached);
      }

      return networkPromise;
    })
  );
});
