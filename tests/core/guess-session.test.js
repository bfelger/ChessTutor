// Spec: docs/specs/guess.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGameFromText } from '../../src/core/game-builder.js';
import { createGuessSession } from '../../src/core/guess-session.js';
import { StateError } from '../../src/core/practice-session.js';
import { START_FEN } from '../../src/core/chess-adapter.js';

const build = (name) => {
  const text = readFileSync(new URL(`../fixtures/games/${name}.pgn`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const result = buildGameFromText(text);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.game;
};

const entry = (ply, played, good = [], better = []) => ({ ply, played, good, better });

// The guessed plies of guess-white are 3, 7 (a challenge), 9 and 11.
const WHITE = [
  entry(3, 'b1c3', ['e2e4']),
  entry(7, 'e2e4', ['f1g2'], ['d2d4', 'd2d3']),
  entry(9, 'd2d3', ['d2d4']),
  entry(11, 'c1e3'),
];
const BLACK = [entry(6, 'e7e5', ['d7d6']), entry(8, 'b8c6')];

/** Play the automatic moves until a guess (or the end). */
const toGuess = (session) => {
  while (session.state().status === 'auto') session.playNext();
  return session.state();
};

/** A White session standing at the guessed move number `n` (0-based), the earlier ones played as in the game. */
const whiteAt = (n, entries = WHITE) => {
  const session = createGuessSession(build('guess-white'), entries);
  const moves = ['b1c3', 'd2d4', 'd2d3', 'c1e3'];
  for (let i = 0; i < n; i++) {
    toGuess(session);
    session.submit(moves[i]);
  }
  toGuess(session);
  return session;
};

test('TC-GS1: before guessFrom the status is auto and playNext walks to the first guess (White)', () => {
  const session = createGuessSession(build('guess-white'), WHITE);
  const start = session.state();
  assert.equal(start.status, 'auto');
  assert.equal(start.fen, START_FEN);
  assert.equal(start.lastMove, null);
  assert.deepEqual(start.path, []);
  assert.equal(start.target, null);
  assert.equal(start.wrongThisMove, 0);
  assert.equal(start.hintLevel, 0);
  assert.equal(start.hint, null);

  assert.equal(session.playNext().san, 'f3');
  assert.equal(session.state().status, 'auto');
  assert.equal(session.playNext().san, 'e6');

  const state = session.state();
  assert.equal(state.status, 'guess');
  assert.equal(state.node.san, 'e6');
  assert.equal(state.fen, state.node.fen);
  assert.deepEqual(state.lastMove, { from: 'e7', to: 'e6' });
  assert.deepEqual(state.path.map((n) => n.san), ['f3', 'e6']);
});

test('TC-GS1: playNext walks to the first guess for Black, past a forced move', () => {
  const session = createGuessSession(build('guess-black'), BLACK);
  const state = toGuess(session);
  assert.equal(state.status, 'guess');
  assert.deepEqual(state.path.map((n) => n.san), ['e4', 'f6', 'Qh5+', 'g6', 'Qe2']);
});

test('TC-GS2: the played move is matched and the session advances', () => {
  const session = whiteAt(0);
  const result = session.submit('Nc3');
  assert.equal(result.verdict, 'matched');
  assert.equal(result.san, 'Nc3');
  assert.equal(result.played.san, 'Nc3');
  assert.equal(result.revealed, false);
  assert.equal(session.state().node, result.played);
  assert.equal(session.state().status, 'auto');
});

test('TC-GS3: a good move is accepted and the game move is what gets played', () => {
  const session = whiteAt(0);
  const result = session.submit({ from: 'e2', to: 'e4' });
  assert.equal(result.verdict, 'good');
  assert.equal(result.san, 'e4');
  assert.equal(result.played.san, 'Nc3');
  assert.equal(session.state().node.san, 'Nc3');
  assert.equal(session.playNext().san, 'Qh4+');
});

test('TC-GS4: other moves are wrong and the third is revealed; an illegal move changes nothing', () => {
  const session = whiteAt(0);
  const before = session.state();
  assert.deepEqual(session.submit('Ke3'), { verdict: 'illegal', san: null, played: null, revealed: false });
  assert.deepEqual(session.state(), before);

  for (const [n, move] of [[1, 'a3'], [2, 'a4']]) {
    assert.deepEqual(session.submit(move), { verdict: 'wrong', san: move, played: null, revealed: false });
    assert.equal(session.state().wrongThisMove, n);
    assert.equal(session.state().hintLevel, 0);
  }
  assert.equal(session.submit('h3').revealed, true);
  const state = session.state();
  assert.equal(state.status, 'guess');
  assert.equal(state.node, before.node);
  assert.equal(state.wrongThisMove, 3);
  assert.equal(state.hintLevel, 2);
  assert.deepEqual(state.hint, { from: 'b1', to: 'c3', san: 'Nc3' });

  assert.equal(session.submit('Nc3').verdict, 'matched');
  assert.equal(session.state().wrongThisMove, 0);
  assert.equal(session.state().hintLevel, 0);
});

test('TC-GS5: a challenge has a target; a better move beats it', () => {
  const session = whiteAt(1);
  const state = session.state();
  assert.equal(state.status, 'challenge');
  assert.equal(state.target.san, 'e4');

  for (const move of ['d4', 'd3']) {
    const s = whiteAt(1);
    const result = s.submit(move);
    assert.equal(result.verdict, 'beat');
    assert.equal(result.san, move);
    assert.equal(result.played.san, 'e4');
    assert.equal(s.state().node.san, 'e4');
    assert.equal(s.state().target, null);
  }
});

test('TC-GS5: the played move and a good one are equal and do not count against you', () => {
  const session = whiteAt(1);
  session.submit('a3');
  const before = session.state();
  for (const move of ['e4', 'Bg2']) {
    assert.deepEqual(session.submit(move), { verdict: 'equal', san: move, played: null, revealed: false });
    assert.deepEqual(session.state(), before);
  }
  assert.equal(before.wrongThisMove, 1);
  assert.equal(session.submit('a4').verdict, 'wrong');
  assert.equal(session.state().wrongThisMove, 2);
});

test('TC-GS6: the hint is the played move, or in a challenge the first better move', () => {
  const session = whiteAt(0);
  assert.deepEqual(session.hint().hint, { from: 'b1', to: null, san: null });
  assert.equal(session.state().hintLevel, 1);
  assert.deepEqual(session.hint().hint, { from: 'b1', to: 'c3', san: 'Nc3' });
  assert.equal(session.hint().hintLevel, 2);

  const challenge = whiteAt(1);
  assert.deepEqual(challenge.hint().hint, { from: 'd2', to: null, san: null });
  assert.deepEqual(challenge.hint().hint, { from: 'd2', to: 'd4', san: 'd4' });
});

test('TC-GS7: a guess after a hint or a wrong try is helped, and the summary adds up', () => {
  const session = createGuessSession(build('guess-white'), WHITE);
  const empty = { guesses: 0, matched: 0, good: 0, helped: 0, challenges: 0, beaten: 0 };
  assert.deepEqual(session.summary(), empty);

  toGuess(session);
  session.hint();
  session.submit('Nc3'); // helped
  toGuess(session);
  session.submit('e4'); // equal: not accepted, not counted
  session.submit('d4'); // beaten
  toGuess(session);
  session.submit('d4'); // good
  toGuess(session);
  session.submit('Be3'); // matched
  assert.deepEqual(session.summary(), { guesses: 4, matched: 1, good: 1, helped: 1, challenges: 1, beaten: 1 });

  const other = whiteAt(1);
  other.submit('a3');
  other.submit('d4'); // a challenge, helped
  assert.deepEqual(other.summary(), { guesses: 2, matched: 1, good: 0, helped: 1, challenges: 1, beaten: 0 });
});

test('TC-GS8: with null entries only the played move is accepted', () => {
  const session = createGuessSession(build('guess-white'), null);
  toGuess(session);
  assert.equal(session.submit('e4').verdict, 'wrong');
  assert.equal(session.submit('Nc3').verdict, 'matched');
  assert.equal(toGuess(session).status, 'guess');
  assert.equal(session.submit('d4').verdict, 'wrong');
  assert.equal(session.submit('e4').verdict, 'matched');
});

test('TC-GS8: a stale entry is ignored', () => {
  const stale = [entry(3, 'e2e4', ['d2d4']), entry(7, 'e2e4', ['f1g2'], ['d2d4', 'a1a8'])];
  const session = createGuessSession(build('guess-white'), stale);
  toGuess(session);
  assert.equal(session.submit('d4').verdict, 'wrong');
  session.submit('Nc3');
  const state = toGuess(session);
  assert.equal(state.status, 'guess');
  assert.equal(state.target, null);
  assert.equal(session.submit('d4').verdict, 'wrong');
  assert.equal(session.submit('e4').verdict, 'matched');
});

test('TC-GS9: submit during auto and playNext during guess throw StateError', () => {
  const session = createGuessSession(build('guess-white'), WHITE);
  assert.throws(() => session.submit('f3'), StateError);
  toGuess(session);
  assert.throws(() => session.playNext(), StateError);
});

test('TC-GS9: restart clears everything', () => {
  const session = createGuessSession(build('guess-white'), WHITE);
  const initial = session.state();
  toGuess(session);
  session.submit('Nc3');
  toGuess(session);
  session.submit('a3');
  session.hint();
  assert.deepEqual(session.restart(), initial);
  assert.deepEqual(session.summary(), { guesses: 0, matched: 0, good: 0, helped: 0, challenges: 0, beaten: 0 });
  toGuess(session);
  assert.equal(session.state().wrongThisMove, 0);
  assert.equal(session.state().hintLevel, 0);
});

test('TC-GS10: the last move completes the game when the other side plays it', () => {
  const session = whiteAt(3);
  session.submit('Be3');
  assert.equal(session.state().status, 'auto');
  assert.equal(session.playNext().san, 'Nf6');
  assert.equal(session.state().status, 'complete');
  assert.equal(session.state().hint, null);
  assert.equal(session.hint().hintLevel, 0);
  assert.throws(() => session.playNext(), StateError);
  assert.throws(() => session.submit('a3'), StateError);
});

test('TC-GS10: the last move completes the game when the hero plays it', () => {
  const session = createGuessSession(build('guess-black'), BLACK);
  toGuess(session);
  session.submit('e5');
  toGuess(session);
  assert.equal(session.submit('Nc6').verdict, 'matched');
  assert.equal(session.state().status, 'complete');
});
