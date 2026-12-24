# Spec: PWA / offline

**Files:** `manifest.webmanifest`, `sw.js`, `assets/icons/*`, `index.html`, `src/app.js`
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
  They are precached on `install`. Bump `VERSION` in `sw.js` to ship app changes;
  `activate` deletes every `chess-tutor-*` cache that is not current.
- **Openings** (`openings/*`, i.e. `.pgn` and `manifest.json`): **stale-while-revalidate**
  in `chess-tutor-openings`. Serve the cached copy immediately and refresh it in the
  background, so an edit shows up after at most one reload. If nothing is cached,
  go to the network.
- Only same-origin `GET` requests are handled. Navigations fall back to cached
  `index.html` when offline.
- `install` calls `skipWaiting()` and `activate` calls `clients.claim()`.

- **Games** (`games/*`, T-028): handled exactly like openings, in the same `chess-tutor-openings` cache.

## Registration (`src/app.js`)
- Register `sw.js` only when `'serviceWorker' in navigator`.
- Skip registration on `localhost:4173` (the Playwright server) so tests never see cached files.
- A registration failure is ignored (the app works without it).

## Test cases
- **TC-P1** (manual) Lighthouse "installable" passes.
- **TC-P2** (manual) Load once, go offline in DevTools, reload: Home still lists the openings.
- **TC-P3** (manual) Edit `openings/*.pgn`, reload twice at most: the change appears.
- **TC-P4** (manual) On `localhost:4173` no service worker is registered (DevTools > Application).
