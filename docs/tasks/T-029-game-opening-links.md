# T-029 · Link games and openings

**Size:** S · **Model tier:** small · **Depends on:** T-028 · **Stories:** US-8, US-2

## Goal
You can go from an opening to famous games that used it, and from a game to its opening.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#game-links`
- `docs/specs/game-repository.md` (the Game repository API block)
- `src/ui/views/learn-view.js`, `src/ui/views/game-view.js`

## Files
- **Modify:** `src/ui/views/learn-view.js`, `src/ui/views/game-view.js`, `styles/views.css`,
  `sw.js` (bump `VERSION`), `tests/e2e/games.spec.js`
- **Don't touch:** `src/core/**`, `src/ui/views/line-player.js`

## Tests first
`specs/ui-views.md` TC-LK1…TC-LK3.

## Acceptance criteria
- [ ] All tests pass on desktop and mobile
- [ ] Learn is unchanged for openings with no games
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
Links from Home, Practice or Identify.
