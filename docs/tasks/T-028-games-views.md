# T-028 · Games list and game view

**Size:** M · **Model tier:** mid · **Depends on:** T-025, T-026, T-027 · **Stories:** US-8, US-6

## Goal
A Games link in the header opens the list of famous games, and each one can be stepped
through with its commentary.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#games`, `#game` and `#line-player`
- `docs/specs/app-shell.md` (Router, View lifecycle, Startup)
- `docs/specs/game-repository.md` (the Game repository API block)
- `docs/specs/pwa.md#service-worker`

## Files
- **Create:** `src/ui/views/games-view.js`, `src/ui/views/game-view.js`,
  `tests/e2e/games.spec.js`, `tests/fixtures/games/manifest.json`
- **Modify:** `src/app.js`, `src/ui/router.js`, `index.html`, `styles/views.css`, `sw.js`,
  `src/ui/views/line-player.js` (only to finish `mainLineReturn`), `tests/ui/router.test.js`
- **Don't touch:** `src/core/**`, the other views

## Tests first
Router TC-R1 for the two new rows (node), then TC-GL1…TC-GL3 and TC-GW1…TC-GW6 (E2E).

## Acceptance criteria
- [ ] All tests pass on desktop and mobile, including the existing suites
- [ ] The app starts normally when `games/manifest.json` is missing
- [ ] No horizontal overflow at 320px with the fourth nav link (shell TC-E4)
- [ ] `sw.js` lists every new `src/` file from T-024, T-025, T-027 and this task, and `VERSION` is bumped
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
Links between games and openings (T-029), search, filters, and "guess the move".

## Notes / gotchas
- E2E: intercept `**/games/*` and serve `tests/fixtures/games/`, the way `learn.spec.js`
  does for openings. Never test against the real `games/`.
- Until `VERSION` is bumped, installed copies keep running the old app files.
