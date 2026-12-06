const CACHE_NAME = 'estudent-public-v1';

const PRIVATE_PATH_SEGMENTS = [
  '/api/',
  '/auth/',
  '/me/',
  '/admin',
  '/teacher',
  '/student',
  '/users',
  '/audit-logs',
  '/result',
  '/reports',
  '/certificates',
  '/notifications',
  '/announcements',
  '/grading-policies',
];

const PUBLIC_STATIC_PREFIXES = ['/_next/static/', '/icons/', '/manifest.webmanifest'];
const PUBLIC_EXACT_PAGES = new Set([
  '/',
  '/am',
  '/am/',
  '/en',
  '/en/',
  '/am/verify',
  '/am/verify/',
  '/en/verify',
  '/en/verify/',
]);

function isCacheablePublicRequest(request) {
  if (!request || request.method !== 'GET') return false;
  if (request.headers && request.headers.has('Authorization')) return false;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;

  const lowerPath = url.pathname.toLowerCase();
  for (const segment of PRIVATE_PATH_SEGMENTS) {
    if (lowerPath.includes(segment)) {
      return false;
    }
  }

  for (const prefix of PUBLIC_STATIC_PREFIXES) {
    if (lowerPath.startsWith(prefix)) {
      return true;
    }
  }

  return PUBLIC_EXACT_PAGES.has(lowerPath);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(['/manifest.webmanifest', '/icons/icon-192.png']))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      ),
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_PRIVATE_STATE') {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => undefined);
  }
});

self.addEventListener('fetch', (event) => {
  if (!isCacheablePublicRequest(event.request)) {
    // Strictly NetworkOnly for all API requests and authenticated role portal routes
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || !networkResponse.ok || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        const clone = networkResponse.clone();
        caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(event.request, clone))
          .catch(() => undefined);
        return networkResponse;
      });
    }),
  );
});
