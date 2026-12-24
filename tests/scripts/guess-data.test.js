// Spec: docs/specs/guess.md#cli
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPosition } from '../../src/core/chess-adapter.js';
import { parseGuessData } from '../../src/core/guess-data.js';
import { fakeEngineEnv } from '../helpers/fake-uci.js';

const CLI = fileURLToPath(new URL('../../scripts/guess-data.js', import.meta.url));

const pgn = (id, orientation, moves) =>
  `[Id "${id}"]\n[Title "G"]\n[White "A"]\n[Black "B"]\n[Event "E"]\n[Site "S"]\n[Date "1900.??.??"]\n` +
  `[Result "1-0"]\n[Annotator "N"]\n[Orientation "${orientation}"]\n[GuessFrom "2"]\n\n${moves} 1-0\n`;
const GAMES = { 'white-game': pgn('white-game', 'white', '1. e4 e5 2. Nf3'), 'black-game': pgn('black-game', 'black', '1. d4 d5 2. c4 e6') };

function fenAfter(...sans) {
  const position = createPosition();
  for (const san of sans) assert.ok(position.move(san), san);
  return position.fen();
}
// Scores are from the side to move, so after a hero's move a low score is good for the hero.
const W = ['e4', 'e5']; // White then plays Nf3 (ply 3)
const B = ['d4', 'd5', 'c4']; // Black then plays e6 (ply 4)
const SCORES = {
  [fenAfter(...W)]: 'cp 10',
  [fenAfter(...W, 'Nf3')]: 'cp 0',
  [fenAfter(...W, 'Nc3')]: 'cp 10',
  [fenAfter(...W, 'd4')]: 'cp -200',
  [fenAfter(...B)]: 'cp 0',
  [fenAfter(...B, 'e6')]: 'cp 0',
  [fenAfter(...B, 'c6')]: 'cp -20',
};
const FALLBACK = 'cp 400'; // every other move is bad for the hero
const env = (scores = SCORES, more = {}) => fakeEngineEnv({ scores, fallback: FALLBACK, ...more });

function site(t) {
  const dir = mkdtempSync(join(tmpdir(), 'guess-data-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'games'));
  for (const [id, text] of Object.entries(GAMES)) writeFileSync(join(dir, 'games', `${id}.pgn`), text);
  const games = Object.keys(GAMES).map((id) => ({ file: `${id}.pgn` }));
  writeFileSync(join(dir, 'games', 'manifest.json'), JSON.stringify({ version: 1, games }));
  return { dir, data: join(dir, 'games', 'guess-moves.json') };
}
const run = (cwd, args = [], environment = env()) =>
  spawnSync(process.execPath, [CLI, ...args], { cwd, env: environment, encoding: 'utf8', timeout: 60000 });

const EXPECTED = `{ "version": 1, "engine": "Fakefish 1", "depth": 20, "confirmDepth": 26,
  "games": {
    "white-game": [
      { "ply": 3, "played": "g1f3", "good": ["b1c3"], "better": ["d2d4"] }
    ],
    "black-game": [
      { "ply": 4, "played": "e7e6", "good": ["c7c6"], "better": [] }
    ]
  }
}
`;

test('TC-GM5: the CLI writes the documented format and prints every challenge', (t) => {
  const { dir, data } = site(t);
  const r = run(dir, ['--jobs', '2']);
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(data, 'utf8');
  assert.equal(text, EXPECTED);
  assert.equal(parseGuessData(text)['white-game'].length, 1);
  assert.match(r.stdout, /^white-game 2\. Nf3 \(0\.00\): d4 \(\+2\.00\)$/m);
  assert.doesNotMatch(r.stdout, /warning/);

  rmSync(join(dir, '.analysis-cache.json'));
  const single = run(dir, ['--jobs', '1']);
  assert.equal(readFileSync(data, 'utf8'), EXPECTED);
  assert.equal(single.stdout, r.stdout);
});

test('TC-GM5: a challenge for Black is written with "..." and White\'s point of view', (t) => {
  const { dir } = site(t);
  const r = run(dir, ['black-game'], env({ ...SCORES, [fenAfter(...B, 'c6')]: 'cp -200' }));
  assert.match(r.stdout, /^black-game 2\.\.\.e6 \(0\.00\): c6 \(-2\.00\)$/m, r.stderr);
});

test('TC-GM5: naming one game leaves the others unchanged', (t) => {
  const { dir, data } = site(t);
  run(dir);
  const changed = env({ ...SCORES, [fenAfter(...W, 'd4')]: 'cp 400', [fenAfter(...B, 'c6')]: 'cp 400' });
  rmSync(join(dir, '.analysis-cache.json'));
  const r = run(dir, ['black-game'], changed);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(data, 'utf8'), EXPECTED.replace('["c7c6"]', '[]'));
});

test('TC-GM5: naming a game when there is no file yet writes only that game', (t) => {
  const { dir, data } = site(t);
  assert.equal(run(dir, ['black-game']).status, 0);
  assert.deepEqual(Object.keys(parseGuessData(readFileSync(data, 'utf8'))), ['black-game']);
  // The rest is added in manifest order, so the file doesn't depend on how it was made.
  assert.equal(run(dir, ['white-game']).status, 0);
  assert.equal(readFileSync(data, 'utf8'), EXPECTED);
});

test('TC-GM4: a move that is 8 points better at depth 20 but not at depth 26 is no challenge', (t) => {
  const { dir, data } = site(t);
  const scores = { ...SCORES, [`26|${fenAfter(...W, 'd4')}`]: 'cp -20' };
  const r = run(dir, ['white-game'], env(scores));
  assert.equal(r.status, 0, r.stderr);
  const [entry] = parseGuessData(readFileSync(data, 'utf8'))['white-game'];
  assert.deepEqual(entry, { ply: 3, played: 'g1f3', good: ['d2d4', 'b1c3'], better: [] });
  assert.doesNotMatch(r.stdout, /^white-game 2\./m);
});

test('TC-GM4: a move is only compared with the played move at the same depth', (t) => {
  const { dir, data } = site(t);
  // At depth 26 the played move looks better, which says nothing about Nc3, searched only to depth 20.
  const scores = { ...SCORES, [`26|${fenAfter(...W, 'Nf3')}`]: 'cp -50' };
  const r = run(dir, ['white-game'], env(scores));
  assert.equal(r.status, 0, r.stderr);
  const [entry] = parseGuessData(readFileSync(data, 'utf8'))['white-game'];
  assert.deepEqual(entry, { ply: 3, played: 'g1f3', good: ['b1c3'], better: ['d2d4'] });
});

test('TC-GM5: naming a game refuses to mix engine versions in one file', (t) => {
  const { dir, data } = site(t);
  run(dir);
  const r = run(dir, ['black-game'], env(SCORES, { name: 'Otherfish 2' }));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Fakefish 1.*Otherfish 2/s);
  assert.equal(readFileSync(data, 'utf8'), EXPECTED);
  assert.equal(run(dir, [], env(SCORES, { name: 'Otherfish 2' })).status, 0);
});

test('TC-GM5: a better score before the move with no better move found prints a warning', (t) => {
  const { dir } = site(t);
  const at = (cp) => run(dir, ['black-game'], env({ ...SCORES, [fenAfter(...B)]: `cp ${cp}` }, { name: `Fake ${cp}` }));
  assert.match(at(88).stdout, /^warning: black-game 2\.\.\.e6/m);
  assert.doesNotMatch(at(87).stdout, /warning/);
});

test('TC-GM6: --check exits 0 on fresh data and 1 on changed data, and writes nothing', (t) => {
  const { dir, data } = site(t);
  assert.equal(run(dir, ['--check']).status, 1);
  assert.ok(!existsSync(data));
  run(dir);
  assert.equal(run(dir, ['--check']).status, 0);
  assert.equal(run(dir, ['--check', 'black-game']).status, 0);

  writeFileSync(data, EXPECTED.replaceAll('\n', '\r\n')); // a Windows checkout is still fresh
  assert.equal(run(dir, ['--check']).status, 0);

  const old = EXPECTED.replace('["d2d4"]', '[]');
  writeFileSync(data, old);
  assert.equal(run(dir, ['--check']).status, 1);
  assert.equal(readFileSync(data, 'utf8'), old);
});

test('TC-GM6: it exits 2 when it cannot run, and leaves the file alone', (t) => {
  const { dir, data } = site(t);
  writeFileSync(data, 'not json');
  const attempts = [
    [['no-such-game'], env(), /no-such-game/],
    [['black-game'], env(), /guess-moves\.json/],
    [['--jobs', '0'], env(), /--jobs/],
    [['--nope'], env(), /Usage/],
    [[], { ...process.env, STOCKFISH_PATH: join(dir, 'missing.exe') }, /STOCKFISH_PATH/],
    [[], env(SCORES, { mode: 'exit-on-go' }), /stopped early/],
  ];
  for (const [args, environment, message] of attempts) {
    const r = run(dir, args, environment);
    assert.equal(r.status, 2, args.join(' ') + r.stderr);
    assert.match(r.stderr, message);
    assert.equal(readFileSync(data, 'utf8'), 'not json');
  }
});
