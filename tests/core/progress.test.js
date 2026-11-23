// Spec: docs/specs/progress.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createProgressStore,
  moveKeyFor,
  PROGRESS_KEY,
  ProgressImportError,
} from '../../src/core/progress.js';
import { createMemoryStorage } from '../../src/core/storage.js';
import { buildOpeningFromText } from '../../src/core/opening-builder.js';
import { createPracticeSession, playableChildren } from '../../src/core/practice-session.js';

const load = (name) => {
  const text = readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8');
  const built = buildOpeningFromText(text);
  assert.equal(built.ok, true);
  return built.opening;
};
const italian = load('italian-sample.pgn');
const DAY = 86_400_000;
const T0 = 1_700_000_000_000;

const setup = (storage = createMemoryStorage()) => {
  const clock = { t: T0 };
  const store = createProgressStore(storage, { now: () => clock.t });
  return { clock, store, storage };
};

// Independent walk of the tree: distinct keys of playable learner-move nodes.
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

test('TC-1 first correct attempt: streak 1, interval 1, due = now + 1 day', () => {
  const { store } = setup();
  const r = store.recordAttempt('k', true);
  assert.equal(r.attempts, 1);
  assert.equal(r.correct, 1);
  assert.equal(r.streak, 1);
  assert.equal(r.intervalDays, 1);
  assert.equal(r.due, T0 + DAY);
  assert.equal(r.last, T0);
  assert.equal(r.ease, 2.6);
  assert.deepEqual(store.get('k'), r);
  assert.equal(store.get('missing'), null);
});

test('TC-2 second correct -> 3 days; third -> round(3 x ease)', () => {
  const { store } = setup();
  store.recordAttempt('k', true);
  const second = store.recordAttempt('k', true);
  assert.equal(second.intervalDays, 3);
  const easeBefore = second.ease;
  const third = store.recordAttempt('k', true);
  assert.equal(third.intervalDays, Math.round(3 * easeBefore));
  assert.equal(third.streak, 3);
});

test('TC-3 wrong resets streak and interval; ease drops, floor 1.3', () => {
  const { store } = setup();
  store.recordAttempt('k', true);
  const w = store.recordAttempt('k', false);
  assert.equal(w.streak, 0);
  assert.equal(w.intervalDays, 0);
  assert.equal(w.due, T0);
  assert.ok(Math.abs(w.ease - 2.4) < 1e-9); // 2.5 + 0.1 - 0.2
  assert.equal(w.attempts, 2);
  assert.equal(w.correct, 1);
  let r;
  for (let i = 0; i < 20; i++) r = store.recordAttempt('k', false);
  assert.equal(r.ease, 1.3);
});

test('TC-4 ease never exceeds 3.0', () => {
  const { store } = setup();
  let r;
  for (let i = 0; i < 20; i++) r = store.recordAttempt('k', true);
  assert.equal(r.ease, 3.0);
});

test('TC-5 records survive a new store on the same storage', () => {
  const { store, storage } = setup();
  const rec = store.recordAttempt('k', true);
  const again = createProgressStore(storage, { now: () => T0 });
  assert.deepEqual(again.get('k'), rec);
  assert.deepEqual(JSON.parse(storage.getItem(PROGRESS_KEY)).moves.k, rec);
  assert.equal(JSON.parse(storage.getItem(PROGRESS_KEY)).version, 1);
});

test('TC-6 openingStats: learnerMoves counts playable learner moves only', () => {
  const { store } = setup();
  const core = store.openingStats(italian);
  const adv = store.openingStats(italian, { advanced: true });
  assert.equal(core.learnerMoves, learnerKeys(italian, false).length);
  assert.equal(adv.learnerMoves, learnerKeys(italian, true).length);
  assert.ok(core.learnerMoves > 0);
  assert.ok(adv.learnerMoves > core.learnerMoves);
  assert.deepEqual(core, { learnerMoves: core.learnerMoves, seen: 0, mastered: 0, accuracy: 0, due: 0, coverage: 0 });
});

test('TC-6b openingStats seen, mastered, accuracy, due, coverage', () => {
  const { store, clock } = setup();
  const [a, b, c] = learnerKeys(italian, false);
  // a: mastered (7+ day interval) after enough correct answers
  for (let i = 0; i < 5; i++) store.recordAttempt(a, true);
  assert.ok(store.get(a).intervalDays >= 7);
  store.recordAttempt(b, false); // due now
  store.recordAttempt(c, true); // due in 1 day
  store.recordAttempt('other-opening|x|e2e4', true); // ignored
  const s = store.openingStats(italian);
  assert.equal(s.seen, 3);
  assert.equal(s.mastered, 1);
  assert.equal(s.due, 1);
  assert.equal(s.accuracy, 6 / 7);
  assert.equal(s.coverage, 3 / s.learnerMoves);
  clock.t += 2 * DAY;
  assert.equal(store.openingStats(italian).due, 2);
});

test('TC-7 dueMoveKeys: overdue only, most overdue first, unseen excluded', () => {
  const { store, clock } = setup();
  const [a, b, c, d] = learnerKeys(italian, false);
  store.recordAttempt(a, true); // due T0+1d
  clock.t += DAY;
  store.recordAttempt(b, true); // due T0+2d
  store.recordAttempt(c, false); // due T0+1d (now)
  clock.t += 2 * DAY; // now = T0+3d
  assert.deepEqual(store.dueMoveKeys(italian), [a, c, b].sort((x, y) => store.get(x).due - store.get(y).due));
  assert.equal(store.dueMoveKeys(italian)[0], a);
  assert.ok(!store.dueMoveKeys(italian).includes(d));
  clock.t = T0; // nothing overdue yet except none
  assert.deepEqual(store.dueMoveKeys(italian), []);
});

test('TC-8 nodeWeight: unseen 3, due 2, not due 1', () => {
  const { store, clock } = setup();
  const nodes = playableChildren(italian.root, false);
  const node = nodes[0];
  const key = moveKeyFor(italian, node);
  assert.equal(store.nodeWeight(italian, node), 3);
  store.recordAttempt(key, true); // due in 1 day
  assert.equal(store.nodeWeight(italian, node), 1);
  clock.t += DAY;
  assert.equal(store.nodeWeight(italian, node), 2);
});

test('TC-9 export/import round-trips; merge:false replaces; bad JSON throws', () => {
  const a = setup();
  a.store.recordAttempt('x', true);
  a.store.recordAttempt('y', false);
  const json = a.store.exportJson();

  const b = setup();
  b.store.importJson(json);
  assert.deepEqual(b.store.get('x'), a.store.get('x'));
  assert.deepEqual(b.store.get('y'), a.store.get('y'));

  const c = setup();
  c.store.recordAttempt('z', true);
  c.store.importJson(json); // merge
  assert.notEqual(c.store.get('z'), null);
  assert.notEqual(c.store.get('x'), null);

  c.store.importJson(json, { merge: false });
  assert.equal(c.store.get('z'), null);
  assert.notEqual(c.store.get('x'), null);

  assert.throws(() => c.store.importJson('not json'), ProgressImportError);
  assert.throws(() => c.store.importJson('{"version":2,"moves":{}}'), ProgressImportError);
  assert.throws(() => c.store.importJson('{"version":1,"moves":{"k":{"attempts":"x"}}}'), ProgressImportError);
  assert.throws(() => c.store.importJson('null'), ProgressImportError);
  // failed import leaves data untouched
  assert.notEqual(c.store.get('x'), null);
});

test('TC-9b merge keeps the more recent record on conflict', () => {
  const a = setup();
  a.store.recordAttempt('k', true);
  const old = a.store.exportJson();
  a.clock.t += DAY;
  a.store.recordAttempt('k', true);
  const newer = a.store.get('k');
  a.store.importJson(old); // older data must not overwrite
  assert.deepEqual(a.store.get('k'), newer);
});

test('TC-10 reset(openingId) removes only that opening\'s keys', () => {
  const { store } = setup();
  store.recordAttempt('italian-game|k1|e2e4', true);
  store.recordAttempt('italian-game-two|k1|e2e4', true);
  store.recordAttempt('sicilian|k1|e2e4', true);
  store.reset('italian-game');
  assert.equal(store.get('italian-game|k1|e2e4'), null);
  assert.notEqual(store.get('italian-game-two|k1|e2e4'), null);
  assert.notEqual(store.get('sicilian|k1|e2e4'), null);
  store.reset();
  assert.equal(store.get('sicilian|k1|e2e4'), null);
});

test('TC-11 corrupt stored JSON -> empty store, .corrupt copy saved', () => {
  const storage = createMemoryStorage({ [PROGRESS_KEY]: '{oops' });
  const store = createProgressStore(storage, { now: () => T0 });
  assert.equal(store.get('k'), null);
  assert.equal(storage.getItem(PROGRESS_KEY + '.corrupt'), '{oops');
  assert.doesNotThrow(() => store.recordAttempt('k', true));
  assert.notEqual(store.get('k'), null);
});

test('TC-11b wrong-shaped stored JSON is treated as corrupt', () => {
  const storage = createMemoryStorage({ [PROGRESS_KEY]: '{"version":1,"moves":[1]}' });
  const store = createProgressStore(storage, { now: () => T0 });
  assert.equal(store.get('k'), null);
  assert.equal(storage.getItem(PROGRESS_KEY + '.corrupt'), '{"version":1,"moves":[1]}');
});

test('TC-12 moveKeyFor equals the practice-session attempt key (documented format)', () => {
  const node = italian.root.children[0];
  assert.equal(moveKeyFor(italian, node), `italian-game|${node.keyBefore}|${node.uci}`);
  const s = createPracticeSession(italian);
  const r = s.submit(node.san);
  assert.equal(r.verdict, 'correct');
  assert.equal(r.attempt.moveKey, moveKeyFor(italian, node));
});
