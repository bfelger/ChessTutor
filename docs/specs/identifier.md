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

```js
export function namesAt(index, key: string): string[];
// Every distinct `name` among index.get(key), in index order (best entry first). [] if the key isn't indexed.

/** @typedef {{openingId:string, nodeId:string, ply:number, san:string,
 *   loc:{line:number,col:number}|undefined,   // the node's source position (MoveNode.loc)
 *   name:string,                               // this node's lineName
 *   others:{openingId:string, name:string}[]   // earlier openings naming the same position differently, deduped
 * }} NameConflict */

export function findNameConflicts(openings: Opening[]): NameConflict[];
// See "Name conflicts" below. Results are in opening order, then pre-order within each tree.
```

## Name conflicts {#name-conflicts}
Two openings can reach the same position (a shared opening sequence or a transposition)
and give it different line names. The tie-break below then picks one, and the other name
is never shown there. `findNameConflicts` lists these spots so authors can fix them
(usually by giving the shared moves the same `[%name]` in both files).

- Walk each opening in input order. For node N in opening O, its **conflicting
  entries** are the index entries at `N.key` from openings that come **before** O and
  whose `name` differs from `N.lineName`. So each pair of openings is reported once, by the
  later one.
- Report N only if it has conflicting entries **and** N's parent (in O) had none. That
  gives one report per run of shared positions instead of one per ply. The root counts as
  having none.
- Positions shared within one opening are never conflicts.
- All levels count (core and advanced).

## Choosing among multiple entries for the same key
1. Prefer `level: 'core'` over `advanced`.
2. Then prefer the entry with the **more specific** name (one not equal to its
   opening's base name, i.e. it came from a `[%name]`).
3. Then the lower `order`.

## Test cases (fixtures: `italian-sample.pgn`, plus a small `queens-gambit.pgn` built to transpose; TC-11+ also use `sicilian-mini.pgn` and `sicilian-open-mini.pgn`)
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
- **TC-11** `namesAt`: a key that the italian-sample and sicilian-mini fixtures both reach (after `1.e4`)
  → both base names, best first; an unknown key → `[]`.
- **TC-12** `findNameConflicts([sicilian-mini, sicilian-open-mini])` → exactly one conflict, at
  `1.e4` in sicilian-open-mini (ply 1, name "Open Sicilian", others = [sicilian-mini /
  "Sicilian Defense"]). The later shared plies are part of the same run, so they aren't reported.
- **TC-13** Order matters: `findNameConflicts([sicilian-open-mini, sicilian-mini])` → one
  conflict, reported in sicilian-mini.
- **TC-14** Same name, no conflict: two openings sharing positions under an identical
  lineName → `[]`. (Build two tiny inline PGNs.)
- **TC-15** A run that breaks and starts again is reported twice. Inline PGNs: A =
  `[Opening "A"] 1.e4 e5 2.Nf3 Nc6 3.Bc4`, B = `[Opening "B"] 1.e4 e5 2.Bc4 Nc6 3.Nf3`.
  `findNameConflicts([A, B])` → 2 conflicts, both in B: ply 1 (`e4`) and ply 5 (`Nf3`,
  where the moves transpose back into A).
- **TC-16** A single opening that transposes into itself → `[]`.

## Out of scope
UI. Fuzzy name matching.
