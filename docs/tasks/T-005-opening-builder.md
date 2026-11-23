# T-005 · Opening builder and validate CLI

**Size:** M · **Model tier:** mid · **Depends on:** T-002, T-004 · **Stories:** US-5

## Goal
Turn parsed PGN into a validated `Opening` with positions, levels and line names. Add
`npm run validate` to check content files.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/opening-builder.md`
- `docs/specs/chess-adapter.md` (the API block only)
- `docs/specs/pgn-parser.md` (the MoveNode typedef and tree helpers only)

## Files
- **Create:** `src/core/opening-builder.js`, `scripts/validate-openings.js`,
  `tests/core/opening-builder.test.js`, fixtures `tests/fixtures/builder-*.pgn`
  (for example: illegal move in a variation, missing Side, duplicate sibling, level override),
  `tests/fixtures/repo/manifest.json` with a valid `italian-sample.pgn` copy for the CLI smoke run
- **Don't touch:** parser and adapter source (report bugs instead)

## Tests first
`specs/opening-builder.md` TC-1…TC-13.

## Acceptance criteria
- [ ] Every TC passes
- [ ] `node scripts/validate-openings.js tests/fixtures/repo` exits 0
- [ ] The CLI pointed at a dir containing an illegal-move fixture prints `file:line:col illegal-move …` and exits 1
- [ ] Works when `openings/manifest.json` doesn't exist yet (prints a clear message, exits 1)

## Out of scope
Fetching over http (T-006), indexing (T-007), writing real content (T-012).

## Notes / gotchas
- Use `structuredClone` or build new nodes; never mutate the parsed input (TC-13).
- Level rule: `children[0]` inherits, `children[1..]` are advanced, and a directive overrides.
