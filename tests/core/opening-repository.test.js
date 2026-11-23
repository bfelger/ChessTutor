// Spec: docs/specs/opening-repository.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRepository, ManifestError } from '../../src/core/opening-repository.js';

const ITALIAN = `[Id "italian-game"]
[Opening "Italian Game"]
[ECO "C50"]
[Side "white"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 *
`;

const SICILIAN = `[Id "sicilian-najdorf"]
[Opening "Sicilian Najdorf"]
[Side "black"]

1. e4 c5 2. Nf3 d6 *
`;

const ILLEGAL = `[Id "broken-line"]
[Opening "Broken Line"]
[Side "white"]

1. e5 *
`;

const DUPLICATE_ID = `[Id "italian-game"]
[Opening "Italian Again"]
[Side "white"]

1. d4 d5 *
`;

const manifest = (...files) => JSON.stringify({ version: 1, openings: files.map((file) => ({ file })) });

// In-memory fetchText. Missing keys reject like a 404.
function fakeFetch(map) {
  const calls = [];
  const fetchText = async (url) => {
    calls.push(url);
    if (!(url in map)) throw new Error('404');
    return map[url];
  };
  return { fetchText, calls };
}

test('TC-1: two valid files load in manifest order and list() summarizes them', async () => {
  const { fetchText } = fakeFetch({
    'openings/manifest.json': manifest('italian-game.pgn', 'sicilian-najdorf.pgn'),
    'openings/italian-game.pgn': ITALIAN,
    'openings/sicilian-najdorf.pgn': SICILIAN,
  });
  const repo = createRepository({ fetchText });
  assert.deepEqual(repo.list(), []);
  const { openings, errors } = await repo.loadAll();
  assert.deepEqual(openings.map((o) => o.id), ['italian-game', 'sicilian-najdorf']);
  assert.deepEqual(errors, []);
  assert.deepEqual(repo.list(), [
    { id: 'italian-game', name: 'Italian Game', eco: 'C50', side: 'white', file: 'italian-game.pgn' },
    { id: 'sicilian-najdorf', name: 'Sicilian Najdorf', eco: null, side: 'black', file: 'sicilian-najdorf.pgn' },
  ]);
});

test('TC-2: get() returns the opening by id, or null when unknown', async () => {
  const { fetchText } = fakeFetch({
    'openings/manifest.json': manifest('italian-game.pgn'),
    'openings/italian-game.pgn': ITALIAN,
  });
  const repo = createRepository({ fetchText });
  assert.equal(repo.get('italian-game'), null);
  await repo.loadAll();
  assert.equal(repo.get('italian-game').name, 'Italian Game');
  assert.equal(repo.get('no-such-opening'), null);
});

test('TC-3: a file that 404s is reported as a fetch error and the others still load', async () => {
  const { fetchText } = fakeFetch({
    'openings/manifest.json': manifest('italian-game.pgn', 'gone.pgn', 'sicilian-najdorf.pgn'),
    'openings/italian-game.pgn': ITALIAN,
    'openings/sicilian-najdorf.pgn': SICILIAN,
  });
  const repo = createRepository({ fetchText });
  const { openings, errors } = await repo.loadAll();
  assert.deepEqual(openings.map((o) => o.id), ['italian-game', 'sicilian-najdorf']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, 'gone.pgn');
  assert.equal(errors[0].errors[0].code, 'fetch');
});

test('TC-4: a file with an illegal move is reported with the builder errors', async () => {
  const { fetchText } = fakeFetch({
    'openings/manifest.json': manifest('italian-game.pgn', 'broken-line.pgn'),
    'openings/italian-game.pgn': ITALIAN,
    'openings/broken-line.pgn': ILLEGAL,
  });
  const repo = createRepository({ fetchText });
  const { openings, errors } = await repo.loadAll();
  assert.deepEqual(openings.map((o) => o.id), ['italian-game']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, 'broken-line.pgn');
  assert.equal(errors[0].errors[0].code, 'illegal-move');
  assert.equal(repo.get('broken-line'), null);
});

test('TC-5: a duplicate Id keeps the first file and reports the second as duplicate-id', async () => {
  const { fetchText } = fakeFetch({
    'openings/manifest.json': manifest('italian-game.pgn', 'italian-copy.pgn'),
    'openings/italian-game.pgn': ITALIAN,
    'openings/italian-copy.pgn': DUPLICATE_ID,
  });
  const repo = createRepository({ fetchText });
  const { openings, errors } = await repo.loadAll();
  assert.deepEqual(openings.map((o) => o.name), ['Italian Game']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, 'italian-copy.pgn');
  assert.equal(errors[0].errors[0].code, 'duplicate-id');
});

test('TC-6: a missing or malformed manifest rejects with ManifestError', async () => {
  const missing = createRepository({ fetchText: fakeFetch({}).fetchText });
  await assert.rejects(missing.loadAll(), (err) => err instanceof ManifestError);

  const broken = createRepository({
    fetchText: fakeFetch({ 'openings/manifest.json': '{ not json' }).fetchText,
  });
  await assert.rejects(broken.loadAll(), (err) => err instanceof ManifestError);

  const noArray = createRepository({
    fetchText: fakeFetch({ 'openings/manifest.json': '{"version":1}' }).fetchText,
  });
  await assert.rejects(noArray.loadAll(), (err) => err instanceof ManifestError);
});

test('TC-7: bySide() filters openings by side', async () => {
  const { fetchText } = fakeFetch({
    'openings/manifest.json': manifest('italian-game.pgn', 'sicilian-najdorf.pgn'),
    'openings/italian-game.pgn': ITALIAN,
    'openings/sicilian-najdorf.pgn': SICILIAN,
  });
  const repo = createRepository({ fetchText });
  await repo.loadAll();
  assert.deepEqual(repo.bySide('black').map((o) => o.id), ['sicilian-najdorf']);
  assert.deepEqual(repo.bySide('white').map((o) => o.id), ['italian-game']);
});

test('TC-8: all file fetches start before any of them resolves', async () => {
  const pending = new Map();
  const calls = [];
  const fetchText = (url) => {
    calls.push(url);
    if (url.endsWith('manifest.json')) {
      return Promise.resolve(manifest('italian-game.pgn', 'sicilian-najdorf.pgn'));
    }
    return new Promise((resolve) => pending.set(url, resolve));
  };
  const repo = createRepository({ fetchText });
  const done = repo.loadAll();

  // Let the manifest resolve and the file requests go out.
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [
    'openings/manifest.json',
    'openings/italian-game.pgn',
    'openings/sicilian-najdorf.pgn',
  ]);
  assert.equal(pending.size, 2);

  pending.get('openings/italian-game.pgn')(ITALIAN);
  pending.get('openings/sicilian-najdorf.pgn')(SICILIAN);
  const { openings, errors } = await done;
  assert.deepEqual(openings.map((o) => o.id), ['italian-game', 'sicilian-najdorf']);
  assert.deepEqual(errors, []);
});
