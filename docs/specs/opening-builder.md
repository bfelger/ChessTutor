# Spec: opening-builder (+ validate CLI)

**File:** `src/core/opening-builder.js` · **CLI:** `scripts/validate-openings.js`
**Tests:** `tests/core/opening-builder.test.js` · **Task:** T-005
**Depends on:** `specs/chess-adapter.md`, `specs/pgn-parser.md`

## Purpose
Turn a `ParsedPgn` into a validated, enriched `Opening`: replay every move, attach
positions, and work out levels and line names. Every module after this one uses `Opening`.

## API

```js
/** @typedef {MoveNode & {
 *   san: string,          // canonical SAN from the adapter (overwrites the as-written SAN)
 *   uci: string, from: string, to: string,
 *   fen: string,          // after this move (root: start FEN)
 *   key: string,          // positionKey(fen)
 *   keyBefore: string,    // parent's key (root: '')
 *   level: 'core'|'advanced',
 *   lineName: string,
 *   learnerMove: boolean, // played by the learner side (root: false)
 *   children: PositionNode[]
 * }} PositionNode
 *
 * @typedef {{id:string, name:string, eco:string|null, side:'white'|'black',
 *   description:string, headers:Record<string,string>, root:PositionNode}} Opening
 *
 * @typedef {{code:'missing-header'|'bad-header'|'illegal-move'|'duplicate-move',
 *   message:string, nodeId?:string, san?:string, line?:number, col?:number}} BuildError */

export function buildOpening(parsed: ParsedPgn): {ok:true, opening:Opening} | {ok:false, errors:BuildError[]};
export function buildOpeningFromText(text: string): same | {ok:false, errors:[{code:'syntax', message, line, col}]};
```

## Rules
1. Required headers are `Id` (`/^[a-z0-9]+(-[a-z0-9]+)*$/`), `Opening`, and `Side`
   (`white`|`black`). Missing → `missing-header`; malformed → `bad-header`.
2. Each move is replayed from its parent's position. Illegal → `illegal-move`, with
   nodeId, san, line and col. **Collect every error**: after an illegal move, skip that
   subtree and keep validating its siblings.
3. Two siblings with the same canonical SAN → `duplicate-move`.
4. **Level:** root children[0] is core. For any node, `children[0]` inherits the
   parent's level, and `children[1..]` are `advanced`. A node's own `directives.level`
   overrides that, and the override passes down by the same rule.
5. **lineName:** `directives.name` if present, else the parent's lineName (root =
   `Opening` header).
6. **learnerMove:** `side==='white'` ⇒ odd ply; `side==='black'` ⇒ even ply.
7. `description` = `root.comments.join('\n\n')`.
8. The input is not mutated (return new nodes).

## CLI {#cli}
`node scripts/validate-openings.js [dir=openings]`
- Reads `<dir>/manifest.json`, then builds each listed file.
- Also checks that every `Id` is unique, that the file name equals `<Id>.pgn` (warning
  only), and that every manifest file exists.
- Prints `file:line:col  code  message` for each error, then a summary
  `N openings, M errors` (N = manifest entries). Errors without a position use `1:1`.
- Extra codes: `missing-file` (a manifest entry whose file doesn't exist) and
  `duplicate-id` (an `Id` already used by an earlier file). Both count as errors.
- A file name that differs from `<Id>.pgn` prints a `warning` line in the same format;
  warnings are not counted in M and don't affect the exit code.
- **Name conflicts:** after building every file, the CLI calls `findNameConflicts` from
  `specs/identifier.md#name-conflicts` on the openings that built successfully, in
  manifest order. It prints one `warning` per conflict, at the node's `loc` in the later
  file:
  `file:line:col  warning  "Open Sicilian" here, but sicilian-mini calls this position "Sicilian Defense". The quiz and Explorer will use only one name; give the shared moves the same [%name] in both files.`
  (one `<openingId> calls this position "<name>"` clause per entry in `others`, joined with `; `).
- A missing or unparseable `manifest.json` (or one without an `openings` array) prints a
  message naming the manifest path to stderr and exits 1, with no summary line.
- Exit code 0 if there are no errors, 1 otherwise.

## Test cases (fixtures in `tests/fixtures/`)
- **TC-1** A valid fixture → ok, with `id`, `name`, `eco`, `side`, and `description` from root comments.
- **TC-2** Every node has a `fen` matching the adapter's replay; root.fen = START_FEN.
- **TC-3** `keyBefore` of a child equals its parent's `key`.
- **TC-4** `uci`, `from` and `to` are populated (e.g. e4 → `e2e4`).
- **TC-5** SAN is canonicalized: as-written `Nf3+` (not check) → `Nf3`; `0-0` → `O-O`.
- **TC-6** Levels: the mainline is all core, a variation is advanced, a node under a
  variation's mainline is advanced, and `[%level core]` on a variation makes it and its
  mainline descendants core.
- **TC-7** lineName: inherited, overridden by `[%name]`, and the override passes to descendants only.
- **TC-8** learnerMove for side white and side black.
- **TC-9** Missing `Side` → `missing-header`; `Side "green"` → `bad-header`.
- **TC-10** An illegal move in a variation → one `illegal-move` error with correct
  line, col and nodeId, and errors in other branches are still reported (two illegal
  moves in different branches → 2 errors).
- **TC-11** Duplicate sibling moves (`2. Nf3 (2. Nf3)`) → `duplicate-move`.
- **TC-12** `buildOpeningFromText` with a syntax error → `{ok:false, errors:[{code:'syntax',…}]}`.
- **TC-13** The input object is unchanged after building (deep-equal before and after).
- **TC-14** CLI name conflict: a temp dir whose manifest lists `sicilian-mini.pgn` then
  `sicilian-open-mini.pgn` → exactly one `warning` line, pointing at
  `sicilian-open-mini.pgn` and naming both "Open Sicilian" and "Sicilian Defense"; summary
  `2 openings, 0 errors`; exit code 0.

## Out of scope
Fetching files (repository), indexing (identifier).
