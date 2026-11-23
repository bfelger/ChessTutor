// Spec: docs/specs/chess-adapter.md
import { Chess } from '../../vendor/chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export class InvalidFenError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidFenError';
  }
}

const UCI_RE = /^[a-h][1-8][a-h][1-8][nbrq]?$/;

function toMoveInfo(m) {
  const info = {
    san: m.san,
    uci: m.from + m.to + (m.promotion || ''),
    from: m.from,
    to: m.to,
    piece: m.piece,
    color: m.color,
    fenAfter: m.after,
  };
  if (m.promotion) info.promotion = m.promotion;
  if (m.captured) info.captured = m.captured;
  return info;
}

function normalizeSan(input) {
  let s = input.trim().replace(/[+#!?]+$/, '');
  s = s.replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O');
  s = s.replace(/^(.*[a-h][18])([nbrqNBRQ])$/, (_, a, p) => `${a}=${p.toUpperCase()}`);
  return s;
}

class Position {
  constructor(chess, startFen) {
    this._chess = chess;
    this._startFen = startFen;
  }

  fen() { return this._chess.fen(); }
  turn() { return this._chess.turn(); }
  isCheck() { return this._chess.isCheck(); }
  isGameOver() { return this._chess.isGameOver(); }

  legalMoves() {
    return this._chess.moves({ verbose: true }).map(toMoveInfo);
  }

  move(input) {
    try {
      let arg;
      if (typeof input === 'string') {
        const s = input.trim();
        if (UCI_RE.test(s)) {
          arg = { from: s.slice(0, 2), to: s.slice(2, 4) };
          if (s.length === 5) arg.promotion = s[4];
        } else {
          arg = normalizeSan(s);
          if (!arg) return null;
        }
      } else if (input && typeof input === 'object' && input.from && input.to) {
        arg = { from: input.from, to: input.to };
        if (input.promotion) arg.promotion = input.promotion;
      } else {
        return null;
      }
      return toMoveInfo(this._chess.move(arg, { strict: false }));
    } catch {
      return null;
    }
  }

  undo() {
    const m = this._chess.undo();
    return m ? toMoveInfo(m) : null;
  }

  clone() {
    const copy = new Position(new Chess(this._startFen), this._startFen);
    for (const san of this._chess.history()) copy._chess.move(san);
    return copy;
  }
}

export function createPosition(fen = START_FEN) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch (e) {
    throw new InvalidFenError(e && e.message ? e.message : `Invalid FEN: ${fen}`);
  }
  return new Position(chess, fen);
}

export function positionKey(fen) {
  const parts = fen.trim().split(/\s+/).slice(0, 4);
  if (parts[3] && parts[3] !== '-') {
    let epLegal = false;
    try {
      epLegal = new Chess(fen).moves({ verbose: true }).some((m) => m.flags.includes('e'));
    } catch {
      epLegal = false;
    }
    if (!epLegal) parts[3] = '-';
  }
  return parts.join(' ');
}

export function sanToUci(fen, san) {
  const m = createPosition(fen).move(san);
  return m ? m.uci : null;
}

export function uciToSan(fen, uci) {
  if (typeof uci !== 'string' || !UCI_RE.test(uci.trim())) return null;
  const m = createPosition(fen).move(uci);
  return m ? m.san : null;
}

export function squareColor(square) {
  const file = square.charCodeAt(0) - 97;
  const rank = square.charCodeAt(1) - 49;
  return (file + rank) % 2 === 0 ? 'dark' : 'light';
}
