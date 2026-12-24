// Spec: docs/specs/game-builder.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePgn } from '../../src/core/pgn-parser.js';
import { buildPositionTree, buildFromText, ID_RE } from '../../src/core/position-tree.js';

const flatten = (node) => [node, ...node.children.flatMap(flatten)];
const TEXT = '1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *';

test('TC-PT1: side null means no learner moves; side black marks even plies', () => {
  const none = buildPositionTree(parsePgn(TEXT), { side: null, lineName: '' });
  assert.deepEqual(none.errors, []);
  assert.ok(flatten(none.root).every((n) => n.learnerMove === false));

  const black = buildPositionTree(parsePgn(TEXT), { side: 'black', lineName: '' });
  for (const node of flatten(black.root).slice(1)) {
    assert.equal(node.learnerMove, node.ply % 2 === 0, node.san);
  }
  assert.equal(black.root.learnerMove, false);
});

test('TC-PT2: the root gets the given lineName and children inherit it', () => {
  const { root } = buildPositionTree(parsePgn(TEXT), { side: null, lineName: 'My line' });
  assert.ok(flatten(root).every((n) => n.lineName === 'My line'));
  assert.ok(ID_RE.test('my-line'));
});

test('TC-PT3: an illegal move in a variation is reported and siblings are still built', () => {
  const parsed = parsePgn('1. e4 e5\n(1... Ke6) (1... c5)\n2. Nf3 *');
  const { root, errors } = buildPositionTree(parsed, { side: null, lineName: '' });
  assert.equal(errors.length, 1);
  const bad = parsed.root.children[0].children[1];
  assert.equal(errors[0].code, 'illegal-move');
  assert.equal(errors[0].nodeId, bad.id);
  assert.equal(errors[0].line, 2);
  assert.equal(errors[0].col, bad.loc.col);
  assert.deepEqual(root.children[0].children.map((n) => n.san), ['e5', 'c5']);
});

test('TC-PT4: buildFromText turns a syntax error into a syntax error without calling build', () => {
  let calls = 0;
  const build = (parsed) => { calls += 1; return { ok: true, parsed }; };
  const result = buildFromText('1. e4 { unterminated', build);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].code, 'syntax');
  assert.equal(typeof result.errors[0].message, 'string');
  assert.equal(typeof result.errors[0].line, 'number');
  assert.equal(typeof result.errors[0].col, 'number');
  assert.equal(calls, 0);

  assert.equal(buildFromText('1. e4 *', build).ok, true);
  assert.equal(calls, 1);
});
