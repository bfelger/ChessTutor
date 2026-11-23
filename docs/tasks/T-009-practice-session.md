# T-009 · Practice session state machine

**Size:** M · **Model tier:** mid · **Depends on:** T-008 · **Stories:** US-3, US-4

## Goal
`createPracticeSession` judges learner moves (correct, alternative, wrong, illegal),
plays opponent replies through an injectable chooser, handles hints and reveals, and
emits progress attempts.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/trainer.md` (the shared section and **Practice session**)
- `docs/specs/opening-builder.md` (the typedefs only)
- `docs/specs/chess-adapter.md` (the API block only)

## Files
- **Modify:** `src/core/practice-session.js` (keep the `playableChildren` export)
- **Create:** `tests/core/practice-session.test.js`, `tests/fixtures/black-sample.pgn`
  (a tiny Side-black opening for TC-P2, e.g. 1.e4 c5 2.Nf3 d6 with one White sideline 2.Nc3)
- **Don't touch:** everything else

## Tests first
`specs/trainer.md` TC-P1…TC-P15. Use `tests/helpers/rng.js`.

## Acceptance criteria
- [ ] Every TC passes
- [ ] `attempt.moveKey` is `${opening.id}|${node.key}|${uci}`: the played move on a correct verdict, `expected[0].uci` on a first wrong one
- [ ] No timers. Exported `StateError`.

## Out of scope
Weighting by progress (the view supplies `chooseReply`), UI.
