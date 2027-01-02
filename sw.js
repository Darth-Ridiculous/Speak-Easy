// Bump SHELL_VERSION whenever any app shell file changes (they are served cache-first).
const SHELL_VERSION = 'v31';
const SHELL_CACHE = `speakeasy-shell-${SHELL_VERSION}`;
// Kept across shell updates so downloaded words stay available offline.
const PACK_CACHE = 'speakeasy-packs-v1';

const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './assets/styles.css',
  './assets/fonts/text-latin.woff2',
  './assets/fonts/text-cyrillic.woff2',
  './assets/fonts/word-latin.woff2',
  './assets/fonts/word-cyrillic.woff2',
  './assets/js/main.js',
  './assets/js/util.js',
  './assets/js/store.js',
  './assets/js/packs.js',
  './assets/js/srs.js',
  './assets/js/quiz.js',
  './assets/js/speech.js',
  './assets/js/stories.js',
  './assets/js/tune.js',
  './assets/monogram.webp',
  './assets/js/weak.js',
  './assets/js/own.js',
  './assets/js/talk.js',
  './assets/js/today.js',
  './assets/js/games.js',
  './assets/js/goals.js',
  './assets/js/abilities.js',
  './assets/js/mic.js',
  './assets/js/platform.js',
  './assets/js/reminder.js',
  './assets/js/spoken.js',
  './assets/js/report.js',
  './assets/js/count.js',
  './assets/js/quotes.js',
  './assets/js/timer.js',
  './assets/js/views/activity.js',
  './assets/js/views/report.js',
  './assets/js/views/quote.js',
  './assets/js/views/app.js',
  './assets/js/views/dom.js',
  './assets/js/views/art.js',
  './assets/js/views/question.js',
  './assets/js/views/practice.js',
  './assets/js/views/stories.js',
  './assets/js/views/songs.js',
  './assets/js/views/weak.js',
  './assets/js/views/own.js',
  './assets/js/views/speak.js',
  './assets/js/views/test.js',
  './assets/js/views/listen.js',
  './assets/js/views/talk.js',
  './assets/js/views/today.js',
  './assets/js/views/lesson.js',
  './assets/js/views/games.js',
  './assets/js/views/intake.js',
  './assets/js/views/expressions.js',
  './assets/js/views/reminder.js',
  './assets/js/views/backup.js',
  './assets/js/views/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('speakeasy-') && key !== SHELL_CACHE && key !== PACK_CACHE)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone()).catch(() => {});
      return response;
    }
  } catch {
    response = undefined;
  }
  const cached = (await cache.match(request))
    || (fallbackUrl ? await cache.match(fallbackUrl) : undefined);
  return cached || response || Response.error();
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(self.registration.scope)) return;
  const path = request.url.slice(self.registration.scope.length);

  if (path.startsWith('packs/')) {
    event.respondWith(networkFirst(request, PACK_CACHE));
  } else if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, './index.html'));
  } else {
    event.respondWith(cacheFirst(request));
  }
});
