// Spec: docs/specs/game-repository.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGameRepository } from '../../src/core/game-repository.js';

const fixture = (name) =>
  readFileSync(new URL(`../fixtures/games/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const MINIMAL = fixture('minimal.pgn');
const ITALIAN_DRAW = fixture('italian-draw.pgn');
const SHORT_MATE = fixture('short-mate.pgn');

const manifest = (...files) => JSON.stringify({ version: 1, games: files.map((file) => ({ file })) });

function fakeFetch(map) {
  return async (url) => {
    if (!(url in map)) throw new Error('404');
    return map[url];
  };
}

const twoGames = () => fakeFetch({
  'games/manifest.json': manifest('short-mate.pgn', 'italian-draw.pgn'),
  'games/short-mate.pgn': SHORT_MATE,
  'games/italian-draw.pgn': ITALIAN_DRAW,
});

test('TC-GR1: two valid files load as 2 games in manifest order; list() has summaries and no root', async () => {
  const repo = createGameRepository({ fetchText: twoGames() });
  const { games, errors } = await repo.loadAll();
  assert.deepEqual(games.map((g) => g.id), ['short-mate', 'italian-draw']);
  assert.deepEqual(errors, []);
  const summaries = repo.list();
  assert.deepEqual(summaries.map((s) => s.id), ['short-mate', 'italian-draw']);
  assert.equal(summaries[1].file, 'italian-draw.pgn');
  assert.equal(summaries[1].openingId, 'italian-game');
  assert.equal(summaries[1].title, 'A Quiet Italian');
  for (const s of summaries) {
    assert.equal('root' in s, false);
    assert.equal('headers' in s, false);
    assert.equal('description' in s, false);
  }
});

test('TC-GR2: get() returns the game, or null for an unknown id', async () => {
  const repo = createGameRepository({ fetchText: twoGames() });
  await repo.loadAll();
  assert.equal(repo.get('italian-draw').title, 'A Quiet Italian');
  assert.equal(repo.get('no-such-game'), null);
});

test('TC-GR3: byOpening() returns only matching games; games without an OpeningId never match', async () => {
  const fetchText = fakeFetch({
    'games/manifest.json': manifest('italian-draw.pgn', 'minimal.pgn', 'short-mate.pgn'),
    'games/italian-draw.pgn': ITALIAN_DRAW,
    'games/minimal.pgn': MINIMAL,
    'games/short-mate.pgn': SHORT_MATE,
  });
  const repo = createGameRepository({ fetchText });
  await repo.loadAll();
  assert.deepEqual(repo.byOpening('italian-game').map((s) => s.id), ['italian-draw']);
  assert.deepEqual(repo.byOpening('no-such-opening'), []);
  assert.deepEqual(repo.byOpening(null), []);
});

test('TC-GR4: before loadAll, and after it rejects, list() is [] and get() is null', async () => {
  const repo = createGameRepository({ fetchText: twoGames() });
  assert.deepEqual(repo.list(), []);
  assert.equal(repo.get('italian-draw'), null);

  const failing = createGameRepository({ fetchText: fakeFetch({}) });
  await assert.rejects(failing.loadAll());
  assert.deepEqual(failing.list(), []);
  assert.equal(failing.get('italian-draw'), null);
});

test('TC-GR5: loadAll also reads guess-moves.json, in parallel', async () => {
  const entries = [{ ply: 11, played: 'd2d3', good: [], better: [] }];
  const files = {
    'games/manifest.json': manifest('short-mate.pgn'),
    'games/short-mate.pgn': SHORT_MATE,
    'games/guess-moves.json': JSON.stringify({ version: 1, games: { 'short-mate': entries } }),
  };
  const requested = [];
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const repo = createGameRepository({
    fetchText: async (url) => {
      requested.push(url);
      if (url === 'games/manifest.json') await gate;
      return fakeFetch(files)(url);
    },
  });
  assert.equal(repo.guessEntries('short-mate'), null);
  const loading = repo.loadAll();
  assert.ok(requested.includes('games/guess-moves.json'), 'requested before the manifest arrived');
  release();
  const { errors } = await loading;
  assert.deepEqual(errors, []);
  assert.deepEqual(repo.guessEntries('short-mate'), entries);
  assert.equal(repo.guessEntries('no-such-game'), null);
  assert.equal(repo.guessEntries('constructor'), null);
});

test('TC-GR5: a missing or invalid guess-moves.json leaves the games loaded and no LoadError', async () => {
  for (const extra of [{}, { 'games/guess-moves.json': '{' }, { 'games/guess-moves.json': '{"version":2,"games":{}}' }]) {
    const repo = createGameRepository({
      fetchText: fakeFetch({
        'games/manifest.json': manifest('short-mate.pgn'),
        'games/short-mate.pgn': SHORT_MATE,
        ...extra,
      }),
    });
    const { games, errors } = await repo.loadAll();
    assert.equal(games.length, 1);
    assert.deepEqual(errors, []);
    assert.equal(repo.guessEntries('short-mate'), null);
  }
});
