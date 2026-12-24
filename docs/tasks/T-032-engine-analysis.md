# T-032 · Engine analysis tool

**Size:** L · **Model tier:** large · **Depends on:** T-024, T-026 · **Stories:** US-5, US-8

## Goal
`npm run analyze` uses a local Stockfish to list doubtful moves, marks and claims in our
openings and games.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/analysis.md`
- `docs/specs/chess-adapter.md` (the API)
- `src/core/tree.js`
- `scripts/validate-games.js` (for output style and manifest handling)

## Files
- **Create:** `scripts/analyze.js`, `scripts/analysis/uci-engine.js`, `scripts/analysis/evaluate.js`,
  `scripts/analysis/checks.js`, `tests/scripts/*.test.js` (the four in the spec), `tests/helpers/fake-uci.js`
- **Modify:** `package.json` (the `analyze` script), `.gitignore` (`.analysis-cache.json`),
  `CLAUDE.md` (add an `npm run analyze` row to the Commands table only)
- **Don't touch:** `src/**`, `openings/**`, `games/**`, `scripts/validate-*.js`

## Tests first
`specs/analysis.md`, in this order: TC-CK1…TC-CK9, TC-EN1…TC-EN4, TC-EV1…TC-EV4, TC-AN1…TC-AN5.

## Acceptance criteria
- [ ] `npm test` is green on a machine **without** Stockfish
- [ ] No new npm dependencies
- [ ] With Stockfish installed, a full run finishes and names the engine version and depth
- [ ] Two full runs with `--no-cache`, one with `--jobs 1`, give identical stdout
- [ ] No engine process is left after success, an error, or Ctrl+C
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
Changing any content or adding tags to it (T-033).

## Notes / gotchas
- Stockfish must already be installed. **Don't download it.** If it's missing, finish everything
  else and report the two criteria that need it as not checked.
- On Windows, `spawn` needs the full path or an `.exe` on the `PATH`; no `shell: true`.
- Keep `checks.js` pure so its tests don't need any engine.
- If the `--jobs 1` comparison is slow, run it on a few files and say which.
