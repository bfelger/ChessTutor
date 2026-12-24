// Spec: docs/specs/game-builder.md#cli (guess data: docs/specs/guess.md#cli)
// Usage: node scripts/validate-games.js [dir=games] [openingsDir=openings]
import { readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { buildGameFromText } from '../src/core/game-builder.js';
import { buildOpeningFromText } from '../src/core/opening-builder.js';
import { checkGuessData, parseGuessData } from '../src/core/guess-data.js';

const dir = process.argv[2] ?? 'games';
const openingsDir = process.argv[3] ?? 'openings';
const manifestPath = join(dir, 'manifest.json');
const openingsManifestPath = join(openingsDir, 'manifest.json');

if (!existsSync(manifestPath)) {
  console.error(`Cannot find ${manifestPath}. Create it (see docs/specs/game-format.md) or pass a directory.`);
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (err) {
  console.error(`${manifestPath}: invalid JSON (${err.message})`);
  process.exit(1);
}
if (!Array.isArray(manifest?.games)) {
  console.error(`${manifestPath}: expected a "games" array`);
  process.exit(1);
}

// Ids of the openings that build successfully; OpeningId must name one of them.
if (!existsSync(openingsManifestPath)) {
  console.error(`Cannot find ${openingsManifestPath}. Pass the openings directory as the second argument.`);
  process.exit(1);
}
let openingsManifest;
try {
  openingsManifest = JSON.parse(readFileSync(openingsManifestPath, 'utf8'));
} catch (err) {
  console.error(`${openingsManifestPath}: invalid JSON (${err.message})`);
  process.exit(1);
}
if (!Array.isArray(openingsManifest?.openings)) {
  console.error(`${openingsManifestPath}: expected an "openings" array`);
  process.exit(1);
}
const openingIds = new Set();
for (const entry of openingsManifest.openings) {
  const file = join(openingsDir, entry.file ?? '');
  if (!entry.file || !existsSync(file)) continue;
  const result = buildOpeningFromText(readFileSync(file, 'utf8'));
  if (result.ok) openingIds.add(result.opening.id);
}

let errorCount = 0;
const report = (file, line, col, code, message) => {
  console.log(`${file}:${line ?? 1}:${col ?? 1}  ${code}  ${message}`);
};
const fail = (...args) => {
  errorCount++;
  report(...args);
};

// Guess answers by game id, or null if there are none to check.
const guessFile = join(dir, 'guess-moves.json');
let guessData = null;
if (!existsSync(guessFile)) {
  report(guessFile, 1, 1, 'warning', 'The file does not exist; run "npm run guess-data"');
} else {
  try {
    guessData = parseGuessData(readFileSync(guessFile, 'utf8'));
  } catch (err) {
    fail(guessFile, 1, 1, 'stale-guess', err.message);
  }
}

function checkGuesses(game, file) {
  const entries = Object.hasOwn(guessData, game.id) ? guessData[game.id] : [];
  const problems = checkGuessData(game, entries);
  for (const p of problems) {
    if (p.code === 'stale-guess') fail(guessFile, 1, 1, p.code, `${game.id}: ${p.message}`);
  }
  const missing = problems.filter((p) => p.code === 'missing-guess').map((p) => p.ply);
  if (missing.length > 0) {
    report(file, 1, 1, 'warning', `missing-guess: no guess data for ply ${missing.join(', ')}; run "npm run guess-data ${game.id}"`);
  }
}

const ids = new Map(); // Id -> first file that used it
for (const entry of manifest.games) {
  const file = join(dir, entry.file ?? '');
  if (!entry.file || !existsSync(file)) {
    fail(file, 1, 1, 'missing-file', `File listed in the manifest does not exist`);
    continue;
  }
  const result = buildGameFromText(readFileSync(file, 'utf8'));
  if (!result.ok) {
    for (const e of result.errors) fail(file, e.line, e.col, e.code, e.message);
    continue;
  }
  const { game } = result;
  if (game.openingId !== null && !openingIds.has(game.openingId)) {
    fail(file, 1, 1, 'unknown-opening', `OpeningId "${game.openingId}" is not the Id of an opening in ${openingsDir}`);
  }
  if (ids.has(game.id)) {
    fail(file, 1, 1, 'duplicate-id', `Id "${game.id}" is already used by ${ids.get(game.id)}`);
  } else {
    ids.set(game.id, file);
    if (guessData) checkGuesses(game, file);
  }
  if (basename(entry.file) !== `${game.id}.pgn`) {
    report(file, 1, 1, 'warning', `File name should be ${game.id}.pgn`);
  }
}

// Only when every game built: otherwise a broken file would look like a removed one.
if (guessData && errorCount === 0) {
  for (const id of Object.keys(guessData)) {
    if (!ids.has(id)) fail(guessFile, 1, 1, 'stale-guess', `${id}: no such game; run "npm run guess-data"`);
  }
}

console.log(`${manifest.games.length} games, ${errorCount} errors`);
process.exit(errorCount === 0 ? 0 : 1);
