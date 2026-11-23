// Spec: docs/specs/pgn-parser.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePgn } from '../../src/core/pgn-parser.js';
import { walk, findById, pathTo, mainline, parentId } from '../../src/core/tree.js';

const { root } = parsePgn('1. e4 e5 2. Nf3 (2. Bc4 Nf6) 2... Nc6 *');

test('TC-H1 walk is pre-order and false skips children', () => {
  const seen = [];
  walk(root, (n) => { seen.push(n.san); });
  assert.deepEqual(seen, ['', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']);

  const skipped = [];
  walk(root, (n) => { skipped.push(n.san); if (n.san === 'Nf3') return false; });
  assert.deepEqual(skipped, ['', 'e4', 'e5', 'Nf3', 'Bc4', 'Nf6']);
});

test('walk passes parent and depth', () => {
  const info = {};
  walk(root, (n, p, d) => { info[n.id] = [p ? p.id : null, d]; });
  assert.deepEqual(info[''], [null, 0]);
  assert.deepEqual(info['0.0.1.0'], ['0.0.1', 4]);
});

test('TC-H2 findById finds deep nodes and returns null when missing', () => {
  assert.equal(findById(root, '0.0.1.0').san, 'Nf6');
  assert.equal(findById(root, ''), root);
  assert.equal(findById(root, '9.9'), null);
});

test('TC-H3 pathTo returns SAN sequence of a variation', () => {
  assert.deepEqual(pathTo(root, '0.0.1.0').map((n) => n.san), ['e4', 'e5', 'Bc4', 'Nf6']);
  assert.deepEqual(pathTo(root, '7.7'), []);
});

test('TC-H4 mainline follows children[0]', () => {
  assert.deepEqual(mainline(root).map((n) => n.san), ['e4', 'e5', 'Nf3', 'Nc6']);
});

test('TC-H5 parentId edge cases', () => {
  assert.equal(parentId('0.0.1'), '0.0');
  assert.equal(parentId('0'), '');
  assert.equal(parentId(''), null);
});
