# T-002 · Vendor chess.js and build the adapter

**Size:** S · **Model tier:** small · **Depends on:** T-001 · **Stories:** —

## Goal
`src/core/chess-adapter.js` implements the full adapter spec on top of a vendored chess.js.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/chess-adapter.md`
- `docs/adr/0002-chess-rules-via-vendored-chess-js.md`

## Files
- **Create:** `vendor/chess.js` (the ESM build of the latest chess.js 1.x, e.g. from
  `npm pack chess.js` → `package/dist/esm/chess.js`), `vendor/LICENSE-chess.js.txt`,
  `vendor/README.md` (version, source URL, date), `src/core/chess-adapter.js`,
  `tests/core/chess-adapter.test.js`
- **Don't touch:** anything else. Don't add chess.js to `package.json`.

## Tests first
`specs/chess-adapter.md` TC-1…TC-15.

## Acceptance criteria
- [ ] Every TC passes
- [ ] `move()` never throws (chess.js v1 **throws** on illegal moves, so catch it)
- [ ] `positionKey` normalizes ep with a real legality check (TC-10, TC-11)
- [ ] No other file imports `vendor/chess.js`

## Out of scope
PGN parsing (chess.js `loadPgn` must not be used anywhere).

## Notes / gotchas
- Strip trailing `+#!?` from SAN input before passing it to chess.js. Map `0-0` → `O-O`.
  Accept `e8Q` by inserting `=`.
- Tell UCI from SAN with `/^[a-h][1-8][a-h][1-8][nbrq]?$/`.
