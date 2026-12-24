// Spec: docs/specs/guess.md#cli
import { winPercent } from './checks.js';

/** @typedef {import('./checks.js').Entry} Entry  The position after a move, from White's point of view. */

// In points of win percent, compared with the played move.
const SHORTLIST_WORSE = 15; // a shortlisted move is less than this much worse
const CONFIRM_BETTER = 5; // a move at least this much better is searched deeper
const BETTER = 8;
const GOOD_WORSE = 3;

/** The hero's win percent after a move of theirs. */
function chances(entry, side) {
  if (entry.over) return entry.over === 'checkmate' ? 100 : 50;
  const white = winPercent(entry);
  return side === 'white' ? white : 100 - white;
}

/** Orders moves with equal chances: mating sooner, or being mated later, is better. */
function mateRank(entry, side) {
  if (!('mate' in entry)) return 0;
  return side === 'white' ? -entry.mate : entry.mate;
}

/** The moves whose lead over the played move passes `test`, in the order of `scores`. */
function movesWhere(playedScore, scores, side, test) {
  const played = chances(playedScore, side);
  return [...scores].filter(([, entry]) => test(chances(entry, side) - played)).map(([uci]) => uci);
}

/** Moves worth a proper look. `scores` never includes the played move, here or below. */
export function shortlist(playedScore, scores, side) {
  return movesWhere(playedScore, scores, side, (lead) => -lead < SHORTLIST_WORSE);
}

/** Moves that may turn out to be `better`, so they need a deeper search. */
export function needsConfirming(playedScore, scores, side) {
  return movesWhere(playedScore, scores, side, (lead) => lead >= CONFIRM_BETTER);
}

/** @returns {{good:string[], better:string[]}} both best first */
export function classify(playedScore, scores, side) {
  const bestFirst = (a, b) =>
    chances(scores.get(b), side) - chances(scores.get(a), side) ||
    mateRank(scores.get(b), side) - mateRank(scores.get(a), side);
  const moves = (test) => movesWhere(playedScore, scores, side, test).sort(bestFirst);
  return {
    good: moves((lead) => lead < BETTER && -lead < GOOD_WORSE),
    better: moves((lead) => lead >= BETTER),
  };
}

/** Whether the position before the move promised a `better` move. `before` has legal moves. */
export function promisesBetter(before, playedScore, side) {
  return chances(before, side) - chances(playedScore, side) >= BETTER;
}
