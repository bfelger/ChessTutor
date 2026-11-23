# T-013 · Board geometry and rendering

**Size:** M · **Model tier:** mid · **Depends on:** T-001 · **Stories:** US-6

## Goal
A responsive, non-interactive board component that renders any FEN in either
orientation, with last-move highlights and marks. Pure geometry helpers are unit-tested.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/board-view.md` (the **Geometry**, **Board view API** (minus the T-014 methods), **DOM contract** and **Layout** sections)
- `docs/adr/0004-testing-strategy.md`

## Files
- **Create:** `src/ui/board/geometry.js`, `src/ui/board/board-view.js`, `styles/board.css`,
  `assets/pieces/*.svg` (12 files) and `assets/pieces/LICENSE`, `tests/ui/geometry.test.js`,
  `tests/e2e/harness/board.html` (mounts a board and exposes `window.board` for tests),
  `tests/e2e/board.spec.js` (TC-E1, E2, E7, E8)
- **Don't touch:** everything else

## Tests first
TC-G1…TC-G5 (node), then TC-E1, TC-E2, TC-E7, TC-E8 (Playwright).

## Acceptance criteria
- [ ] Every listed TC passes in both Playwright projects
- [ ] `geometry.js` has no DOM access
- [ ] **Stop and ask the human** to choose the piece set and confirm its license before committing the SVGs
- [ ] `fenToPieces` parses the placement field itself; geometry must not import the adapter

## Out of scope
Input handling (T-014), animation beyond a simple CSS transform transition.
