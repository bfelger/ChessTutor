// Spec: docs/specs/progress.md
import { playableChildren } from './practice-session.js';

export const PROGRESS_KEY = 'chesstutor.v1.progress';
const DAY_MS = 86_400_000;
const EASE_MIN = 1.3;
const EASE_MAX = 3.0;
const EASE_START = 2.5;
const MASTERED_DAYS = 7;

export class ProgressImportError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProgressImportError';
  }
}

/** Key identifying one learner move; must equal the trainer's attempt.moveKey. */
export function moveKeyFor(opening, node) {
  return `${opening.id}|${node.keyBefore}|${node.uci}`;
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isRecord = (r) =>
  r !== null &&
  typeof r === 'object' &&
  ['attempts', 'correct', 'streak', 'ease', 'intervalDays', 'due', 'last'].every((f) => isNum(r[f]));
const isMovesMap = (m) =>
  m !== null && typeof m === 'object' && !Array.isArray(m) && Object.values(m).every(isRecord);

export function createProgressStore(storage, { now = () => Date.now() } = {}) {
  /** @type {Record<string, object>} */
  let moves = {};

  const load = () => {
    const raw = storage.getItem(PROGRESS_KEY);
    if (raw === null || raw === undefined) return;
    try {
      const data = JSON.parse(raw);
      if (data && data.version === 1 && isMovesMap(data.moves)) {
        moves = data.moves;
        return;
      }
    } catch {
      // fall through to corrupt handling
    }
    storage.setItem(PROGRESS_KEY + '.corrupt', raw);
    moves = {};
  };
  load();

  const save = () => storage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, moves }));

  // Distinct move keys of playable learner-move nodes in the opening.
  const learnerKeys = (opening, advanced) => {
    const keys = new Set();
    const walk = (n) => {
      for (const c of playableChildren(n, advanced)) {
        if (c.learnerMove) keys.add(moveKeyFor(opening, c));
        walk(c);
      }
    };
    walk(opening.root);
    return [...keys];
  };

  const store = {
    recordAttempt(moveKey, correct) {
      const t = now();
      const prev = moves[moveKey] ?? {
        attempts: 0,
        correct: 0,
        streak: 0,
        ease: EASE_START,
        intervalDays: 0,
        due: t,
        last: t,
      };
      const rec = { ...prev, attempts: prev.attempts + 1, last: t };
      if (correct) {
        rec.correct = prev.correct + 1;
        rec.streak = prev.streak + 1;
        rec.intervalDays =
          rec.streak === 1 ? 1 : rec.streak === 2 ? 3 : Math.round(prev.intervalDays * prev.ease);
        rec.ease = Math.min(EASE_MAX, prev.ease + 0.1);
      } else {
        rec.streak = 0;
        rec.intervalDays = 0;
        rec.ease = Math.max(EASE_MIN, prev.ease - 0.2);
      }
      rec.due = t + rec.intervalDays * DAY_MS;
      moves[moveKey] = rec;
      save();
      return { ...rec };
    },

    get(moveKey) {
      const r = moves[moveKey];
      return r ? { ...r } : null;
    },

    openingStats(opening, { advanced = false } = {}) {
      const keys = learnerKeys(opening, advanced);
      const t = now();
      let seen = 0;
      let mastered = 0;
      let due = 0;
      let attempts = 0;
      let correct = 0;
      for (const k of keys) {
        const r = moves[k];
        if (!r) continue;
        seen++;
        attempts += r.attempts;
        correct += r.correct;
        if (r.intervalDays >= MASTERED_DAYS) mastered++;
        if (r.due <= t) due++;
      }
      return {
        learnerMoves: keys.length,
        seen,
        mastered,
        accuracy: attempts === 0 ? 0 : correct / attempts,
        due,
        coverage: keys.length === 0 ? 0 : seen / keys.length,
      };
    },

    dueMoveKeys(opening, { advanced = false } = {}) {
      const t = now();
      return learnerKeys(opening, advanced)
        .filter((k) => moves[k] && moves[k].due <= t)
        .sort((a, b) => moves[a].due - moves[b].due);
    },

    nodeWeight(opening, node) {
      const r = moves[moveKeyFor(opening, node)];
      if (!r) return 3;
      return r.due <= now() ? 2 : 1;
    },

    exportJson() {
      return JSON.stringify({ version: 1, moves });
    },

    importJson(json, { merge = true } = {}) {
      let data;
      try {
        data = JSON.parse(json);
      } catch {
        throw new ProgressImportError('Import is not valid JSON');
      }
      if (!data || typeof data !== 'object' || data.version !== 1) {
        throw new ProgressImportError('Unsupported or missing progress version');
      }
      if (!isMovesMap(data.moves)) {
        throw new ProgressImportError('Progress data has invalid move records');
      }
      if (!merge) {
        moves = { ...data.moves };
      } else {
        const next = { ...moves };
        for (const [k, r] of Object.entries(data.moves)) {
          if (!next[k] || r.last > next[k].last) next[k] = r;
        }
        moves = next;
      }
      save();
    },

    reset(openingId) {
      if (openingId === undefined) {
        moves = {};
      } else {
        const prefix = `${openingId}|`;
        for (const k of Object.keys(moves)) if (k.startsWith(prefix)) delete moves[k];
      }
      save();
    },
  };
  return store;
}
