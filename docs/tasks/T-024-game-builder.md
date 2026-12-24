# T-024 · Shared position tree and game builder

**Size:** M · **Model tier:** mid · **Depends on:** T-005 · **Stories:** US-8

## Goal
`buildGameFromText` turns an annotated game PGN into a validated `Game`, using the same
move-replay code as openings.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/game-builder.md` (Position tree and Game builder; skip CLI)
- `docs/specs/game-format.md` (Headers and Movetext)
- `docs/specs/opening-builder.md` (API and Rules)
- `src/core/opening-builder.js`

## Files
- **Create:** `src/core/position-tree.js`, `src/core/game-builder.js`,
  `tests/core/position-tree.test.js`, `tests/core/game-builder.test.js`, `tests/fixtures/games/*.pgn`
- **Modify:** `src/core/opening-builder.js` (use the shared module)
- **Don't touch:** `tests/core/opening-builder.test.js`, everything else

## Tests first
`specs/game-builder.md` TC-PT1…TC-PT4, then TC-G1…TC-G11.

## Acceptance criteria
- [ ] The existing opening-builder tests pass **unedited**
- [ ] Move replay exists only in `position-tree.js`
- [ ] `npm test` and `npm run validate` are green
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
Loading files, the CLI, UI, and real game content.

## Notes / gotchas
- Do the refactor first with the existing tests green, then add the game builder.
- Keep fixtures short (under 10 moves). Include one with a variation and one with an
  `OpeningId` of `italian-game`; T-025 and T-028 reuse them.
