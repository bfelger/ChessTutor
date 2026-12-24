// Spec: docs/specs/guess.md
import { createPosition } from './chess-adapter.js';
import { mainline } from './tree.js';
import { StateError } from './practice-session.js';
import { guessPlies, checkGuessData } from './guess-data.js';

/** @typedef {import('./game-builder.js').Game} Game */
/** @typedef {import('./guess-data.js').GuessEntry} GuessEntry */

/** @typedef {'auto'|'guess'|'challenge'|'complete'} GuessStatus */

/**
 * @typedef {{status:GuessStatus, node:object, fen:string, lastMove:{from:string,to:string}|null,
 *   path:object[],
 *   target:object|null,
 *   wrongThisMove:number,
 *   hintLevel:0|1|2, hint:{from:string,to:string|null,san:string|null}|null}} GuessState
 */

/**
 * @typedef {{verdict:'matched'|'good'|'beat'|'equal'|'wrong'|'illegal',
 *   san:string|null,
 *   played:object|null,
 *   revealed:boolean}} GuessResult
 */

const MAX_WRONG_BEFORE_REVEAL = 3;

/**
 * @param {Game} game
 * @param {GuessEntry[]|null} entries prepared answers; without them only the played move is accepted
 */
export function createGuessSession(game, entries) {
  const line = mainline(game.root);
  const guessed = new Set(guessPlies(game).map((p) => p.ply));
  const stale = new Set(
    checkGuessData(game, entries ?? []).filter((p) => p.code === 'stale-guess').map((p) => p.ply),
  );
  const answers = new Map((entries ?? []).filter((e) => !stale.has(e.ply)).map((e) => [e.ply, e]));

  let index; // moves played so far
  let wrongThisMove;
  let hintLevel;
  let counts;

  const reset = () => {
    index = 0;
    wrongThisMove = 0;
    hintLevel = 0;
    counts = { guesses: 0, matched: 0, good: 0, helped: 0, challenges: 0, beaten: 0 };
  };
  reset();

  const current = () => (index === 0 ? game.root : line[index - 1]);

  const statusNow = () => {
    if (index >= line.length) return 'complete';
    if (!guessed.has(index + 1)) return 'auto';
    return answers.get(index + 1)?.better.length ? 'challenge' : 'guess';
  };

  const isGuessing = (status) => status === 'guess' || status === 'challenge';

  const hintNow = (status) => {
    if (hintLevel === 0) return null;
    const uci = status === 'challenge' ? answers.get(index + 1).better[0] : line[index].uci;
    const move = createPosition(current().fen).move(uci);
    const full = hintLevel === 2;
    return { from: move.from, to: full ? move.to : null, san: full ? move.san : null };
  };

  const snapshot = () => {
    const status = statusNow();
    const node = current();
    return {
      status,
      node,
      fen: node.fen,
      lastMove: index === 0 ? null : { from: node.from, to: node.to },
      path: line.slice(0, index),
      target: status === 'challenge' ? line[index] : null,
      wrongThisMove,
      hintLevel,
      hint: hintNow(status),
    };
  };

  const advance = () => {
    const node = line[index];
    index++;
    wrongThisMove = 0;
    hintLevel = 0;
    return node;
  };

  /** What a legal move is worth at the current position. */
  const judge = (status, uci) => {
    const entry = answers.get(index + 1);
    const played = line[index].uci;
    if (status === 'challenge') {
      if (entry.better.includes(uci)) return 'beat';
      return uci === played || entry.good.includes(uci) ? 'equal' : 'wrong';
    }
    if (uci === played) return 'matched';
    return entry?.good.includes(uci) ? 'good' : 'wrong';
  };

  const score = (verdict) => {
    const unaided = wrongThisMove === 0 && hintLevel === 0;
    counts.guesses++;
    if (verdict === 'beat') counts.challenges++;
    counts[!unaided ? 'helped' : verdict === 'beat' ? 'beaten' : verdict]++;
  };

  return {
    state: snapshot,

    playNext() {
      if (statusNow() !== 'auto') throw new StateError('playNext is only valid when auto');
      return advance();
    },

    submit(input) {
      const status = statusNow();
      if (!isGuessing(status)) throw new StateError('submit is only valid when guess or challenge');
      const info = createPosition(current().fen).move(input);
      if (!info) return { verdict: 'illegal', san: null, played: null, revealed: false };

      const verdict = judge(status, info.uci);
      const result = { verdict, san: info.san, played: null, revealed: false };
      if (verdict === 'wrong') {
        wrongThisMove++;
        if (wrongThisMove >= MAX_WRONG_BEFORE_REVEAL) {
          result.revealed = true;
          hintLevel = 2;
        }
      } else if (verdict !== 'equal') {
        score(verdict);
        result.played = advance();
      }
      return result;
    },

    hint() {
      if (isGuessing(statusNow()) && hintLevel < 2) hintLevel++;
      return snapshot();
    },

    restart() {
      reset();
      return snapshot();
    },

    summary() {
      return { ...counts };
    },
  };
}
