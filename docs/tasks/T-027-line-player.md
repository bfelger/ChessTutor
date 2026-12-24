# T-027 · Extract the line player from the Learn view

**Size:** M · **Model tier:** mid · **Depends on:** T-016, T-021 · **Stories:** US-2, US-8

## Goal
The board, move list, comment, branches and controls of the Learn view become a reusable
component. Learn looks and behaves exactly as before.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#line-player` and `#learn`
- `docs/specs/trainer.md#learn-session` (the API block)
- `src/ui/views/learn-view.js`

## Files
- **Create:** `src/ui/views/line-player.js`
- **Modify:** `src/ui/views/learn-view.js`
- **Don't touch:** `tests/e2e/learn.spec.js`, `styles/**`, `src/core/**`

## Tests first
This is a refactor, so the existing Learn E2E tests are the safety net. Run them before
you start and after each step. The component's new option, `mainLineReturn`, is tested in T-028.

## Acceptance criteria
- [ ] `tests/e2e/learn.spec.js` and `journeys.spec.js` pass **unedited** on desktop and mobile
- [ ] `learn-view.js` has no board, keyboard or swipe code left
- [ ] `destroy()` removes every listener, including the document `keydown` one
- [ ] `npm test` is green
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
The game view (T-028), any visual change, and the Practice and Identify views.
