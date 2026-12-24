# T-037 · Answer data and challenge notes for the ten games

**Size:** M · **Model tier:** large, **and a human reviews it** · **Depends on:** T-035, T-036 · **Stories:** US-9, US-8

## Goal
All ten games have reviewed answers, and every challenge explains what was better and why.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/guess.md` (*Answer data*, *Making the data*, *Content rules for challenges*)
- `docs/specs/game-format.md#content-rules`
- `docs/specs/analysis.md#tags`

## Files
- **Create:** `games/guess-moves.json` (by the script only, never by hand)
- **Modify:** `games/*.pgn` (notes, variations and `GuessFrom`), and the example in
  `docs/specs/game-format.md` if `opera-game.pgn` changes (they must stay identical)
- **Don't touch:** source code, scripts, tests, manifests

## Steps
1. Run `npm run guess-data` and look at every challenge on the board.
2. Give each one a note and a short variation, following the content rules, with claim tags.
3. Set `GuessFrom` where 6 is a poor start, for example in the 11-move Réti game.
4. Run it again with `--check`, then `npm run analyze` and `npm run validate`.

## Acceptance criteria
- [x] `npm run validate`, `npm run analyze` and `npm run guess-data -- --check` all exit 0, with no guess warnings except the known false alarm on Steinitz 15. Qe2
- [x] No main-line move of any game has changed
- [x] The report lists every challenge with its scores, and every changed note
- [x] A human has approved the challenges and notes
- [x] Definition of done in `docs/conventions.md#definition-of-done`

## Notes / gotchas
- Expect well under one challenge per game on average. Likely ones: Immortal 8. Nh4, 10. g4 and 18. Bd6;
  Evergreen 17. Nf6+; Steinitz 10. Bg5; Kasparov 28. Qc3.
