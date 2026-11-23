# Spec: storage + progress (spaced repetition)

**Files:** `src/core/storage.js`, `src/core/progress.js` · **Tests:** `tests/core/progress.test.js`, `tests/core/storage.test.js`
**Task:** T-011 · **Decision record:** ADR-0005 · **Stories:** US-7

## storage.js

```js
/** @typedef {{getItem(k):string|null, setItem(k,v):void, removeItem(k):void}} KV */
export function createMemoryStorage(initial = {}): KV;
export function createSafeStorage(backing: KV | null): KV & { degraded: boolean };
// Wraps backing. If backing is null or any call throws, it switches PERMANENTLY to
// in-memory, with degraded = true. Reads never throw.
```

## progress.js

```js
/** @typedef {{attempts:number, correct:number, streak:number,
 *   ease:number,        // starts 2.5, range [1.3, 3.0]
 *   intervalDays:number,// 0 = due now
 *   due:number,         // epoch ms
 *   last:number}} MoveRecord */

export const PROGRESS_KEY = 'chesstutor.v1.progress';

export function createProgressStore(storage: KV, { now = () => Date.now() } = {}): ProgressStore;
// ProgressStore:
//   recordAttempt(moveKey: string, correct: boolean): MoveRecord   // saves immediately
//   get(moveKey): MoveRecord | null
//   openingStats(opening: Opening, { advanced = false } = {}): OpeningStats
//   dueMoveKeys(opening, { advanced = false } = {}): string[]      // sorted most overdue first
//   nodeWeight(opening, node): number   // for chooseReply: unseen 3, due 2, else 1
//   exportJson(): string
//   importJson(json: string, { merge = true } = {}): void         // throws ProgressImportError
//   reset(openingId?: string): void

/** @typedef {{learnerMoves:number, seen:number, mastered:number,
 *   accuracy:number, due:number, coverage:number}} OpeningStats
 *  learnerMoves = distinct move keys of playable learnerMove nodes in the opening
 *  mastered     = records with intervalDays >= 7
 *  coverage     = seen / learnerMoves */

export function moveKeyFor(opening: Opening, node: PositionNode): string;
// `${opening.id}|${node.keyBefore}|${node.uci}`. Must equal the trainer's attempt.moveKey.
```

## Scheduling (simplified SM-2)
- **Correct:** `streak++`; intervalDays = `streak===1 ? 1 : streak===2 ? 3 : round(intervalDays * ease)`;
  `ease = min(3.0, ease + 0.1)`.
- **Wrong:** `streak = 0`; `intervalDays = 0`; `ease = max(1.3, ease - 0.2)`.
- `due = now + intervalDays * 86_400_000`.
- Persisted shape: `{ version: 1, moves: { [moveKey]: MoveRecord } }`.
- Corrupt JSON in storage → start empty (don't throw) and keep the corrupt value under
  `PROGRESS_KEY + '.corrupt'`.

## Test cases (inject `now` and memory storage)
- **TC-S1** `createSafeStorage(null)` is degraded and works in memory.
- **TC-S2** A backing store that throws on `setItem` → degraded, and the value can still be read back.
- **TC-1** The first correct attempt gives streak 1, interval 1, due = now + 1 day.
- **TC-2** Second correct → interval 3; third → round(3 × ease).
- **TC-3** Wrong resets streak and interval, and ease drops but not below 1.3.
- **TC-4** Ease never exceeds 3.0.
- **TC-5** Records survive a new store created on the same storage.
- **TC-6** `openingStats` on the fixture: learnerMoves counts only playable learner moves (core vs advanced differ).
- **TC-7** `dueMoveKeys` returns overdue keys, most overdue first; unseen keys are not included.
- **TC-8** `nodeWeight`: unseen 3, due 2, not due 1.
- **TC-9** Export then import round-trips; `merge:false` replaces; invalid JSON throws `ProgressImportError`.
- **TC-10** `reset('italian-game')` removes only that opening's keys.
- **TC-11** Corrupt stored JSON → an empty store, and the `.corrupt` copy is saved.
- **TC-12** `moveKeyFor` equals the practice-session attempt key for the same node.

## Out of scope
Cloud sync, IndexedDB.
