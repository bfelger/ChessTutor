# T-033 · First engine review of all content

**Size:** M · **Model tier:** large, **and a human reviews it** · **Depends on:** T-032, T-031 · **Stories:** US-5, US-8

## Goal
Every opening and game has been through `npm run analyze`, checkable claims are tagged, and
each finding is fixed or accepted with a reason.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/analysis.md` (Tags, Checks and CLI)
- `docs/specs/game-format.md#content-rules`
- `docs/specs/opening-format.md` (Directives and Openings that share moves)

## Files
- **Modify:** `openings/*.pgn`, `games/*.pgn`, and the example in `docs/specs/game-format.md`
  if `opera-game.pgn` changes (they must stay identical)
- **Don't touch:** source code, scripts, tests, manifests

## Steps
1. Add a `[%claim …]` tag wherever a note says something the table in `analysis.md` can check.
2. Run `npm run analyze`.
3. For each finding, correct the note, mark or line, or add `[%accept "reason"]`. Accept only
   deliberate choices, such as a known gambit, never just to silence the tool.

## Acceptance criteria
- [ ] `npm run analyze` exits 0, and `npm run validate` exits 0 with no new warnings
- [ ] No main-line move of any game has changed
- [ ] The report lists every changed note, mark or line and every `[%accept]`, with the scores
- [ ] The report answers the judgment calls left open in T-030 and T-031 (below)
- [ ] A human has approved the changes
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Judgment calls to settle
- Immortal: 18. d4 "also very strong". Evergreen: 17. Ng3 and 19...Rg4. Steinitz: 16...Kf7.
- Capablanca: 15...h5 over 15...Nxf2. Game of the Century: 11. Be2, and 18. Qxc3 as the best try.
- Fischer–Spassky: 20...d4 and 22...Rb8. Kasparov: 24...Kb6 "about level", 28. Ra7 over 28. Qc3.
- Philidor Defense: the whole file, above all the 4. dxe5 line.

## Out of scope
New openings or games. If an opening's main line needs replacing, propose it; don't do it.
