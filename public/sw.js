const IMAGE_CACHE = 'luxor-images-v1';
const MAX_CACHE_ENTRIES = 250;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== IMAGE_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function isCacheableImage(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/celebrations/') || url.pathname.startsWith('/amenities-icons/') || url.pathname === '/logo.png') {
    return true;
  }
  return (
    url.hostname.endsWith('.supabase.co') &&
    url.pathname.includes('/storage/v1/object/public/villa-images/')
  );
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_CACHE_ENTRIES) {
    const excess = keys.length - MAX_CACHE_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((k) => cache.delete(k)));
  }
}

self.addEventListener('fetch', (event) => {
  if (!isCacheableImage(event.request)) return;
  event.respondWith(
    caches.open(IMAGE_CACHE).then(async (cache) => {
      const cached = await cache.match(event.request);
      if (cached) {
        event.waitUntil(
          fetch(event.request)
            .then((res) => {
              if (res && res.ok) return cache.put(event.request, res.clone());
            })
            .catch(() => {})
        );
        return cached;
      }
      const res = await fetch(event.request);
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(event.request, res.clone()).then(() => trimCache(cache)).catch(() => {});
      }
      return res;
    })
  );
});
