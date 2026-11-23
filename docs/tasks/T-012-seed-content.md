# T-012 · Seed opening content (3 openings)

**Size:** M · **Model tier:** large (the theory has to be right), **and a human reviews it** · **Depends on:** T-005 · **Stories:** US-5

## Goal
`openings/` has three real, validated openings, enough to use every mode.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/opening-format.md` (all of it)

## Files
- **Create:** `openings/manifest.json`, `openings/italian-game.pgn` (exactly the example
  in the spec), `openings/queens-gambit-declined.pgn` (Side white),
  `openings/sicilian-najdorf.pgn` (Side black)
- **Don't touch:** `tests/fixtures/**` (tests never depend on real content), source code

## Acceptance criteria
- [ ] `npm run validate` exits 0
- [ ] Each opening: main line of 10–14 moves per side, 2–4 named variations at
  `advanced` level, at least one comment per learner move explaining the *idea*
- [ ] Each black-side opening includes at least two White deviations (so advanced practice has opponent branches)
- [ ] The comments are original prose (no copying from books or websites)
- [ ] A human has signed off on the theory (record it in the PR description)

## Out of scope
More than 3 openings (add more later with the same checklist).
