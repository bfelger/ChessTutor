// Spec: docs/specs/game-repository.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent, ManifestError } from '../../src/core/content-loader.js';

// Fake builder: the text is the id; "BAD" fails to build.
const build = (text) => {
  const id = text.trim();
  if (id === 'BAD') return { ok: false, errors: [{ code: 'syntax', message: 'bad file', line: 1, col: 1 }] };
  return { ok: true, item: { id } };
};

const manifest = (listKey, ...files) =>
  JSON.stringify({ version: 1, [listKey]: files.map((file) => ({ file })) });

function fakeFetch(map) {
  const calls = [];
  const fetchText = async (url) => {
    calls.push(url);
    if (!(url in map)) throw new Error('404');
    return map[url];
  };
  return { fetchText, calls };
}

test('TC-CL1: two valid files come back in manifest order, whichever fetch finishes first', async () => {
  const slow = async () => { await new Promise((r) => setTimeout(r, 20)); return 'first'; };
  const fast = async () => 'second';
  const fetchText = (url) => (url.endsWith('a.pgn') ? slow() : url.endsWith('b.pgn') ? fast() : Promise.resolve(
    url.endsWith('manifest.json') ? manifest('games', 'a.pgn', 'b.pgn') : '',
  ));
  const result = await loadContent({ fetchText, baseUrl: 'g/', listKey: 'games', build });
  assert.deepEqual(result.items, [
    { file: 'a.pgn', item: { id: 'first' } },
    { file: 'b.pgn', item: { id: 'second' } },
  ]);
  assert.deepEqual(result.errors, []);
});

test('TC-CL2: a manifest without the listKey array rejects with ManifestError naming the key', async () => {
  const { fetchText } = fakeFetch({ 'g/manifest.json': JSON.stringify({ openings: [{ file: 'x' }] }) });
  await assert.rejects(
    loadContent({ fetchText, baseUrl: 'g/', listKey: 'games', build }),
    (err) => err instanceof ManifestError && err.message.includes('"games"'),
  );
});

test('TC-CL3: a failed fetch, a failed build and a duplicate id give three LoadErrors; valid files still load', async () => {
  const { fetchText } = fakeFetch({
    'g/manifest.json': manifest('games', 'ok.pgn', 'gone.pgn', 'bad.pgn', 'dup.pgn'),
    'g/ok.pgn': 'one',
    'g/bad.pgn': 'BAD',
    'g/dup.pgn': 'one',
  });
  const { items, errors } = await loadContent({ fetchText, baseUrl: 'g/', listKey: 'games', build });
  assert.deepEqual(items.map((i) => i.item.id), ['one']);
  assert.equal(errors.length, 3);
  assert.deepEqual(errors.map((e) => e.file), ['gone.pgn', 'bad.pgn', 'dup.pgn']);
  assert.equal(errors[0].errors[0].code, 'fetch');
  assert.equal(errors[1].errors[0].code, 'syntax');
  assert.equal(errors[2].errors[0].code, 'duplicate-id');
});
