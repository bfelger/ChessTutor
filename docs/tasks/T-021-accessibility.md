# T-021 · Accessibility: keyboard and SAN entry, ARIA

**Size:** M · **Model tier:** mid · **Depends on:** T-014 · **Stories:** US-6

## Goal
You can train without a pointer: type SAN or UCI moves, focus squares from the keyboard,
and get screen-reader announcements for moves and verdicts.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/board-view.md` (the API and DOM contract, and the Accessibility section)
- `docs/specs/ui-views.md#a11y-wiring` (the view wiring)
- `src/ui/board/*`, `src/ui/views/{learn,practice,identify}-view.js`

## Files
- **Spec first:** add an **Accessibility** section to `docs/specs/board-view.md` with test cases, and have a human approve it before you implement
- **Modify:** `src/ui/board/*`, `styles/board.css`, `tests/e2e/board.spec.js`
- **Modify (view wiring):** `src/ui/views/{learn,practice,identify}-view.js`, `tests/e2e/{learn,practice,identify}.spec.js`, `styles/views.css` (quiz choice contrast, found by axe), `docs/specs/ui-views.md`, `docs/adr/0004-testing-strategy.md`, `package.json`, `package-lock.json`
- **Create:** `src/ui/board/move-entry.js` (a text input that resolves SAN or UCI against `dests` and emits through the same `onMove`), `src/ui/board/legal-dests.js` (shared `destsFor` and `resolveSanAt`)

## Acceptance criteria
- [ ] The board is `role="grid"` with labelled squares ("e4, white knight")
- [ ] Arrow keys move focus between squares; Enter/Space selects and moves
- [ ] The move-entry field accepts `Nf3`, `g1f3` and `O-O`, and gives an error message for invalid input
- [ ] An `aria-live` region announces the opponent's moves and verdicts (the views call `board.announce(text)`, see `ui-views.md#a11y-wiring`)
- [ ] Practice and Identify (Explore) mount the move entry; all views announce as the wiring table says
- [ ] An axe-core scan in Playwright finds no serious issues on the board harness and on every view (allowed as an extra dev dependency, `@axe-core/playwright`, with a note in ADR-0004)

## Out of scope
Voice input.
