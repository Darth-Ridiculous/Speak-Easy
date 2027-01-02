// Bump SHELL_VERSION whenever any app shell file changes (they are served cache-first).
const SHELL_VERSION = 'v39';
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
  './assets/js/version.js',
  './assets/js/crash.js',
  './assets/js/views/crash.js',
  './assets/js/util.js',
  './assets/js/store.js',
  './assets/js/packs.js',
  './assets/js/languages.js',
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

/** The files a language list names: index.json names each pack.json, which names the rest. */
function namedFiles(url, data) {
  const paths = url.endsWith('/packs/index.json')
    ? data.packs.map((entry) => `../${entry.path}`)
    : Object.values(data).flat().filter((v) => typeof v === 'string' && /^[\w./-]+\.json$/.test(v));
  return paths.map((path) => new URL(path, url).href);
}

const isPackList = (url) => url.endsWith('/pack.json');

/** True if the device holds words of this language, not only its pack.json: it was opened before. */
async function hasWords(packUrl, cache) {
  const folder = new URL('./', packUrl).href;
  return (await cache.keys()).some(({ url }) => url !== packUrl && url.startsWith(folder));
}

/**
 * Downloads a word file and keeps it. A list is kept only after every file it names,
 * so what is saved can always be opened without waiting for the network.
 *
 * Languages are downloaded when a learner opens them, so a pack.json has two exceptions:
 * - With no words saved there is nothing to open yet. It is kept by itself, for its name and colour.
 * - With words saved but the language not in use, a list that names new files is left for the
 *   next time the language is opened. Until then the old list and its files stay together.
 */
async function refresh(url, cache, inUse = false) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) return response;
  if (url.endsWith('/packs/index.json') || (isPackList(url) && await hasWords(url, cache))) {
    for (const file of namedFiles(url, await response.clone().json())) {
      if (await cache.match(file)) continue;
      if (isPackList(url) && !inUse) return response;
      if (!(await refresh(file, cache)).ok) throw new Error(`Missing: ${file}`);
    }
  }
  await cache.put(url, response.clone());
  return response;
}

/** Word files come from the device at once. Newer ones are fetched meanwhile, for the next opening. */
async function savedFirst(event) {
  const { url, headers } = event.request;
  const cache = await caches.open(PACK_CACHE);
  const cached = await cache.match(url);
  if (cached) {
    const inUse = headers.get('X-Language') === 'open';
    // Opened for the first time: the page is about to fetch the files this very list names.
    if (inUse && !await hasWords(url, cache)) return cached;
    event.waitUntil(refresh(url, cache, inUse).catch(() => {}));
    return cached;
  }
  const response = await fetch(event.request);
  if (response.ok) await cache.put(url, response.clone()).catch(() => {});
  return response;
}

async function cacheFirst(request, key = request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(key);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(key, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(self.registration.scope)) return;
  const path = request.url.slice(self.registration.scope.length).split(/[?#]/)[0];

  if (path.startsWith('packs/')) {
    event.respondWith(savedFirst(event));
  } else if (request.mode === 'navigate') {
    // The page comes from the same version as its scripts. Other addresses are not the app.
    if (path === '' || path === 'index.html') event.respondWith(cacheFirst(request, './index.html'));
  } else {
    event.respondWith(cacheFirst(request));
  }
});
