// Spec: docs/specs/guess.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGameFromText } from '../../src/core/game-builder.js';
import { parseGuessData, guessPlies, checkGuessData, GuessDataError } from '../../src/core/guess-data.js';

const fixture = (name) =>
  readFileSync(new URL(`../fixtures/games/${name}.pgn`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const build = (text) => {
  const result = buildGameFromText(text);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.game;
};

const entry = (ply, played, good = [], better = []) => ({ ply, played, good, better });
const data = (games, extra = {}) =>
  JSON.stringify({ version: 1, engine: 'Stockfish 19', depth: 20, confirmDepth: 26, games, ...extra });

/** A correct entry for every guessed move of guess-white. */
const WHITE_ENTRIES = [
  entry(3, 'b1c3', ['e2e4']),
  entry(7, 'e2e4', [], ['d2d4']),
  entry(9, 'd2d3'),
  entry(11, 'c1e3'),
];

test('TC-GD1: valid text parses into entries by game id', () => {
  const games = { 'guess-white': WHITE_ENTRIES };
  assert.deepEqual(parseGuessData(data(games)), games);
  assert.deepEqual(parseGuessData(data({})), {});
});

test('TC-GD1: bad JSON, a wrong version or a malformed entry throws GuessDataError', () => {
  const good = entry(3, 'b1c3');
  const bad = [
    '{',
    'null',
    '[]',
    data({}, { version: 2 }),
    data(undefined),
    data([]),
    data({ a: {} }),
    data({ a: [null] }),
    data({ a: [{ ...good, ply: 0 }] }),
    data({ a: [{ ...good, ply: '3' }] }),
    data({ a: [{ ...good, ply: 2.5 }] }),
    data({ a: [{ ...good, played: undefined }] }),
    data({ a: [{ ...good, good: undefined }] }),
    data({ a: [{ ...good, better: 'd2d4' }] }),
    data({ a: [{ ...good, better: [4] }] }),
  ];
  for (const text of bad) assert.throws(() => parseGuessData(text), GuessDataError, text);
});

test('TC-GD2: guessPlies starts at guessFrom and skips a forced move, for White', () => {
  const game = build(fixture('guess-white'));
  const plies = guessPlies(game);
  assert.deepEqual(plies.map((p) => p.ply), [3, 7, 9, 11]); // ply 5 (g3) is forced
  assert.deepEqual(plies.map((p) => p.node.san), ['Nc3', 'e4', 'd3', 'Be3']);
});

test('TC-GD2: guessPlies picks the even plies for Black', () => {
  const plies = guessPlies(build(fixture('guess-black')));
  assert.deepEqual(plies.map((p) => p.ply), [6, 8]); // ply 4 (g6) is forced
  assert.deepEqual(plies.map((p) => p.node.san), ['e5', 'Nc6']);
});

test('TC-GD2: a later guessFrom (the default is 6) leaves out the earlier moves', () => {
  const text = fixture('guess-white').replace('[GuessFrom "2"]\n', '');
  assert.deepEqual(guessPlies(build(text)).map((p) => p.ply), [11]);
});

test('TC-GD2: variations are never entered', () => {
  const text = fixture('guess-white').replace('4. e4 Nc6', '4. e4 ( 4. d4 d5 ) Nc6');
  assert.deepEqual(guessPlies(build(text)).map((p) => p.node.san), ['Nc3', 'e4', 'd3', 'Be3']);
});

test('TC-GD3: correct entries have no problems', () => {
  assert.deepEqual(checkGuessData(build(fixture('guess-white')), WHITE_ENTRIES), []);
});

test('TC-GD3: a wrong played, an illegal listed move and an extra ply are stale; a gap is missing', () => {
  const game = build(fixture('guess-white'));
  const problems = checkGuessData(game, [
    entry(3, 'e2e4'),
    entry(7, 'e2e4', [], ['e2e5']),
    entry(9, 'd2d3', ['a1a8']),
    entry(5, 'g2g3'),
  ]);
  assert.deepEqual(
    problems.map((p) => [p.code, p.ply]),
    [['stale-guess', 3], ['stale-guess', 7], ['stale-guess', 9], ['stale-guess', 5], ['missing-guess', 11]],
  );
  for (const p of problems) assert.ok(p.message.length > 0);
});

test('TC-GD3: the played move in a list, a move in both lists and a repeated ply are stale', () => {
  const game = build(fixture('guess-white'));
  const problems = checkGuessData(game, [
    entry(3, 'b1c3', [], ['b1c3']),
    entry(7, 'e2e4', ['d2d4'], ['d2d4']),
    entry(9, 'd2d3'),
    entry(9, 'd2d3', ['d2d4']),
    entry(11, 'c1e3'),
  ]);
  assert.deepEqual(problems.map((p) => [p.code, p.ply]), [['stale-guess', 3], ['stale-guess', 7], ['stale-guess', 9]]);
});
