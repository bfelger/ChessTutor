// Spec: docs/specs/guess.md#cli
// Usage: node scripts/guess-data.js [game-id …] [--check] [--jobs N]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createPosition } from '../src/core/chess-adapter.js';
import { guessPlies, parseGuessData } from '../src/core/guess-data.js';
import { mainline } from '../src/core/tree.js';
import { CannotRun, defaultJobs, evaluateFens, loadItems, manifestFiles, openEngines, runCli, wholeNumber } from './analyze.js';
import { classify, needsConfirming, promisesBetter, shortlist } from './analysis/guess-moves.js';

const USAGE = 'Usage: node scripts/guess-data.js [game-id ...] [--check] [--jobs N]';
const DATA_FILE = join('games', 'guess-moves.json');
const SCAN_DEPTH = 12;
const DEPTH = 20;
const CONFIRM_DEPTH = 26;
const TIMEOUT_MS = 30 * 60 * 1000; // one position at the last depth can take minutes

function parseOptions(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { check: { type: 'boolean' }, jobs: { type: 'string' } },
    });
  } catch (err) {
    throw new CannotRun(`${err.message}\n${USAGE}`);
  }
  return {
    ids: new Set(parsed.positionals),
    check: Boolean(parsed.values.check),
    jobs: wholeNumber(parsed.values, 'jobs', defaultJobs(), USAGE),
  };
}

const readData = () => (existsSync(DATA_FILE) ? readFileSync(DATA_FILE, 'utf8') : null);

/** The entries of the games that aren't being rewritten. */
function parseOldGames(text) {
  if (text === null) return {};
  try {
    return parseGuessData(text);
  } catch (err) {
    throw new CannotRun(`${DATA_FILE}: ${err.message}\nRun this without game ids to replace the whole file.`);
  }
}

/** Every guess in a game, with the position after each legal move. */
function guessesOf(game) {
  const line = mainline(game.root);
  return guessPlies(game).map(({ ply, node }) => {
    const before = (line[ply - 2] ?? game.root).fen;
    const moves = new Map(createPosition(before).legalMoves().map((m) => [m.uci, { fen: m.fenAfter, san: m.san }]));
    const played = moves.get(node.uci);
    moves.delete(node.uci);
    const label = `${game.id} ${Math.ceil(ply / 2)}${ply % 2 === 1 ? '. ' : '...'}${played.san}`;
    return { ply, side: game.orientation, before, uci: node.uci, played, moves, label };
  });
}

/** Works out `good` and `better` for every guess, and adds the scores they were based on. */
async function judge(guesses, jobs) {
  const search = (what, depth, fens) => {
    console.error(`${what} at depth ${depth}`);
    return evaluateFens(fens, { depth, jobs });
  };
  const fensOf = (guess, ucis) => [guess.played.fen, ...ucis.map((uci) => guess.moves.get(uci).fen)];
  const scoresOf = (guess, ucis, evals) => new Map(ucis.map((uci) => [uci, evals.get(guess.moves.get(uci).fen)]));

  const scan = await search('Every legal move', SCAN_DEPTH, guesses.flatMap((g) => fensOf(g, [...g.moves.keys()])));
  for (const g of guesses) {
    g.shortlist = shortlist(scan.get(g.played.fen), scoresOf(g, [...g.moves.keys()], scan), g.side);
  }

  const main = await search('Likely moves', DEPTH, guesses.flatMap((g) => [g.before, ...fensOf(g, g.shortlist)]));
  for (const g of guesses) {
    g.playedScore = main.get(g.played.fen);
    g.scores = scoresOf(g, g.shortlist, main);
    g.promised = promisesBetter(main.get(g.before), g.playedScore, g.side);
    g.confirm = needsConfirming(g.playedScore, g.scores, g.side);
    Object.assign(g, classify(g.playedScore, g.scores, g.side));
  }

  const doubtful = guesses.filter((g) => g.confirm.length > 0);
  const deep = await search('Better moves', CONFIRM_DEPTH, doubtful.flatMap((g) => fensOf(g, g.confirm)));
  for (const g of doubtful) {
    // Scores are only compared at the same depth, so the other moves keep their verdict from above.
    g.playedScore = deep.get(g.played.fen);
    const confirmed = scoresOf(g, g.confirm, deep);
    const verdict = classify(g.playedScore, confirmed, g.side);
    g.better = verdict.better;
    g.good = [...verdict.good, ...g.good.filter((uci) => !confirmed.has(uci))];
    for (const [uci, score] of confirmed) g.scores.set(uci, score);
  }
}

function formatScore(entry) {
  if (entry.over) return entry.over;
  if ('mate' in entry) return `#${entry.mate}`;
  return `${entry.cp > 0 ? '+' : ''}${(entry.cp / 100).toFixed(2)}`;
}

function formatChallenge({ label, playedScore, better, moves, scores }) {
  const found = better.map((uci) => `${moves.get(uci).san} (${formatScore(scores.get(uci))})`);
  return `${label} (${formatScore(playedScore)}): ${found.join(', ')}`;
}

/** The data file: one entry per line, so a change shows up as a small diff. */
function formatData(engine, games) {
  const list = (ucis) => `[${ucis.map((uci) => JSON.stringify(uci)).join(', ')}]`;
  const entry = (e) =>
    `      { "ply": ${e.ply}, "played": ${JSON.stringify(e.played)}, "good": ${list(e.good)}, "better": ${list(e.better)} }`;
  const game = ([id, entries]) =>
    `    ${JSON.stringify(id)}: [${entries.length > 0 ? `\n${entries.map(entry).join(',\n')}\n    ` : ''}]`;
  return `{ "version": 1, "engine": ${JSON.stringify(engine)}, "depth": ${DEPTH}, "confirmDepth": ${CONFIRM_DEPTH},
  "games": {
${games.map(game).join(',\n')}
  }
}
`;
}

async function main() {
  const { ids, check, jobs } = parseOptions(process.argv.slice(2));
  const files = manifestFiles('games');
  const all = files.length > 0 ? loadItems(files).map((item) => item.game) : [];
  const unknown = [...ids].filter((id) => !all.some((game) => game.id === id));
  if (unknown.length > 0) {
    throw new CannotRun(`No such game: ${unknown.join(', ')}. The games are ${all.map((game) => game.id).join(', ')}.`);
  }
  const oldText = readData();
  const oldGames = ids.size > 0 ? parseOldGames(oldText) : {};
  const chosen = all.filter((game) => ids.size === 0 || ids.has(game.id));
  const work = chosen.map((game) => ({ game, guesses: guessesOf(game) }));
  const guesses = work.flatMap((w) => w.guesses);

  const engine = await openEngines({ timeoutMs: TIMEOUT_MS });
  if (ids.size > 0 && oldText !== null) {
    const { engine: oldEngine } = JSON.parse(oldText);
    if (oldEngine !== engine) {
      throw new CannotRun(`${DATA_FILE} was made with ${oldEngine}, and this is ${engine}. Run this without game ids to redo every game.`);
    }
  }
  await judge(guesses, jobs);

  const fresh = new Map(
    work.map((w) => [w.game.id, w.guesses.map(({ ply, uci, good, better }) => ({ ply, played: uci, good, better }))]),
  );
  // Manifest order first, so the file doesn't depend on the order the games were added in.
  const order = new Set([...all.map((game) => game.id), ...Object.keys(oldGames)]);
  const entriesOf = (id) => fresh.get(id) ?? (Object.hasOwn(oldGames, id) ? oldGames[id] : undefined);
  const games = [...order].map((id) => [id, entriesOf(id)]).filter(([, entries]) => entries !== undefined);
  const text = formatData(engine, games);
  const changed = oldText?.replaceAll('\r\n', '\n') !== text;

  const challenges = guesses.filter((g) => g.better.length > 0);
  for (const g of challenges) console.log(formatChallenge(g));
  for (const g of guesses) {
    if (g.promised && g.better.length === 0) {
      console.log(`warning: ${g.label}: the position before it scores much better, but no better move was found`);
    }
  }
  console.log(`${engine}: ${chosen.length} games, ${guesses.length} guesses, ${challenges.length} challenges`);

  if (check) {
    if (changed) console.log(`${DATA_FILE} is out of date`);
    process.exitCode = changed ? 1 : 0;
  } else if (changed) {
    writeFileSync(DATA_FILE, text);
  }
}

await runCli(main);
