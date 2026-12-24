# Spec: app shell (entry, router, settings, layout)

**Files:** `index.html`, `src/app.js`, `src/ui/router.js`, `src/ui/settings.js`, `src/ui/dom.js`, `styles/base.css`, `styles/views.css`
**Tests:** `tests/ui/router.test.js`, `tests/ui/settings.test.js` (node), `tests/e2e/shell.spec.js`
**Task:** T-015 · **Stories:** US-6

## index.html
- Contains `<header class="app-header">` (title and nav), `<main id="view">`, and
  `<div id="toast" role="status" aria-live="polite">`.
- Loads `styles/*.css` and `<script type="module" src="src/app.js">`.
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- Nav links: Openings `#/`, Identify `#/identify`, Games `#/games` (T-028), Progress `#/progress`, and an
  **Advanced** toggle switch.

## Router (`src/ui/router.js`)
```js
export function parseHash(hash: string): {name:string, params:Record<string,string>}; // pure
export function createRouter({ routes, onRoute, win = window }): {start(), navigate(path), current()};
```
| Hash | name | params |
|---|---|---|
| `''`, `#/` | `home` | |
| `#/learn/:id` | `learn` | `id` |
| `#/practice/:id` | `practice` | `id` |
| `#/identify` and `#/identify/explore` | `identify` | `tab: 'quiz'|'explore'` |
| `#/progress` | `progress` | |
| `#/games` (T-028) | `games` | |
| `#/game/:id` (T-028) | `game` | `id` |
| `#/guess/:id` (T-036) | `guess` | `id` |
| anything else | `not-found` | `hash` |

Router test cases (node, `parseHash` only): **TC-R1** each row above; **TC-R2** a
trailing slash is ignored; **TC-R3** URI-encoded ids are decoded.

## Settings (`src/ui/settings.js`)
```js
export const SETTINGS_KEY = 'chesstutor.v1.settings';
export const DEFAULTS = { advanced:false, opponentDelayMs:450, showCoordinates:true, autoFlip:true, quizPlies:'auto' };
export function createSettings(storage: KV): { get(), set(patch), subscribe(cb) → unsubscribe };
```
Test cases: **TC-S1** unknown or invalid stored keys are dropped and defaults are filled
in; **TC-S2** `set` persists and notifies subscribers.

## View lifecycle
Every view module exports:
```js
export function mount(container: HTMLElement, ctx: AppContext, params): () => void; // returns unmount
```
`AppContext = { repo, index, progress, settings, router, toast(msg), loadErrors, games, gameErrors }`
(`loadErrors` is the `errors` array from `repo.loadAll()`; Home lists it).
`games` is the `GameRepository` and `gameErrors` its `LoadError[]`; Games lists them (T-028).
`app.js` unmounts the previous view before mounting the next one. Views must remove
every listener and timer when unmounted.

## `app.js` startup {#startup}
1. `storage = createSafeStorage(tryLocalStorage())`. If it's degraded, toast "Progress
   won't be saved (storage unavailable)".
2. `repo.loadAll()`. If there's a ManifestError, show a full-page error. If individual
   files fail, show a toast and list them on Home.
3. Build the index, progress store and settings, then start the router.

**Games (T-028):** `games.loadAll()` starts in parallel with step 2 and is awaited before the
router starts. It never stops startup and shows no toast. If it rejects, `gameErrors` is
`[{file:'manifest.json', errors:[{code:'manifest', message}]}]`.

## Layout {#layout}
- CSS custom properties live in `base.css`: colors (with a `prefers-color-scheme: dark` variant), spacing, and `--board-max`.
- **Mobile (< 768px):** a single column with the board first (full width minus a 12px
  gutter) and the side panel below. Controls sit in a sticky bottom bar with touch
  targets of at least 44px.
- **Desktop (≥ 768px):** a grid `[board minmax(320px, min(80vh, 640px))] [panel 1fr, max 420px]`.
- The page must not scroll horizontally at 320px width or wider.
- Only `html` may set `overflow-x: hidden`. On `body` it creates a second scroll container,
  which stops the sticky control bar from sticking.

## E2E (`tests/e2e/shell.spec.js`)
- **TC-E1** Loading `/` shows the Home list from the fixture manifest.
- **TC-E2** Each nav link changes the hash and mounts the right view (check a
  `data-view="…"` attribute on the view root).
- **TC-E3** The Advanced toggle persists across reloads.
- **TC-E4** No horizontal overflow at 320, 375, 768 and 1280 px widths.
- **TC-E5** On a 412×700 screen, Learn and Game are taller than the screen, and the control bar
  sits at the bottom edge without scrolling (in `tests/e2e/games.spec.js`).

E2E tests serve `tests/e2e/fixture-site/` or override `openings/` through Playwright
route interception, so the tests don't depend on real content.
