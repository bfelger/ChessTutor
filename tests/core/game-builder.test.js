// Spec: docs/specs/game-builder.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePgn } from '../../src/core/pgn-parser.js';
import { buildGame, buildGameFromText } from '../../src/core/game-builder.js';
import { createLearnSession } from '../../src/core/learn-session.js';

const fixture = (name) =>
  readFileSync(new URL(`../fixtures/games/${name}.pgn`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const SHORT = fixture('short-mate');

/** The short-mate fixture with one header's value replaced, or the header removed. */
const withHeader = (name, value, text = SHORT) =>
  text.replace(new RegExp(`\\[${name} "[^\\n]*"\\]\\n`), value === null ? '' : `[${name} "${value}"]\n`);

const codes = (result) => {
  assert.equal(result.ok, false);
  return result.errors.map((e) => e.code);
};

const build = (text) => {
  const result = buildGameFromText(text);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.game;
};

test('TC-G1: a valid fixture fills every field', () => {
  const { root, headers, ...fields } = build(SHORT);
  assert.deepEqual(fields, {
    id: 'short-mate',
    title: 'A Short Mate',
    white: 'Alice Example',
    black: 'Bob Sample',
    event: 'Test match',
    site: 'Testville',
    date: '1858.??.??',
    year: 1858,
    result: '1-0',
    annotator: 'Chess Tutor',
    eco: 'C20',
    openingName: "King's Pawn Game",
    openingId: null,
    orientation: 'white',
    guessFrom: 6,
    description: 'A tiny game made up for tests.\n\nIt ends in an early mate.',
  });
  assert.equal(headers.Id, 'short-mate');
  assert.equal(root.children[0].san, 'e4');
  assert.equal(root.lineName, '');
  assert.equal(root.children[0].learnerMove, false);

  const italian = build(fixture('italian-draw'));
  assert.equal(italian.openingId, 'italian-game');
  assert.equal(italian.orientation, 'black');
  assert.equal(italian.result, '1/2-1/2');
});

test('TC-G2: optional headers left out give nulls and white orientation', () => {
  const game = build(fixture('minimal'));
  assert.equal(game.eco, null);
  assert.equal(game.openingName, null);
  assert.equal(game.openingId, null);
  assert.equal(game.orientation, 'white');
});

test('TC-G3: the year comes from Date', () => {
  assert.equal(build(SHORT).year, 1858);
  assert.equal(build(withHeader('Date', '????.??.??')).year, null);
  assert.deepEqual(codes(buildGameFromText(withHeader('Date', '1858'))), ['bad-header']);
});

test('TC-G4: missing White and Annotator give two missing-header errors', () => {
  const text = withHeader('White', null, withHeader('Annotator', null));
  assert.deepEqual(codes(buildGameFromText(text)), ['missing-header', 'missing-header']);
});

test('TC-G12: blank and malformed headers are bad-header', () => {
  for (const [name, value] of [['Title', ' '], ['Id', 'Bad Id'], ['OpeningId', 'Italian'], ['Orientation', 'red']]) {
    const text = name === 'OpeningId'
      ? withHeader(name, value, fixture('italian-draw'))
      : withHeader(name, value);
    assert.deepEqual(codes(buildGameFromText(text)), ['bad-header'], name);
  }
});

test('TC-G5: Result "*" is bad-header with no result-mismatch', () => {
  assert.deepEqual(codes(buildGameFromText(withHeader('Result', '*'))), ['bad-header']);
});

test('TC-G6: a different or missing result token is result-mismatch', () => {
  assert.deepEqual(codes(buildGameFromText(SHORT.replace(/1-0\n$/, '0-1\n'))), ['result-mismatch']);
  assert.deepEqual(codes(buildGameFromText(SHORT.replace(/ 1-0\n$/, '\n'))), ['result-mismatch']);
});

test('TC-G7: headers but no moves is no-moves', () => {
  const headers = SHORT.slice(0, SHORT.indexOf('\n\n'));
  assert.deepEqual(codes(buildGameFromText(`${headers}\n\n1-0\n`)), ['no-moves']);
});

test('TC-G8: an illegal move is reported with line and col after header errors', () => {
  const text = withHeader('White', null, SHORT.replace('1. e4 e5', '1. e4 e4'));
  const result = buildGameFromText(text);
  assert.deepEqual(codes(result), ['missing-header', 'illegal-move']);
  const error = result.errors[1];
  const lines = text.split('\n');
  assert.equal(error.line, lines.findIndex((l) => l.startsWith('1. e4 e4')) + 1);
  assert.equal(error.col, '1. e4 '.length + 1);
});

test('TC-G9: a syntax error has line and col', () => {
  const result = buildGameFromText(`${SHORT}{ unterminated`);
  assert.deepEqual(codes(result), ['syntax']);
  assert.equal(typeof result.errors[0].line, 'number');
  assert.equal(typeof result.errors[0].col, 'number');
});

test('TC-G10: a learn session steps to the end and lists the variation', () => {
  const session = createLearnSession(build(SHORT), { advanced: true });
  const seen = [];
  while (session.state().canNext) {
    seen.push(...session.state().branches.map((b) => b.san));
    session.next();
  }
  assert.equal(session.state().node.san, 'Qxf7#');
  assert.equal(session.state().ply, 7);
  assert.ok(seen.includes('g6'));
});

test('TC-G11: the input object is unchanged after building', () => {
  const parsed = parsePgn(SHORT);
  const before = structuredClone(parsed);
  const result = buildGame(parsed);
  assert.equal(result.ok, true);
  result.game.headers.Id = 'changed';
  result.game.root.children[0].comments.push('changed');
  assert.deepEqual(parsed, before);
});

test('TC-G13: GuessFrom is read as a number, defaults to 6 and must be a whole number from 1', () => {
  const withGuessFrom = (value) => SHORT.replace('[Id ', `[GuessFrom "${value}"]\n[Id `);
  assert.equal(build(withGuessFrom('8')).guessFrom, 8);
  assert.equal(build(SHORT).guessFrom, 6);
  for (const value of ['0', 'x', '', '2.5', '-1']) {
    assert.deepEqual(codes(buildGameFromText(withGuessFrom(value))), ['bad-header'], value);
  }
});
