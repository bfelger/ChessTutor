# T-035 · Script that prepares the guess answers

**Size:** M · **Model tier:** large · **Depends on:** T-032, T-034 · **Stories:** US-9

## Goal
`npm run guess-data` uses the local Stockfish to work out the good and better moves for every
guess, and `npm run validate` notices when they no longer match a game.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/guess.md` (*Answer data*, *Making the data* and the script's test cases)
- `docs/specs/analysis.md` (Scores, Engine, Evaluating many positions, CLI)
- `docs/specs/game-builder.md#cli`
- `docs/adr/0009-precomputed-guess-answers.md`

## Files
- **Create:** `scripts/guess-data.js`, `scripts/analysis/guess-moves.js`, `tests/scripts/guess-moves.test.js`,
  `tests/scripts/guess-data.test.js`
- **Modify:** `scripts/validate-games.js`, `tests/core/validate-games.test.js`, `package.json` (one script),
  `scripts/analyze.js` (only to export helpers both scripts need), `tests/helpers/fake-uci.js` if needed,
  `CLAUDE.md` (one row in Commands)
- **Don't touch:** `src/**`, `games/**`

## Tests first
TC-GM1…TC-GM7.

## Acceptance criteria
- [x] All tests pass without Stockfish installed
- [x] With Stockfish, all ten games finish, a second run gives an identical file, and no engine is left running
- [x] The report gives the run time and the list of challenges found. Don't commit the data file (T-037)
- [x] Definition of done in `docs/conventions.md#definition-of-done`

## Notes / gotchas
- The first pass is about 9,000 positions at depth 12, so write the cache as `evaluate.js` does.
- Kasparov 26. Qxd4+ must **not** become a challenge: it is the only good move, but the score before
  it looks 6 points better than after it. Comparing positions *after* each move avoids this.
