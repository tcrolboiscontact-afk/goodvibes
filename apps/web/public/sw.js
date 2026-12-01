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
