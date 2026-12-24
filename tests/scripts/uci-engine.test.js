// Spec: docs/specs/analysis.md#engine
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createEngine, EngineError } from '../../scripts/analysis/uci-engine.js';
import { FAKE_UCI_PATH } from '../helpers/fake-uci.js';
import { START_FEN } from '../../src/core/chess-adapter.js';

const BLACK_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

function fake(config = {}, options = {}) {
  const children = [];
  const engine = createEngine({
    command: process.execPath,
    args: [FAKE_UCI_PATH],
    spawn: (command, args, opts) => {
      const child = spawn(command, args, { ...opts, env: { ...process.env, FAKE_UCI: JSON.stringify(config) } });
      children.push(child);
      return child;
    },
    ...options,
  });
  const alive = () => children.filter((c) => c.pid && c.exitCode === null && c.signalCode === null).length;
  return { engine, alive, children };
}

test('TC-EN1: init returns the name; evaluate returns the last exact score', async () => {
  const { engine, alive } = fake({
    name: 'Fakefish 7 dev',
    scores: {
      [START_FEN]: [
        'info string score cp 999',
        'info depth 1 score cp 10 nodes 1',
        'info depth 2 score cp 35 nodes 2 pv e2e4',
        'info depth 3 score cp 90 lowerbound nodes 3',
        'info depth 3 score cp 5 upperbound nodes 4',
        'info depth 3 currmove e2e4 currmovenumber 1',
      ],
    },
    fallback: 'mate 3',
  });
  assert.deepEqual(await engine.init(), { name: 'Fakefish 7 dev' });
  assert.deepEqual(await engine.evaluate(START_FEN, 5), { cp: 35 });
  assert.deepEqual(await engine.evaluate(START_FEN.replace('KQkq', '-'), 5), { mate: 3 });
  await engine.quit();
  assert.equal(alive(), 0);
  await engine.quit();
});

test('TC-EN2: with Black to move, scores are turned to White\'s side', async () => {
  const { engine } = fake({ scores: { [BLACK_FEN]: 'cp 50', [`${BLACK_FEN}1`]: 'mate 2', [`${BLACK_FEN}2`]: 'cp 0' } });
  await engine.init();
  assert.deepEqual(await engine.evaluate(BLACK_FEN, 1), { cp: -50 });
  assert.deepEqual(await engine.evaluate(`${BLACK_FEN}1`, 1), { mate: -2 });
  assert.deepEqual(await engine.evaluate(`${BLACK_FEN}2`, 1), { cp: 0 }); // not -0
  await engine.quit();
});

test('TC-EN3: missing command, early exit and timeout reject and leave no process', async () => {
  const missing = createEngine({ command: 'no-such-engine-anywhere', spawn });
  await assert.rejects(missing.init(), EngineError);
  await missing.quit();

  const start = async (mode, timeoutMs) => {
    const f = fake({ mode }, { timeoutMs });
    if (mode.endsWith('go')) {
      await f.engine.init();
      await assert.rejects(f.engine.evaluate(START_FEN, 1), EngineError);
      await assert.rejects(f.engine.evaluate(START_FEN, 1), EngineError);
    } else {
      await assert.rejects(f.engine.init(), EngineError);
    }
    assert.equal(f.children.length, 1);
    assert.equal(f.alive(), 0, mode);
    await f.engine.quit();
  };
  await start('exit-on-uci', 20000);
  await start('exit-on-go', 20000);
  await start('hang-on-uci', 300);
  await start('hang-on-go', 1500);
});

test('TC-EN4: a second evaluate while one is running rejects', async () => {
  const { engine, alive } = fake({ fallback: 'cp 12', delayMs: 100 });
  await engine.init();
  const first = engine.evaluate(START_FEN, 1);
  await assert.rejects(engine.evaluate(START_FEN, 1), EngineError);
  assert.deepEqual(await first, { cp: 12 });
  // Quitting in the middle of a search rejects it instead of leaving it pending.
  const cut = assert.rejects(engine.evaluate(START_FEN, 1), EngineError);
  await engine.quit();
  await cut;
  assert.equal(alive(), 0);
});
