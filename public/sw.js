/* Service Worker do QuemFaz — estratégia network-first.
   Sempre tenta a rede (app atualizado); usa o cache quando offline. */

const CACHE_NAME = 'quemfaz-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Nunca intercepta a API nem requisições não-GET
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api')) return;
  // Só trata o próprio domínio
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const fresh = await fetch(event.request);
        if (fresh.ok) cache.put(event.request, fresh.clone());
        return fresh;
      } catch {
        const cached = await cache.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        // fallback de navegação offline: entrega o shell do app
        if (event.request.mode === 'navigate') {
          const shell = await cache.match('/');
          if (shell) return shell;
        }
        return Response.error();
      }
    })
  );
});
