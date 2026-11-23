# Spec: board view (rendering, input, geometry)

**Files:** `src/ui/board/geometry.js`, `board-view.js` (T-013), `board-input.js` (T-014), `styles/board.css`
**Tests:** `tests/ui/geometry.test.js` (node), `tests/e2e/board.spec.js` + `tests/e2e/harness/board.html` (Playwright)
**Stories:** US-6

The board is a **dumb view**: it knows squares and pieces, not chess rules. Legal moves
are passed in from the caller, which gets them from the adapter.

## Geometry (pure, unit-tested) {#geometry}

```js
export const FILES = 'abcdefgh';
export function squareToIndex(square, orientation): {row:0..7, col:0..7}; // row 0 = top of screen
export function indexToSquare(row, col, orientation): string;
export function pointToSquare(x, y, rect: {left,top,width,height}, orientation): string | null; // null if outside
export function fenToPieces(fen): Map<square, 'wK'|'bP'|...>;
export function diffPieces(prev: Map, next: Map): {
  added: [{square,piece}], removed: [{square,piece}], moved: [{from,to,piece}] }; // for animation
```

Geometry test cases:
- **TC-G1** White orientation: a8 → (0,0), h1 → (7,7). Black orientation: h1 → (0,0), a8 → (7,7).
- **TC-G2** `indexToSquare` is the inverse of `squareToIndex` for all 64 squares in both orientations.
- **TC-G3** `pointToSquare` at the centre of each corner square in a 400×400 rect; an outside point → null.
- **TC-G4** `fenToPieces(START_FEN)` has 32 entries, e1 → 'wK'.
- **TC-G5** `diffPieces` for 1.e4 → moved `[{from:'e2',to:'e4',piece:'wP'}]`; for a capture → moved + `removed: [{square, piece}]` (the captured piece); castling → two moves.

## Board view API (T-013)

```js
export function createBoardView(container: HTMLElement, {
  orientation = 'white', coordinates = true, animationMs = 150 } = {}): BoardView;

// BoardView:
//   setPosition(fen, { animate = true } = {})
//   setOrientation('white'|'black'); flip()
//   setLastMove(from|null, to|null)
//   setMarks([{square, kind:'correct'|'wrong'|'hint'|'check'|'target'}])   // replaces previous marks
//   flash(square, kind, ms=600)                                          // temporary mark
//   destroy()
//   element: HTMLElement                                                  // the root .board div
//   // added by T-014:
//   setMovable({ color:'w'|'b'|null, dests: Map<from, to[]> })            // null = not interactive
//   onMove(cb: ({from,to,promotion?}) => void): unsubscribe
```

DOM contract (relied on by e2e tests; don't change it without updating this spec):
```html
<div class="board" data-orientation="white">
  <div class="sq light" data-square="a8"> <span class="pc" data-piece="bR"></span> </div>
  ... 64 squares in screen order (row-major) ...
</div>
```
- Square classes: `light`/`dark`, plus `last-move`, `mark-correct|wrong|hint|check|target`, and `selected`.
- Input adds: `.sq.dragging` (source square while dragging), `.pc.ghost` (the drag piece under
  the pointer), and the promotion picker `.promotion` holding four
  `button[data-promotion="q|r|b|n"]`.
- Coordinates are shown on the edge squares (`.coord-file`, `.coord-rank`).
- Pieces are SVG files in `assets/pieces/{wK,…,bP}.svg`, used as CSS background
  images. The set is Colin M.L. Burnett's "cburnett" (GPLv2+, as distributed by Lichess);
  the license and source are recorded in `assets/pieces/LICENSE`. A human signed off on it in T-013.

## Layout and responsiveness
- `.board` uses `aspect-ratio: 1` and `width: min(100%, var(--board-max))`. The
  container decides its size (see `specs/app-shell.md#layout`).
- `touch-action: none` on `.board` stops scrolling while dragging.
- No hover-only affordances, so everything works on touch.

## Input (T-014) {#input}

Pointer events only (no separate mouse or touch handlers).

| Gesture | Result |
|---|---|
| Tap/click own movable piece | Select it: `.selected`, and its `dests` get `mark-target` |
| Tap a target while something is selected | Move |
| Tap another own piece | Reselect |
| Tap the selected piece again, or an empty non-target square | Deselect |
| Press and drag a piece more than 4px | Drag a ghost piece under the pointer; dropping on a target moves, dropping elsewhere snaps back (and keeps the selection) |
| Move to the last rank by a pawn | Show the promotion picker (Q, R, B, N) over the target file; choosing emits the move with `promotion`; Escape or a tap outside cancels |

- `onMove` fires **only** for moves in `dests`. The caller then calls `setPosition`.
  The board doesn't move pieces on its own beyond the drag ghost.
- "Own piece" means any piece of `movable.color`, even one with no `dests` (it is selected
  but has no targets).
- `setPosition`, `setOrientation` and `setMovable` clear any selection, drag or open picker.
- Keyboard and SAN text entry are covered by T-021, not here.

## E2E test cases (`tests/e2e/board.spec.js`, both desktop and mobile projects)
- **TC-E1** The harness renders 64 squares and 32 pieces; `data-square` order matches white orientation.
- **TC-E2** `setOrientation('black')` puts h1 at the top-left.
- **TC-E3** Tap e2 then e4 → onMove `{from:'e2',to:'e4'}`.
- **TC-E4** Tapping a square not in dests doesn't fire onMove.
- **TC-E5** Dragging g1 → f3 fires onMove.
- **TC-E6** Promotion: the harness fen has a white pawn on e7; tap e7, e8, choose N → `{promotion:'n'}`.
- **TC-E7** On the 375px mobile viewport, the board fits the width with no horizontal scroll.
- **TC-E8** `setMarks`/`setLastMove` add and remove the documented classes.

## Out of scope
Arrows, premoves, sound, and SAN text input (T-021).
