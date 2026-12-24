# Spec: guess the move (session, answer data, `npm run guess-data`)

**Files:** `src/core/guess-session.js`, `src/core/guess-data.js` (T-034) · `scripts/guess-data.js`, `scripts/analysis/guess-moves.js` (T-035) · data: `games/guess-moves.json` (T-037)
**Tests:** `tests/core/guess-session.test.js`, `tests/core/guess-data.test.js`, `tests/scripts/guess-moves.test.js`, `tests/scripts/guess-data.test.js`
**Story:** US-9 · **Decision record:** ADR-0009 · **Screen:** `specs/ui-views.md#guess`

## Purpose
Replay a famous game from the featured player's side. At each of their moves you guess what
they played. Where they missed something significantly better, you try to beat their move instead.

## Which moves are guessed {#which-moves}
- The **hero** is the side in `game.orientation`. The other side's moves play by themselves.
- Guessing starts at move `game.guessFrom` (header `GuessFrom`, default 6). Earlier moves play
  by themselves, because opening moves are a matter of choice.
- A position with only one legal move also plays by itself.
- Only the main line is used. Variations are never entered.

## Answer data {#data}
```json
{ "version": 1, "engine": "Stockfish 19", "depth": 20, "confirmDepth": 26,
  "games": { "kasparovs-immortal": [
    { "ply": 55, "played": "d4c3", "good": [], "better": ["e7a7"] } ] } }
```
- `ply` counts half-moves from 1. Moves are UCI, best first. `played` is in neither list.
- A **challenge** is an entry whose `better` isn't empty.

```js
// guess-data.js
/** @typedef {{ply:number, played:string, good:string[], better:string[]}} GuessEntry */
export function parseGuessData(text: string): Record<string, GuessEntry[]>;  // throws GuessDataError
export function guessPlies(game: Game): {ply:number, node:PositionNode}[];   // the guessed moves; node = the played move
export function checkGuessData(game, entries): {code:'stale-guess'|'missing-guess', ply:number, message}[];
```
- `stale-guess`: `ply` isn't guessed, `played` isn't the game's move, or a listed move is
  illegal there or listed twice (`played` included), or the ply is repeated. `missing-guess`: a guessed ply has no entry.

## Session {#session}
```js
export function createGuessSession(game: Game, entries: GuessEntry[] | null): GuessSession;

/** @typedef {'auto'|'guess'|'challenge'|'complete'} GuessStatus
 * @typedef {{status:GuessStatus, node:PositionNode, fen:string, lastMove:{from,to}|null,
 *   path:PositionNode[],
 *   target: PositionNode|null,     // challenge only: the move to beat
 *   wrongThisMove:number,
 *   hintLevel:0|1|2, hint:{from,to,san}|null,   // hint is null at level 0; to and san are null at level 1
 * }} GuessState
 * @typedef {{verdict:'matched'|'good'|'beat'|'equal'|'wrong'|'illegal',
 *   san:string|null,               // the guess
 *   played:PositionNode|null,      // set when the session advanced
 *   revealed:boolean}} GuessResult */

// GuessSession:
//   state(): GuessState
//   playNext(): PositionNode           // only when 'auto', else throws StateError
//   submit(input: string|{from,to,promotion?}): GuessResult   // only when 'guess'|'challenge', else StateError
//   hint(): GuessState                 // raises hintLevel up to 2
//   restart(): GuessState
//   summary(): {guesses, matched, good, helped, challenges, beaten}
```
Rules:
1. An accepted guess always continues with the move **actually played**, whatever was guessed.
2. **guess:** the played move → `matched`. A `good` move → `good`. Both advance. Anything else → `wrong`.
3. **challenge:** a `better` move → `beat`, and it advances. The played move or a `good` one →
   `equal`: it doesn't advance and doesn't count against you. Anything else → `wrong`.
4. An illegal move → `illegal`; nothing changes.
5. The third wrong guess at a position sets `revealed` and `hintLevel` 2. You still play the move yourself.
6. The hint is the played move, or in a challenge the first `better` move.
7. **Scoring:** a guess accepted with no wrong try and no hint counts as `matched`, `good` or
   `beaten`; otherwise as `helped`. `guesses` counts every accepted guess so far, and `challenges` those that were challenges.
8. An entry with a `checkGuessData` problem is ignored, so that move accepts only the played move.

## Making the data {#cli}
`node scripts/guess-data.js [game-id …] [--check] [--jobs N]` (needs `STOCKFISH_PATH`, like `npm run analyze`)
```js
// guess-moves.js: pure
export function shortlist(playedScore, scores: Map<uci, Entry>, side): uci[];
export function classify(playedScore, scores: Map<uci, Entry>, side): {good:uci[], better:uci[]};
```
Moves are compared by `winPercent` (`specs/analysis.md#scores`) of the position **after** each
move, from the hero's side. Every score comes from the shared engine pool and cache.
1. Score every legal move at depth 12. Shortlist those less than 15 points worse than the played move.
2. Score the shortlist and the played move at depth 20.
3. If any move is at least 5 points better than the played one, score those moves and the
   played one again at depth 26, and judge them by those scores. Scores are only ever compared at
   the same depth: the other moves keep their depth-20 verdict.
4. `better`: at least **8 points** better than the played move ("significantly better").
   `good`: less than **3 points** worse, and not `better`. Both best first (faster mates first;
   moves confirmed at depth 26 before the rest).
- It rewrites only the named games, or all of them, and prints every challenge as
  `opera-game 6. Bc4 (+1.17): Qb3 (+1.87)`.
- Naming games is refused (exit 2) if the file was made with another engine version, because `engine`
  describes the whole file.
- One position may take up to 30 minutes at depth 26. A first run of ten games takes over an hour;
  later runs use the cache.
- If the position before a move scores at least 8 points better than the position after it (both at depth 20) but no
  `better` move is found, print a warning: the shortlist may have missed something.
- `--check` writes nothing and exits 1 if the file would change. Exit codes are otherwise 0, or 2 if it couldn't run.
- The same engine version gives the same file, whatever `--jobs` is.

`validate-games.js` also reads the file: `stale-guess` is an error, `missing-guess` a warning
(one line per game). A missing file is one warning. An unreadable file, or data for a game that isn't
in the manifest, is also `stale-guess`.

## Content rules for challenges
1. The note on the played move says what was better **and why**, with a short variation.
2. The note on the opponent's move before it must not give the answer away.
3. Be fair: many of these moves were brave choices that worked over the board. Say so.

## Test cases
Data:
- **TC-GD1** Valid text parses; bad JSON, a wrong `version` or a malformed entry throws `GuessDataError`.
- **TC-GD2** `guessPlies` respects `guessFrom`, White and Black heroes, and skips a position with one legal move.
- **TC-GD3** `checkGuessData` reports a wrong `played`, an illegal listed move, an extra or repeated ply, a move listed twice and a missing ply.

Session:
- **TC-GS1** Before `guessFrom` the status is `auto`; `playNext` walks to the first guess, for White and for Black.
- **TC-GS2** The played move → `matched`, and the session advances.
- **TC-GS3** A `good` move → `good`, and the next position follows the played move, not the guess.
- **TC-GS4** Other moves → `wrong`; the third is `revealed` with hint level 2; an illegal move changes nothing.
- **TC-GS5** Challenge: status and `target` are set; `better` → `beat`; the played move and a `good` one → `equal`, with `wrongThisMove` unchanged.
- **TC-GS6** In a challenge the hint is the first `better` move; elsewhere it is the played move.
- **TC-GS7** A guess after a hint or a wrong try counts as `helped`; the summary adds up.
- **TC-GS8** `null` entries or a stale entry → only the played move is accepted there.
- **TC-GS9** `submit` during `auto` and `playNext` during `guess` throw `StateError`; `restart` clears everything.
- **TC-GS10** The last main-line move → `complete`, whichever side plays it.

Script (scores given directly, or the fake engine; no test needs Stockfish):
- **TC-GM1** `classify` at and just under 3 and 8 points, for White and for Black.
- **TC-GM2** A move that mates counts as 100, and one that stalemates as 50.
- **TC-GM3** `shortlist` at and just under 15 points.
- **TC-GM4** A move that is 8 points better at depth 20 but not at depth 26 isn't a challenge, and depth-20 scores are never compared with depth-26 ones.
- **TC-GM5** The CLI writes the documented format; naming one game leaves the others unchanged, and is refused if the engine version differs.
- **TC-GM6** `--check` exits 0 on fresh data and 1 on changed data, and writes nothing.
- **TC-GM7** Validate: stale data, or data for an unknown game, is an error; missing data or a missing file is only a warning.

## Out of scope
Guessing the other side's moves, saving scores between visits, showing evaluations, choosing a difficulty.
