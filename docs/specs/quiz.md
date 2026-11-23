# Spec: quiz (Identify mode questions)

**File:** `src/core/quiz.js` · **Tests:** `tests/core/quiz.test.js` · **Task:** T-010
**Depends on:** `specs/identifier.md` (`identifyKeys`), `Opening` (`specs/opening-builder.md`)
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
                             numChoices = 4, minPly = 3 }): Quiz;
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
3. `moves` = the path to the target. Optionally extend by 0–2 more plies along
   children[0] (chosen with rng), **but only while the identified name stays the same**.
4. **Sanity check:** `identifyKeys(index, keys)` must return `answer.name`. If it doesn't
   (a transposition ambiguity), try another target. Give up after 20 tries →
   `QuizError('no-question')`.
5. **Distractors:** take other distinct names in this order and stop when full:
   (a) the same first move, (b) the same ECO letter, (c) any. Shuffle within each group with rng.
6. If there are fewer distinct names than `numChoices`, return fewer choices (minimum 2).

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

## Out of scope
Animation, scoring and streaks (the view handles those), and spaced repetition for quiz items.
