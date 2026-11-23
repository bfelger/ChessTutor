// Spec: docs/specs/pgn-parser.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePgn } from '../../src/core/pgn-parser.js';
import { PgnSyntaxError } from '../../src/core/pgn-tokenizer.js';

const sans = (nodes) => nodes.map((n) => n.san);

test('TC-P1 headers are parsed into an object', () => {
  const { headers } = parsePgn('[Id "x"]\n[Opening "Say \\"hi\\""]\n\n1. e4 *');
  assert.deepEqual(headers, { Id: 'x', Opening: 'Say "hi"' });
});

test('TC-P2 mainline ids and plies', () => {
  const { root, result } = parsePgn('1. e4 e5 2. Nf3');
  assert.equal(root.id, '');
  assert.equal(root.san, '');
  assert.equal(root.ply, 0);
  assert.equal(result, null);
  const e4 = root.children[0];
  const e5 = e4.children[0];
  const nf3 = e5.children[0];
  assert.deepEqual([e4.id, e4.san, e4.ply], ['0', 'e4', 1]);
  assert.deepEqual([e5.id, e5.san, e5.ply], ['0.0', 'e5', 2]);
  assert.deepEqual([nf3.id, nf3.san, nf3.ply], ['0.0.0', 'Nf3', 3]);
});

test('result token is recorded', () => {
  assert.equal(parsePgn('1. e4 *').result, '*');
  assert.equal(parsePgn('1. e4 1-0').result, '1-0');
});

test('TC-P3 comment after a move goes to that move', () => {
  const { root } = parsePgn('1. e4 { Center. } e5');
  assert.deepEqual(root.children[0].comments, ['Center.']);
  assert.deepEqual(root.children[0].children[0].comments, []);
});

test('TC-P4 comment before the first move goes to root.comments', () => {
  const { root } = parsePgn('{ About this opening. }\n1. e4');
  assert.deepEqual(root.comments, ['About this opening.']);
});

test('TC-P5 suffix annotation becomes a NAG', () => {
  const { root } = parsePgn('1. e4 d5! 2. exd5');
  const d5 = root.children[0].children[0];
  assert.equal(d5.san, 'd5');
  assert.deepEqual(d5.nags, ['$1']);
  const { root: r2 } = parsePgn('1. e4 e5 $14');
  assert.deepEqual(r2.children[0].children[0].nags, ['$14']);
});

test('TC-P6 variation after a move holds alternatives to it', () => {
  const { root } = parsePgn('1. e4 e5 2. Nf3 (2. Bc4 Nf6) 2... Nc6');
  const e5 = root.children[0].children[0];
  assert.deepEqual(sans(e5.children), ['Nf3', 'Bc4']);
  assert.deepEqual(sans(e5.children[1].children), ['Nf6']);
  assert.deepEqual(sans(e5.children[0].children), ['Nc6']);
  assert.deepEqual(e5.children.map((n) => n.id), ['0.0.0', '0.0.1']);
});

test('TC-P7 nested variations have correct parents and ids', () => {
  const { root } = parsePgn('1. e4 e5 (1... c5 2. Nf3 (2. c3 d5) 2... d6) 2. Nf3');
  const e4 = root.children[0];
  assert.deepEqual(sans(e4.children), ['e5', 'c5']);
  const c5 = e4.children[1];
  assert.equal(c5.id, '0.1');
  assert.deepEqual(sans(c5.children), ['Nf3', 'c3']);
  const c3 = c5.children[1];
  assert.equal(c3.id, '0.1.1');
  assert.equal(c3.ply, 3);
  assert.equal(c3.children[0].id, '0.1.1.0');
  assert.equal(c3.children[0].san, 'd5');
  assert.deepEqual(sans(c5.children[0].children), ['d6']);
  assert.deepEqual(sans(e4.children[0].children), ['Nf3']);
});

test('TC-P8 two variations after the same move are children [1] and [2]', () => {
  const { root } = parsePgn('1. e4 e5 (1... c5) (1... e6) 2. Nf3');
  const e4 = root.children[0];
  assert.deepEqual(sans(e4.children), ['e5', 'c5', 'e6']);
  assert.deepEqual(e4.children.map((n) => n.id), ['0.0', '0.1', '0.2']);
  assert.deepEqual(sans(e4.children[0].children), ['Nf3']);
});

test('TC-P9 [%name] directive is parsed and stripped', () => {
  const { root } = parsePgn('1. e4 { [%name "Two Knights"] Counterattack. }');
  const m = root.children[0];
  assert.equal(m.directives.name, 'Two Knights');
  assert.deepEqual(m.comments, ['Counterattack.']);
});

test('directive-only comment is dropped from comments', () => {
  const { root } = parsePgn('1. e4 { [%name "X"] }');
  assert.deepEqual(root.children[0].comments, []);
  assert.equal(root.children[0].directives.name, 'X');
});

test('TC-P10 [%level] accepts core/advanced and rejects others', () => {
  const { root } = parsePgn('1. e4 { [%level core] }');
  assert.equal(root.children[0].directives.level, 'core');
  assert.equal(parsePgn('1. e4 { [%level advanced] }').root.children[0].directives.level, 'advanced');
  assert.throws(() => parsePgn('1. e4 { [%level bogus] }'), PgnSyntaxError);
});

test('TC-P11 [%cal] and [%csl] split on commas; unknown keys go to raw', () => {
  const { root } = parsePgn('1. e4 { [%cal Ge2e4,Rd1d8] [%csl Gd5,Ye4] [%foo bar baz] }');
  const d = root.children[0].directives;
  assert.deepEqual(d.arrows, ['Ge2e4', 'Rd1d8']);
  assert.deepEqual(d.highlights, ['Gd5', 'Ye4']);
  assert.deepEqual(d.raw, { foo: 'bar baz' });
});

test('moves without directives have an empty directives object', () => {
  const { root } = parsePgn('1. e4');
  assert.deepEqual(root.children[0].directives, {});
});

test('TC-P12 comment at the start of a variation becomes preComments', () => {
  const { root } = parsePgn('1. e4 e5 (1... { An alternative. } c5 { After. }) 2. Nf3');
  const c5 = root.children[0].children[1];
  assert.deepEqual(c5.preComments, ['An alternative.']);
  assert.deepEqual(c5.comments, ['After.']);
  assert.deepEqual(root.children[0].children[0].preComments, []);
});

test('TC-P13 unbalanced parentheses throw with line and column', () => {
  assert.throws(() => parsePgn('1. e4 e5\n2. Nf3 (2. Bc4'), (e) => {
    assert.ok(e instanceof PgnSyntaxError);
    assert.equal(e.line, 2);
    assert.equal(e.col, 8);
    return true;
  });
  assert.throws(() => parsePgn('1. e4 e5 )'), (e) => {
    assert.ok(e instanceof PgnSyntaxError);
    assert.equal(e.line, 1);
    assert.equal(e.col, 10);
    return true;
  });
});

test('empty variation throws', () => {
  assert.throws(() => parsePgn('1. e4 e5 ()'), PgnSyntaxError);
  assert.throws(() => parsePgn('(1. e4)'), PgnSyntaxError);
});

test('TC-P14 a second game after the result throws', () => {
  assert.throws(() => parsePgn('1. e4 e5 *\n[Id "b"]\n1. d4 *'), PgnSyntaxError);
  assert.throws(() => parsePgn('1. e4 e5 * 1. d4 *'), /one game per file/);
  assert.doesNotThrow(() => parsePgn('1. e4 e5 *\n\n  \n'));
});

test('TC-P15 loc points at the SAN token', () => {
  const { root } = parsePgn('1. e4 e5\n2. Nf3');
  assert.deepEqual(root.children[0].loc, { line: 1, col: 4 });
  assert.deepEqual(root.children[0].children[0].children[0].loc, { line: 2, col: 4 });
});

test('TC-P16 the opening-format example parses', () => {
  const text = readFileSync(new URL('../fixtures/italian-sample.pgn', import.meta.url), 'utf8');
  const { headers, root, result } = parsePgn(text);
  assert.equal(headers.Id, 'italian-game');
  assert.equal(headers.Side, 'white');
  assert.equal(result, '*');
  assert.equal(root.comments.length, 1);
  const bc4 = root.children[0].children[0].children[0].children[0].children[0];
  assert.equal(bc4.san, 'Bc4');
  assert.deepEqual(sans(bc4.children), ['Bc5', 'Nf6']);
  assert.equal(bc4.children[0].directives.name, 'Giuoco Piano');
  assert.equal(bc4.children[1].directives.name, 'Two Knights Defense');
  assert.equal(bc4.children[1].id, '0.0.0.0.0.1');
});

test('parser output is JSON-serializable (no parent references)', () => {
  const parsed = parsePgn('1. e4 e5 (1... c5) 2. Nf3');
  assert.doesNotThrow(() => JSON.stringify(parsed));
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)), parsed);
});

test('move numbers are ignored and CRLF works', () => {
  const a = parsePgn('1. e4 e5 2. Nf3');
  const b = parsePgn('e4 e5 Nf3');
  const strip = (n) => ({ ...n, loc: undefined, children: n.children.map(strip) });
  assert.deepEqual(strip(a.root), strip(b.root));
  assert.doesNotThrow(() => parsePgn('[Id "x"]\r\n\r\n1. e4 e5\r\n'));
});
