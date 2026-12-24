// Spec: docs/specs/analysis.md#cli
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeEngineEnv } from '../helpers/fake-uci.js';

const CLI = fileURLToPath(new URL('../../scripts/analyze.js', import.meta.url));
const opening = (id, moves) => `[Id "${id}"]\n[Opening "T"]\n[ECO "C50"]\n[Side "white"]\n\n${moves} *\n`;
const GAME = '[Id "g"]\n[Title "G"]\n[White "A"]\n[Black "B"]\n[Event "E"]\n[Site "S"]\n[Date "1900.??.??"]\n[Result "1-0"]\n[Annotator "N"]\n\n1. d4 d5 1-0\n';

function site(t, openings) {
  const dir = mkdtempSync(join(tmpdir(), 'analyze-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'openings'));
  mkdirSync(join(dir, 'games'));
  for (const [id, moves] of Object.entries(openings)) {
    writeFileSync(join(dir, 'openings', `${id}.pgn`), opening(id, moves));
  }
  writeFileSync(join(dir, 'openings', 'manifest.json'), JSON.stringify({ version: 1, openings: Object.keys(openings).map((id) => ({ file: `${id}.pgn` })) }));
  writeFileSync(join(dir, 'games', 'g.pgn'), GAME);
  writeFileSync(join(dir, 'games', 'manifest.json'), JSON.stringify({ version: 1, games: [{ file: 'g.pgn' }] }));
  return dir;
}
const run = (cwd, args = [], env = fakeEngineEnv()) => spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8', timeout: 60000 });

test('TC-AN1: clean content prints only the summary and exits 0', (t) => {
  const r = run(site(t, { a: '1. e4 e5' }), ['--jobs', '2']);
  assert.equal(r.stdout, 'Fakefish 1, depth 20: 2 files, 5 positions, 0 findings\n', r.stderr);
  assert.equal(r.status, 0);
});

test('TC-AN2: a finding is printed as file:line:col  code  message, exit 1', (t) => {
  const r = run(site(t, { a: '1. e4 e5?' }), ['--depth', '7']);
  const [finding, summary] = r.stdout.split('\n');
  assert.ok(finding.startsWith(`${join('openings', 'a.pgn')}:6:7  mark-too-harsh  1...e5? `), finding + r.stderr);
  assert.equal(summary, 'Fakefish 1, depth 7: 2 files, 5 positions, 1 findings');
  assert.equal(r.status, 1);
});

test('TC-AN3: no engine exits 2 and names STOCKFISH_PATH', (t) => {
  const dir = site(t, { a: '1. e4 e5' });
  const r = run(dir, [], { ...process.env, STOCKFISH_PATH: join(dir, 'missing.exe') });
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /STOCKFISH_PATH/);
  assert.match(r.stderr, /install/i);
});

test('TC-AN4: naming one file checks only that file; an illegal move exits 2', (t) => {
  const dir = site(t, { a: '1. e4 e5', b: '1. e4 e4' });
  const good = run(dir, ['openings/a.pgn']);
  assert.equal(good.stdout, 'Fakefish 1, depth 20: 1 files, 3 positions, 0 findings\n', good.stderr);
  assert.equal(good.status, 0);
  const game = run(dir, [join(dir, 'games', 'g.pgn')]);
  assert.match(game.stdout, /1 files, 3 positions/);
  for (const args of [['openings/b.pgn'], []]) {
    const bad = run(dir, args);
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /b\.pgn:6:7 {2}illegal-move/);
  }
});

test('TC-AN4: bad options and unknown files exit 2', (t) => {
  const dir = site(t, { a: '1. e4 e5' });
  for (const args of [['--depth', '0'], ['--depth', 'x'], ['--jobs', '1.5'], ['--jobs'], ['--nope'], ['openings/zzz.pgn'], ['stray.pgn']]) {
    const r = run(dir, args);
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(r.stdout, '');
    assert.notEqual(r.stderr, '');
  }
});

test('TC-AN4: an engine that dies mid-run exits 2', (t) => {
  const r = run(site(t, { a: '1. e4 e5' }), [], fakeEngineEnv({ mode: 'exit-on-go' }));
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
});

test('TC-AN5: a second run uses the cache and prints the same', (t) => {
  const dir = site(t, { a: '1. e4 e5?' });
  const log = join(dir, 'log.txt');
  const searches = () => readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('go ')).length;
  const env = fakeEngineEnv({ log });
  const first = run(dir, ['--no-cache'], env);
  assert.equal(searches(), 5, first.stderr);
  assert.ok(!existsSync(join(dir, '.analysis-cache.json')));
  const second = run(dir, [], env);
  assert.equal(searches(), 10);
  assert.ok(existsSync(join(dir, '.analysis-cache.json')));
  const third = run(dir, [], env);
  assert.equal(searches(), 10);
  assert.equal(second.stdout, first.stdout);
  assert.equal(third.stdout, first.stdout);
  assert.equal(third.status, 1);
});
