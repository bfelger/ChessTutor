// Spec: docs/specs/board-view.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FILES, squareToIndex, indexToSquare, pointToSquare, fenToPieces, diffPieces,
} from '../../src/ui/board/geometry.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const allSquares = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => f + r));

test('TC-G1 squareToIndex corners in both orientations', () => {
  assert.deepEqual(squareToIndex('a8', 'white'), { row: 0, col: 0 });
  assert.deepEqual(squareToIndex('h1', 'white'), { row: 7, col: 7 });
  assert.deepEqual(squareToIndex('h1', 'black'), { row: 0, col: 0 });
  assert.deepEqual(squareToIndex('a8', 'black'), { row: 7, col: 7 });
});

test('TC-G2 indexToSquare inverts squareToIndex for all 64 squares', () => {
  for (const o of ['white', 'black']) {
    for (const sq of allSquares) {
      const { row, col } = squareToIndex(sq, o);
      assert.equal(indexToSquare(row, col, o), sq);
    }
  }
});

test('TC-G3 pointToSquare corners and outside points', () => {
  const rect = { left: 0, top: 0, width: 400, height: 400 };
  assert.equal(pointToSquare(25, 25, rect, 'white'), 'a8');
  assert.equal(pointToSquare(375, 25, rect, 'white'), 'h8');
  assert.equal(pointToSquare(25, 375, rect, 'white'), 'a1');
  assert.equal(pointToSquare(375, 375, rect, 'white'), 'h1');
  assert.equal(pointToSquare(25, 25, rect, 'black'), 'h1');
  assert.equal(pointToSquare(375, 375, rect, 'black'), 'a8');
  assert.equal(pointToSquare(-1, 10, rect, 'white'), null);
  assert.equal(pointToSquare(10, 400, rect, 'white'), null);
  assert.equal(pointToSquare(401, 10, rect, 'white'), null);
  const offset = { left: 100, top: 50, width: 400, height: 400 };
  assert.equal(pointToSquare(125, 75, offset, 'white'), 'a8');
});

test('TC-G4 fenToPieces on the start position', () => {
  const m = fenToPieces(START_FEN);
  assert.equal(m.size, 32);
  assert.equal(m.get('e1'), 'wK');
  assert.equal(m.get('d8'), 'bQ');
  assert.equal(m.get('a2'), 'wP');
  assert.equal(m.has('e4'), false);
  assert.equal(fenToPieces('8/8/8/8/8/8/8/8').size, 0);
});

test('TC-G5 diffPieces: move, capture, castling', () => {
  const start = fenToPieces(START_FEN);
  const e4 = fenToPieces('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  assert.deepEqual(diffPieces(start, e4), {
    added: [], removed: [], moved: [{ from: 'e2', to: 'e4', piece: 'wP' }],
  });

  const before = fenToPieces('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
  const after = fenToPieces('4k3/8/8/3P4/8/8/8/4K3 b - - 0 1');
  const d = diffPieces(before, after);
  assert.deepEqual(d.moved, [{ from: 'e4', to: 'd5', piece: 'wP' }]);
  assert.deepEqual(d.removed, [{ square: 'd5', piece: 'bP' }]);
  assert.deepEqual(d.added, []);

  const c0 = fenToPieces('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const c1 = fenToPieces('r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
  const dc = diffPieces(c0, c1);
  assert.equal(dc.moved.length, 2);
  assert.ok(dc.moved.some((m) => m.from === 'e1' && m.to === 'g1' && m.piece === 'wK'));
  assert.ok(dc.moved.some((m) => m.from === 'h1' && m.to === 'f1' && m.piece === 'wR'));
  assert.equal(dc.added.length, 0);
  assert.equal(dc.removed.length, 0);
});
