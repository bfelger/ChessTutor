# T-026 · Validate games CLI and the Opera Game

**Size:** S · **Model tier:** small, **and a human reviews the notes** · **Depends on:** T-024 · **Stories:** US-8

## Goal
`npm run validate` also checks `games/`, which holds its first game.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/game-builder.md#cli`
- `docs/specs/opening-builder.md#cli`
- `docs/specs/game-format.md`
- `scripts/validate-openings.js`

## Files
- **Create:** `scripts/validate-games.js`, `tests/core/validate-games.test.js`,
  `games/manifest.json`, `games/opera-game.pgn` (exactly the example in `game-format.md`)
- **Modify:** `package.json` (the `validate` script), `CLAUDE.md` (the `npm run validate` row only)
- **Don't touch:** `scripts/validate-openings.js`, `src/**`

## Tests first
`specs/game-builder.md` TC-GV1…TC-GV5.

## Acceptance criteria
- [ ] `npm run validate` prints both summaries, with 0 errors, and exits 0
- [ ] An error in either directory makes `npm run validate` exit non-zero
- [ ] `npm test` is green
- [ ] A human has checked the Opera Game's score against two sources and approved the notes
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
More games (T-030, T-031). Rewriting the example's notes: report problems instead.
