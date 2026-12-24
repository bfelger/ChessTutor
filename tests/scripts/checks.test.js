// Spec: docs/specs/analysis.md#checks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { winPercent, positionsNeeded, checkItem } from '../../scripts/analysis/checks.js';
import { buildOpeningFromText } from '../../src/core/opening-builder.js';
import { buildGameFromText } from '../../src/core/game-builder.js';
import { createPosition } from '../../src/core/chess-adapter.js';
import { findById } from '../../src/core/tree.js';

function openingItem(moves, side = 'white') {
  const result = buildOpeningFromText(`[Id "t"]\n[Opening "T"]\n[ECO "C50"]\n[Side "${side}"]\n\n${moves} *\n`);
  assert.ok(result.ok, JSON.stringify(result.errors));
  return { kind: 'opening', file: 'openings/t.pgn', opening: result.opening };
}
function gameItem(moves) {
  const headers = { Id: 'g', Title: 'G', White: 'A', Black: 'B', Event: 'E', Site: 'S', Date: '1900.??.??', Result: '1-0', Annotator: 'N' };
  const text = Object.entries(headers).map(([k, v]) => `[${k} "${v}"]`).join('\n');
  const result = buildGameFromText(`${text}\n\n${moves} 1-0\n`);
  assert.ok(result.ok, JSON.stringify(result.errors));
  return { kind: 'game', file: 'games/g.pgn', game: result.game };
}
const rootOf = (item) => (item.opening ?? item.game).root;

/** Every needed position is 0.00 except the given ones, keyed by node id or FEN. */
function evalsFor(item, scores = {}) {
  const evals = new Map();
  for (const fen of positionsNeeded(item)) {
    const p = createPosition(fen);
    if (p.legalMoves().length > 0) evals.set(fen, { cp: 0 });
    else evals.set(fen, { over: p.isCheck() ? 'checkmate' : 'stalemate' });
  }
  for (const [key, score] of Object.entries(scores)) {
    evals.set(key.includes('/') ? key : findById(rootOf(item), key).fen, score);
  }
  return evals;
}
const check = (item, scores) => checkItem(item, evalsFor(item, scores));
const codes = (item, scores) => check(item, scores).map((f) => `${f.nodeId} ${f.code}`);
/** The score at which White has `percent` win chances. */
const at = (percent) => ({ cp: -Math.log(100 / percent - 1) / 0.00368208 });
const passed = (item, id) => {
  const f = findById(rootOf(item), id).fen.split(' ');
  f[1] = f[1] === 'w' ? 'b' : 'w';
  f[3] = '-';
  return f.join(' ');
};

test('TC-CK1: winPercent is 50 at 0, symmetric, and 100/0 for mates', () => {
  assert.equal(winPercent({ cp: 0 }), 50);
  for (const cp of [10, 60, 250, 2000]) {
    assert.ok(winPercent({ cp }) > 50);
    assert.ok(Math.abs(winPercent({ cp }) + winPercent({ cp: -cp }) - 100) < 1e-9);
  }
  assert.ok(Math.abs(winPercent({ cp: 100 }) - 59.1) < 0.1);
  assert.equal(winPercent({ mate: 3 }), 100);
  assert.equal(winPercent({ mate: -1 }), 0);
});

test('TC-CK2: loss is measured for the side that moved and is never negative', () => {
  const item = gameItem('1. e4 e5');
  // White drops 20 points, then Black gives them back.
  const findings = check(item, { 0: at(30), '0.0': at(50) });
  assert.deepEqual(findings.map((f) => [f.nodeId, f.code]), [['0', 'loss'], ['0.0', 'loss']]);
  assert.match(findings[0].message, /1\.e4 .*20\.0 points/);
  assert.match(findings[1].message, /1\.\.\.e5 .*20\.0 points/);
  // Gains for the side that moved are not losses.
  assert.deepEqual(codes(item, { 0: at(80), '0.0': at(40) }), []);
  // "?" on a move that gains counts as losing 0, not a negative number.
  assert.match(check(gameItem('1. e4?'), { 0: at(80) })[0].message, /0\.0 points/);
  // Finished positions: checkmate is 100 for its giver, stalemate 50.
  const mate = gameItem('1. f3 e5 2. g4 Qh4#');
  assert.deepEqual(codes(mate, { '0.0.0': { mate: -1 } }), ['0.0.0 loss']);
  const stale = gameItem('1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6');
  const last = Array(19).fill('0').join('.');
  assert.deepEqual(codes(stale, { [last.slice(0, -2)]: at(90) }).at(-1), `${last} loss`);
});

test('TC-CK3: loss thresholds and suppression', () => {
  const white = openingItem('1. e4 e5');
  assert.deepEqual(codes(white, { 0: at(39.99), '0.0': at(39.99) }), ['0 loss']);
  assert.deepEqual(codes(white, { 0: at(40.01), '0.0': at(40.01) }), []);
  assert.deepEqual(codes(white, { '0.0': at(65.01) }), ['0.0 loss']);
  assert.deepEqual(codes(white, { '0.0': at(64.99) }), []);
  const game = gameItem('1. e4 (1. d4) 1... e5');
  assert.deepEqual(codes(game, { 0: at(34.99), '0.0': at(34.99), 1: at(34.99) }), ['0 loss', '1 loss']);
  assert.deepEqual(codes(game, { 0: at(35.01), '0.0': at(35.01), 1: at(35.01) }), []);
  for (const mark of ['?!', '?', '??']) {
    assert.ok(!codes(openingItem(`1. e4${mark} e5`), { 0: at(36), '0.0': at(36) }).includes('0 loss'), mark);
  }
  const [f] = check(white, { 0: { cp: -135 }, '0.0': { cp: -135 } });
  assert.equal(f.file, 'openings/t.pgn');
  assert.deepEqual([f.line, f.col], [6, 4]);
  assert.match(f.message, /0\.00.*-1\.35/);
  assert.match(check(game, { 0: { mate: -2 }, '0.0': { mate: -2 } })[0].message, /#-2/);
});

test('TC-CK4: marks that are too kind or too harsh', () => {
  const run = (mark, percent) => codes(gameItem(`1. e4${mark}`), { 0: at(percent) });
  for (const mark of ['!', '!!']) {
    assert.deepEqual(run(mark, 44.99), ['0 mark-too-kind']);
    assert.deepEqual(run(mark, 45.01), []);
  }
  assert.deepEqual(run('?!', 34.99), ['0 mark-too-kind']);
  assert.deepEqual(run('?!', 35.01), []);
  for (const mark of ['?', '??']) {
    assert.deepEqual(run(mark, 45.01), ['0 mark-too-harsh']);
    assert.deepEqual(run(mark, 44.99), []);
  }
  assert.deepEqual(run('!?', 1), []);
  assert.deepEqual(run('!?', 50), []);
});

test('TC-CK5: bad-line is reported once per branch', () => {
  const moves = '1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6';
  const low = at(34.9);
  assert.deepEqual(
    codes(openingItem(moves), { '0.0': low, '0.0.0': low, '0.0.0.0': low, '0.1': low, '0.1.0': low }).filter((c) => /bad-line/.test(c)),
    ['0.0 bad-line', '0.1 bad-line'],
  );
  assert.deepEqual(codes(openingItem(moves), { '0.0.0.0': at(35.1) }), []);
  const high = at(65.1);
  assert.deepEqual(
    codes(openingItem(moves, 'black'), { 0: high, '0.0': high, '0.0.0': high, '0.0.0.0': high, '0.1': high, '0.1.0': high }).filter((c) => /bad-line/.test(c)),
    ['0 bad-line'],
  );
  assert.deepEqual(codes(openingItem('1. e4', 'black'), { 0: at(1) }), ['0 loss']);
  assert.deepEqual(codes(gameItem('1. e4?'), { 0: at(1) }), []);
});

test('TC-CK6: each claim has a case that holds and one that fails', () => {
  const cases = [
    ['equal', { cp: -60 }, { cp: 61 }],
    ['equal', { cp: 60 }, { mate: 5 }],
    ['white-better', { cp: 60 }, { cp: 59 }],
    ['white-better', { mate: 9 }, { mate: -9 }],
    ['black-better', { cp: -60 }, { cp: -59 }],
    ['white-wins', { cp: 250 }, { cp: 249 }],
    ['black-wins', { cp: -250 }, { cp: -249 }],
    ['black-wins', { mate: -9 }, { mate: 9 }],
    ['white-mates', { mate: 12 }, { cp: 2000 }],
    ['black-mates', { mate: -12 }, { mate: 12 }],
    ['white-mates-3', { mate: 3 }, { mate: 4 }],
    ['black-mates-3', { mate: -3 }, { mate: -4 }],
  ];
  for (const [claim, holds, fails] of cases) {
    const item = gameItem(`1. e4 {[%claim ${claim}]}`);
    const only = (score) => check(item, { 0: score }).filter((f) => f.code !== 'loss');
    assert.deepEqual(only(holds), [], `${claim} holds`);
    assert.deepEqual(only(fails).map((f) => f.code), ['false-claim'], `${claim} fails`);
  }
  assert.match(check(gameItem('1. e4 {[%claim equal]}'), { 0: { cp: 135 } })[0].message, /equal.*\+1\.35/);

  const threat = gameItem('1. e4 {[%claim threatens-mate-2]}');
  assert.deepEqual(codes(threat, { [passed(threat, '0')]: { mate: 2 } }), []);
  for (const score of [{ mate: 3 }, { mate: -1 }, { cp: 900 }]) {
    assert.deepEqual(codes(threat, { [passed(threat, '0')]: score }), ['0 false-claim']);
  }
  const black = gameItem('1. e4 e5 {[%claim threatens-mate-2]}');
  assert.deepEqual(codes(black, { [passed(black, '0.0')]: { mate: -2 } }), []);

  const knight = '1. e4 c5 2. Nc3 a6 3. Nd5';
  assert.deepEqual(codes(gameItem(`${knight} {[%claim threatens-Nc7]}`)), []);
  assert.deepEqual(codes(gameItem(`${knight} {[%claim threatens-Nxc7]}`)), ['0.0.0.0.0 false-claim']);
  assert.deepEqual(codes(gameItem(`${knight} {[%claim threatens-Nxe7]}`)), []);
  assert.deepEqual(codes(gameItem(`${knight} {[%claim threatens-Nd7]}`)), ['0.0.0.0.0 false-claim']);

  // A finished position: mates and wins hold for the side that gave mate only.
  const mated = (claim) => codes(gameItem(`1. f3 e5 2. g4 Qh4# {[%claim ${claim}]}`), { '0.0.0': { mate: -1 }, '0.0': { mate: -1 } })
    .filter((c) => /claim/.test(c)).length;
  assert.deepEqual(['black-mates', 'black-wins', 'black-mates-1', 'white-mates', 'white-wins', 'equal'].map(mated), [0, 0, 0, 1, 1, 1]);

  // All listed claims must hold; unknown ones are bad claims.
  assert.deepEqual(codes(gameItem('1. e4 {[%claim equal, white-wins, winning]}')), ['0 false-claim', '0 bad-claim']);
  for (const bad of ['white-mates-0', 'white-wins-3', 'threatens-', 'threatens-e2e4', 'threatens-mate', 'equal,']) {
    assert.deepEqual(codes(gameItem(`1. e4 {[%claim ${bad}]}`)), ['0 bad-claim'], bad);
  }
});

test('TC-CK7: threatened mates must be mate, and a side in check cannot pass', () => {
  const claimAfter = (moves, claim) => codes(gameItem(`${moves} {[%claim ${claim}]}`)).filter((c) => /claim/.test(c)).map((c) => c.split(' ')[1]);
  // Black's king takes on g7, so Qxg7 is check but not mate.
  const queen = '1. e4 e5 2. Qg4 Nf6 3. d3 Bc5 4. Bh6 O-O';
  assert.deepEqual(claimAfter(`${queen} 5. Nc3`, 'threatens-Qxg7#'), []);
  const lone = '1. e4 e5 2. Nf3 Nf6 3. Nc3 Bc5 4. d3 O-O 5. Nh4 d6 6. Qf3 a6 7. Qg3';
  assert.deepEqual(claimAfter(lone, 'threatens-Qxg7#'), ['false-claim']);
  assert.deepEqual(claimAfter(lone, 'threatens-Qxg7'), []);
  assert.deepEqual(claimAfter('1. e4 e5 2. Qh5 Nc6 3. Bc4', 'threatens-Qxf7#'), []);
  const inCheck = '1. e4 e5 2. Qh5 Nc6 3. Qxf7+';
  assert.deepEqual(claimAfter(inCheck, 'threatens-Qxe8'), ['bad-claim']);
  assert.deepEqual(claimAfter(inCheck, 'threatens-mate-1'), ['bad-claim']);
});

test('TC-CK8: accept hides loss, marks and bad-line below, but not claims', () => {
  const bad = at(20);
  const scores = { 0: bad, '0.0': bad, '0.0.0': bad };
  assert.deepEqual(codes(openingItem('1. e4 {[%accept "known gambit"]} e5 2. Nf3'), scores), []);
  assert.deepEqual(codes(openingItem('1. e4! {[%accept "known gambit"]} e5 2. Nf3'), scores), []);
  assert.deepEqual(codes(openingItem('1. e4 {[%claim equal] [%accept "known gambit"]} e5 2. Nf3'), scores), ['0 false-claim']);
  // Marks and losses further down are still checked.
  assert.deepEqual(codes(openingItem('1. e4 {[%accept "known gambit"]} e5 2. Nf3?'), scores), ['0.0.0 mark-too-harsh']);
  // A sibling branch is not covered.
  assert.deepEqual(codes(openingItem('1. e4 {[%accept "x"]} (1. d4)'), { 0: bad, 1: bad }), ['1 loss', '1 bad-line']);
  // Without a reason it is an error and hides nothing.
  assert.deepEqual(codes(openingItem('1. e4 {[%accept ""]}'), { 0: bad }), ['0 loss', '0 bad-line', '0 bad-claim']);
});

test('TC-CK9: every FEN checkItem looks up is in positionsNeeded', () => {
  const items = [
    openingItem('1. e4 {[%claim threatens-mate-2, equal]} e5 (1... c5 2. Nf3) 2. Qh5 {[%claim threatens-Qxe5]} Ke7?? 3. Qxe5# {[%claim white-mates, threatens-mate-1]}'),
    gameItem('1. e4 (1. d4 d5 {[%claim threatens-mate-1]}) 1... e5'),
  ];
  for (const item of items) {
    const needed = positionsNeeded(item);
    assert.equal(new Set(needed).size, needed.length);
    const looked = new Set();
    class Spy extends Map {
      get(fen) { looked.add(fen); return super.get(fen); }
      has(fen) { looked.add(fen); return super.has(fen); }
    }
    checkItem(item, new Spy(evalsFor(item)));
    assert.ok(looked.size > 0);
    for (const fen of looked) assert.ok(needed.includes(fen), fen);
  }
  assert.ok(positionsNeeded(items[0]).includes(passed(items[0], '0')));
});

test('TC-CK10: findings are in file order, so a variation comes before the rest of the main line', () => {
  const item = gameItem('1. e4 e5 (1... c5?) 2. Nf3?');
  assert.deepEqual(codes(item), ['0.1 mark-too-harsh', '0.0.0 mark-too-harsh']);
});

test('TC-CK11: a tag before the first move and an empty tag are bad claims', () => {
  assert.deepEqual(codes(gameItem('{ Intro. [%claim equal] } 1. e4')), [' bad-claim']);
  assert.deepEqual(codes(gameItem('{ Intro. [%accept "x"] } 1. e4')), [' bad-claim']);
  assert.deepEqual(codes(gameItem('{ Intro. [%claim] } 1. e4')), [' bad-claim']);
  assert.deepEqual(codes(gameItem('1. e4 { [%claim] Hi }')), ['0 bad-claim']);
  assert.deepEqual(codes(gameItem('1. e4 { [%accept] Hi }')), ['0 bad-claim']);
  assert.deepEqual(codes(gameItem('1. e4 e5 ({ [%accept] Hi } 1... c5)')), ['0.1 bad-claim']);
});

test('TC-CK12: an unsound "!" move gets one finding', () => {
  assert.deepEqual(codes(gameItem('1. e4!'), { 0: at(20) }), ['0 mark-too-kind']);
  assert.deepEqual(codes(openingItem('1. e4!!'), { 0: at(38) }), ['0 mark-too-kind']);
});
