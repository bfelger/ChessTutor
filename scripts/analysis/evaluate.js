// Spec: docs/specs/analysis.md#evaluate
import { createPosition } from '../../src/core/chess-adapter.js';

const FLUSH_EVERY = 100;
const CACHE_VERSION = 1;

/** The entry of a finished position, or null if there is something to search. */
function finished(fen) {
  const position = createPosition(fen);
  // Quick exit: listing the moves is slow. isGameOver alone isn't enough, as it includes draws.
  if (!position.isGameOver()) return null;
  if (position.legalMoves().length > 0) return null;
  return { over: position.isCheck() ? 'checkmate' : 'stalemate' };
}

/** @returns {Promise<Map<string, import('./checks.js').Entry>>} in the order of `fens` */
export async function evaluateAll(fens, { engines, depth, cache, onProgress }) {
  const results = new Map();
  const todo = [];
  for (const fen of new Set(fens)) {
    const known = finished(fen) ?? cache?.get(fen, depth) ?? null;
    results.set(fen, known); // also fixes the map's order before any engine answers
    if (known === null) todo.push(fen);
  }
  const total = results.size;
  let done = total - todo.length;
  onProgress?.(done, total);
  if (todo.length > 0 && engines.length === 0) throw new Error('No engine to evaluate with');

  let next = 0;
  let fresh = 0;
  let stopped = false;
  const work = async (engine) => {
    while (!stopped && next < todo.length) {
      const fen = todo[next++];
      const score = await engine.evaluate(fen, depth);
      results.set(fen, score);
      cache?.set(fen, depth, score);
      if (++fresh % FLUSH_EVERY === 0) cache?.flush();
      onProgress?.(++done, total);
    }
  };
  try {
    await Promise.all(engines.map(work));
  } finally {
    stopped = true;
    cache?.flush();
  }
  return results;
}

const isScore = (value) => Number.isInteger(value?.cp) || Number.isInteger(value?.mate);

/** `read` returns the stored text (null if there is none); `write` replaces it. */
export function createCache({ read, write, engineName }) {
  let entries = new Map();
  let dirty = false;
  try {
    const stored = JSON.parse(read());
    if (stored?.version === CACHE_VERSION) {
      entries = new Map(Object.entries(stored.entries).filter(([, value]) => isScore(value)));
    }
  } catch {
    // Unreadable: start over. The next flush replaces it.
  }
  const key = (fen, depth) => `${engineName}|${depth}|${fen}`;
  return {
    get: (fen, depth) => entries.get(key(fen, depth)),
    set(fen, depth, score) {
      entries.set(key(fen, depth), score);
      dirty = true;
    },
    flush() {
      if (!dirty) return;
      write(JSON.stringify({ version: CACHE_VERSION, entries: Object.fromEntries(entries) }));
      dirty = false;
    },
  };
}
