# ADR-0002: Chess rules from vendored chess.js behind an adapter

**Status:** Accepted (reversible) · **Date:** 2026-11-23

## Context
We need legal move generation, SAN parsing and generation, FEN, check detection and
promotion. Writing a correct SAN and move generator ourselves is a lot of work and a
common source of bugs, and it isn't what this project is about.

## Decision
- Vendor the ESM build of **chess.js v1.x** (BSD-2-Clause) as `vendor/chess.js`, with
  its license in `vendor/LICENSE-chess.js.txt`. No npm runtime dependency.
- **Only** `src/core/chess-adapter.js` imports it. Everything else uses the adapter API
  (`specs/chess-adapter.md`).
- We do **not** use chess.js's PGN loader, because it drops variations and comment
  structure. Our own parser (`specs/pgn-parser.md`) handles PGN.

## Consequences
- We could later swap in our own rules engine by rewriting one file and keeping its tests.
- Adapter tests double as a check that chess.js behaves as we expect.

## Alternatives considered
Writing our own move generator: rejected for now, but possible later behind the same adapter.
