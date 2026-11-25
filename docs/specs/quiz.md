# Spec: quiz (Identify mode questions)

**File:** `src/core/quiz.js` · **Tests:** `tests/core/quiz.test.js` · **Task:** T-010
**Depends on:** `specs/identifier.md` (`identifyKeys`, `namesAt`), `Opening` (`specs/opening-builder.md`)
**Stories:** US-1

## Purpose
Generate multiple-choice questions: "Here are some moves; which opening is this?"

## API

```js
/** @typedef {{name:string, eco:string|null}} Choice
 *  @typedef {{
 *    moves: {san:string, uci:string, from:string, to:string}[],  // in order from the start position
 *    answer: Choice & {openingId:string, nodeId:string},
 *    choices: Choice[],     // includes answer; shuffled with rng
 * }} Question */

export function createQuiz({ openings, index, rng = Math.random, advanced = false,
                             numChoices = 4, minPly = 3,
                             continuations = advanced }): Quiz;
// Quiz:
//   next(): Question            // throws QuizError('not-enough-names') if there are < 2 distinct line names
//   check(question, choiceName: string): boolean
//   allNames(): Choice[]        // distinct line names in the playable set, sorted by name
```

## Generation algorithm
1. **Candidate targets:** every node (playable under `advanced`) whose `ply >= minPly`
   and whose `lineName` differs from its parent's lineName (the node where a name
   *starts*), **plus** each opening's root-level name, targeted at node ply ≥ minPly on
   its mainline. If no node in that opening is at minPly or deeper, use its last mainline node.
2. Pick a target uniformly with `rng`.
3. `moves` = the path to the target. If `continuations` is true (default: same as
   `advanced`), optionally extend by 0–2 more plies along children[0] (chosen with rng),
   **but only while the identified name stays the same**. With `continuations` false (basic
   mode) `moves` ends exactly at the target and `rng` is not consumed for the extension.
4. **Sanity check:** `identifyKeys(index, keys)` must return `answer.name`. If it doesn't
   (a transposition ambiguity), try another target. Give up after 20 tries →
   `QuizError('no-question')`.
5. **Distractors:** take other distinct names in this order and stop when full:
   (a) the same first move, (b) the same ECO letter, (c) any. Shuffle within each group with rng.
   **Never use a name that is also valid for the final position:** leave out every name in
   `namesAt(index, lastKey)` (`specs/identifier.md`), where `lastKey` is the key after the
   last move in `moves`. So when two openings share a position, a choice that's
   correct for the other opening is never marked wrong.
6. If there are fewer distinct names than `numChoices`, return fewer choices (minimum 2).
   If excluding names leaves no distractor at all, this target fails: try another one (it
   counts toward the 20 tries in step 4).

## Test cases (fixtures: `italian-sample.pgn` + `queens-gambit.pgn` + `sicilian-mini.pgn`)
- **TC-1** With a seeded rng, `next()` is deterministic.
- **TC-2** `choices` contains the answer exactly once, and the names are distinct.
- **TC-3** Every generated question passes `identifyKeys(...).name === answer.name` (100 seeds).
- **TC-4** Core mode never targets an advanced-only name (e.g. "Møller Attack").
- **TC-5** Advanced mode can target "Møller Attack" (some seed in 0..200 does).
- **TC-6** Distractor order: for an answer starting 1.e4, choices prefer other 1.e4 names over 1.d4 names when enough exist.
- **TC-7** Only one distinct name available → throws `QuizError` with code `not-enough-names`.
- **TC-8** `check` matches names case-sensitively and exactly.
- **TC-9** `moves.length >= minPly` for all questions.
- **TC-10** Shared positions. Openings = the three fixtures plus `sicilian-open-mini.pgn`
  (`Opening "Open Sicilian"`, `1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4`, no `[%name]`). For
  seeds 0..200 (advanced and core): no choice other than the answer is in
  `namesAt(index, lastKey)`. At least one of those questions ends at a position that
  sicilian-open-mini also reaches, so the test can't pass vacuously.
- **TC-11** If the only other names are all valid at the final position, there's no
  distractor and `next()` throws `QuizError('no-question')`. Use two inline openings with
  identical moves and different base names.
- **TC-12** `continuations:false` (and default core mode): for seeds 0..200, `moves.length`
  equals the `ply` of the node `answer.nodeId`. With `continuations:true`, some seed ends later.

## Out of scope
Animation, scoring and streaks (the view handles those), and spaced repetition for quiz items.
