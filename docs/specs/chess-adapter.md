# Spec: chess-adapter

**File:** `src/core/chess-adapter.js` · **Tests:** `tests/core/chess-adapter.test.js` · **Task:** T-002
**Decision record:** ADR-0002

## Purpose
This is the only way into chess rules: it wraps `vendor/chess.js`. Nothing else may
import the vendor file. The API is small on purpose, so the rules engine can be swapped.

## API

```js
export const START_FEN; // standard initial position

/** @typedef {{san:string, uci:string, from:string, to:string, piece:'p'|'n'|'b'|'r'|'q'|'k',
 *   color:'w'|'b', promotion?:'n'|'b'|'r'|'q', captured?:string, fenAfter:string}} MoveInfo */

export function createPosition(fen = START_FEN): Position;
// Throws InvalidFenError if the FEN is invalid.

// Position:
//   fen(): string
//   turn(): 'w' | 'b'
//   legalMoves(): MoveInfo[]                 (fenAfter filled in)
//   move(input): MoveInfo | null             applies the move; null if illegal; NEVER throws
//       input: SAN string ("Nf3", "Nf3+", "exd5", "O-O", "0-0", "e8=Q", "e8Q")
//            | UCI string ("e2e4", "e7e8q")
//            | {from, to, promotion?}
//   undo(): MoveInfo | null
//   clone(): Position                        independent copy; replays history, so undo() still works
//   isCheck(): boolean
//   isGameOver(): boolean

export function positionKey(fen: string): string;
// The first 4 FEN fields joined by spaces. The en-passant field becomes "-" unless an
// en-passant capture is actually legal. This makes transpositions compare equal.

export function sanToUci(fen: string, san: string): string | null;
export function uciToSan(fen: string, uci: string): string | null;
export function squareColor(square: string): 'light' | 'dark';

export class InvalidFenError extends Error {}
```

## Behavior notes
- SAN input is lenient: trailing `+`/`#`/`!`/`?` are ignored, `0-0`/`0-0-0` are accepted,
  and promotion can be written with or without `=`.
- `MoveInfo.san` is always the canonical SAN from chess.js, with `+`/`#` included.
- `uci` is lowercase and includes a promotion letter only when there is a promotion.

## Test cases
- **TC-1** `createPosition().fen() === START_FEN`; `turn() === 'w'`.
- **TC-2** The start position has 20 legal moves.
- **TC-3** `move('e4')` returns `{san:'e4', uci:'e2e4', from:'e2', to:'e4', piece:'p', color:'w'}` and the turn changes to `'b'`.
- **TC-4** `move('e2e4')` and `move({from:'e2',to:'e4'})` are equivalent to TC-3.
- **TC-5** An illegal move (`'e5'` at the start) returns `null`, doesn't throw, and leaves the position unchanged.
- **TC-6** `'0-0'` is accepted after 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 and returns `san:'O-O'`.
- **TC-7** Promotion works with `'e8=Q'`, `'e8Q'` and `'e7e8q'`; `promotion:'q'`.
- **TC-8** `move('Nf3+')` is accepted where Nf3 isn't check (the suffix is ignored).
- **TC-9** `positionKey` drops the halfmove and fullmove counters.
- **TC-10** After 1.e4, the key's ep field is `-` (no legal ep capture).
- **TC-11** After 1.e4 a6 2.e5 d5, the key's ep field is `d6` (exd6 is legal).
- **TC-12** Transposition: 1.Nf3 d5 2.d4 and 1.d4 d5 2.Nf3 give equal keys.
- **TC-13** `undo()` restores the previous FEN; `clone()` changes don't affect the original.
- **TC-14** `createPosition('garbage')` throws `InvalidFenError`.
- **TC-15** `sanToUci(START_FEN,'Nf3') === 'g1f3'`; `uciToSan(START_FEN,'g1f3') === 'Nf3'`; illegal → `null`.

## Out of scope
Move ordering, engine evaluation, and PGN loading (see pgn-parser).
