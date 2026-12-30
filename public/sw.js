/* RESellit Service Worker — Safe Static Caching, Clean Updates & Web Push */
const CACHE_VERSION = 'v2.0.3';
const STATIC_CACHE = `resellit-static-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline.html';

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/manifest.webmanifest?v=2',
  '/favicon.ico?v=2',
  '/favicon.svg?v=2',
  '/apple-touch-icon.png?v=2',
  '/icons/icon-192.png?v=2',
  '/icons/icon-512.png?v=2',
  '/icons/maskable-192.png?v=2',
  '/icons/maskable-512.png?v=2',
];

const STATIC_EXTENSIONS = /\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf)$/i;
const MAX_RUNTIME_ENTRIES = 80;

function isSensitiveOrDynamicRequest(request, url) {
  // Never cache non-GET requests
  if (request.method !== 'GET') return true;
  // Never cache authenticated requests
  if (request.headers.get('Authorization')) return true;
  // Never cache Chrome extensions or non-http(s)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return true;

  const isSameOrigin = url.origin === self.location.origin;

  // Same-origin sensitive or dynamic endpoints
  if (isSameOrigin) {
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/ws') ||
      url.pathname === '/sw.js' ||
      url.pathname.startsWith('/auth') ||
      url.searchParams.has('code') ||
      url.searchParams.has('access_token') ||
      url.searchParams.has('refresh_token')
    ) {
      return true;
    }
    return false;
  }

  // Allow ONLY Google Fonts stylesheets & font files cross-origin
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    return false;
  }

  // Never cache Supabase, OAuth providers, or other third-party APIs
  return true;
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    const deleteCount = keys.length - maxEntries;
    await Promise.all(keys.slice(0, deleteCount).map((k) => cache.delete(k)));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' })),
          ),
        ),
      ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('resellit-static-') && key !== STATIC_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Always let API, auth, WebSocket, Supabase, and non-GET requests go straight to network
  if (isSensitiveOrDynamicRequest(request, url)) {
    return;
  }

  // Navigation requests: Network-first so deployments & auth state stay fresh; fallback to offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
      }),
    );
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFont =
    url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  const isStaticAsset =
    isGoogleFont ||
    (isSameOrigin &&
      (url.pathname.startsWith('/assets/') ||
        url.pathname.startsWith('/icons/') ||
        url.pathname.startsWith('/src/assets/') ||
        url.pathname === '/manifest.webmanifest' ||
        url.pathname === '/apple-touch-icon.png' ||
        url.pathname === '/favicon.ico' ||
        url.pathname === '/favicon.svg' ||
        STATIC_EXTENSIONS.test(url.pathname)));

  if (!isStaticAsset) {
    return;
  }

  // Manifest: Stale-while-revalidate so updates appear quickly
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
    return;
  }

  // Immutable static assets & fonts: Cache-first with background trim
  event.respondWith(
    caches.open(STATIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.status === 200 || (isGoogleFont && response.type === 'opaque'))) {
          await cache.put(request, response.clone());
          void trimCache(STATIC_CACHE, MAX_RUNTIME_ENTRIES);
        }
        return response;
      } catch {
        return cached || Response.error();
      }
    }),
  );
});

// Real Web Push notifications
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: 'RESellit', body: event.data.text() };
  }

  const title = typeof data.title === 'string' && data.title.trim() ? data.title : 'RESellit';
  const body = typeof data.body === 'string' ? data.body : 'You have a new update on RESellit.';
  const targetUrl =
    typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/dashboard?tab=notifications';
  const tag = typeof data.tag === 'string' && data.tag ? data.tag : 'resellit-alert';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: true,
      icon: '/icons/icon-192.png?v=2',
      badge: '/icons/icon-96.png?v=2',
      vibrate: [120, 60, 120],
      data: { url: targetUrl },
    }),
  );
});

// Notification click deep-linking
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data && event.notification.data.url;
  const targetUrl = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/dashboard?tab=notifications';
  const fullUrl = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            return client.navigate(fullUrl).then(() => client.focus()).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(fullUrl);
      }
      return undefined;
    }),
  );
});
