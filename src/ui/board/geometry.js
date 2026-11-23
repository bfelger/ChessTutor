// Spec: docs/specs/board-view.md
// Pure board geometry helpers. No DOM access.

export const FILES = 'abcdefgh';

export function squareToIndex(square, orientation = 'white') {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  if (file < 0 || !(rank >= 0 && rank < 8) || square.length !== 2) {
    throw new Error(`Invalid square: ${square}`);
  }
  return orientation === 'black'
    ? { row: rank, col: 7 - file }
    : { row: 7 - rank, col: file };
}

export function indexToSquare(row, col, orientation = 'white') {
  const file = orientation === 'black' ? 7 - col : col;
  const rank = orientation === 'black' ? row : 7 - row;
  return FILES[file] + (rank + 1);
}

export function pointToSquare(x, y, rect, orientation = 'white') {
  const dx = x - rect.left;
  const dy = y - rect.top;
  if (dx < 0 || dy < 0 || dx >= rect.width || dy >= rect.height) return null;
  const col = Math.floor((dx / rect.width) * 8);
  const row = Math.floor((dy / rect.height) * 8);
  return indexToSquare(row, col, orientation);
}

export function fenToPieces(fen) {
  const pieces = new Map();
  const placement = String(fen).trim().split(/\s+/)[0];
  placement.split('/').forEach((rankStr, i) => {
    const rank = 8 - i;
    let file = 0;
    for (const ch of rankStr) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        pieces.set(FILES[file] + rank, color + ch.toUpperCase());
        file += 1;
      }
    }
  });
  return pieces;
}

export function diffPieces(prev, next) {
  const removedSq = [];
  const addedSq = [];
  for (const [sq, piece] of prev) if (next.get(sq) !== piece) removedSq.push(sq);
  for (const [sq, piece] of next) if (prev.get(sq) !== piece) addedSq.push(sq);

  const moved = [];
  const unmatchedFrom = new Set(removedSq);
  const unmatchedTo = [];
  for (const to of addedSq) {
    const piece = next.get(to);
    const from = removedSq.find((sq) => unmatchedFrom.has(sq) && prev.get(sq) === piece);
    if (from) {
      unmatchedFrom.delete(from);
      moved.push({ from, to, piece });
    } else {
      unmatchedTo.push(to);
    }
  }
  return {
    added: unmatchedTo.map((square) => ({ square, piece: next.get(square) })),
    removed: removedSq
      .filter((sq) => unmatchedFrom.has(sq))
      .map((square) => ({ square, piece: prev.get(square) })),
    moved,
  };
}
