/* global self, caches */
/*
 * Service worker de Goodvibes : volontairement minimal.
 *
 * - Il ne met en cache QUE la page de repli hors connexion (offline.html).
 * - Il n'intercepte que les ouvertures de page (navigations) du site, et laisse toujours
 *   passer le réseau en premier : aucune page, aucun script, aucune donnée de jeu n'est servie
 *   depuis un cache. Une mise à jour du site est donc visible dès la prochaine ouverture.
 * - Il ne touche jamais à /api/ (comptes, connexion Google, photos), ni à /socket.io/ (le jeu
 *   en temps réel), ni aux autres domaines (Apple Music, Google, Deezer).
 *
 * Changer VERSION remplace le cache de repli chez tout le monde.
 */
const VERSION = 'v1';
const CACHE = `goodvibes-repli-${VERSION}`;
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

function isBypassed(url) {
  return (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/socket.io/')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Tout ce qui n'est pas une ouverture de page part directement au réseau, sans passer ici.
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  if (isBypassed(new URL(request.url))) return;

  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(request);
      } catch {
        const cached = await caches.match(OFFLINE_URL);
        return cached ?? Response.error();
      }
    })(),
  );
});

/*
 * Notifications (Web Push, 02/12/2026) : partie en ligne de nouveau disponible, invitation
 * d'un ami. Le message vient du serveur Goodvibes ; au toucher, on ouvre (ou on rouvre) la page.
 */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === 'string' ? data.title : 'Goodvibes';
  const url = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === 'string' ? data.body : '',
      tag: typeof data.tag === 'string' ? data.tag : undefined,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of windows) {
        if (w.url.startsWith(self.location.origin) && 'focus' in w) {
          await w.focus();
          if ('navigate' in w) await w.navigate(url).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
