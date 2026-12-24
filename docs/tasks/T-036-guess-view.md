# T-036 · Guess-the-move screen

**Size:** L · **Model tier:** large · **Depends on:** T-028, T-034 · **Stories:** US-9, US-6

## Goal
You can play through a famous game guessing the moves, with "Can you beat the Grandmaster's move?"
challenges, on desktop and phone.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#guess`, `#practice` and `#a11y-wiring`
- `docs/specs/guess.md#session`
- `docs/specs/app-shell.md` (Router, View lifecycle)
- `docs/specs/pwa.md#service-worker`

## Files
- **Create:** `src/ui/views/guess-view.js`, `tests/e2e/guess.spec.js`, `tests/fixtures/games/guess-moves.json`
- **Modify:** `src/app.js`, `src/ui/router.js`, `src/ui/views/games-view.js`, `src/ui/views/game-view.js`,
  `styles/views.css`, `sw.js`, `tests/ui/router.test.js`, `tests/fixtures/games/manifest.json`,
  `tests/e2e/games.spec.js` (only if the longer fixture list needs it), `tests/e2e/pwa.spec.js` (TC-P5)
- **Don't touch:** `src/core/**`, the other views

## Tests first
The router row, then TC-GU1…TC-GU10.

## Acceptance criteria
- [ ] All tests pass on desktop and mobile, including the existing suites
- [ ] No horizontal overflow at 320px
- [ ] `sw.js` lists the new `src/` files and caches `games/guess-moves.json` on the first visit. If that file is missing, the install still works
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Notes / gotchas
- Look at how Practice cancels its timer when the view closes (TC-GU10).
