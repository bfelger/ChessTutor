# Spec: engine analysis (`npm run analyze`)

**Files:** `scripts/analyze.js` (CLI), `scripts/analysis/uci-engine.js`, `scripts/analysis/evaluate.js`, `scripts/analysis/checks.js`
**Tests:** `tests/scripts/uci-engine.test.js`, `evaluate.test.js`, `checks.test.js`, `analyze.test.js` · **Task:** T-032
**Decision record:** ADR-0007
**Depends on:** `specs/opening-builder.md`, `specs/game-builder.md`, `specs/chess-adapter.md`, `specs/pgn-parser.md#tree-helpers`

## Purpose
Evaluate every position in our content with a local Stockfish and list the places where
the moves, marks or tagged claims look wrong. It reports; it never edits files.

## Scores {#scores}
```js
/** @typedef {{cp:number} | {mate:number}} Score
 *   Always from WHITE's point of view. mate > 0: White mates in that many moves;
 *   mate < 0: Black does. */
export function winPercent(score: Score): number;   // White's chances, 0–100 (checks.js)
```
- `cp` → `50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)`. `mate > 0` → 100, `mate < 0` → 0.
- The **loss** of a move is how many points of `winPercent` it costs the side that played
  it, never below 0. Using win percent means a slip in a won position counts for little.
- Positions with no legal moves never go to the engine. Their entry is
  `{over:'checkmate'}` or `{over:'stalemate'}`. Checkmate counts as 100 for the side that
  gave it, and stalemate as 50.

## Engine (`uci-engine.js`) {#engine}
```js
export function createEngine({ command, args = [], spawn, timeoutMs = 60000 }): Engine;
//   init(): Promise<{name:string}>               uci → uciok; Threads 1, Hash 64; isready
//   evaluate(fen, depth): Promise<Score>         ucinewgame, isready, position fen, go depth
//   quit(): Promise<void>
```
- UCI scores are from the side to move. Convert them to White's point of view.
- Use the last `info` line that has a `score` without `lowerbound`/`upperbound`.
- `init` or `evaluate` rejects with `EngineError` if the process can't start, exits early, or
  passes `timeoutMs` without finishing. No engine process is left running afterwards.
- One `evaluate` at a time per engine; a second call while busy rejects.

## Evaluating many positions (`evaluate.js`) {#evaluate}
```js
export async function evaluateAll(fens, { engines, depth, cache, onProgress }): Promise<Map<fen, Entry>>;
//   engines: initialized Engines, used as a pool · Entry = Score | {over}
export function createCache({ read, write, engineName }): { get(fen, depth), set(fen, depth, score), flush() };
```
- Each unique FEN is evaluated once. The result doesn't depend on order or on the number of engines.
- The cache key is engine name, depth and full FEN. Flush at the end and after every 100 new
  results, so an interrupted run can continue. An unreadable cache is ignored, not fatal.
- The cache file is `.analysis-cache.json` in the project root. It is git-ignored.

## Tags {#tags}
Written inside comments like other directives. The parser already keeps them in
`directives.raw` and hides them from readers. If a move needs both tags, put them in the
**same** comment, because a later comment on that move replaces the earlier `raw`. Use one
`[%claim …]` per move and separate claims with commas; of two, only the last is kept.
Tags belong to moves, so one before the first move is a `bad-claim`. So is an empty tag
(`[%claim]`, `[%accept]`), which the parser leaves in the visible text.

| Tag | Meaning |
|---|---|
| `[%claim a, b]` | Claims about the position **after** this move. All must hold. |
| `[%accept "reason"]` | "We know." Hides this move's `loss` and mark findings, and `bad-line` from this move down. The reason is required. Never hides claims. |

| Claim | Holds when |
|---|---|
| `equal` | between −60 and +60 cp |
| `white-better`, `black-better` | at least 60 cp for that side, or it mates |
| `white-wins`, `black-wins` | at least 250 cp for that side, or it mates |
| `white-mates`, `black-mates` | that side has a forced mate; `white-mates-3` means in 3 moves or fewer |
| `threatens-mate-N` | if the opponent passed, the side that just moved could mate in N moves or fewer |
| `threatens-SAN`, e.g. `threatens-Nxc7` | if the opponent passed, that move would be legal; with `#`, it must also be mate |

For `threatens-…`, "passing" flips the side to move and clears en passant. If the opponent
is in check they can't pass, so the claim is a `bad-claim`. `threatens-SAN` needs no engine.
A finished position satisfies `…-mates` and `…-wins` for the side that gave mate.

## Checks (`checks.js`) {#checks}
```js
/** @typedef {{file, line, col, code, message, nodeId}} Finding */
export function positionsNeeded(item): string[];   // every FEN the checks will look up, including "passed" ones
export function checkItem(item, evals: Map<fen, Entry>): Finding[];   // pure; file order
//   item = { kind:'opening', file, opening } | { kind:'game', file, game }
```

| Code | When |
|---|---|
| `loss` | Opening: a learner move loses ≥ 10 points, or an opponent move ≥ 15, with no `?`, `??` or `?!`. Game: any move, variations included, loses ≥ 15 without one of those marks. Not reported when `mark-too-kind` is, so a move gets one finding. |
| `mark-too-kind` | A `!` or `!!` move loses ≥ 5, or a `?!` move loses ≥ 15. |
| `mark-too-harsh` | A `?` or `??` move loses < 5. |
| `bad-line` | Opening: after a move, the learner's win percent is below 35. Reported once, at the first such move on each branch. |
| `false-claim` | A claim doesn't hold. The message gives the engine's score. |
| `bad-claim` | An unknown claim, an impossible pass, an empty `[%accept]` reason (`""`), an empty tag, or a tag before the first move. |

- `!?` is never checked.
- Messages show the move, the scores before and after (`+0.35`, `#3`, `#-2`), and the points lost.
- Evaluations near a threshold can go either way. A finding means "look at this", not "this is wrong".

## CLI {#cli}
`node scripts/analyze.js [file.pgn …] [--depth 20] [--jobs N] [--no-cache]`
- With no files, it checks everything in both manifests. A file's folder (`openings` or
  `games`) decides its kind.
- `--jobs` is the number of engines. Default: half the CPU cores, at least 1, at most 8.
- The engine is `STOCKFISH_PATH`, or `stockfish` on the `PATH`.
- Progress goes to stderr. Findings go to stdout as `file:line:col  code  message`, then
  `Stockfish 17, depth 20: 32 files, 1422 positions, 5 findings`.
- **Exit codes:** 0 = no findings, 1 = findings, 2 = couldn't run (no engine, bad option, or a
  file that doesn't build). For a missing engine, say how to install it and set `STOCKFISH_PATH`.
- On Ctrl+C, save the cache, stop every engine and exit 2.

## Test cases
Use `tests/helpers/fake-uci.js`, a small Node script that speaks UCI and returns scripted
scores. **No test may need Stockfish.** The CLI tests need Node 20.19 or later.

Engine:
- **TC-EN1** `init` returns the engine's name; `evaluate` returns the last exact score, ignoring bounds.
- **TC-EN2** With Black to move, `cp 50` becomes `{cp:-50}` and `mate 2` becomes `{mate:-2}`.
- **TC-EN3** A missing command, an early exit and a timeout each reject with `EngineError`, and no process stays alive.
- **TC-EN4** A second `evaluate` while one is running rejects.

Evaluate:
- **TC-EV1** Duplicate FENs are evaluated once; 1 engine and 3 engines give the same map.
- **TC-EV2** Checkmate and stalemate never reach the engine.
- **TC-EV3** Cached positions aren't sent again; a different depth or engine name misses the cache.
- **TC-EV4** A corrupt cache is ignored and rewritten.

Checks (scores given directly, no engine):
- **TC-CK1** `winPercent`: 0 → 50, symmetric for ±cp, and 100/0 for mates.
- **TC-CK2** Loss is measured for the side that moved, for White and for Black, and is never negative.
- **TC-CK3** `loss` thresholds: learner 10, opponent 15, game 15; just below reports nothing; a `?!` suppresses it.
- **TC-CK4** `mark-too-kind` and `mark-too-harsh` at and just under their thresholds; `!?` is never reported.
- **TC-CK5** `bad-line` is reported once per branch, for a white and a black learner.
- **TC-CK6** Each claim in the table has one case that holds and one that fails.
- **TC-CK7** `threatens-Qxg7#` fails when the queen's check isn't mate; a pass while in check is `bad-claim`.
- **TC-CK8** `[%accept "known gambit"]` hides `loss` and marks on its move and `bad-line` below it, but not a `false-claim`.
- **TC-CK9** Every FEN that `checkItem` looks up is in `positionsNeeded`.
- **TC-CK10** Findings are in file order, so a variation comes before the rest of the main line.
- **TC-CK11** A tag before the first move and an empty tag, before or after a move, are each a `bad-claim`.
- **TC-CK12** An unsound `!` move gets `mark-too-kind` only, not `loss` as well.

CLI (`spawnSync` with the fake engine and temp folders):
- **TC-AN1** Clean content → only the summary, exit 0.
- **TC-AN2** One finding → a `file:line:col  code  message` line, exit 1.
- **TC-AN3** No engine → exit 2, with a message naming `STOCKFISH_PATH`.
- **TC-AN4** Naming one file checks only that file; an illegal move in it → exit 2.
- **TC-AN5** A second run uses the cache and gives identical stdout.

## Out of scope
Showing evaluations in the app, suggesting or applying fixes, checking history or prose,
running in `npm test`, downloading Stockfish.
