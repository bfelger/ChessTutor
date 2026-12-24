// Spec: docs/specs/analysis.md#test-cases
// A tiny UCI engine with scripted answers. Configure it with JSON in FAKE_UCI:
//   name       engine name (default "Fakefish 1")
//   scores     { fen: 'cp 30' | 'mate -2' | [full info lines] }, from the side to move
//              A key '<depth>|<fen>' applies at that depth only, and wins over a plain one.
//   fallback   score for every other position (default 'cp 0')
//   mode       'exit-on-uci' | 'exit-on-go' | 'hang-on-uci' | 'hang-on-go' (hanging also ignores "quit")
//   delayMs    wait before each bestmove
//   log        file that gets one line per command received
//
// Run it directly, or preload it into a bare `node` (see fakeEngineEnv). The second way lets
// STOCKFISH_PATH name a real executable on every platform.
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const FAKE_UCI_PATH = fileURLToPath(import.meta.url);

/** Environment that makes the CLI use this file as its engine. */
export function fakeEngineEnv(config = {}) {
  return {
    ...process.env,
    STOCKFISH_PATH: process.execPath,
    // --require, not --import: only the first runs before node reads stdin as a program.
    // Loading an ES module this way needs Node 20.19+.
    NODE_OPTIONS: `--require="${FAKE_UCI_PATH.replaceAll('\\', '/')}"`,
    FAKE_UCI: JSON.stringify(config),
  };
}

const script = process.argv[1];
const isEngine =
  process.env.FAKE_UCI !== undefined && (script === undefined || resolve(script) === FAKE_UCI_PATH);

if (isEngine) {
  const { name = 'Fakefish 1', scores = {}, fallback = 'cp 0', mode, delayMs = 0, log } = JSON.parse(process.env.FAKE_UCI);
  const say = (line) => process.stdout.write(`${line}\n`);
  let fen = '';
  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    if (log) appendFileSync(log, `${line}\n`);
    const [command] = line.split(' ');
    if (command === 'uci') {
      if (mode === 'exit-on-uci') process.exit(3);
      if (mode === 'hang-on-uci') return;
      say(`id name ${name}`);
      say('uciok');
    } else if (command === 'isready') {
      say('readyok');
    } else if (command === 'position') {
      fen = line.slice('position fen '.length);
    } else if (command === 'go') {
      if (mode === 'exit-on-go') process.exit(3);
      if (mode === 'hang-on-go') return;
      const answer = scores[`${line.split(' ')[2]}|${fen}`] ?? scores[fen] ?? fallback;
      setTimeout(() => {
        for (const info of Array.isArray(answer) ? answer : [`info depth 1 score ${answer} nodes 1 pv a1a2`]) say(info);
        say('bestmove a1a2');
      }, delayMs);
    } else if (command === 'quit' && !mode?.startsWith('hang')) {
      process.exit(0);
    }
  });
  if (mode?.startsWith('hang')) setInterval(() => {}, 1000);
}
