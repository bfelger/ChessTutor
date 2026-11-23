# T-004 · PGN parser and tree helpers

**Size:** M · **Model tier:** mid · **Depends on:** T-003 · **Stories:** US-5

## Goal
`parsePgn(text)` builds the syntactic `MoveNode` tree (with variations, comments, NAGs
and directives), and `tree.js` provides traversal helpers.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/pgn-parser.md` (the **Parser** and **Tree helpers** sections; skim the Tokenizer API)
- `docs/specs/opening-format.md#example` (copy it into a fixture)

## Files
- **Create:** `src/core/pgn-parser.js`, `src/core/tree.js`, `tests/core/pgn-parser.test.js`,
  `tests/core/tree.test.js`, `tests/fixtures/italian-sample.pgn` (exactly the example
  from opening-format.md), plus any small fixtures you need (`tests/fixtures/parser-*.pgn`)
- **Don't touch:** `src/core/pgn-tokenizer.js`, except to fix a bug you can prove with a
  failing tokenizer test (report it)

## Tests first
`specs/pgn-parser.md` TC-P1…TC-P16 and TC-H1…TC-H5.

## Acceptance criteria
- [ ] Every TC passes
- [ ] Node ids follow the child-index path scheme exactly (other tasks depend on it)
- [ ] The parser output contains no `parent` references (it must be JSON-serializable)

## Out of scope
Legality, FEN, level and lineName inheritance (T-005).

## Notes / gotchas
- Keep a stack of "current parent" plus "last move". On `(`, push and set current parent
  = parent of last move. On `)`, pop.
- Directive regex: `/\[%(\w+)\s+([^\]]*)\]/g`.
