# Spec: trainer (Learn and Practice sessions)

**Files:** `src/core/learn-session.js` (T-008), `src/core/practice-session.js` (T-009)
**Tests:** `tests/core/learn-session.test.js`, `tests/core/practice-session.test.js`
**Depends on:** `Opening`/`PositionNode` (`specs/opening-builder.md`), `createPosition` (`specs/chess-adapter.md`)
**Stories:** US-2, US-3, US-4

Both are **pure state machines**. They don't use timers or the DOM, and randomness is
injected. The UI calls them and renders what they return.

### Shared: which children are "in play"
`playableChildren(node, advanced)` = `advanced ? node.children : node.children.filter(c => c.level === 'core')`.
Export it from `practice-session.js`; learn-session imports it.

---

## Learn session {#learn-session}

```js
export function createLearnSession(opening: Opening, { advanced = false } = {}): LearnSession;

/** @typedef {{
 *   node: PositionNode,              // current node (root at start)
 *   fen: string,
 *   lastMove: {from,to} | null,
 *   ply: number,
 *   lineName: string,
 *   comments: string[], nags: string[],
 *   path: PositionNode[],            // root excluded
 *   branches: {index:number, san:string, level:string, lineName:string}[], // playableChildren of node
 *   canPrev: boolean, canNext: boolean
 * }} LearnState */

// LearnSession:
//   state(): LearnState
//   next(branchIndex = 0): LearnState     // index into `branches` (NOT node.children); no-op at the end
//   prev(): LearnState                     // no-op at root
//   goTo(nodeId): LearnState               // throws RangeError for an unknown id
//   toStart(): LearnState
//   toEnd(): LearnState                    // follows branches[0] repeatedly
//   setAdvanced(bool): LearnState          // if the current node isn't playable in the new mode, go to the nearest playable ancestor
```

Learn test cases:
- **TC-L1** The initial state is the root, fen = start, canPrev false, `branches` lists playable children.
- **TC-L2** `next()` repeatedly walks the mainline; lastMove and comments update.
- **TC-L3** `prev()` returns to the parent; at root it's a no-op.
- **TC-L4** In core mode, advanced variations don't appear in `branches`.
- **TC-L5** In advanced mode, `next(1)` enters a variation and `lineName` changes when a `[%name]` applies.
- **TC-L6** `goTo` a deep variation id gives the correct `path`.
- **TC-L7** `toEnd` stops at the last mainline node; canNext false.
- **TC-L8** `setAdvanced(false)` while inside an advanced variation moves to the deepest core ancestor.

---

## Practice session {#practice-session}

```js
export function createPracticeSession(opening: Opening, {
  advanced = false,
  rng = Math.random,                          // () => [0,1)
  chooseReply = (candidates, ctx) => candidates[Math.floor(ctx.rng() * candidates.length)],
  maxWrongBeforeReveal = 3,
} = {}): PracticeSession;

/** @typedef {'opponent-to-move'|'learner-to-move'|'complete'} Status
 *
 * @typedef {{
 *   status: Status,
 *   node: PositionNode, fen: string, lastMove: {from,to}|null,
 *   lineName: string,
 *   expected: PositionNode[],      // playable learner children (empty unless learner-to-move)
 *   wrongThisMove: number,
 *   hintLevel: 0|1|2,              // 0 none, 1 from-square shown, 2 full move shown
 *   path: PositionNode[]
 * }} PracticeState
 *
 * @typedef {{verdict:'correct'|'alternative'|'wrong'|'illegal',
 *   node?: PositionNode,           // the matched tree node (correct/alternative)
 *   expectedSan: string[],
 *   revealed: boolean,             // true when this wrong move reached maxWrongBeforeReveal
 *   attempt?: {moveKey:string, correct:boolean}   // for progress; see below
 * }} SubmitResult */

// PracticeSession:
//   state(): PracticeState
//   submit(input: string | {from,to,promotion?}): SubmitResult   // only valid when learner-to-move, else throws StateError
//   playOpponent(): PositionNode       // only when opponent-to-move, else throws StateError
//   hint(): PracticeState              // raises hintLevel up to 2
//   restart(): PracticeState
//   summary(): {plies:number, learnerMoves:number, firstTryCorrect:number, mistakes:number, accuracy:number, lineNodeIds:string[]}
```

### Rules
1. **Start:** the current node is root. Status is determined by whose turn it is versus `opening.side`.
2. **After any move**, the next status is:
   - `complete` if the node has no **playable** children
   - otherwise `learner-to-move` or `opponent-to-move` depending on whose turn it is.
3. **submit:**
   - Resolve the input with the adapter from the current fen. If it's illegal → verdict
     `illegal` and the state doesn't change. Illegal moves don't count as mistakes.
   - Matches a node in `expected` (by uci) → **correct**: advance, reset
     `wrongThisMove` and `hintLevel`.
   - Matches a learner child that **isn't playable** (an advanced move in core mode) →
     **alternative**: don't advance and don't count a mistake.
   - Otherwise → **wrong**: `wrongThisMove++` and `mistakes++`. When `wrongThisMove`
     reaches `maxWrongBeforeReveal`, set `revealed: true` and `hintLevel = 2`.
   - `attempt` is included **once per learner node**, on the first `correct` or `wrong`
     verdict at that node. `correct` = whether that first verdict was correct AND
     `hintLevel` was 0. `moveKey` = `${opening.id}|${node.key}|${uci}`
     (`node` being the position before the move). On a `correct` verdict, `uci` is the move
     the learner actually played (so each of several expected moves has its own record).
     On a first `wrong` verdict no expected move was played, so `uci` = `expected[0].uci`.
4. **playOpponent:** candidates = playable opponent children; pick with
   `chooseReply(candidates, {rng, node, opening})`, then advance.
5. **hint:** level 1 = the UI shows `expected[0].from`; level 2 = the UI shows the full
   SAN. A used hint makes the attempt count as not first-try.
6. `summary().accuracy` = firstTryCorrect / learnerMoves (0 when learnerMoves is 0).

Practice test cases (use a seeded rng):
- **TC-P1** Side white: the initial status is `learner-to-move` with expected `[e4]`.
- **TC-P2** Side black: the initial status is `opponent-to-move`; `playOpponent` plays the core reply.
- **TC-P3** A correct move advances, and the status becomes `opponent-to-move`.
- **TC-P4** A wrong legal move → `wrong`, no advance, mistakes 1, attempt `{correct:false}`.
- **TC-P5** An illegal move → `illegal`, nothing changes, no attempt.
- **TC-P6** Core mode with a learner-side advanced variation (7.Nc3 in the sample): playing it → `alternative`.
- **TC-P7** Advanced mode: the same move → `correct` (it's playable) and the session follows that branch.
- **TC-P8** Core mode: `playOpponent` never picks an advanced reply (run 50 times with different seeds).
- **TC-P9** Advanced mode: with a custom `chooseReply` returning the last candidate, the variation is followed.
- **TC-P10** The third wrong move sets `revealed: true` and `hintLevel` 2.
- **TC-P11** After `hint()`, a correct move gives attempt `{correct:false}`.
- **TC-P12** Only one attempt per learner node: wrong then correct → attempt only on the first submit.
- **TC-P13** Reaching a leaf → `complete`; summary numbers are correct.
- **TC-P14** `submit` while `opponent-to-move` throws `StateError`.
- **TC-P15** `restart()` returns to the initial state, and the summary counters reset.

## Out of scope
Timing and animation (UI), spaced repetition choosing *which* line to drill (T-017 uses
`chooseReply` together with progress data).
