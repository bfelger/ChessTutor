# T-016 · Learn view

**Size:** M · **Model tier:** mid · **Depends on:** T-008, T-015 · **Stories:** US-2, US-4

## Goal
`#/learn/:id` lets you step through an opening with the board, move list, comments,
NAG symbols and branches, and it follows the Advanced setting.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#learn`
- `docs/specs/trainer.md#learn-session` (the API block)
- `docs/specs/board-view.md` (the Board view API block only)
- `docs/specs/app-shell.md` (the View lifecycle section)

## Files
- **Create:** `src/ui/nag.js`, `tests/ui/nag.test.js`, `tests/e2e/learn.spec.js`
- **Modify:** `src/ui/views/learn-view.js` (replace the stub), `styles/views.css`
- **Don't touch:** `src/core/**`, `src/ui/board/**`

## Tests first
The nag symbol mapping (node), then the Learn E2E cases in `ui-views.md#learn`.

## Acceptance criteria
- [ ] All tests pass in the desktop and mobile projects
- [ ] Keyboard ← → Home End works; swipe works on mobile
- [ ] An unknown opening id shows a friendly "not found" with a link Home

## Out of scope
Practice interaction.
