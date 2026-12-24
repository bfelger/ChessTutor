# Spec: game-builder (+ shared position tree, validate CLI)

**Files:** `src/core/position-tree.js`, `src/core/game-builder.js` (T-024) · **CLI:** `scripts/validate-games.js` (T-026)
**Tests:** `tests/core/position-tree.test.js`, `tests/core/game-builder.test.js`, `tests/core/validate-games.test.js`
**Depends on:** `specs/chess-adapter.md`, `specs/pgn-parser.md`, `specs/opening-builder.md` · **Format:** `specs/game-format.md`

## Purpose
Turn a `ParsedPgn` into a validated `Game`. The move replay is the same job
`opening-builder` already does, so it moves to a shared module that both builders use.

---

## Position tree {#position-tree}

```js
export const ID_RE;   // moved from opening-builder
export function buildPositionTree(parsed: ParsedPgn, { side, lineName }):
  { root: PositionNode, errors: BuildError[] };
//   side: 'white' | 'black' | null    null → learnerMove is false on every node
//   lineName: string                  the root's lineName
export function buildFromText(text: string, build: (parsed) => Result): Result;
//   parses, then calls build; PgnSyntaxError → {ok:false, errors:[{code:'syntax', message, line, col}]}
```
- Implements rules 2–6 and 8 of `specs/opening-builder.md#rules`, moved without changes.
- Errors are only `illegal-move` and `duplicate-move`. Headers are the caller's job.
- `buildOpening` and `buildOpeningFromText` keep their exact API, results and error order
  (header errors first). **The existing opening-builder tests pass without edits.**

Test cases:
- **TC-PT1** `side:null` → `learnerMove` is false on every node; `side:'black'` → true on even plies.
- **TC-PT2** The root gets the given `lineName`, and children inherit it.
- **TC-PT3** An illegal move in a variation is reported with line, col and nodeId, and its
  siblings are still built.
- **TC-PT4** `buildFromText` turns a syntax error into a `syntax` error and doesn't call `build`.

---

## Game builder

```js
/** @typedef {{id:string, title:string, white:string, black:string,
 *   event:string, site:string, date:string,
 *   year:number|null,               // from Date; null when "????"
 *   result:'1-0'|'0-1'|'1/2-1/2', annotator:string,
 *   eco:string|null, openingName:string|null, openingId:string|null,
 *   orientation:'white'|'black',
 *   guessFrom:number,               // header GuessFrom, default 6 (T-034)
 *   description:string,             // root comments joined with '\n\n'
 *   headers:Record<string,string>, root:PositionNode}} Game */

export function buildGame(parsed: ParsedPgn): {ok:true, game:Game} | {ok:false, errors:BuildError[]};
export function buildGameFromText(text: string): same;
```

Rules:
1. Required headers are listed in `specs/game-format.md#headers`. Missing → `missing-header`.
   Blank or malformed → `bad-header`. Formats: `Id` and `OpeningId` match `ID_RE`; `Date`
   matches `/^(\d{4}|\?{4})\.(\d{2}|\?\?)\.(\d{2}|\?\?)$/`; `Result` is one of the three
   results (not `*`); `Orientation`, if present, is `white` or `black`;
   `GuessFrom`, if present, is a whole number from 1.
2. The movetext's result token must equal the `Result` header. Different or missing →
   `result-mismatch`. Skip this check if the `Result` header itself is missing or bad.
3. A game with no moves → `no-moves`.
4. The tree comes from `buildPositionTree(parsed, {side:null, lineName:''})`.
5. Collect every error: headers first, then `result-mismatch`, `no-moves`, then tree errors.
6. The input is not mutated.

A `Game` can be passed to `createLearnSession(game, {advanced:true})`, which only reads `root`.

Test cases (fixtures in `tests/fixtures/games/`):
- **TC-G1** A valid fixture → ok, with every field filled in and `description` from the root comments.
- **TC-G2** Optional headers left out → `eco`, `openingName`, `openingId` are null and `orientation` is `white`.
- **TC-G3** `Date "1858.??.??"` → year 1858; `"????.??.??"` → null; `"1858"` → `bad-header`.
- **TC-G4** Missing `White` and `Annotator` → two `missing-header` errors.
- **TC-G5** `Result "*"` → `bad-header`, and no `result-mismatch`.
- **TC-G6** Header `1-0` with token `0-1` → `result-mismatch`; no token at all → `result-mismatch`.
- **TC-G7** Headers but no moves → `no-moves`.
- **TC-G8** An illegal move → `illegal-move` with line and col, reported together with a header error.
- **TC-G9** A syntax error → `syntax` with line and col.
- **TC-G10** `createLearnSession(game, {advanced:true})` steps to the end, and lists a variation in `branches`.
- **TC-G11** The input object is unchanged after building.
- **TC-G13** `GuessFrom "8"` → 8; left out → 6; `"0"` or `"x"` → `bad-header`.
- **TC-G12** A blank `Title`, or a malformed `Id`, `OpeningId` or `Orientation` → `bad-header`.

---

## CLI {#cli}
`node scripts/validate-games.js [dir=games] [openingsDir=openings]`
- Same output format, summary (`N games, M errors`), exit codes, `missing-file`,
  `duplicate-id`, file-name `warning` and bad-manifest handling as
  `specs/opening-builder.md#cli`. The manifest array is `games`.
- `unknown-opening` (an error at `1:1`): `OpeningId` isn't the `Id` of any opening that
  builds successfully from `openingsDir`'s manifest. If that manifest can't be read, print
  one message to stderr and exit 1.
- No name-conflict check.
- `npm run validate` runs `validate-openings.js`, then `validate-games.js`.

Test cases (run the script with `spawnSync` on temp directories):
- **TC-GV1** A valid directory → `1 games, 0 errors`, exit 0.
- **TC-GV2** An illegal move → a `file:line:col  illegal-move` line, exit 1.
- **TC-GV3** An unknown `OpeningId` → `unknown-opening`, exit 1; a known one passes.
- **TC-GV4** A listed file that doesn't exist → `missing-file`; a repeated Id → `duplicate-id`.
- **TC-GV5** No manifest → a message on stderr, exit 1, no summary.

## Out of scope
Fetching files (`specs/game-repository.md`), judging the quality of notes, "guess the move" play (`specs/guess.md`).
