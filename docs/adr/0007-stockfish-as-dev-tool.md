# ADR-0007: Stockfish checks our chess content, as an optional dev tool

**Status:** Accepted · **Date:** 2026-12-24

## Context
`npm run validate` proves moves are legal, not that they're good. Whether a recommended
move is sound, or a note's claim is true, has needed a human with an engine. While writing
the famous games, several false claims ("threatens mate on g7") were caught only by hand.

## Decision
- `npm run analyze` evaluates `openings/` and `games/` with a **local Stockfish** and lists
  only suspicious places. Spec: `specs/analysis.md`.
- Stockfish is **installed by the developer**, found through `STOCKFISH_PATH` or `PATH`. It
  is never committed, downloaded by a script, or shipped. The app still has no engine
  (`vision.md`, non-goals).
- It is **not part of `npm test` or `npm run validate`**. Those must work without it, so the
  analyzer's own tests use a fake engine.
- Claims in prose can't be checked, so authors may add a `[%claim …]` tag that can.
- Results must be repeatable: fixed depth, one thread per engine, hash cleared before
  every position. Speed comes from running several engines and from a cache.

## Consequences
- Human review shrinks to the flagged moves, the prose and the history. It doesn't go away.
- Sound gambits get flagged. Authors accept them explicitly with `[%accept …]`, with a reason.
- Results depend on the Stockfish version and depth, so reports name both.

## Alternatives considered
- **A WebAssembly Stockfish from npm:** no install step, but slower and a new dependency.
- **An online evaluation service:** needs a network, has rate limits, and depth varies by position.
