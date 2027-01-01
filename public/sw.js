/* Aetheria Gambit — Production & Offline-Capable Service Worker */

const APP_CACHE = 'aetheria-gambit-app-v5';
const FONT_CACHE = 'aetheria-gambit-fonts-v1';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/screenshot-wide.png',
  '/screenshot-mobile.png',
];

function isDevAssetPath(url) {
  const p = url.pathname;
  return (
    p.startsWith('/@vite') ||
    p.startsWith('/@react-refresh') ||
    p.startsWith('/@fs/') ||
    p.startsWith('/@id/') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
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
            .filter((k) => k !== APP_CACHE && k !== FONT_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  // Avoid Chrome DevTools "only-if-cached" TypeError
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle http(s) requests
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Never intercept ad iframe pages, Firebase, Firestore, Google Auth, Google APIs, or internal auth redirects
  if (
    url.pathname.startsWith('/__') ||
    url.pathname.startsWith('/ads/') ||
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit.googleapis.com') ||
    url.hostname.includes('securetoken.googleapis.com') ||
    url.hostname.includes('firebaseapp.com') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('accounts.google.com') ||
    url.hostname.includes('apis.google.com')
  ) {
    return;
  }

  // Cache-First for Google Fonts
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === 'opaque')) {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  // Only handle same-origin app requests below
  if (url.origin !== self.location.origin) return;

  // Never cache Vite dev-server module endpoints
  if (isDevAssetPath(url)) {
    return;
  }

  // Navigation requests: Network-First with Offline App Shell Fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(APP_CACHE);
          return (
            (await cache.match(request)) ||
            (await cache.match('/')) ||
            (await cache.match('/index.html')) ||
            new Response('Offline — please reconnect to load Aetheria Gambit.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain' },
            })
          );
        })
    );
    return;
  }

  // Network-First for app bundles, styles, manifest, and JSON so updates show immediately in browsers
  const isCodeOrManifest = /\.(?:js|mjs|css|html|webmanifest|json)$/i.test(url.pathname);
  if (isCodeOrManifest) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        try {
          const response = await fetch(request, { cache: 'no-cache' });
          if (response && response.ok && response.status === 200) {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          return (
            cached ||
            new Response('', {
              status: 504,
              statusText: 'Offline',
            })
          );
        }
      })
    );
    return;
  }

  // Same-origin media/icon assets: Stale-While-Revalidate
  event.respondWith(
    caches.open(APP_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok && response.status === 200) {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(
          () =>
            cached ||
            new Response('', {
              status: 504,
              statusText: 'Offline',
            })
        );

      return cached || networkPromise;
    })
  );
});

// Background Sync capability (PWABuilder App Capabilities)
self.addEventListener('sync', (event) => {
  if (event.tag === 'aetheria-sync-profile') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
        windowClients.forEach((client) => {
          client.postMessage({ type: 'AETHERIA_BACKGROUND_SYNC' });
        });
      })
    );
  }
});

// Periodic Background Sync capability (PWABuilder App Capabilities)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'aetheria-refresh-app') {
    event.waitUntil(
      caches.open(APP_CACHE).then((cache) =>
        cache.add('/manifest.webmanifest').catch(() => {})
      )
    );
  }
});

// Push Notifications capability (PWABuilder App Capabilities)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Aetheria Gambit',
    body: 'Your opponent made a move in the Sanctum Arena!',
    url: '/?action=online',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        url: parsed.url || payload.url,
      };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl !== '/') {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
