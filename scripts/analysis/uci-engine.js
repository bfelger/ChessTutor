// Spec: docs/specs/analysis.md#engine
import { spawn as nodeSpawn } from 'node:child_process';

export class EngineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'EngineError';
  }
}

const QUIT_GRACE_MS = 2000;

/** One UCI process that answers one question at a time. Scores are from White's side. */
export function createEngine({ command, args = [], spawn = nodeSpawn, timeoutMs = 60000 }) {
  let child = null;
  let closed = null; // resolves once the process is gone
  let failure = null; // why the engine can't be used any more
  let pending = null; // {onLine, reject} for the running request
  let ready = false;
  let partial = '';

  const send = (line) => child.stdin.write(`${line}\n`);

  function onData(chunk) {
    const lines = (partial + chunk).split(/\r?\n/);
    partial = lines.pop();
    for (const line of lines) pending?.onLine(line);
  }

  /** Marks the engine unusable, and rejects the running request once the process is gone. */
  async function fail(error) {
    failure ??= error;
    if (child?.pid !== undefined) {
      child.kill('SIGKILL');
      await closed;
    }
    pending?.reject(failure);
  }

  function start() {
    try {
      child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    } catch (err) {
      failure = new EngineError(`Cannot start "${command}": ${err.message}`);
      throw failure;
    }
    closed = new Promise((resolve) => {
      child.on('close', (code, signal) => {
        resolve();
        fail(new EngineError(`"${command}" stopped early (${signal ?? `exit code ${code}`})`));
      });
      child.on('error', (err) => {
        if (child.pid === undefined) resolve(); // never started, so "close" may not come
        fail(new EngineError(`Cannot run "${command}": ${err.message}`));
      });
    });
    child.stdin.on('error', () => {}); // the process went away; "close" reports it
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', onData);
  }

  /** Runs one exchange: `begin` sends, `onLine(line, done, reject)` handles each reply line. */
  function request(what, begin, onLine) {
    if (failure) return Promise.reject(failure);
    if (pending) return Promise.reject(new EngineError('The engine is busy'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => fail(new EngineError(`"${command}" gave no answer to ${what} in ${timeoutMs} ms`)),
        timeoutMs,
      );
      const settle = (fn) => (value) => {
        clearTimeout(timer);
        pending = null;
        fn(value);
      };
      const done = settle(resolve);
      const stop = settle(reject);
      pending = { onLine: (line) => onLine(line, done, stop), reject: stop };
      try {
        begin();
      } catch (err) {
        stop(err);
      }
    });
  }

  return {
    init() {
      if (child) return Promise.reject(new EngineError('The engine was already started'));
      let name = command;
      return request(
        '"uci"',
        () => {
          start();
          send('uci');
        },
        (line, done) => {
          if (line.startsWith('id name ')) name = line.slice('id name '.length).trim();
          else if (line === 'uciok') {
            send('setoption name Threads value 1');
            send('setoption name Hash value 64');
            send('isready');
          } else if (line === 'readyok') {
            ready = true;
            done({ name });
          }
        },
      );
    },

    evaluate(fen, depth) {
      if (!failure && !ready) return Promise.reject(new EngineError('Call init() first'));
      const sign = fen.split(' ')[1] === 'b' ? -1 : 1;
      let score = null;
      return request(
        `"go depth ${depth}" for ${fen}`,
        () => {
          // A cleared hash makes the result independent of what was searched before.
          send('ucinewgame');
          send('isready');
        },
        (line, done, reject) => {
          if (line === 'readyok') {
            send(`position fen ${fen}`);
            send(`go depth ${depth}`);
          } else if (line.startsWith('info ')) {
            const m = /^info (?!string ).*?\bscore (cp|mate) (-?\d+)(?! (?:lower|upper)bound)(?!\d)/.exec(line);
            if (m) score = { [m[1]]: 0 + sign * Number(m[2]) };
          } else if (line.startsWith('bestmove')) {
            if (score) done(score);
            else reject(new EngineError(`"${command}" gave no score for ${fen}`));
          }
        },
      );
    },

    async quit() {
      if (child?.pid === undefined) return;
      failure ??= new EngineError('The engine was stopped');
      send('quit');
      const timer = setTimeout(() => child.kill('SIGKILL'), QUIT_GRACE_MS);
      await closed;
      clearTimeout(timer);
    },
  };
}
