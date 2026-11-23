# T-019 · Progress view (stats, export/import)

**Size:** S · **Model tier:** small · **Depends on:** T-011, T-015 · **Stories:** US-7

## Goal
`#/progress` shows per-opening stats and lets you export, import and reset progress.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/ui-views.md#progress`
- `docs/specs/progress.md` (the ProgressStore API block only)
- `docs/specs/app-shell.md` (the View lifecycle section)

## Files
- **Modify:** `src/ui/views/progress-view.js` (replace the stub), `styles/views.css`
- **Create:** `tests/e2e/progress.spec.js`
- **Don't touch:** everything else

## Tests first
The Progress E2E cases in `ui-views.md#progress` (seed localStorage with a known progress JSON).

## Acceptance criteria
- [ ] All tests pass in both projects
- [ ] Reset asks for confirmation; import errors show a toast and don't change data
- [ ] The table scrolls inside its own container on mobile (no page overflow)

## Out of scope
Charts.
