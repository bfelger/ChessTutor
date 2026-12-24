# Spec: game-repository (+ shared content loader)

**Files:** `src/core/content-loader.js`, `src/core/game-repository.js` · **Task:** T-025
**Tests:** `tests/core/content-loader.test.js`, `tests/core/game-repository.test.js`
**Depends on:** `specs/game-builder.md` (`buildGameFromText`), `specs/opening-repository.md`

## Purpose
Load `games/` the way `opening-repository` loads `openings/`. The manifest and file
loading moves to a shared module that both repositories use.

## Content loader {#content-loader}

```js
export class ManifestError extends Error {}   // moved here; opening-repository re-exports it
export async function loadContent({ fetchText, baseUrl, listKey, build }):
  { items: {file:string, item:{id:string}}[], errors: LoadError[] };
//   listKey: the manifest's array name: 'openings' | 'games'
//   build(text): {ok:true, item} | {ok:false, errors}
```
- Has all the loading behavior in `specs/opening-repository.md#behavior`: parallel fetches,
  manifest order, `fetch` and `duplicate-id` LoadErrors, and rejecting with `ManifestError`.
- Holds no state. Each repository keeps its own and replaces it only after a successful load.
- `createRepository` keeps its exact API and messages. **The existing opening-repository
  tests pass without edits.**

Test cases:
- **TC-CL1** Two valid files → items in manifest order, whichever fetch finishes first.
- **TC-CL2** A manifest without the `listKey` array → rejects with `ManifestError`, and the message names the key.
- **TC-CL3** One failed fetch, one failed build and one duplicate id → three LoadErrors with the right codes; valid files still load.

## Game repository

```js
/** @typedef {Omit<Game,'root'|'headers'|'description'> & {file:string}} GameSummary */
export function createGameRepository({ fetchText, baseUrl = 'games/' }): GameRepository;

// GameRepository:
//   loadAll(): Promise<{ games: Game[], errors: LoadError[] }>
//   list(): GameSummary[]              manifest order; [] before loadAll
//   get(id): Game | null
//   byOpening(openingId): GameSummary[]  manifest order; [] if none
//   guessEntries(id): GuessEntry[] | null   from guess-moves.json (specs/guess.md#data, T-034)
```

Test cases:
- **TC-GR1** Two valid files → 2 games in manifest order; `list()` has the summary fields and no `root`.
- **TC-GR2** `get` returns the game, or null for an unknown id.
- **TC-GR3** `byOpening('italian-game')` returns only matching games; games without an `OpeningId` never match.
- **TC-GR4** Before `loadAll`, and after a first `loadAll` that rejects, `list()` is `[]` and `get()` is null.
  (A rejected reload keeps the games already loaded, as in `opening-repository`.)
- **TC-GR5** `loadAll` also reads `guess-moves.json`, in parallel. If it is missing or invalid, the games
  still load, no LoadError is added, and `guessEntries` is null. An unknown id also gives null.

## Browser wiring
See `specs/app-shell.md#startup`. A game loading problem never stops the app.

## Out of scope
Lazy loading. Every game is fetched at startup, which is fine for a small set. Revisit it
if the collection grows past about 50 games.
