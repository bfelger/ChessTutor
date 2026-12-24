# Spec: PWA / offline

**Files:** `manifest.webmanifest`, `sw.js`, `assets/icons/*`, `index.html`, `src/app.js`
**Tests:** `tests/e2e/pwa.spec.js`
**Task:** T-022 · **Stories:** US-6

## Manifest
`manifest.webmanifest` (linked from `index.html` with `<link rel="manifest">`):
`name`/`short_name` "Chess Tutor", `start_url` `./`, `scope` `./`, `display` `standalone`,
`background_color` and `theme_color`, and icons 192x192 and 512x512 PNG (plus a
`maskable` 512). `index.html` also has `<meta name="theme-color">` and an
`apple-touch-icon`.

## Service worker (`sw.js`, served from the site root so its scope covers the app) {#service-worker}
- **App files** (`index.html`, `styles/*`, `src/**`, `vendor/chess.js`, `assets/**`,
  manifest, icons): **cache-first** in a versioned cache named `chess-tutor-app-vN`.
  They are precached on `install`, bypassing the browser's HTTP cache. The published `sw.js` gets the commit as its
  `VERSION` (ADR-0008); bump it by hand only if you host the app another way.
  `activate` deletes every `chess-tutor-*` cache that is not current.
- **Openings** (`openings/*`, i.e. `.pgn` and `manifest.json`): **stale-while-revalidate**
  in `chess-tutor-openings`. Serve the cached copy immediately and refresh it in the
  background, so an edit shows up after at most one reload. If nothing is cached,
  go to the network. The refresh revalidates with the server (`cache: 'no-cache'`).
- **First visit:** the page loads its openings and games before the worker takes over, so
  `install` also caches both manifests, every file they list, and `games/guess-moves.json` (T-036). The app then works
  offline after one visit. A failure here never stops the install.
- Only same-origin `GET` requests are handled. Navigations fall back to cached
  `index.html` when offline.
- `install` calls `skipWaiting()` and `activate` calls `clients.claim()`.

- **Games** (`games/*`, T-028): handled exactly like openings, in the same `chess-tutor-openings` cache.

## Registration (`src/app.js`)
- Register `sw.js` only when `'serviceWorker' in navigator`.
- Skip registration on `localhost:4173` (the Playwright server) so tests never see cached files.
- A registration failure is ignored (the app works without it).

## Test cases
- **TC-P1** Chrome reports no manifest or installability errors. (Lighthouse dropped its
  PWA checks in version 12.)
- **TC-P2** Load once, go offline, reload: Home lists the openings, and Learn and Games work.
- **TC-P3** With an outdated opening in the cache, the first reload may show it; the next shows the new one.
- **TC-P4** On `localhost:4173` the app registers no service worker. (The other tests register it themselves.)
- **TC-P5** After one visit, every file in `src/` and `styles/`, `vendor/chess.js`, and every opening and game is cached.
