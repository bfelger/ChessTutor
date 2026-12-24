// Spec: docs/specs/analysis.md#cli
// Usage: node scripts/analyze.js [file.pgn …] [--depth 20] [--jobs N] [--no-cache]
// Also exports what guess-data.js needs to run the same engines and cache.
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildOpeningFromText } from '../src/core/opening-builder.js';
import { buildGameFromText } from '../src/core/game-builder.js';
import { createEngine, EngineError } from './analysis/uci-engine.js';
import { createCache, evaluateAll } from './analysis/evaluate.js';
import { checkItem, positionsNeeded } from './analysis/checks.js';

const USAGE = 'Usage: node scripts/analyze.js [file.pgn ...] [--depth 20] [--jobs N] [--no-cache]';
const CACHE_FILE = '.analysis-cache.json';
const INSTALL_HELP = `Could not start Stockfish. Install it (https://stockfishchess.org/download/), then either put
"stockfish" on your PATH or set STOCKFISH_PATH to the full path of the program.`;

/** A problem that stops the run; its message is all the user needs. */
export class CannotRun extends Error {}

export const defaultJobs = () => Math.min(8, Math.max(1, Math.floor(availableParallelism() / 2)));

/** The option `name` as a number above 0, or `fallback` if it wasn't given. */
export function wholeNumber(values, name, fallback, usage) {
  const text = values[name];
  if (text === undefined) return fallback;
  if (!/^[1-9]\d*$/.test(text)) throw new CannotRun(`--${name} must be a whole number above 0\n${usage}`);
  return Number(text);
}

function parseOptions(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { depth: { type: 'string' }, jobs: { type: 'string' }, 'no-cache': { type: 'boolean' } },
    });
  } catch (err) {
    throw new CannotRun(`${err.message}\n${USAGE}`);
  }
  return {
    files: parsed.positionals,
    depth: wholeNumber(parsed.values, 'depth', 20, USAGE),
    jobs: wholeNumber(parsed.values, 'jobs', defaultJobs(), USAGE),
    useCache: !parsed.values['no-cache'],
  };
}

export function manifestFiles(dir) {
  const path = join(dir, 'manifest.json');
  let list;
  try {
    list = JSON.parse(readFileSync(path, 'utf8'))?.[dir];
  } catch (err) {
    throw new CannotRun(`${path}: ${err.message}`);
  }
  if (!Array.isArray(list)) throw new CannotRun(`${path}: expected a "${dir}" array`);
  return list.map((entry) => join(dir, entry.file ?? ''));
}

/** Builds every file, or throws with all the errors found. */
export function loadItems(files) {
  const items = [];
  const errors = [];
  const paths = files.length > 0 ? files : [...manifestFiles('openings'), ...manifestFiles('games')];
  for (const path of new Set(paths.map((p) => resolve(p)))) {
    const file = relative(process.cwd(), path);
    const folder = basename(dirname(path));
    if (folder !== 'openings' && folder !== 'games') {
      errors.push(`${file}: not in an "openings" or "games" folder`);
      continue;
    }
    let text;
    try {
      text = readFileSync(path, 'utf8');
    } catch (err) {
      errors.push(`${file}: ${err.message}`);
      continue;
    }
    const result = folder === 'openings' ? buildOpeningFromText(text) : buildGameFromText(text);
    if (!result.ok) {
      for (const e of result.errors) errors.push(`${file}:${e.line ?? 1}:${e.col ?? 1}  ${e.code}  ${e.message}`);
    } else if (folder === 'openings') {
      items.push({ kind: 'opening', file, opening: result.opening });
    } else {
      items.push({ kind: 'game', file, game: result.game });
    }
  }
  if (errors.length > 0) throw new CannotRun(errors.join('\n'));
  return items;
}

function openCache(engineName) {
  return createCache({
    engineName,
    read: () => readFileSync(CACHE_FILE, 'utf8'),
    write(text) {
      try {
        writeFileSync(CACHE_FILE, text);
      } catch (err) {
        console.error(`\nCould not save ${CACHE_FILE}: ${err.message}`);
      }
    },
  });
}

function showProgress(done, total) {
  if (process.stderr.isTTY) process.stderr.write(`\r${done}/${total} positions${done === total ? '\n' : ''}`);
  else if (done === total || done % 100 === 0) process.stderr.write(`${done}/${total} positions\n`);
}

const engines = [];
let engineTimeoutMs;
let cache;
let interrupted = false;
const stopEngines = () => Promise.all(engines.map((engine) => engine.quit()));

async function startEngine() {
  const engine = createEngine({ command: process.env.STOCKFISH_PATH || 'stockfish', timeoutMs: engineTimeoutMs });
  engines.push(engine); // before init, so an interrupted start is cleaned up too
  return engine.init();
}

/** Starts the first engine and opens the cache. Call it once, inside `runCli`. */
export async function openEngines({ useCache = true, timeoutMs } = {}) {
  engineTimeoutMs = timeoutMs;
  let name;
  try {
    ({ name } = await startEngine());
  } catch (err) {
    if (err instanceof EngineError) throw new CannotRun(`${err.message}\n${INSTALL_HELP}`);
    throw err;
  }
  if (useCache) cache = openCache(name);
  return name;
}

/** Evaluates positions with up to `jobs` engines, starting more only when there is work for them. */
export async function evaluateFens(fens, { depth, jobs }) {
  const stopIfInterrupted = () => {
    if (interrupted) throw new CannotRun('Stopped');
  };
  stopIfInterrupted();
  const unknown = [...new Set(fens)].filter((fen) => !cache?.get(fen, depth)).length;
  const extra = Math.min(jobs, unknown) - engines.length;
  if (extra > 0) await Promise.all(Array.from({ length: extra }, startEngine));
  const evals = await evaluateAll(fens, { engines, depth, cache, onProgress: showProgress });
  stopIfInterrupted();
  return evals;
}

/** Runs a script's `main`. Whatever happens, no engine is left running; a failure exits 2. */
export async function runCli(main) {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    if (signal === 'SIGBREAK' && process.platform !== 'win32') continue;
    process.on(signal, async () => {
      if (interrupted) return;
      interrupted = true;
      cache?.flush();
      console.error('\nStopping.');
      await stopEngines();
      process.exit(2);
    });
  }
  try {
    await main();
  } catch (err) {
    if (!interrupted) {
      console.error(err instanceof CannotRun || err instanceof EngineError ? err.message : err);
    }
    process.exitCode = 2;
  } finally {
    await stopEngines();
  }
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const items = loadItems(options.files);
  const fens = [...new Set(items.flatMap(positionsNeeded))];
  const name = await openEngines({ useCache: options.useCache });
  const evals = await evaluateFens(fens, options);
  const findings = items.flatMap((item) => checkItem(item, evals));
  for (const f of findings) console.log(`${f.file}:${f.line}:${f.col}  ${f.code}  ${f.message}`);
  console.log(`${name}, depth ${options.depth}: ${items.length} files, ${fens.length} positions, ${findings.length} findings`);
  process.exitCode = findings.length > 0 ? 1 : 0;
}

// Importing this file for its helpers must not start a run.
if (basename(process.argv[1] ?? '', '.js') === 'analyze') await runCli(main);
