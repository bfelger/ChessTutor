# T-030 · Famous games, part 1 (1851–1910)

**Size:** L · **Model tier:** large (the analysis has to be right), **and a human reviews it** · **Depends on:** T-026 · **Stories:** US-8

## Goal
`games/` gains five annotated classics from the 19th and early 20th centuries.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/game-format.md` (all of it)
- `games/opera-game.pgn` (for tone and depth)

## Games

| Id | Game | Suggested `OpeningId` |
|---|---|---|
| `immortal-game` | Anderssen – Kieseritzky, London 1851 | `kings-gambit` |
| `evergreen-game` | Anderssen – Dufresne, Berlin 1852 | `italian-game` |
| `steinitz-von-bardeleben` | Steinitz – von Bardeleben, Hastings 1895 | `italian-game` |
| `rubinstein-immortal` | Rotlewi – Rubinstein, Łódź 1907 (`Orientation "black"`) | `queens-gambit-declined` |
| `reti-tartakower` | Réti – Tartakower, Vienna 1910 | `caro-kann-defense` |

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
