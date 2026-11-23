# T-018 · Identify view (quiz and explorer)

**Size:** M · **Model tier:** mid · **Depends on:** T-010, T-014, T-015 · **Stories:** US-1

## Goal
`#/identify` runs a quiz where the app plays the moves and you name the opening.
`#/identify/explore` is free play with a live opening name and book continuations.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#identify`
- `docs/specs/quiz.md` (the API block)
- `docs/specs/identifier.md` (the API block)
- `docs/specs/board-view.md` (the Board view API and input additions)

## Files
- **Modify:** `src/ui/views/identify-view.js` (replace the stub), `styles/views.css`
- **Create:** `tests/e2e/identify.spec.js`
- **Don't touch:** `src/core/**`, `src/ui/board/**`

## Tests first
The Identify E2E cases in `ui-views.md#identify`. For a deterministic quiz in E2E,
support a `?seed=N` query parameter that seeds the rng.

## Acceptance criteria
- [ ] All tests pass in both projects
- [ ] The quiz animation can be skipped and is cancelled on unmount
- [ ] Explorer: clicking a continuation plays it; Undo and Reset work

## Out of scope
Persisting quiz scores.
