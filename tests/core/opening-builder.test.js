// Spec: docs/specs/opening-builder.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildOpening, buildOpeningFromText } from '../../src/core/opening-builder.js';
import { parsePgn } from '../../src/core/pgn-parser.js';
import { createPosition, positionKey, START_FEN } from '../../src/core/chess-adapter.js';
import { walk } from '../../src/core/tree.js';

const fixturePath = (name) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const fixture = (name) => readFileSync(fixturePath(name), 'utf8');
const build = (name) => buildOpeningFromText(fixture(name));
const mustBuild = (name) => {
  const r = build(name);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  return r.opening;
};
const find = (root, id) => {
  let hit = null;
  walk(root, (n) => {
    if (n.id === id) hit = n;
  });
  return hit;
};

test('TC-1 valid fixture builds with metadata and description', () => {
  const o = mustBuild('italian-sample.pgn');
  assert.equal(o.id, 'italian-game');
  assert.equal(o.name, 'Italian Game');
  assert.equal(o.eco, 'C50');
  assert.equal(o.side, 'white');
  assert.match(o.description, /^White develops quickly/);
  assert.equal(mustBuild('builder-levels.pgn').eco, null);
});

test('TC-2 every node fen matches the adapter replay; root is START_FEN', () => {
  const o = mustBuild('italian-sample.pgn');
  assert.equal(o.root.fen, START_FEN);
  const check = (node, parentFen) => {
    if (node.id !== '') {
      const pos = createPosition(parentFen);
      assert.ok(pos.move(node.san), node.san);
      assert.equal(node.fen, pos.fen());
    }
    node.children.forEach((c) => check(c, node.fen));
  };
  check(o.root, START_FEN);
});

test('TC-3 keyBefore equals the parent key', () => {
  const o = mustBuild('italian-sample.pgn');
  assert.equal(o.root.keyBefore, '');
  assert.equal(o.root.key, positionKey(START_FEN));
  walk(o.root, (node, parent) => {
    if (parent) assert.equal(node.keyBefore, parent.key);
  });
});

test('TC-4 uci, from and to are populated', () => {
  const e4 = mustBuild('builder-levels.pgn').root.children[0];
  assert.equal(e4.uci, 'e2e4');
  assert.equal(e4.from, 'e2');
  assert.equal(e4.to, 'e4');
});

test('TC-5 SAN is canonicalized', () => {
  const o = mustBuild('builder-canonical.pgn');
  assert.equal(find(o.root, '0.0.0').san, 'Nf3');
  assert.equal(find(o.root, '0.0.0.0.0.0.0').san, 'O-O');
});

test('TC-6 levels: mainline core, variations advanced, override passes down', () => {
  const o = mustBuild('builder-levels.pgn');
  const level = (id) => find(o.root, id).level;
  assert.equal(o.root.level, 'core');
  for (const id of ['0', '0.0', '0.0.0', '0.0.0.0', '0.0.0.0.0', '0.0.0.0.0.0']) assert.equal(level(id), 'core', id);
  for (const id of ['0.0.0.0.1', '0.0.0.0.1.0', '0.0.0.0.1.0.0']) assert.equal(level(id), 'core', id);
  for (const id of ['0.0.0.0.2', '0.0.0.0.2.0', '0.0.0.0.2.0.0']) assert.equal(level(id), 'advanced', id);
});

test('TC-6b a plain variation is advanced and its sub-mainline stays advanced', () => {
  const o = mustBuild('italian-sample.pgn');
  const nf6 = find(o.root, '0.0.0.0.0.1');
  assert.equal(nf6.san, 'Nf6');
  assert.equal(nf6.level, 'advanced');
  assert.equal(nf6.children[0].level, 'advanced');
});

test('TC-7 lineName inherited, overridden, override passes to descendants only', () => {
  const o = mustBuild('builder-names.pgn');
  const name = (id) => find(o.root, id).lineName;
  assert.equal(o.root.lineName, 'Italian Game');
  assert.equal(name('0.0.0.0.0'), 'Italian Game'); // Bc4
  assert.equal(name('0.0.0.0.0.0'), 'Giuoco Piano'); // Bc5
  assert.equal(name('0.0.0.0.0.0.0'), 'Giuoco Piano'); // c3
  assert.equal(name('0.0.0.0.0.0.1'), 'Evans Gambit'); // b4
  assert.equal(name('0.0.0.0.0.0.1.0'), 'Evans Gambit'); // Bxb4
  assert.equal(name('0.0.0.0.0.0.0.0'), 'Giuoco Piano'); // Nf6 is not renamed by its uncle
});

test('TC-8 learnerMove for white and black', () => {
  const w = mustBuild('builder-levels.pgn');
  assert.equal(w.root.learnerMove, false);
  assert.deepEqual(['0', '0.0', '0.0.0', '0.0.0.0'].map((id) => find(w.root, id).learnerMove), [true, false, true, false]);
  const b = mustBuild('builder-black.pgn');
  assert.equal(b.root.learnerMove, false);
  assert.deepEqual(['0', '0.0', '0.0.0'].map((id) => find(b.root, id).learnerMove), [false, true, false]);
});

test('TC-9 missing Side -> missing-header; bad Side -> bad-header', () => {
  const missing = build('builder-no-side.pgn');
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.errors.map((e) => e.code), ['missing-header']);
  const bad = build('builder-bad-side.pgn');
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors.map((e) => e.code), ['bad-header']);
  const badId = buildOpeningFromText('[Id "Bad Id"]\n[Opening "x"]\n[Side "white"]\n\n1. e4 *');
  assert.deepEqual(badId.errors.map((e) => e.code), ['bad-header']);
});

test('TC-10 illegal move in a variation: one error with location; other branches still reported', () => {
  const one = build('builder-illegal-one.pgn');
  assert.equal(one.ok, false);
  assert.equal(one.errors.length, 1);
  const [e] = one.errors;
  assert.equal(e.code, 'illegal-move');
  assert.equal(e.san, 'Qd5');
  assert.equal(e.nodeId, '0.0.1');
  assert.equal(e.line, 5);
  assert.equal(e.col, 21);

  const two = build('builder-illegal-two.pgn');
  assert.equal(two.ok, false);
  assert.deepEqual(
    two.errors.map((x) => [x.code, x.san, x.nodeId]),
    [
      ['illegal-move', 'Qd5', '0.0.1'],
      ['illegal-move', 'Ke5', '0.0.2'],
    ],
  );
});

test('TC-11 duplicate sibling moves -> duplicate-move', () => {
  const r = build('builder-duplicate.pgn');
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.code), ['duplicate-move']);
  assert.equal(r.errors[0].nodeId, '0.0.1');
  assert.equal(r.errors[0].san, 'Nf3');
});

test('TC-12 syntax error from buildOpeningFromText', () => {
  const r = buildOpeningFromText('[Id "x"]\n\n1. e4 @');
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'syntax');
  assert.equal(r.errors[0].line, 3);
  assert.equal(typeof r.errors[0].col, 'number');
  assert.equal(typeof r.errors[0].message, 'string');
});

test('TC-13 input is not mutated', () => {
  const parsed = parsePgn(fixture('italian-sample.pgn'));
  const before = structuredClone(parsed);
  const r = buildOpening(parsed);
  assert.equal(r.ok, true);
  assert.deepEqual(parsed, before);
  assert.notEqual(r.opening.root, parsed.root);
  r.opening.root.children[0].comments.push('mutated');
  assert.deepEqual(parsed, before);
});

// --- CLI -------------------------------------------------------------------

const cli = fileURLToPath(new URL('../../scripts/validate-openings.js', import.meta.url));
const run = (dir) => spawnSync(process.execPath, [cli, dir], { encoding: 'utf8' });
const tempRepo = (files, openings) => {
  const dir = mkdtempSync(join(tmpdir(), 'validate-'));
  for (const [from, to] of files) copyFileSync(fixturePath(from), join(dir, to));
  if (openings) writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ version: 1, openings }));
  return dir;
};

test('CLI: valid fixture repo exits 0', () => {
  const r = run(fixturePath('repo'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /1 openings, 0 errors/);
});

test('CLI: illegal move prints file:line:col code and exits 1', () => {
  const dir = tempRepo([['builder-illegal-one.pgn', 'illegal-one.pgn']], [{ file: 'illegal-one.pgn' }]);
  const r = run(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /illegal-one\.pgn:5:21\s+illegal-move/);
  assert.match(r.stdout, /1 openings, 1 errors/);
});

test('CLI: missing manifest prints a clear message and exits 1', () => {
  const r = run(tempRepo([], null));
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /manifest\.json/);
});

test('CLI: duplicate Id and missing file are errors', () => {
  const dir = tempRepo(
    [
      ['builder-black.pgn', 'black-test.pgn'],
      ['builder-black.pgn', 'other.pgn'],
    ],
    [{ file: 'black-test.pgn' }, { file: 'other.pgn' }, { file: 'gone.pgn' }],
  );
  const r = run(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /duplicate-id/);
  assert.match(r.stdout, /gone\.pgn\S*\s+missing-file/);
});

test('TC-14 CLI: name conflict prints one warning, exit 0', () => {
  const dir = tempRepo(
    [
      ['sicilian-mini.pgn', 'sicilian-mini.pgn'],
      ['sicilian-open-mini.pgn', 'sicilian-open-mini.pgn'],
    ],
    [{ file: 'sicilian-mini.pgn' }, { file: 'sicilian-open-mini.pgn' }],
  );
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const warnings = r.stdout.split('\n').filter((l) => /\swarning\s/.test(l));
  assert.equal(warnings.length, 1, r.stdout);
  assert.match(warnings[0], /sicilian-open-mini\.pgn:\d+:\d+\s+warning/);
  assert.match(warnings[0], /"Open Sicilian"/);
  assert.match(warnings[0], /sicilian-mini calls this position "Sicilian Defense"/);
  assert.match(r.stdout, /2 openings, 0 errors/);
});
