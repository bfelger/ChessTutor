// Spec: docs/specs/trainer.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createPracticeSession, StateError } from '../../src/core/practice-session.js';
import { buildOpeningFromText } from '../../src/core/opening-builder.js';
import { seededRng } from '../helpers/rng.js';

const load = (name) => {
  const text = readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8');
  const built = buildOpeningFromText(text);
  assert.equal(built.ok, true);
  return built.opening;
};
const white = load('italian-sample.pgn');
const black = load('black-sample.pgn');

const play = (s, ...moves) => {
  for (const m of moves) {
    if (s.state().status === 'opponent-to-move') s.playOpponent();
    const r = s.submit(m);
    assert.equal(r.verdict, 'correct', m);
  }
};
// Up to 6...Bb4+ with White to play 7th move (learner = white). Opponent replies use default rng, core only.
const toSeven = (s) => {
  play(s, 'e4', 'Nf3', 'Bc4', 'c3', 'd4', 'cxd4');
  s.playOpponent();
  return s;
};

test('TC-P1 side white starts learner-to-move', () => {
  const st = createPracticeSession(white).state();
  assert.equal(st.status, 'learner-to-move');
  assert.deepEqual(st.expected.map((n) => n.san), ['e4']);
});

test('TC-P2 side black starts opponent-to-move; playOpponent plays core reply', () => {
  const s = createPracticeSession(black, { rng: seededRng(1) });
  assert.equal(s.state().status, 'opponent-to-move');
  const n = s.playOpponent();
  assert.equal(n.san, 'e4');
  assert.equal(s.state().status, 'learner-to-move');
});

test('TC-P3 correct move advances to opponent-to-move', () => {
  const s = createPracticeSession(white);
  const r = s.submit('e4');
  assert.equal(r.verdict, 'correct');
  assert.equal(s.state().status, 'opponent-to-move');
  assert.equal(s.state().node.san, 'e4');
});

test('TC-P4 wrong legal move', () => {
  const s = createPracticeSession(white);
  const r = s.submit('d4');
  assert.equal(r.verdict, 'wrong');
  assert.deepEqual(r.expectedSan, ['e4']);
  assert.equal(r.attempt.correct, false);
  assert.equal(s.state().node, white.root);
  assert.equal(s.summary().mistakes, 1);
  assert.equal(s.state().wrongThisMove, 1);
});

test('TC-P5 illegal move', () => {
  const s = createPracticeSession(white);
  const r = s.submit('e5');
  assert.equal(r.verdict, 'illegal');
  assert.equal(r.attempt, undefined);
  assert.equal(s.state().node, white.root);
  assert.equal(s.summary().mistakes, 0);
  assert.equal(s.state().wrongThisMove, 0);
});

test('TC-P6 core mode advanced learner move is alternative', () => {
  const s = toSeven(createPracticeSession(white, { rng: seededRng(3) }));
  const before = s.state().node;
  const r = s.submit('Nc3');
  assert.equal(r.verdict, 'alternative');
  assert.equal(r.attempt, undefined);
  assert.equal(s.state().node, before);
  assert.equal(s.summary().mistakes, 0);
});

test('TC-P7 advanced mode follows the advanced learner move', () => {
  const s = createPracticeSession(white, { advanced: true, chooseReply: (c) => c[0] });
  play(s, 'e4', 'Nf3', 'Bc4', 'c3', 'd4', 'cxd4');
  s.playOpponent();
  const r = s.submit('Nc3');
  assert.equal(r.verdict, 'correct');
  assert.equal(s.state().node.san, 'Nc3');
});

test('TC-P8 core mode never picks an advanced reply', () => {
  for (let seed = 0; seed < 50; seed++) {
    const s = createPracticeSession(black, { rng: seededRng(seed) });
    s.playOpponent();
    s.submit('c5');
    assert.equal(s.playOpponent().san, 'Nf3');
  }
});

test('TC-P9 advanced mode with custom chooseReply follows the variation', () => {
  const s = createPracticeSession(black, { advanced: true, chooseReply: (c) => c[c.length - 1] });
  s.playOpponent();
  s.submit('c5');
  assert.equal(s.playOpponent().san, 'Nc3');
});

test('TC-P10 third wrong move reveals', () => {
  const s = createPracticeSession(white);
  assert.equal(s.submit('d4').revealed, false);
  assert.equal(s.submit('Nf3').revealed, false);
  const r = s.submit('c4');
  assert.equal(r.revealed, true);
  assert.equal(s.state().hintLevel, 2);
});

test('TC-P11 hint makes the attempt not first-try', () => {
  const s = createPracticeSession(white);
  assert.equal(s.hint().hintLevel, 1);
  const r = s.submit('e4');
  assert.equal(r.attempt.correct, false);
  assert.equal(s.hint().hintLevel, 0); // opponent turn: no-op after advance
});

test('TC-P12 one attempt per learner node', () => {
  const s = createPracticeSession(white);
  const w = s.submit('d4');
  const c = s.submit('e4');
  assert.ok(w.attempt);
  assert.equal(c.verdict, 'correct');
  assert.equal(c.attempt, undefined);
});

test('TC-P13 reaching a leaf completes; summary numbers', () => {
  const s = createPracticeSession(black, { rng: seededRng(5) });
  s.playOpponent();
  const first = s.submit('c5');
  assert.equal(first.attempt.moveKey, `black-sample|${black.root.children[0].key}|c7c5`);
  s.playOpponent();
  s.submit('e5'); // wrong
  s.submit('d6');
  const st = s.state();
  assert.equal(st.status, 'complete');
  assert.deepEqual(st.expected, []);
  const sum = s.summary();
  assert.equal(sum.plies, 4);
  assert.equal(sum.learnerMoves, 2);
  assert.equal(sum.firstTryCorrect, 1);
  assert.equal(sum.mistakes, 1);
  assert.equal(sum.accuracy, 0.5);
  assert.equal(sum.lineNodeIds.length, 4);
});

test('TC-P14 submit while opponent-to-move throws StateError', () => {
  const s = createPracticeSession(black);
  assert.throws(() => s.submit('e4'), StateError);
  const w = createPracticeSession(white);
  assert.throws(() => w.playOpponent(), StateError);
});

test('TC-P15 restart resets state and counters', () => {
  const s = createPracticeSession(white);
  s.submit('d4');
  s.submit('e4');
  const st = s.restart();
  assert.equal(st.node, white.root);
  assert.equal(st.status, 'learner-to-move');
  assert.equal(st.wrongThisMove, 0);
  assert.deepEqual(s.summary(), { plies: 0, learnerMoves: 0, firstTryCorrect: 0, mistakes: 0, accuracy: 0, lineNodeIds: [] });
  assert.equal(s.submit('e4').attempt.correct, true);
});

test('TC-P-key correct attempt key uses the move actually played (advanced, several expected)', () => {
  const s = createPracticeSession(white, { advanced: true, chooseReply: (c) => c[0] });
  play(s, 'e4', 'Nf3', 'Bc4', 'c3', 'd4', 'cxd4');
  s.playOpponent(); // 6...Bb4+
  const st = s.state();
  assert.deepEqual(st.expected.map((n) => n.san), ['Bd2', 'Nc3']);
  const r = s.submit('Nc3');
  assert.equal(r.verdict, 'correct');
  assert.equal(r.attempt.moveKey, `italian-game|${st.node.key}|${st.expected[1].uci}`);
});
