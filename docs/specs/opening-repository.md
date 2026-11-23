# Spec: opening-repository

**File:** `src/core/opening-repository.js` · **Tests:** `tests/core/opening-repository.test.js` · **Task:** T-006
**Depends on:** `specs/opening-builder.md` (`buildOpeningFromText`), manifest format in `specs/opening-format.md#files`

## Purpose
Load the manifest and every opening file through an injected `fetchText`. Broken files
are reported, and the rest still load.

## API

```js
/** @typedef {{id:string, name:string, eco:string|null, side:'white'|'black', file:string}} OpeningSummary
 *  @typedef {{file:string, errors:BuildError[]}} LoadError */

export function createRepository({ fetchText, baseUrl = 'openings/' }): Repository;
// fetchText(url: string): Promise<string>   (rejects on network/404)

// Repository:
//   loadAll(): Promise<{ openings: Opening[], errors: LoadError[] }>
//       fetches baseUrl+'manifest.json', then all files IN PARALLEL; keeps manifest order
//   list(): OpeningSummary[]           (after loadAll; [] before)
//   get(id): Opening | null
//   bySide(side): Opening[]
```

## Behavior
- Manifest fetch fails or is malformed JSON → `loadAll` **rejects** with `ManifestError`
  (the app can't start without it).
- A single file fetch fails → a `LoadError` with code `fetch`; other files still load.
- A file that fails to build → a `LoadError` carrying the builder's errors.
- A duplicate `Id` → the second one is rejected with a `LoadError` with code `duplicate-id`.
- Calling `loadAll` twice reloads and replaces the earlier state.
- If a reload rejects with `ManifestError`, the earlier state is kept unchanged.

## Browser wiring (in `src/app.js`, not here)
```js
const fetchText = url => fetch(url).then(r => r.ok ? r.text() : Promise.reject(new Error(r.status)));
```
In Node tests, use a fake `fetchText` backed by an in-memory object map, or by `fs` reads
of `tests/fixtures/repo/`.

## Test cases
- **TC-1** Two valid files → 2 openings in manifest order; `list()` summaries are correct.
- **TC-2** `get('italian-game')` returns the opening; an unknown id → null.
- **TC-3** One file 404s → 1 opening and 1 LoadError (`fetch`).
- **TC-4** One file has an illegal move → that file is in `errors` with the builder errors.
- **TC-5** Duplicate Id → the second one is in errors (`duplicate-id`).
- **TC-6** Manifest missing → rejects with `ManifestError`.
- **TC-7** `bySide('black')` filters correctly.
- **TC-8** Fetches happen in parallel: a fake `fetchText` records call order before
  resolving, and all file URLs are requested before any resolves.

## Out of scope
Caching and service workers (T-022), indexing.
