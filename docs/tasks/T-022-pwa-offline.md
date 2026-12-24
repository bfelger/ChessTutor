# T-022 · PWA / offline (optional)

**Size:** S · **Model tier:** small · **Depends on:** T-015 · **Stories:** US-6

## Goal
You can install it to the phone's home screen and it works offline once loaded.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/app-shell.md` (the index.html section)
- `docs/adr/0001-vanilla-esm-no-build.md`

## Files
- **Spec first:** add a short `docs/specs/pwa.md` (cache strategy: stale-while-revalidate
  for `openings/*` and cache-first with a versioned cache name for app files)
- **Create:** `manifest.webmanifest`, `sw.js`, icons in `assets/icons/`, `tests/e2e/pwa.spec.js`
- **Modify:** `index.html`, `src/app.js` (register the service worker; skip it when served from `localhost:4173` in tests)

## Acceptance criteria
- [x] Chrome reports the app as installable (Lighthouse no longer checks this)
- [x] Offline reload in DevTools still shows Home with the openings
- [x] Changing `openings/*.pgn` shows up after at most one reload

## Out of scope
Push notifications, background sync.
