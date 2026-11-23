# T-003 · PGN tokenizer

**Size:** M · **Model tier:** mid · **Depends on:** T-001 · **Stories:** US-5

## Goal
`tokenize(text)` turns PGN text into tokens with line and column positions, and gives
precise errors for bad input.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/pgn-parser.md` (the **Tokenizer** section only)
- `docs/conventions.md#tdd-loop`

## Files
- **Create:** `src/core/pgn-tokenizer.js`, `tests/core/pgn-tokenizer.test.js`
- **Don't touch:** anything else

## Tests first
`specs/pgn-parser.md` TC-T1…TC-T12.

## Acceptance criteria
- [ ] Every TC passes
- [ ] `PgnSyntaxError` is exported, with `line` and `col` properties, and the message includes `line:col`
- [ ] A single pass over the input (no regex over the whole text that backtracks badly)

## Out of scope
Building a tree, directives inside comments (the parser does that), and legality.

## Notes / gotchas
- Check suffix annotations longest first: `!!`, `??`, `!?`, `?!`, then `!`, `?`.
- `1...e5` with no space: the move number swallows the dots, then SAN follows.
