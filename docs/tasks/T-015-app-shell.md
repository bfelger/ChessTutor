# T-015 · App shell: router, settings, layout, Home

**Size:** M · **Model tier:** mid · **Depends on:** T-006, T-011, T-013 · **Stories:** US-6

## Goal
A real app: it loads openings, routes between views (stubs for views that don't exist
yet), keeps settings, uses a responsive layout, and has a working Home screen.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/app-shell.md`
- `docs/specs/ui-views.md#home`
- `docs/architecture.md#startup-data-flow`

## Files
- **Create:** `src/ui/router.js`, `src/ui/settings.js`, `src/ui/dom.js` (tiny `h(tag, attrs, ...children)` helper),
  `src/ui/views/home-view.js`, stub views `learn-view.js`, `practice-view.js`, `identify-view.js`,
  `progress-view.js` (each renders `<section data-view="…">Coming soon</section>`),
  `styles/views.css`, `tests/ui/router.test.js`, `tests/ui/settings.test.js`,
  `tests/e2e/shell.spec.js`, plus an e2e fixture manifest served through route interception
- **Modify:** `index.html`, `src/app.js`, `styles/base.css`
- **Don't touch:** `src/core/**`, `src/ui/board/**`

## Tests first
TC-R1…R3, TC-S1…S2 (node), then shell TC-E1…E4 (Playwright).

## Acceptance criteria
- [ ] Every TC passes
- [ ] Unmounting a view removes its listeners (the stubs model the pattern)
- [ ] Dark mode via `prefers-color-scheme`
- [ ] No horizontal overflow at 320px

## Out of scope
The real Learn, Practice, Identify and Progress views.
