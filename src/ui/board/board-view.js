// Spec: docs/specs/board-view.md
import { fenToPieces, diffPieces, indexToSquare } from './geometry.js';
import { attachBoardInput } from './board-input.js';

const MARK_KINDS = ['correct', 'wrong', 'hint', 'check', 'target'];
const MARK_CLASSES = MARK_KINDS.map((k) => `mark-${k}`);
const PIECE_NAMES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
const pieceName = (p) => `${p[0] === 'w' ? 'white' : 'black'} ${PIECE_NAMES[p[1]]}`;

export function createBoardView(container, {
  orientation = 'white', coordinates = true, animationMs = 150,
} = {}) {
  const root = document.createElement('div');
  root.className = 'board';
  root.setAttribute('role', 'grid');
  root.setAttribute('aria-label', 'Chess board');
  root.setAttribute('aria-rowcount', '8');
  root.setAttribute('aria-colcount', '8');
  container.appendChild(root);
  const live = document.createElement('div');
  live.className = 'board-live';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  container.appendChild(live);
  let liveFrame = 0;
  let focused = null; // last focused square (roving tabindex), null = default

  let currentOrientation = orientation === 'black' ? 'black' : 'white';
  let pieces = new Map();
  let lastMove = [null, null];
  let marks = [];
  const flashes = new Map(); // square -> {kind, timer}
  const squares = new Map(); // square -> element
  let movable = null; // { color, dests } or null = not interactive
  let selection = { square: null, targets: [] };
  const moveListeners = new Set();

  function render() {
    root.dataset.orientation = currentOrientation;
    root.textContent = '';
    squares.clear();
    for (let row = 0; row < 8; row++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'board-row';
      rowEl.setAttribute('role', 'row');
      rowEl.setAttribute('aria-rowindex', String(row + 1));
      root.appendChild(rowEl);
      for (let col = 0; col < 8; col++) {
        const name = indexToSquare(row, col, currentOrientation);
        const fileIdx = name.charCodeAt(0) - 97;
        const rank = Number(name[1]);
        const el = document.createElement('div');
        el.className = `sq ${(fileIdx + rank) % 2 === 1 ? 'light' : 'dark'}`;
        el.dataset.square = name;
        el.setAttribute('role', 'gridcell');
        el.setAttribute('aria-colindex', String(col + 1));
        if (coordinates && col === 0) {
          const r = document.createElement('span');
          r.className = 'coord-rank';
          r.dataset.coord = String(rank);
          r.setAttribute('aria-hidden', 'true');
          el.appendChild(r);
        }
        if (coordinates && row === 7) {
          const f = document.createElement('span');
          f.className = 'coord-file';
          f.dataset.coord = name[0];
          f.setAttribute('aria-hidden', 'true');
          el.appendChild(f);
        }
        rowEl.appendChild(el);
        squares.set(name, el);
      }
    }
    for (const [sq, piece] of pieces) placePiece(sq, piece);
    applyHighlights();
  }

  function placePiece(sq, piece) {
    const el = squares.get(sq);
    if (!el) return null;
    let pc = el.querySelector('.pc');
    if (!pc) {
      pc = document.createElement('span');
      pc.className = 'pc';
      el.appendChild(pc);
    }
    pc.dataset.piece = piece;
    return pc;
  }

  const tabStop = () => focused || (currentOrientation === 'black' ? 'e8' : 'e1');

  function updateLabels() {
    const stop = tabStop();
    for (const [sq, el] of squares) {
      const piece = pieces.get(sq);
      let label = `${sq}, ${piece ? pieceName(piece) : 'empty'}`;
      if (selection.targets.includes(sq)) label += ', legal move';
      el.setAttribute('aria-label', label);
      el.tabIndex = sq === stop ? 0 : -1;
      if (sq === selection.square) el.setAttribute('aria-selected', 'true');
      else el.removeAttribute('aria-selected');
    }
  }

  function focusSquare(sq) {
    const el = squares.get(sq);
    if (!el) return;
    focused = sq;
    updateLabels();
    el.focus();
  }

  function announce(text) {
    live.textContent = '';
    cancelAnimationFrame(liveFrame);
    liveFrame = requestAnimationFrame(() => { live.textContent = text; });
  }

  function emitMove(move) {
    announce(`${move.from} to ${move.to}${move.promotion ? `, promoted to ${PIECE_NAMES[move.promotion.toUpperCase()]}` : ''}`);
    for (const cb of [...moveListeners]) cb(move);
  }

  function removePiece(sq) {
    squares.get(sq)?.querySelector('.pc')?.remove();
  }

  function applyHighlights() {
    for (const el of squares.values()) {
      el.classList.remove('last-move', 'selected', ...MARK_CLASSES);
    }
    if (selection.square) squares.get(selection.square)?.classList.add('selected');
    for (const sq of selection.targets) squares.get(sq)?.classList.add('mark-target');
    for (const sq of lastMove) if (sq) squares.get(sq)?.classList.add('last-move');
    for (const { square, kind } of marks) {
      squares.get(square)?.classList.add(`mark-${kind}`);
    }
    for (const [square, { kind }] of flashes) {
      squares.get(square)?.classList.add(`mark-${kind}`);
    }
    updateLabels();
  }

  function setPosition(fen, { animate = true } = {}) {
    input.reset();
    const next = fenToPieces(fen);
    const diff = diffPieces(pieces, next);
    pieces = next;
    // Capture the pre-move offsets before touching the DOM.
    const slides = [];
    if (animate && animationMs > 0) {
      for (const m of diff.moved) {
        const from = squares.get(m.from)?.getBoundingClientRect();
        const to = squares.get(m.to)?.getBoundingClientRect();
        if (from && to) slides.push({ to: m.to, dx: from.left - to.left, dy: from.top - to.top });
      }
    }
    for (const { square } of diff.removed) removePiece(square);
    for (const m of diff.moved) removePiece(m.from);
    for (const { square, piece } of diff.added) placePiece(square, piece);
    for (const m of diff.moved) {
      // A captured piece may still be on the destination; placePiece overwrites it.
      placePiece(m.to, m.piece);
    }
    for (const { to, dx, dy } of slides) {
      const pc = squares.get(to)?.querySelector('.pc');
      if (!pc) continue;
      pc.style.transition = 'none';
      pc.style.transform = `translate(${dx}px, ${dy}px)`;
      pc.getBoundingClientRect(); // force reflow
      pc.style.transition = `transform ${animationMs}ms ease-out`;
      pc.style.transform = '';
    }
    updateLabels();
  }

  function setOrientation(o) {
    const next = o === 'black' ? 'black' : 'white';
    if (next === currentOrientation) return;
    input.reset();
    currentOrientation = next;
    render();
  }

  function setLastMove(from, to) {
    lastMove = [from, to];
    applyHighlights();
  }

  function setMarks(list) {
    marks = (list || []).filter((m) => MARK_KINDS.includes(m.kind));
    applyHighlights();
  }

  function flash(square, kind, ms = 600) {
    if (!MARK_KINDS.includes(kind)) return;
    const prev = flashes.get(square);
    if (prev) clearTimeout(prev.timer);
    const timer = setTimeout(() => {
      flashes.delete(square);
      applyHighlights();
    }, ms);
    flashes.set(square, { kind, timer });
    applyHighlights();
  }

  function setMovable(m) {
    input.reset();
    movable = m && m.color ? { color: m.color, dests: m.dests || new Map() } : null;
  }

  function onMove(cb) {
    moveListeners.add(cb);
    return () => moveListeners.delete(cb);
  }

  function destroy() {
    input.destroy();
    moveListeners.clear();
    for (const { timer } of flashes.values()) clearTimeout(timer);
    flashes.clear();
    cancelAnimationFrame(liveFrame);
    root.remove();
    live.remove();
  }

  const input = attachBoardInput(root, {
    getPiece: (sq) => pieces.get(sq),
    getOrientation: () => currentOrientation,
    getMovable: () => movable,
    getSquareEl: (sq) => squares.get(sq),
    setSelection: (square, targets) => {
      selection = { square, targets: square ? [...targets] : [] };
      applyHighlights();
      if (square) {
        const n = selection.targets.length;
        announce(`${square} selected, ${n} move${n === 1 ? '' : 's'}`);
      }
    },
    emit: emitMove,
    getFocused: tabStop,
    focusSquare,
  });
  root.addEventListener('focusin', (e) => {
    const sq = e.target instanceof Element ? e.target.dataset?.square : null;
    if (sq && sq !== focused) { focused = sq; updateLabels(); }
  });

  render();

  return {
    element: root,
    setPosition,
    setOrientation,
    flip: () => setOrientation(currentOrientation === 'white' ? 'black' : 'white'),
    setLastMove,
    setMarks,
    flash,
    setMovable,
    onMove,
    emitMove,
    focusSquare,
    announce,
    destroy,
  };
}
