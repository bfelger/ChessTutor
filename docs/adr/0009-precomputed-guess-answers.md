# ADR-0009: "Guess the move" uses answers worked out in advance

**Status:** Accepted · **Date:** 2026-12-24

## Context
"Guess the move" (US-9) must tell a good guess from a bad one, and must know when the
grandmaster missed something better. That needs an engine, but the app has none (`vision.md`,
ADR-0007) and works offline on phones.

## Decision
- A developer script, `npm run guess-data`, uses the local Stockfish to list the acceptable and
  better moves for every guess. It writes one committed file, `games/guess-moves.json`.
- The app only looks moves up in that file. It still ships no engine and shows no evaluations.
- The file is optional. Without an entry, only the move actually played is accepted.
- `npm run validate` reports data that no longer matches a game. It needs no engine.

## Consequences
- After adding a game or changing its moves, run `npm run guess-data`.
- Every "beat the grandmaster" position is reviewed by a human, because an engine score alone
  doesn't explain why a move is better.

## Alternatives considered
- **Stockfish in the browser:** judges any move, but is a large download and a runtime dependency.
- **Accepting only the played move:** no data needed, but it calls good moves wrong and can't
  offer the challenge.
- **Tags in the PGN files:** dozens of generated moves would bury the hand-written notes.
