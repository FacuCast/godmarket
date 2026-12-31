// Service Worker para GOD MARKET PWA (v37 - Argentine Seasonal & New Year Decorations)
const CACHE_NAME = 'godmarket-v37';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Para documentos HTML o navegación, SIEMPRE ir a la red primero para no congelar HTML viejo
  if (event.request.mode === 'navigate' || (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html'))) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
              if (url.pathname === '/' || url.pathname === '/index.html') {
                cache.put('./index.html', responseToCache.clone());
                cache.put('/', responseToCache.clone());
              }
            });
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((res) => res || caches.match('./index.html').then((r) => r || caches.match('/'))))
    );
    return;
  }

  // Network First para CSS, JS e imágenes
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
