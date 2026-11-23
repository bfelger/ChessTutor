# Spec: identifier

**File:** `src/core/identifier.js` · **Tests:** `tests/core/identifier.test.js` · **Task:** T-007
**Depends on:** `Opening`/`PositionNode` (`specs/opening-builder.md`), `positionKey` + `createPosition` (`specs/chess-adapter.md`)
**Stories:** US-1

## Purpose
Name an opening from a sequence of moves, and handle transpositions. Used by the
Identify Explorer, by the quiz (to make sure a question can be answered), and to show
the current name in other views.

## API

```js
/** @typedef {{openingId:string, nodeId:string, name:string, eco:string|null,
 *   ply:number, level:'core'|'advanced', order:number}} IndexEntry
 *  order = opening's position in the input array (for stable tie-breaks) */

export function buildPositionIndex(openings: Opening[]): Map<string, IndexEntry[]>;
// One entry per PositionNode (not root), keyed by node.key.

/** @typedef {{name:string, eco:string|null, openingId:string, nodeId:string,
 *   matchedPly:number,   // how many of the given plies are covered by the match (1-based)
 *   exact:boolean,       // the LAST given position is in the index
 *   continuations: {san:string, uci:string, name:string, level:string}[] // children of the matched node(s), deduped by uci
 * }} Identification */

export function identifyKeys(index, keys: string[]): Identification | null;
// keys[i] = positionKey after ply i+1. Finds the LARGEST i with keys[i] in the index.

export function identifyMoves(index, moves: string[], openings: Opening[]): Identification | null;
// Convenience: replays SAN or UCI moves from the start with the adapter, then calls identifyKeys.
// Returns null if any move is illegal. `openings` is needed to look up continuations.
```

`identifyKeys` doesn't fill `continuations` (it has no tree access), so it returns `[]`.
`identifyMoves` fills them in.

## Choosing among multiple entries for the same key
1. Prefer `level: 'core'` over `advanced`.
2. Then prefer the entry with the **more specific** name (one not equal to its
   opening's base name, i.e. it came from a `[%name]`).
3. Then the lower `order`.

## Test cases (fixtures: `italian-sample.pgn`, plus a small `queens-gambit.pgn` built to transpose)
- **TC-1** An empty key list → null.
- **TC-2** `1.e4` → name "Italian Game" (base name), matchedPly 1, exact true.
- **TC-3** `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6` → "Two Knights Defense".
- **TC-4** `… 3...Bc5 4.c3` → "Giuoco Piano" (inherited).
- **TC-5** Deviation: `1.e4 e5 2.Nf3 Nc6 3.Bc4 h6` → "Italian Game", matchedPly 5, exact false.
- **TC-6** Transposition: the fixture has 1.d4 d5 2.c4 e6 3.Nc3 named QGD; the input
  `1.c4 e6 2.Nc3 d5 3.d4` → QGD, exact true.
- **TC-7** Tie-break: the same position in a core and an advanced line → core wins.
- **TC-8** `identifyMoves` with an illegal move → null.
- **TC-9** `identifyMoves` returns continuations from the matched node, deduped by uci across openings.
- **TC-10** A first move that isn't in the book (`1.h4`) → null.

## Out of scope
UI. Fuzzy name matching.
