// Spec: docs/specs/game-builder.md#cli
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const cli = fileURLToPath(new URL('../../scripts/validate-games.js', import.meta.url));

const GAME = (overrides = {}) => {
  const h = {
    Id: 'test-game',
    Title: 'Test Game',
    White: 'A Player',
    Black: 'B Player',
    Event: 'Casual game',
    Site: 'Paris',
    Date: '2000.01.01',
    Result: '1/2-1/2',
    Annotator: 'Chess Tutor',
    OpeningId: 'test-opening',
    ...overrides,
  };
  const headers = Object.entries(h)
    .filter(([, v]) => v !== null)
    .map(([k, v]) => `[${k} "${v}"]`)
    .join('\n');
  return `${headers}\n\n1. e4 e5 2. Nf3 Nc6 1/2-1/2\n`;
};

const OPENING = `[Id "test-opening"]
[Opening "Test Opening"]
[Side "white"]

1. e4 e5 2. Nf3 *
`;

/**
 * Creates a temp games dir and a temp openings dir.
 * `games` maps file name -> PGN text; `gameManifest` overrides the manifest JSON
 * (`null` means no manifest file at all).
 */
function setup({ games = { 'test-game.pgn': GAME() }, gameEntries, gameManifest, openings = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'validate-games-'));
  const gamesDir = join(root, 'games');
  const openingsDir = join(root, 'openings');
  mkdirSync(gamesDir);
  mkdirSync(openingsDir);
  for (const [name, text] of Object.entries(games)) writeFileSync(join(gamesDir, name), text);
  if (gameManifest !== null) {
    const entries = gameEntries ?? Object.keys(games).map((file) => ({ file }));
    writeFileSync(
      join(gamesDir, 'manifest.json'),
      gameManifest ?? JSON.stringify({ version: 1, games: entries }),
    );
  }
  if (openings) {
    writeFileSync(join(openingsDir, 'test-opening.pgn'), OPENING);
    writeFileSync(
      join(openingsDir, 'manifest.json'),
      JSON.stringify({ version: 1, openings: [{ file: 'test-opening.pgn' }] }),
    );
  }
  return { gamesDir, openingsDir };
}

const run = ({ gamesDir, openingsDir }) =>
  spawnSync(process.execPath, [cli, gamesDir, openingsDir], { encoding: 'utf8' });

test('TC-GV1: a valid directory prints the summary and exits 0', () => {
  const r = run(setup());
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /1 games, 0 errors/);
});

test('TC-GV2: an illegal move prints file:line:col illegal-move and exits 1', () => {
  const bad = GAME().replace('2. Nf3 Nc6', '2. Ke5');
  const r = run(setup({ games: { 'test-game.pgn': bad } }));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /test-game\.pgn:\d+:\d+  illegal-move/);
  assert.match(r.stdout, /1 games, 1 errors/);
});

test('TC-GV3: an unknown OpeningId gives unknown-opening and exits 1; a known one passes', () => {
  const unknown = run(setup({ games: { 'test-game.pgn': GAME({ OpeningId: 'no-such-opening' }) } }));
  assert.equal(unknown.status, 1, unknown.stdout + unknown.stderr);
  assert.match(unknown.stdout, /test-game\.pgn:1:1  unknown-opening/);

  const known = run(setup({ games: { 'test-game.pgn': GAME({ OpeningId: 'test-opening' }) } }));
  assert.equal(known.status, 0, known.stdout + known.stderr);
  assert.doesNotMatch(known.stdout, /unknown-opening/);
});

test('TC-GV4: a listed file that does not exist gives missing-file; a repeated Id gives duplicate-id', () => {
  const missing = run(
    setup({ gameEntries: [{ file: 'test-game.pgn' }, { file: 'gone.pgn' }] }),
  );
  assert.equal(missing.status, 1, missing.stdout + missing.stderr);
  assert.match(missing.stdout, /gone\.pgn:1:1  missing-file/);

  const dupes = run(
    setup({
      games: { 'test-game.pgn': GAME(), 'other-game.pgn': GAME() },
      gameEntries: [{ file: 'test-game.pgn' }, { file: 'other-game.pgn' }],
    }),
  );
  assert.equal(dupes.status, 1, dupes.stdout + dupes.stderr);
  assert.match(dupes.stdout, /other-game\.pgn:1:1  duplicate-id/);
});

test('TC-GV5: no games manifest prints a message on stderr, exits 1, and prints no summary', () => {
  const r = run(setup({ gameManifest: null }));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.notEqual(r.stderr.trim(), '');
  assert.doesNotMatch(r.stdout, /games, \d+ errors/);
});
