# T-007 · Position index and identifier

**Size:** M · **Model tier:** mid · **Depends on:** T-005 · **Stories:** US-1

## Goal
Name the opening for any sequence of moves, including transpositions, and list the
book continuations.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/identifier.md`
- `docs/specs/opening-builder.md` (the PositionNode/Opening typedefs only)
- `docs/specs/chess-adapter.md` (the API block only)

## Files
- **Create:** `src/core/identifier.js`, `tests/core/identifier.test.js`,
  `tests/fixtures/queens-gambit.pgn` (small: `Id queens-gambit`, `Side white`,
  1.d4 d5 2.c4 e6 `[%name "Queen's Gambit Declined"]` 3.Nc3 Nf6, plus one variation
  (2...dxc4 `[%name "Queen's Gambit Accepted"]`); legal moves only)
- **Don't touch:** everything else

## Tests first
`specs/identifier.md` TC-1…TC-10. Build openings from fixtures with `buildOpeningFromText`.

## Acceptance criteria
- [ ] Every TC passes
- [ ] `buildPositionIndex` is O(total nodes)

## Out of scope
UI. Quiz generation (T-010).

## Notes / gotchas
- The transposition test (TC-6) relies on the fixture naming the QGD at **2...e6**, so
  that 3.Nc3 inherits it.
