// Spec: docs/specs/analysis.md#evaluate
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAll, createCache } from '../../scripts/analysis/evaluate.js';
import { createPosition, START_FEN } from '../../src/core/chess-adapter.js';

const FENS = createPosition().legalMoves().map((m) => m.fenAfter);
const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const STALEMATED = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';

/** Scores depend on the FEN alone; delays make engines finish out of order. */
function stubEngine(log, delay = 0) {
  return {
    async evaluate(fen, depth) {
      log.push(fen);
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      return { cp: FENS.indexOf(fen) * 10 + depth };
    },
  };
}
function memoryCache(engineName, store = { text: null, writes: 0 }) {
  const cache = createCache({
    read: () => store.text,
    write: (text) => { store.text = text; store.writes++; },
    engineName,
  });
  return { cache, store };
}

test('TC-EV1: duplicates are evaluated once; the pool size does not change the map', async () => {
  const fens = [...FENS, ...FENS.slice(0, 5)];
  const one = [];
  const a = await evaluateAll(fens, { engines: [stubEngine(one)], depth: 3 });
  assert.equal(one.length, FENS.length);
  const three = [];
  const progress = [];
  const b = await evaluateAll(fens, {
    engines: [stubEngine(three, 7), stubEngine(three, 1), stubEngine(three, 3)],
    depth: 3,
    onProgress: (done, total) => progress.push([done, total]),
  });
  assert.equal(three.length, FENS.length);
  assert.deepEqual([...b], [...a]);
  assert.deepEqual(progress.at(-1), [FENS.length, FENS.length]);
});

test('TC-EV2: checkmate and stalemate never reach the engine', async () => {
  const log = [];
  const map = await evaluateAll([MATED, STALEMATED], { engines: [stubEngine(log)], depth: 1 });
  assert.deepEqual(log, []);
  assert.deepEqual(map.get(MATED), { over: 'checkmate' });
  assert.deepEqual(map.get(STALEMATED), { over: 'stalemate' });
});

test('TC-EV3: cached positions are not sent again; depth and engine name are part of the key', async () => {
  const { store, cache } = memoryCache('Fish 1');
  const run = async (c, depth) => {
    const log = [];
    const map = await evaluateAll(FENS, { engines: [stubEngine(log)], depth, cache: c });
    return { sent: log.length, map };
  };
  const first = await run(cache, 3);
  assert.equal(first.sent, FENS.length);
  const again = await run(memoryCache('Fish 1', store).cache, 3);
  assert.equal(again.sent, 0);
  assert.deepEqual([...again.map], [...first.map]);
  assert.equal((await run(memoryCache('Fish 1', store).cache, 4)).sent, FENS.length);
  assert.equal((await run(memoryCache('Fish 2', store).cache, 3)).sent, FENS.length);
  // Other engines' and depths' results are kept.
  assert.equal((await run(memoryCache('Fish 1', store).cache, 3)).sent, 0);
});

test('TC-EV3: the cache is flushed every 100 results and when an engine fails', async () => {
  const many = Array.from({ length: 250 }, (_, i) => START_FEN.replace(/1$/, String(i + 1)));
  const { store, cache } = memoryCache('Fish');
  await evaluateAll(many, { engines: [stubEngine([])], depth: 1, cache });
  assert.equal(store.writes, 3);

  const failing = memoryCache('Fish');
  let calls = 0;
  const engine = { evaluate: async () => { if (++calls > 5) throw new Error('boom'); return { cp: 1 }; } };
  await assert.rejects(evaluateAll(many, { engines: [engine], depth: 1, cache: failing.cache }), /boom/);
  assert.equal(calls, 6);
  assert.deepEqual(memoryCache('Fish', failing.store).cache.get(many[4], 1), { cp: 1 });
});

test('TC-EV4: a corrupt cache is ignored and rewritten', async () => {
  for (const text of ['{not json', 'null', '[]', '{"version":1,"entries":5}']) {
    const { store, cache } = memoryCache('Fish', { text, writes: 0 });
    const log = [];
    await evaluateAll(FENS, { engines: [stubEngine(log)], depth: 1, cache });
    assert.equal(log.length, FENS.length, text);
    assert.deepEqual(memoryCache('Fish', store).cache.get(FENS[2], 1), { cp: 21 });
  }
  const unreadable = createCache({ read: () => { throw new Error('EACCES'); }, write: () => {}, engineName: 'Fish' });
  assert.equal(unreadable.get(FENS[0], 1), undefined);
});
