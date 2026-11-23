// Spec: docs/specs/trainer.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createLearnSession } from '../../src/core/learn-session.js';
import { playableChildren } from '../../src/core/practice-session.js';
import { buildOpeningFromText } from '../../src/core/opening-builder.js';
import { START_FEN } from '../../src/core/chess-adapter.js';

const text = readFileSync(fileURLToPath(new URL('../fixtures/italian-sample.pgn', import.meta.url)), 'utf8');
const built = buildOpeningFromText(text);
assert.equal(built.ok, true);
const opening = built.opening;
const sans = (s) => s.path.map((n) => n.san);

test('playableChildren filters by mode', () => {
  const n = opening.root.children[0].children[0].children[0].children[0].children[0]; // after 3.Bc4
  assert.equal(playableChildren(n, true).length, 2);
  assert.equal(playableChildren(n, false).length, 1);
});

test('TC-L1 initial state', () => {
  const s = createLearnSession(opening).state();
  assert.equal(s.node, opening.root);
  assert.equal(s.fen, START_FEN);
  assert.equal(s.canPrev, false);
  assert.equal(s.canNext, true);
  assert.equal(s.lastMove, null);
  assert.deepEqual(s.branches.map((b) => b.san), ['e4']);
  assert.deepEqual(s.path, []);
});

test('TC-L2 next walks the mainline', () => {
  const ls = createLearnSession(opening);
  let s = ls.next();
  assert.deepEqual(s.lastMove, { from: 'e2', to: 'e4' });
  assert.equal(s.ply, 1);
  assert.match(s.comments[0], /Grab the center/);
  s = ls.next();
  assert.deepEqual(s.lastMove, { from: 'e7', to: 'e5' });
  assert.deepEqual(s.comments, []);
  s = ls.next();
  assert.equal(s.comments.length, 1);
  assert.deepEqual(sans(s), ['e4', 'e5', 'Nf3']);
});

test('TC-L3 prev returns to parent; no-op at root', () => {
  const ls = createLearnSession(opening);
  assert.equal(ls.prev().node, opening.root);
  ls.next();
  ls.next();
  const s = ls.prev();
  assert.deepEqual(sans(s), ['e4']);
  assert.equal(ls.prev().node, opening.root);
  assert.equal(ls.prev().canPrev, false);
});

test('TC-L4 core mode hides advanced variations', () => {
  const ls = createLearnSession(opening);
  ls.goTo('0.0.0.0.0'); // after 3.Bc4
  assert.deepEqual(ls.state().branches.map((b) => b.san), ['Bc5']);
  assert.equal(ls.next(1).node.san, 'Bc4'); // out-of-range index is a no-op
});

test('TC-L5 advanced next(1) enters a variation and lineName changes', () => {
  const ls = createLearnSession(opening, { advanced: true });
  ls.goTo('0.0.0.0.0');
  const b = ls.state().branches;
  assert.deepEqual(b.map((x) => x.san), ['Bc5', 'Nf6']);
  assert.equal(b[1].level, 'advanced');
  assert.equal(ls.next(0).lineName, 'Giuoco Piano');
  ls.prev();
  const s = ls.next(1);
  assert.equal(s.node.san, 'Nf6');
  assert.equal(s.lineName, 'Two Knights Defense');
});

test('TC-L6 goTo a deep variation id gives the correct path', () => {
  const ls = createLearnSession(opening, { advanced: true });
  const s = ls.goTo('0.0.0.0.0.1.0.0');
  assert.deepEqual(sans(s), ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7']);
  assert.equal(s.node.id, '0.0.0.0.0.1.0.0');
  assert.throws(() => ls.goTo('9.9.9'), RangeError);
  assert.throws(() => ls.goTo('x'), RangeError);
});

test('TC-L7 toEnd stops at the last mainline node', () => {
  const s = createLearnSession(opening).toEnd();
  assert.equal(s.canNext, false);
  assert.equal(s.node.san, 'c6');
  assert.equal(s.ply, 24);
  assert.equal(createLearnSession(opening).toStart().node, opening.root);
});

test('TC-L8 setAdvanced(false) moves to the deepest core ancestor', () => {
  const ls = createLearnSession(opening, { advanced: true });
  ls.goTo('0.0.0.0.0.1.0.0'); // deep in the Two Knights variation
  const s = ls.setAdvanced(false);
  assert.deepEqual(sans(s), ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  // Staying put when already core.
  const ls2 = createLearnSession(opening, { advanced: true });
  ls2.goTo('0.0.0.0.0.0');
  assert.equal(ls2.setAdvanced(false).node.san, 'Bc5');
});

test('returned states are fresh snapshots', () => {
  const ls = createLearnSession(opening);
  ls.next();
  const s = ls.state();
  s.path.push('x');
  s.branches.length = 0;
  s.comments.push('x');
  s.nags.push('x');
  const t = ls.state();
  assert.equal(t.path.length, 1);
  assert.equal(t.branches.length, 1);
  assert.equal(t.comments.length, 1);
  assert.notEqual(s, t);
});
