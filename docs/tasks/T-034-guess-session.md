# T-034 · Guess-the-move session and answer data

**Size:** M · **Model tier:** mid · **Depends on:** T-025 · **Stories:** US-9

## Goal
The core can run a "Guess the move" session for any game, with or without prepared answers.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/guess.md` (up to and including *Session*, and its test cases)
- `docs/specs/game-builder.md#game-builder` and `docs/specs/game-repository.md`
- `docs/specs/trainer.md#practice-session` (the style to follow: `StateError`, `submit`, hints)

## Files
- **Create:** `src/core/guess-session.js`, `src/core/guess-data.js`, `tests/core/guess-session.test.js`,
  `tests/core/guess-data.test.js`, `tests/fixtures/games/guess-white.pgn`, `tests/fixtures/games/guess-black.pgn`
- **Modify:** `src/core/game-builder.js` (`guessFrom`), `src/core/game-repository.js` (`guessEntries`), `sw.js` (list the new files),
  `tests/core/game-builder.test.js`, `tests/core/game-repository.test.js`
- **Don't touch:** `src/ui/**`, `src/core/practice-session.js`, `tests/fixtures/games/manifest.json`

## Tests first
`specs/guess.md` TC-GD1…GD3 and TC-GS1…GS10, `specs/game-builder.md` TC-G13, `specs/game-repository.md` TC-GR5.

## Acceptance criteria
- [x] All listed tests pass, and existing tests pass without edits to their expectations
- [x] Nothing in `src/core/` uses the DOM, timers or `fetch`
- [x] The app still starts normally with no `games/guess-moves.json`
- [x] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
The script (T-035), the screen and caching the data file (T-036), real answer data (T-037).

## Notes / gotchas
- Write the fixtures' answer data inline in the tests. The fixtures need a forced move, a challenge
  position and `GuessFrom` below 6, so keep them short.
