// Offline shell for TGG World.
//
// The game is static files, so a service worker is the whole "backend": it keeps
// one versioned cache of the shell and serves it when the network is gone.
// __TGG_VERSION__ is replaced at build time, so every build publishes a new
// worker, which installs a new cache and deletes the previous one. That is what
// stops a stale bundle from being served after an update.

const VERSION = '__TGG_VERSION__';
const CACHE = `tgg-world-${VERSION}`;
const SHELL = [
  './',
  './index.html',
  './game.js',
  './career.js',
  './profile.js',
  './character-studio.js',
  './style.css',
  './manifest.webmanifest',
  './icon.svg',
  './icon-maskable.svg',
  './graphics-studio.html',
  './graphics-studio.css',
  './graphics-studio.js',
  './cargo-mission.html',
  './cargo-mission.css',
  './cargo-mission-game.js',
  './the-room.html',
  './the-room.css',
  './the-room-game.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'tgg-skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // A launch must work with no network: prefer the network for freshness, fall
  // back to the cached shell.
  //
  // Only this game's own pages may be answered from this cache. The worker is
  // registered from the site root, so its scope also covers the Creative
  // Universe portal at `/world/` (and `/tggm/world/` live). The old handler
  // answered EVERY navigation with the cached game shell, which is why a
  // returning player who opened `/world/` was shown this page instead of the
  // portal, and why fixed pages could look unchanged after a deploy.
  if (request.mode === 'navigate') {
    const page = (() => {
      try {
        return new URL(request.url).pathname.split('/').pop() || 'index.html';
      } catch {
        return '';
      }
    })();
    const ownPages = ['', 'index.html', 'cargo-mission.html', 'the-room.html', 'graphics-studio.html', 'screens.html'];
    if (!ownPages.includes(page)) return;
    event.respondWith(
      fetch(request).catch(() => caches.match(request).then((hit) => hit ?? caches.match('./index.html').then((fallback) => fallback ?? caches.match('./')))),
    );
    return;
  }

  // Assets: cache first, then fill the cache on the way through.
  event.respondWith(
    caches.match(request).then((hit) => {
      if (hit) return hit;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
