# T-014 · Board input: tap, drag, promotion

**Size:** L · **Model tier:** large · **Depends on:** T-013 · **Stories:** US-6

## Goal
Make the board interactive with pointer events (tap-tap and drag, on touch and mouse),
plus a promotion picker. Only moves listed in `dests` are emitted.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/board-view.md` (the **Input** section, the API additions, and E2E TC-E3…E6)
- `src/ui/board/board-view.js` and `src/ui/board/geometry.js` (existing code)

## Files
- **Create:** `src/ui/board/board-input.js` (wires pointer handling into the board view)
- **Modify:** `src/ui/board/board-view.js` (add `setMovable` and `onMove`), `styles/board.css`,
  `tests/e2e/harness/board.html`, `tests/e2e/board.spec.js`
- **Don't touch:** `geometry.js` (except to add pure helpers with unit tests)

## Tests first
TC-E3…TC-E6 in both the desktop and mobile projects (mobile uses `page.tap` / touch).

## Acceptance criteria
- [ ] Every board E2E test passes in both projects
- [ ] No scroll or zoom while dragging on mobile (`touch-action: none`)
- [ ] All listeners are removed on `destroy()` (test: after destroy, a tap doesn't fire onMove)
- [ ] The drag ghost stays aligned under the pointer (offset from where the press started)

## Out of scope
Keyboard and SAN entry (T-021), premoves, arrows.

## Notes / gotchas
- Use `setPointerCapture` on pointerdown. Treat it as a click if the pointer moved
  ≤ 4px, otherwise as a drag.
- `pointToSquare` from geometry turns the drop point into a square.
