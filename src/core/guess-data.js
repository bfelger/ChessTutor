// Spec: docs/specs/guess.md
import { createPosition } from './chess-adapter.js';
import { mainline } from './tree.js';

/** @typedef {import('./game-builder.js').Game} Game */
/** @typedef {{ply:number, played:string, good:string[], better:string[]}} GuessEntry */

export class GuessDataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GuessDataError';
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isMoveList = (v) => Array.isArray(v) && v.every((m) => typeof m === 'string');
const isEntry = (e) =>
  isObject(e) &&
  Number.isInteger(e.ply) && e.ply >= 1 &&
  typeof e.played === 'string' &&
  isMoveList(e.good) && isMoveList(e.better);

/**
 * @param {string} text the content of games/guess-moves.json
 * @returns {Record<string, GuessEntry[]>} entries by game id
 * @throws {GuessDataError}
 */
export function parseGuessData(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new GuessDataError(`Bad JSON: ${err.message}`);
  }
  if (!isObject(data) || data.version !== 1) throw new GuessDataError('Expected "version": 1');
  if (!isObject(data.games)) throw new GuessDataError('Expected a "games" object');
  for (const [id, entries] of Object.entries(data.games)) {
    if (!Array.isArray(entries) || !entries.every(isEntry)) {
      throw new GuessDataError(`Malformed entries for game "${id}"`);
    }
  }
  return data.games;
}

/**
 * The moves the player guesses: the hero's main-line moves from `guessFrom` on,
 * except where there is only one legal move.
 * @param {Game} game
 * @returns {{ply:number, node:object}[]} node is the played move
 */
export function guessPlies(game) {
  const heroParity = game.orientation === 'white' ? 1 : 0;
  const plies = [];
  let before = game.root;
  mainline(game.root).forEach((node, index) => {
    const ply = index + 1;
    if (
      ply % 2 === heroParity &&
      Math.ceil(ply / 2) >= game.guessFrom &&
      createPosition(before.fen).legalMoves().length > 1
    ) {
      plies.push({ ply, node });
    }
    before = node;
  });
  return plies;
}

/** Why `entry` doesn't fit the game, or null if it does. `node` is the guessed move at its ply. */
function staleReason(entry, node, fenBefore) {
  if (!node) return 'is not a guessed move';
  if (entry.played !== node.uci) return `has played ${entry.played}, but the game has ${node.uci}`;
  const listed = [...entry.good, ...entry.better];
  if (new Set([entry.played, ...listed]).size !== listed.length + 1) return 'lists a move twice';
  const legal = new Set(createPosition(fenBefore).legalMoves().map((m) => m.uci));
  const illegal = listed.find((uci) => !legal.has(uci));
  return illegal === undefined ? null : `lists the illegal move ${illegal}`;
}

/**
 * @param {Game} game
 * @param {GuessEntry[]} entries
 * @returns {{code:'stale-guess'|'missing-guess', ply:number, message:string}[]}
 */
export function checkGuessData(game, entries) {
  const guessed = new Map(guessPlies(game).map(({ ply, node }) => [ply, node]));
  const line = mainline(game.root);
  const problems = [];
  const seen = new Set();
  for (const entry of entries) {
    const fenBefore = (line[entry.ply - 2] ?? game.root).fen;
    const reason = seen.has(entry.ply) ? 'is repeated' : staleReason(entry, guessed.get(entry.ply), fenBefore);
    seen.add(entry.ply);
    if (reason) {
      problems.push({ code: 'stale-guess', ply: entry.ply, message: `Entry for ply ${entry.ply} ${reason}` });
    }
  }
  const covered = new Set(entries.map((e) => e.ply));
  for (const [ply, node] of guessed) {
    if (!covered.has(ply)) {
      problems.push({ code: 'missing-guess', ply, message: `No entry for ply ${ply} (${node.san})` });
    }
  }
  return problems;
}
