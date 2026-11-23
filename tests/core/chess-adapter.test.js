// Spec: docs/specs/chess-adapter.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  START_FEN, createPosition, positionKey, sanToUci, uciToSan, squareColor, InvalidFenError,
} from '../../src/core/chess-adapter.js';

function play(pos, ...sans) {
  for (const s of sans) assert.ok(pos.move(s), `move ${s} should be legal`);
  return pos;
}

test('TC-1 start position', () => {
  const p = createPosition();
  assert.equal(p.fen(), START_FEN);
  assert.equal(p.turn(), 'w');
});

test('TC-2 20 legal moves at start', () => {
  const moves = createPosition().legalMoves();
  assert.equal(moves.length, 20);
  assert.ok(moves.every((m) => typeof m.fenAfter === 'string' && m.fenAfter.includes(' b ')));
});

test('TC-3 move e4', () => {
  const p = createPosition();
  const m = p.move('e4');
  assert.deepEqual(
    { san: m.san, uci: m.uci, from: m.from, to: m.to, piece: m.piece, color: m.color },
    { san: 'e4', uci: 'e2e4', from: 'e2', to: 'e4', piece: 'p', color: 'w' },
  );
  assert.equal(p.turn(), 'b');
});

test('TC-4 UCI and object input', () => {
  const a = createPosition();
  const b = createPosition();
  assert.equal(a.move('e2e4').san, 'e4');
  assert.equal(b.move({ from: 'e2', to: 'e4' }).san, 'e4');
  assert.equal(a.fen(), b.fen());
});

test('TC-5 illegal move returns null and does not throw', () => {
  const p = createPosition();
  assert.equal(p.move('e5'), null);
  assert.equal(p.move('zzz'), null);
  assert.equal(p.move(''), null);
  assert.equal(p.move({ from: 'e2', to: 'e5' }), null);
  assert.equal(p.move(null), null);
  assert.equal(p.fen(), START_FEN);
});

test('TC-6 0-0 accepted', () => {
  const p = play(createPosition(), 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5');
  assert.equal(p.move('0-0').san, 'O-O');
});

test('TC-7 promotion forms', () => {
  const fen = '8/4P3/8/8/8/8/k6K/8 w - - 0 1';
  for (const input of ['e8=Q', 'e8Q', 'e7e8q', { from: 'e7', to: 'e8', promotion: 'q' }]) {
    const m = createPosition(fen).move(input);
    assert.ok(m, String(input));
    assert.equal(m.promotion, 'q');
    assert.equal(m.uci, 'e7e8q');
  }
});

test('TC-8 suffixes ignored', () => {
  assert.equal(createPosition().move('Nf3+').san, 'Nf3');
  assert.equal(createPosition().move('e4!?').san, 'e4');
});

test('TC-9 positionKey drops counters', () => {
  assert.equal(positionKey(START_FEN), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  assert.equal(positionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 5 9'),
    positionKey(START_FEN));
});

test('TC-10 no ep when not capturable', () => {
  const p = play(createPosition(), 'e4');
  assert.equal(positionKey(p.fen()).split(' ')[3], '-');
  // Even a raw FEN that claims an ep square is normalized.
  assert.equal(
    positionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1').split(' ')[3], '-');
});

test('TC-11 ep kept when legal', () => {
  const p = play(createPosition(), 'e4', 'a6', 'e5', 'd5');
  assert.equal(positionKey(p.fen()).split(' ')[3], 'd6');
});

test('TC-12 transpositions equal', () => {
  const a = play(createPosition(), 'Nf3', 'd5', 'd4');
  const b = play(createPosition(), 'd4', 'd5', 'Nf3');
  assert.equal(positionKey(a.fen()), positionKey(b.fen()));
});

test('TC-13 undo and clone', () => {
  const p = createPosition();
  p.move('e4');
  const fen1 = p.fen();
  p.move('e5');
  assert.equal(p.undo().san, 'e5');
  assert.equal(p.fen(), fen1);
  const c = p.clone();
  c.move('c5');
  assert.equal(p.fen(), fen1);
  assert.notEqual(c.fen(), fen1);
  assert.equal(createPosition().undo(), null);
});

test('TC-14 invalid FEN', () => {
  assert.throws(() => createPosition('garbage'), InvalidFenError);
});

test('TC-15 sanToUci / uciToSan', () => {
  assert.equal(sanToUci(START_FEN, 'Nf3'), 'g1f3');
  assert.equal(uciToSan(START_FEN, 'g1f3'), 'Nf3');
  assert.equal(sanToUci(START_FEN, 'Nf6'), null);
  assert.equal(uciToSan(START_FEN, 'g1g5'), null);
});

test('squareColor, isCheck, isGameOver', () => {
  assert.equal(squareColor('a1'), 'dark');
  assert.equal(squareColor('h1'), 'light');
  assert.equal(squareColor('e4'), 'light');
  const p = play(createPosition(), 'f3', 'e5', 'g4', 'Qh4#');
  assert.equal(p.isCheck(), true);
  assert.equal(p.isGameOver(), true);
  assert.equal(createPosition().isCheck(), false);
});
