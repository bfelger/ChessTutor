// Spec: docs/specs/pgn-parser.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, PgnSyntaxError } from '../../src/core/pgn-tokenizer.js';

const types = (text) => tokenize(text).map((t) => t.type);
const values = (text) => tokenize(text).map((t) => t.value);

test('TC-T1 header token', () => {
  const [t] = tokenize('[Opening "Italian Game"]');
  assert.equal(t.type, 'header');
  assert.deepEqual(JSON.parse(t.value), { name: 'Opening', value: 'Italian Game' });
  assert.equal(t.line, 1);
  assert.equal(t.col, 1);
});

test('TC-T2 escaped quote and backslash in header value', () => {
  const [t] = tokenize('[Note "say \\"hi\\" \\\\ ok"]');
  assert.deepEqual(JSON.parse(t.value), { name: 'Note', value: 'say "hi" \\ ok' });
});

test('TC-T3 move numbers and sans', () => {
  assert.deepEqual(types('1. e4 e5'), ['move-number', 'san', 'san']);
  assert.deepEqual(values('1. e4 e5'), ['1', 'e4', 'e5']);
});

test('TC-T4 black move number without space', () => {
  assert.deepEqual(types('1...e5'), ['move-number', 'san']);
  assert.deepEqual(values('1...e5'), ['1', 'e5']);
  assert.deepEqual(values('12. ..e5'), ['12', 'e5']);
});

test('TC-T5 suffix annotations become nags', () => {
  assert.deepEqual(values('d5!'), ['d5', '$1']);
  assert.deepEqual(types('d5!'), ['san', 'nag']);
  assert.deepEqual(values('Nf3!?'), ['Nf3', '$5']);
  assert.deepEqual(values('Qh5??'), ['Qh5', '$4']);
  assert.deepEqual(values('e4!!'), ['e4', '$3']);
  assert.deepEqual(values('e4?!'), ['e4', '$6']);
  assert.deepEqual(values('e4?'), ['e4', '$2']);
});

test('TC-T6 multi-line comment', () => {
  const toks = tokenize('1. e4 {first line\n  second line } e5');
  const c = toks.find((t) => t.type === 'comment');
  assert.equal(c.value, 'first line\n  second line');
  assert.equal(c.line, 1);
  assert.equal(c.col, 7);
  const e5 = toks[toks.length - 1];
  assert.equal(e5.value, 'e5');
  assert.equal(e5.line, 2);
});

test('TC-T7 semicolon comment', () => {
  const toks = tokenize('1. e4 ; to end of line\ne5');
  assert.deepEqual(toks.map((t) => t.type), ['move-number', 'san', 'comment', 'san']);
  assert.equal(toks[2].value, 'to end of line');
  assert.equal(toks[3].line, 2);
});

test('TC-T8 variation parens', () => {
  assert.deepEqual(types('( 3... Nf6 )'), ['open', 'move-number', 'san', 'close']);
});

test('TC-T9 castling, promotion, capture', () => {
  assert.deepEqual(values('O-O O-O-O 0-0 e8=Q+ exd5'), ['O-O', 'O-O-O', '0-0', 'e8=Q+', 'exd5']);
  assert.ok(types('O-O O-O-O 0-0 e8=Q+ exd5').every((t) => t === 'san'));
});

test('TC-T10 results', () => {
  assert.deepEqual(types('*'), ['result']);
  assert.deepEqual(types('1-0'), ['result']);
  assert.deepEqual(values('0-1 1/2-1/2'), ['0-1', '1/2-1/2']);
});

test('TC-T11 unknown character reports line and column', () => {
  assert.throws(
    () => tokenize('1. e4\n  @'),
    (err) => err instanceof PgnSyntaxError && err.line === 2 && err.col === 3 && err.message.includes('2:3'),
  );
});

test('TC-T12 CRLF equals LF', () => {
  const lf = '[A "b"]\n\n1. e4 {c\nd} e5\n';
  assert.deepEqual(tokenize(lf.replace(/\n/g, '\r\n')), tokenize(lf));
});

test('extras: nag literal, % lines ignored, positions', () => {
  assert.deepEqual(values('e4 $14'), ['e4', '$14']);
  assert.deepEqual(values('%escape line\n1. e4'), ['1', 'e4']);
  const toks = tokenize('1. e4  e5');
  assert.equal(toks[2].col, 8);
});
