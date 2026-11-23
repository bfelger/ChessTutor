// Spec: docs/specs/identifier.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildPositionIndex, identifyKeys, identifyMoves } from '../../src/core/identifier.js';
import { buildOpeningFromText } from '../../src/core/opening-builder.js';
import { createPosition, positionKey } from '../../src/core/chess-adapter.js';

const fixture = (name) => readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8');
const mustBuild = (text) => {
  const r = buildOpeningFromText(text);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  return r.opening;
};
const italian = mustBuild(fixture('italian-sample.pgn'));
const qg = mustBuild(fixture('queens-gambit.pgn'));
const openings = [italian, qg];
const index = buildPositionIndex(openings);

const keysFor = (moves) => {
  const pos = createPosition();
  return moves.map((m) => {
    assert.ok(pos.move(m), `illegal ${m}`);
    return positionKey(pos.fen());
  });
};
const id = (moves) => identifyKeys(index, keysFor(moves));

test('index has one entry per non-root node', () => {
  let count = 0;
  const visit = (n) => {
    count++;
    n.children.forEach(visit);
  };
  visit(italian.root);
  visit(qg.root);
  count -= 2;
  let entries = 0;
  for (const list of index.values()) entries += list.length;
  assert.equal(entries, count);
});

test('TC-1 empty key list → null', () => {
  assert.equal(identifyKeys(index, []), null);
});

test('TC-2 1.e4 → base name', () => {
  const r = id(['e4']);
  assert.equal(r.name, 'Italian Game');
  assert.equal(r.matchedPly, 1);
  assert.equal(r.exact, true);
  assert.deepEqual(r.continuations, []);
});

test('TC-3 Two Knights Defense', () => {
  assert.equal(id(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']).name, 'Two Knights Defense');
});

test('TC-4 Giuoco Piano inherited by 4.c3', () => {
  assert.equal(id(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']).name, 'Giuoco Piano');
});

test('TC-5 deviation falls back to last known position', () => {
  const r = id(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'h6']);
  assert.equal(r.name, 'Italian Game');
  assert.equal(r.matchedPly, 5);
  assert.equal(r.exact, false);
});

test('TC-6 transposition into QGD', () => {
  const r = id(['c4', 'e6', 'Nc3', 'd5', 'd4']);
  assert.equal(r.name, "Queen's Gambit Declined");
  assert.equal(r.exact, true);
});

test('TC-7 core beats advanced for the same position', () => {
  const o = mustBuild(`[Id "tie"]
[Opening "Tie"]
[Side "white"]

1. d4 ( 1. c4 e6 { [%name "Advanced Name"] } 2. d4 d5 ) 1... d5 2. c4 e6 *
`);
  const idx = buildPositionIndex([o]);
  const keys = keysFor(['d4', 'd5', 'c4', 'e6']);
  const entries = idx.get(keys[3]);
  assert.equal(entries.length, 2);
  const r = identifyKeys(idx, keys);
  assert.equal(r.name, 'Tie');
  assert.equal(entries.find((e) => e.name === 'Tie').level, 'core');
});

test('tie-break: specific name beats base name at equal level, then lower order', () => {
  const mk = (idn, extra) =>
    mustBuild(`[Id "${idn}"]\n[Opening "Base"]\n[Side "white"]\n\n1. e4 ${extra} *\n`);
  const a = mk('a', '');
  const b = mk('b', '{ [%name "Specific"] }');
  const c = mk('c', '');
  assert.equal(identifyKeys(buildPositionIndex([a, b]), keysFor(['e4'])).name, 'Specific');
  assert.equal(identifyKeys(buildPositionIndex([b, a]), keysFor(['e4'])).name, 'Specific');
  const first = identifyKeys(buildPositionIndex([a, c]), keysFor(['e4']));
  assert.equal(first.openingId, 'a');
});

test('TC-8 illegal move → null', () => {
  assert.equal(identifyMoves(index, ['e4', 'e4'], openings), null);
});

test('TC-9 continuations from matched node, deduped by uci across openings', () => {
  const r = identifyMoves(index, ['d4', 'd5'], openings);
  assert.deepEqual(
    r.continuations.map((c) => c.uci),
    ['c2c4'],
  );
  const dup = mustBuild(`[Id "qg2"]\n[Opening "QG2"]\n[Side "white"]\n\n1. d4 d5 2. c4 e5 *\n`);
  const all = [...openings, dup];
  const r2 = identifyMoves(buildPositionIndex(all), ['d4', 'd5'], all);
  assert.deepEqual(r2.continuations.map((c) => c.uci), ['c2c4']);
  const r3 = identifyMoves(index, ['d4', 'd5', 'c4'], openings);
  assert.deepEqual(r3.continuations.map((c) => c.uci).sort(), ['d5c4', 'e7e6']);
  assert.equal(r3.continuations.find((c) => c.uci === 'e7e6').san, 'e6');
  // UCI input works too
  assert.equal(identifyMoves(index, ['e2e4'], openings).name, 'Italian Game');
});

test('TC-10 first move not in book → null', () => {
  assert.equal(id(['h4']), null);
  assert.equal(identifyMoves(index, ['h4'], openings), null);
});
