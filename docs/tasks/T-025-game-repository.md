# T-025 · Shared content loader and game repository

**Size:** S · **Model tier:** small · **Depends on:** T-006, T-024 · **Stories:** US-8

## Goal
`createGameRepository` loads `games/` with the same loading code as openings.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/game-repository.md`
- `docs/specs/opening-repository.md` (API and Behavior)
- `src/core/opening-repository.js`

## Files
- **Create:** `src/core/content-loader.js`, `src/core/game-repository.js`,
  `tests/core/content-loader.test.js`, `tests/core/game-repository.test.js`
- **Modify:** `src/core/opening-repository.js` (use the loader, re-export `ManifestError`)
- **Don't touch:** `tests/core/opening-repository.test.js`, `src/app.js`, everything else

## Tests first
`specs/game-repository.md` TC-CL1…TC-CL3, then TC-GR1…TC-GR4. Use the fixtures in
`tests/fixtures/games/` with an in-memory `fetchText`.

## Acceptance criteria
- [ ] The existing opening-repository tests pass **unedited**
- [ ] Fetching and manifest checks exist only in `content-loader.js`
- [ ] `npm test` is green
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
Wiring into `app.js` (T-028), caching, and lazy loading.

## Notes / gotchas
- All file requests must start before any is awaited (opening-repository TC-8).
