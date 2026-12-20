/**
 * Lightweight Cross-Origin Isolation Service Worker (COOP: same-origin + COEP: credentialless).
 * Enables SharedArrayBuffer + Atomics spin-barrier Tensor Parallelism (2x-2.6x faster CPU WASM!)
 * on static hosts like GitHub Pages while keeping Hugging Face CORS fetches and fonts working cleanly.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  const url = new URL(req.url);
  // Only intercept same-origin HTML/JS/WASM requests; bypass SW overhead for third-party hosts and binary model shards!
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('.bin') || url.pathname.endsWith('.gguf')) return;

  event.respondWith(
    fetch(req).then((response) => {
      if (response.status === 0) return response;
      const headers = new Headers(response.headers);
      headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
      headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }).catch((err) => {
      console.warn('[coi-sw] fetch error:', err);
      throw err;
    })
  );
});
