// Spec: docs/specs/board-view.md
// Pointer input for the board view: tap-tap, drag, and the promotion picker.
import { pointToSquare, squareToIndex, indexToSquare } from './geometry.js';

const DRAG_THRESHOLD_PX = 4;
const PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

/**
 * Wires pointer handling into a board root element.
 * @param {HTMLElement} root  the .board element
 * @param {{
 *   getPiece: (sq: string) => string|undefined,      // e.g. 'wP'
 *   getOrientation: () => 'white'|'black',
 *   getMovable: () => ({color:'w'|'b', dests: Map<string,string[]>}|null),
 *   getSquareEl: (sq: string) => HTMLElement|undefined,
 *   setSelection: (sq: string|null, targets: string[]) => void,
 *   emit: (move: {from:string,to:string,promotion?:string}) => void,
 *   getFocused: () => string,                         // current roving-tabindex square
 *   focusSquare: (sq: string) => void,
 * }} hooks
 * @returns {{ reset: () => void, destroy: () => void }}
 */
export function attachBoardInput(root, hooks) {
  let selected = null;
  let press = null; // { pointerId, from, startX, startY, offX, offY, size, dragging, ghost }
  let picker = null; // { el, from, to }
  const doc = root.ownerDocument;

  const targetsOf = (sq) => {
    const m = hooks.getMovable();
    return (m && m.dests && m.dests.get(sq)) || [];
  };
  const isOwn = (sq) => {
    const m = hooks.getMovable();
    const piece = hooks.getPiece(sq);
    return !!(m && m.color && piece && piece[0] === m.color);
  };
  const squareAt = (x, y) =>
    pointToSquare(x, y, root.getBoundingClientRect(), hooks.getOrientation());

  function select(sq) {
    selected = sq;
    hooks.setSelection(sq, sq ? targetsOf(sq) : []);
  }

  function attemptMove(from, to) {
    if (!targetsOf(from).includes(to)) return false;
    const piece = hooks.getPiece(from);
    const lastRank = piece === 'wP' ? '8' : piece === 'bP' ? '1' : null;
    select(null);
    if (lastRank && to[1] === lastRank) openPicker(from, to);
    else hooks.emit({ from, to });
    return true;
  }

  function handleTap(sq) {
    if (!sq) return;
    if (selected && attemptMove(selected, sq)) return;
    if (isOwn(sq) && sq !== selected) select(sq);
    else select(null);
  }

  // ---- drag ----

  function startDrag() {
    const pc = hooks.getSquareEl(press.from)?.querySelector('.pc');
    if (!pc) return;
    press.dragging = true;
    if (selected !== press.from) select(press.from);
    const ghost = doc.createElement('span');
    ghost.className = 'pc ghost';
    ghost.dataset.piece = pc.dataset.piece;
    ghost.style.width = `${press.size.width}px`;
    ghost.style.height = `${press.size.height}px`;
    root.appendChild(ghost);
    press.ghost = ghost;
    hooks.getSquareEl(press.from)?.classList.add('dragging');
  }

  function moveGhost(x, y) {
    press.ghost.style.left = `${x - press.offX}px`;
    press.ghost.style.top = `${y - press.offY}px`;
  }

  function endPress() {
    if (!press) return;
    press.ghost?.remove();
    hooks.getSquareEl(press.from)?.classList.remove('dragging');
    try { root.releasePointerCapture(press.pointerId); } catch { /* already released */ }
    press = null;
  }

  function onPointerDown(e) {
    if (e.button !== 0 || press || picker) return;
    if (!hooks.getMovable()) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    e.preventDefault();
    const rect = hooks.getSquareEl(sq)?.getBoundingClientRect();
    press = {
      pointerId: e.pointerId,
      from: sq,
      startX: e.clientX,
      startY: e.clientY,
      // Offset from the square's top-left to where the press started, so the
      // ghost keeps the same grip point under the pointer.
      offX: rect ? e.clientX - rect.left : 0,
      offY: rect ? e.clientY - rect.top : 0,
      size: { width: rect ? rect.width : 0, height: rect ? rect.height : 0 },
      dragging: false,
      ghost: null,
    };
    try { root.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  }

  function onPointerMove(e) {
    if (!press || e.pointerId !== press.pointerId) return;
    if (!press.dragging) {
      const dist = Math.hypot(e.clientX - press.startX, e.clientY - press.startY);
      if (dist <= DRAG_THRESHOLD_PX || !isOwn(press.from)) return;
      startDrag();
      if (!press.dragging) return;
    }
    e.preventDefault();
    moveGhost(e.clientX, e.clientY);
  }

  function onPointerUp(e) {
    if (!press || e.pointerId !== press.pointerId) return;
    const { from, dragging } = press;
    endPress();
    if (!hooks.getMovable()) return;
    if (dragging) {
      const to = squareAt(e.clientX, e.clientY);
      // Dropping elsewhere snaps back and keeps the selection.
      if (to && to !== from) attemptMove(from, to);
    } else {
      handleTap(from);
    }
  }

  function onPointerCancel(e) {
    if (press && e.pointerId === press.pointerId) endPress();
  }

  // ---- promotion picker ----

  function openPicker(from, to) {
    const color = hooks.getPiece(from)[0];
    const el = doc.createElement('div');
    el.className = 'promotion';
    // SPEC-QUESTION: the spec doesn't define the picker's DOM. Using
    // `.promotion` with `[data-promotion="q|r|b|n"]` buttons (relied on by e2e).
    const sqEl = hooks.getSquareEl(to);
    const boardRect = root.getBoundingClientRect();
    const sqRect = sqEl.getBoundingClientRect();
    const fromTop = sqRect.top - boardRect.top < boardRect.height / 2;
    el.style.left = `${((sqRect.left - boardRect.left) / boardRect.width) * 100}%`;
    el.style[fromTop ? 'top' : 'bottom'] = '0';
    el.style.flexDirection = fromTop ? 'column' : 'column-reverse';
    for (const p of PROMOTION_PIECES) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'promotion-choice';
      btn.dataset.promotion = p;
      btn.setAttribute('aria-label', { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[p]);
      const pc = doc.createElement('span');
      pc.className = 'pc';
      pc.dataset.piece = color + p.toUpperCase();
      btn.appendChild(pc);
      el.appendChild(btn);
    }
    root.appendChild(el);
    picker = { el, from, to };
    el.querySelector('button')?.focus();
    doc.addEventListener('pointerdown', onDocPointerDown, true);
    doc.addEventListener('keydown', onDocKeyDown, true);
  }

  function closePicker() {
    if (!picker) return;
    picker.el.remove();
    picker = null;
    doc.removeEventListener('pointerdown', onDocPointerDown, true);
    doc.removeEventListener('keydown', onDocKeyDown, true);
  }

  function onDocPointerDown(e) {
    if (!picker) return;
    // Handled here, so the tap doesn't also select or move on the board.
    e.stopPropagation();
    e.preventDefault();
    const choice = e.target instanceof Element ? e.target.closest('[data-promotion]') : null;
    const { from, to, el } = picker;
    closePicker();
    if (choice && el.contains(choice)) {
      hooks.emit({ from, to, promotion: choice.dataset.promotion });
    }
  }

  function onDocKeyDown(e) {
    if (!picker) return;
    const { from, to, el } = picker;
    if (e.key === 'Escape') {
      e.preventDefault();
      closePicker();
      hooks.focusSquare(to);
      return;
    }
    const buttons = [...el.querySelectorAll('[data-promotion]')];
    const idx = buttons.indexOf(doc.activeElement);
    if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      buttons[(Math.max(idx, 0) + step + buttons.length) % buttons.length].focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && idx >= 0) {
      e.preventDefault();
      e.stopPropagation();
      const promotion = buttons[idx].dataset.promotion;
      closePicker();
      hooks.focusSquare(to);
      hooks.emit({ from, to, promotion });
    }
  }

  // ---- keyboard on the grid ----

  const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const clamp = (n) => Math.min(7, Math.max(0, n));

  function onKeyDown(e) {
    if (picker || e.altKey || e.ctrlKey || e.metaKey) return;
    const sqEl = e.target instanceof Element ? e.target.closest('[data-square]') : null;
    if (!sqEl || e.target !== sqEl) return;
    const sq = sqEl.dataset.square;
    const orientation = hooks.getOrientation();
    const { row, col } = squareToIndex(sq, orientation);
    let next = null;
    if (ARROWS[e.key]) {
      const [dr, dc] = ARROWS[e.key];
      next = indexToSquare(clamp(row + dr), clamp(col + dc), orientation);
    } else if (e.key === 'Home') next = indexToSquare(row, 0, orientation);
    else if (e.key === 'End') next = indexToSquare(row, 7, orientation);
    if (next) {
      e.preventDefault();
      hooks.focusSquare(next);
    } else if ((e.key === 'Enter' || e.key === ' ') && hooks.getMovable()) {
      e.preventDefault();
      handleTap(sq);
    }
  }

  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('pointermove', onPointerMove);
  root.addEventListener('pointerup', onPointerUp);
  root.addEventListener('pointercancel', onPointerCancel);

  return {
    /** Drops any selection, drag in progress, or open picker. */
    reset() {
      endPress();
      closePicker();
      select(null);
    },
    destroy() {
      endPress();
      closePicker();
      root.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerup', onPointerUp);
      root.removeEventListener('pointercancel', onPointerCancel);
    },
  };
}
