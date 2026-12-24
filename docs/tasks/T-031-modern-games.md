# T-031 · Famous games, part 2 (1918–1999)

**Size:** L · **Model tier:** large (the analysis has to be right), **and a human reviews it** · **Depends on:** T-030 · **Stories:** US-8

## Goal
`games/` gains four annotated classics from the 20th century, for ten games in total.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/game-format.md` (all of it)
- `games/opera-game.pgn` (for tone and depth)

## Games

| Id | Game | Suggested `OpeningId` |
|---|---|---|
| `capablanca-marshall` | Capablanca – Marshall, New York 1918 | `ruy-lopez` |
| `game-of-the-century` | D. Byrne – Fischer, New York 1956 (`Orientation "black"`) | `grunfeld-defense` |
| `fischer-spassky-game-6` | Fischer – Spassky, Reykjavik 1972, game 6 | `queens-gambit-declined` |
| `kasparovs-immortal` | Kasparov – Topalov, Wijk aan Zee 1999 | none |

The table is a brief, not a source. Confirm names, places, dates and the opening match
while checking the scores.

## Files
- **Create:** `games/<id>.pgn` for each row
- **Modify:** `games/manifest.json` (chronological order)
- **Don't touch:** source code, tests, `openings/**`

## Acceptance criteria
- [ ] `npm run validate` exits 0
- [ ] Each score matches two independent sources, named in the report
- [ ] Each game has an introduction, notes on 8–15 moves, and 1–4 short variations
- [ ] All notes follow `game-format.md#content-rules` (original prose, checked claims)
- [ ] A human has reviewed each game and signed off
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
Code changes. If a game needs something the format can't express, report it.

## Notes / gotchas
- Don't write scores from memory. One wrong move can still be legal, so the validator won't catch it.
- Work one game at a time. If this runs long, stop after a finished game and report which are left.
