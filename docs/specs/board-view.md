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
  <div class="board-row" role="row">   <!-- 8 rows, display: contents (see Accessibility) -->
    <div class="sq light" data-square="a8"> <span class="pc" data-piece="bR"></span> </div>
    ... 8 squares per row, 64 in screen order (row-major) ...
  </div>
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
- Keyboard and SAN text entry are covered by [Accessibility](#accessibility) (T-021).

## Accessibility (T-021) {#accessibility} (approved)

**Files:** `src/ui/board/board-view.js`, `board-input.js`, `move-entry.js`, `styles/board.css`.
Pointer behavior is unchanged, and `.board .sq` still selects the 64 squares in screen order.

### Grid semantics
- `.board` gets `role="grid"` and `aria-label="Chess board"` (`aria-rowcount="8"`,
  `aria-colcount="8"`). Each screen row of squares is wrapped in
  `<div class="board-row" role="row" aria-rowindex="n">` with `display: contents`, so the
  CSS grid layout is unchanged (axe requires row parents for gridcells). Squares stay
  `.board .sq` descendants in screen order, each with `role="gridcell"` and `aria-colindex`.
  (Amended after the axe scan: the earlier flat-DOM wording failed `aria-required-parent`.)
- Coordinate labels (`.coord-file`, `.coord-rank`) are empty elements carrying `data-coord`;
  CSS draws the text with `::after`, so it isn't part of the cell's text content (axe
  `label-content-name-mismatch`).
- Each `.sq` has `aria-label` = `"<square>, <color> <piece>"` (e.g. `"e4, white knight"`) or
  `"<square>, empty"`. Labels are updated whenever pieces change. Squares also get
  `aria-selected="true"` while `.selected`, and a legal target adds `", legal move"` to its label.
- Coordinate spans and the drag ghost are `aria-hidden="true"`.

### Keyboard
- Roving tabindex: exactly one square has `tabindex="0"` (initially e1 for white
  orientation / e8 for black, or the last focused square); all others `-1`. Tab moves
  focus into and out of the board as a single stop.
- Arrow keys move focus one square **in screen direction** (so they respect orientation)
  and stop at edges. Home/End jump to the first/last square of the row.
- Enter or Space acts like a tap on the focused square (same select/move/deselect/reselect
  rules as the Input table). A pawn move to the last rank opens the promotion picker,
  moves focus to its first button, Arrow keys move among the buttons, Enter/Space chooses,
  and Escape cancels and returns focus to the target square.
- Keyboard handling only fires when `setMovable` is non-null; arrow-key focus still works
  when the board is not interactive.
- New API: `focusSquare(square)`.
- Implementation notes: `emitMove(move)` is public so move entry can emit through the same path; move entry also exposes `refresh()` (re-evaluates the disabled state after `setMovable`).

### Announcements
- The board owns one visually hidden `aria-live="polite"` region (`.board-live`,
  `role="status"`), a sibling of `.board` inside the container.
- `announce(text)` replaces its text (clear, then set on the next frame so repeats are read).
- The board itself announces: selection (`"e2 selected, 2 moves"`), and a completed move
  (`"e2 to e4"`). Views call `board.announce(...)` for opponent moves and verdicts.

### Move entry (`move-entry.js`)
```js
export function createMoveEntry(container, board, { resolveSan, getDests }): { element, destroy }
// resolveSan(text) -> {from,to,promotion?} | null   (injected by the view; uses the adapter)
// getDests() -> Map<from, to[]>                     (same map passed to setMovable)
```
- Renders `<form class="move-entry">` with a labelled `<input>` ("Enter a move, e.g. Nf3
  or g1f3") and a submit button, plus an `aria-live="assertive"` `.move-entry-error`.
- On submit, the text is trimmed and tried as UCI (`/^[a-h][1-8][a-h][1-8][qrbn]?$/i`,
  checked against `getDests()`), else as SAN via `resolveSan`. `O-O`/`O-O-O` (and `0-0`)
  are SAN. A valid move is emitted through the **same** listeners as `onMove` (via
  `board`'s emit path), clears the input and the error. An invalid or illegal move leaves
  the input, sets the error text (`"'Nf9' is not a legal move here"`) and `aria-invalid="true"`.
- A UCI pawn move to the last rank without a promotion letter is an error
  (`"Add a promotion piece, e.g. e7e8q"`).
- Disabled when not movable.

### Accessibility test cases
- **TC-A1** The board has `role="grid"`; e4 with a white knight has label `"e4, white knight"`; an empty square `"e5, empty"`.
- **TC-A2** Exactly one square has `tabindex="0"`; Arrow keys move it by one square, respecting black orientation, and clamp at edges.
- **TC-A3** Focus e2, Enter, ArrowUp twice, Enter → onMove `{from:'e2',to:'e4'}`.
- **TC-A4** Promotion by keyboard: focus lands on the picker, Enter on the knight → `{promotion:'n'}`; Escape cancels and refocuses the target square.
- **TC-A5** Move entry: `Nf3`, `g1f3` and `O-O` (in the right positions) each fire onMove with the right move; the input clears.
- **TC-A6** Move entry: `Nf9`, `Ke5` (illegal), `e7e8` (no promotion) show an error, keep the text, and fire nothing.
- **TC-A7** `board.announce('Opponent played e5')` puts that text in the live region; the region is `aria-live="polite"`.
- **TC-A8** An axe-core scan of the harness page (with the move entry present) reports no `serious` or `critical` violations.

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
