// Spec: docs/specs/pwa.md
const VERSION = 'v7';
const APP_CACHE = `chess-tutor-app-${VERSION}`;
const OPENINGS_CACHE = 'chess-tutor-openings';

const APP_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'styles/base.css',
  'styles/board.css',
  'styles/views.css',
  'vendor/chess.js',
  'src/app.js',
  'src/core/chess-adapter.js',
  'src/core/content-loader.js',
  'src/core/game-builder.js',
  'src/core/game-repository.js',
  'src/core/guess-data.js',
  'src/core/guess-session.js',
  'src/core/identifier.js',
  'src/core/learn-session.js',
  'src/core/opening-builder.js',
  'src/core/opening-repository.js',
  'src/core/pgn-parser.js',
  'src/core/pgn-tokenizer.js',
  'src/core/position-tree.js',
  'src/core/practice-session.js',
  'src/core/progress.js',
  'src/core/quiz.js',
  'src/core/storage.js',
  'src/core/tree.js',
  'src/ui/dom.js',
  'src/ui/nag.js',
  'src/ui/router.js',
  'src/ui/settings.js',
  'src/ui/board/board-input.js',
  'src/ui/board/board-view.js',
  'src/ui/board/geometry.js',
  'src/ui/board/legal-dests.js',
  'src/ui/board/move-entry.js',
  'src/ui/views/game-view.js',
  'src/ui/views/games-view.js',
  'src/ui/views/guess-view.js',
  'src/ui/views/home-view.js',
  'src/ui/views/identify-view.js',
  'src/ui/views/learn-view.js',
  'src/ui/views/line-player.js',
  'src/ui/views/practice-view.js',
  'src/ui/views/progress-view.js',
  ...['b', 'w'].flatMap((c) => ['B', 'K', 'N', 'P', 'Q', 'R'].map((p) => `assets/pieces/${c}${p}.svg`)),
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png',
];

// Skip the browser's HTTP cache, so a new version never stores old copies of its files.
async function precacheApp() {
  const cache = await caches.open(APP_CACHE);
  await cache.addAll(APP_FILES.map((file) => new Request(file, { cache: 'reload' })));
}

// The first visit loads the openings and games before this worker takes over, so fetch them
// here too. A failure must not stop the install: they are cached on a later visit instead.
async function precacheContent(folder, key) {
  try {
    const cache = await caches.open(OPENINGS_CACHE);
    const manifestUrl = `${folder}/manifest.json`;
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!res.ok) return;
    const entries = (await res.clone().json())[key];
    await cache.put(manifestUrl, res);
    await Promise.allSettled(
      entries.map(({ file }) => cache.add(new Request(`${folder}/${file}`, { cache: 'no-cache' }))),
    );
  } catch {
    // Offline or a bad manifest.
  }
}

// Optional: without it, guessing accepts only the moves that were played.
async function precacheGuessData() {
  try {
    const cache = await caches.open(OPENINGS_CACHE);
    await cache.add(new Request('games/guess-moves.json', { cache: 'no-cache' }));
  } catch {
    // Offline or no such file.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      precacheApp(),
      precacheContent('openings', 'openings'),
      precacheContent('games', 'games'),
      precacheGuessData(),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('chess-tutor-') && k !== APP_CACHE && k !== OPENINGS_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

async function staleWhileRevalidate(event) {
  const { request } = event;
  const cache = await caches.open(OPENINGS_CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request, { cache: 'no-cache' })
    .then(async (res) => {
      if (res.ok) await cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  event.waitUntil(refresh); // keep the worker alive until the new copy is stored
  if (cached) return cached;
  return (await refresh) || Response.error();
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: APP_CACHE });
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) (await caches.open(APP_CACHE)).put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes('/openings/') || url.pathname.includes('/games/')) {
    event.respondWith(staleWhileRevalidate(event));
  } else if (request.mode === 'navigate') {
    event.respondWith(
      cacheFirst(new Request(new URL('index.html', self.location.href))).catch(() => cacheFirst(request)),
    );
  } else {
    event.respondWith(cacheFirst(request));
  }
});
