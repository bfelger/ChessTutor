# T-010 · Quiz generator

**Size:** M · **Model tier:** mid · **Depends on:** T-007 · **Stories:** US-1

## Goal
`createQuiz(...)` produces deterministic (given the rng), answerable multiple-choice
"name this opening" questions.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/quiz.md`
- `docs/specs/identifier.md` (the API block only)
- `docs/specs/opening-builder.md` (the typedefs only)

## Files
- **Create:** `src/core/quiz.js`, `tests/core/quiz.test.js`, `tests/fixtures/sicilian-mini.pgn`
  (`Id sicilian-mini`, `Side black`, `ECO B20`, 1.e4 c5 2.Nf3 d6 `[%name "Sicilian Defense"]`
  3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 `[%name "Najdorf Variation"]`)
- **Don't touch:** everything else

## Tests first
`specs/quiz.md` TC-1…TC-9 (fixtures: italian-sample, queens-gambit, sicilian-mini).

## Acceptance criteria
- [ ] Every TC passes
- [ ] Exported `QuizError` with a `code` property

## Out of scope
UI, score keeping.
