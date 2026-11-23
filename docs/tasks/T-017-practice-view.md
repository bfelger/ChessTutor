# T-017 · Practice view (core and advanced)

**Size:** L · **Model tier:** large · **Depends on:** T-009, T-014, T-016 · **Stories:** US-3, US-4, US-7

## Goal
`#/practice/:id` lets you play your side's moves against automatic opponent replies,
with verdict feedback, hints, progress recording, and a summary at the end.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#practice`
- `docs/specs/trainer.md#practice-session` (the API and rules)
- `docs/specs/progress.md` (the ProgressStore API block only)
- `src/ui/views/learn-view.js` (follow its structure)

## Files
- **Modify:** `src/ui/views/practice-view.js` (replace the stub), `styles/views.css`
- **Create:** `tests/e2e/practice.spec.js`
- **Don't touch:** `src/core/**`, `src/ui/board/**`

## Tests first
The Practice E2E cases in `ui-views.md#practice`. Make the opponent delay 0 in tests
(set the settings through localStorage before loading the page).

## Acceptance criteria
- [ ] All tests pass in both projects
- [ ] The opponent timer is cleared on unmount and restart (no moves after you leave the page)
- [ ] Advanced mode uses a `chooseReply` weighted by `progress.nodeWeight`
- [ ] Each attempt is recorded exactly once per learner node

## Out of scope
A daily review queue across openings (possible future task, using `dueMoveKeys`).
