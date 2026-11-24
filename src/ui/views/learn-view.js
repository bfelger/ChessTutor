// Spec: docs/specs/ui-views.md
import { h } from '../dom.js';
import { createBoardView } from '../board/board-view.js';
import { createLearnSession } from '../../core/learn-session.js';
import { nagsToText } from '../nag.js';

const SWIPE_MIN_PX = 40;

function moveLabel(node, first) {
  const n = Math.ceil(node.ply / 2);
  const white = node.ply % 2 === 1;
  const prefix = white ? `${n}.` : first ? `${n}...` : '';
  return `${prefix}${node.san}${nagsToText(node.nags)}`;
}

export function mount(container, ctx, params) {
  const id = params?.id;
  const opening = id != null ? ctx.repo.get(id) : null;
  if (!opening) {
    const nf = h(
      'section',
      { 'data-view': 'learn', 'data-state': 'not-found' },
      h('h2', null, 'Opening not found'),
      h('p', null, `We couldn't find an opening called "${id ?? ''}".`),
      h('a', { class: 'btn', href: '#/' }, 'Back to openings'),
    );
    container.append(nf);
    return () => nf.remove();
  }

  const settings = ctx.settings.get();
  const session = createLearnSession(opening, { advanced: settings.advanced });

  const boardHost = h('div', { class: 'board-area' });
  const title = h('h2', { class: 'learn-title', 'data-role': 'title' });
  const moveListEl = h('div', { class: 'move-list', 'data-role': 'move-list' });
  const moveDetails = h('details', { class: 'move-list-wrap' }, h('summary', null, 'Moves'), moveListEl);
  if (typeof matchMedia === 'function' && matchMedia('(min-width: 768px)').matches) moveDetails.open = true;
  const commentEl = h('div', { class: 'comment', 'data-role': 'comment' });
  const branchesEl = h('div', { class: 'branches', 'data-role': 'branches' });

  const mk = (role, label, text, onclick) =>
    h('button', { type: 'button', 'data-action': role, 'aria-label': label, onclick }, text);
  const btnStart = mk('start', 'Start', '⏮', () => go(session.toStart()));
  const btnPrev = mk('prev', 'Previous move', '◀', () => go(session.prev()));
  const btnNext = mk('next', 'Next move', '▶', () => go(session.next()));
  const btnEnd = mk('end', 'End', '⏭', () => go(session.toEnd()));
  const btnFlip = mk('flip', 'Flip board', '⇅ flip', () => board.flip());
  const controls = h('div', { class: 'controls-bar' }, btnStart, btnPrev, btnNext, btnEnd, btnFlip);

  const panel = h('div', { class: 'panel' }, title, moveDetails, commentEl, branchesEl, controls);
  const root = h('section', { 'data-view': 'learn' }, h('div', { class: 'view-layout learn-layout' }, boardHost, panel));
  container.append(root);

  const board = createBoardView(boardHost, {
    orientation: opening.side,
    coordinates: settings.showCoordinates,
  });

  let prevFen = null;

  function render(state) {
    board.setPosition(state.fen, { animate: prevFen !== null });
    prevFen = state.fen;
    board.setLastMove(state.lastMove?.from ?? null, state.lastMove?.to ?? null);

    title.textContent = state.lineName ? `${opening.name} › ${state.lineName}` : opening.name;

    // Move list: the path so far, then the main continuation from here.
    const tail = [];
    const adv = ctx.settings.get().advanced;
    for (let node = state.node; ; ) {
      const kids = adv ? node.children : node.children.filter((c) => c.level === 'core');
      if (!kids.length) break;
      node = kids[0];
      tail.push(node);
    }
    const all = state.path.concat(tail);
    moveListEl.replaceChildren(
      ...all.map((n, i) =>
        h(
          'button',
          {
            type: 'button',
            class: 'move' + (n === state.node ? ' current' : ''),
            'data-node-id': n.id,
            'aria-current': n === state.node ? 'true' : null,
            onclick: () => go(session.goTo(n.id)),
          },
          moveLabel(n, i === 0),
        ),
      ),
    );
    moveListEl.querySelector('.current')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

    commentEl.replaceChildren(...state.comments.map((c) => h('p', null, c)));

    branchesEl.replaceChildren();
    if (state.branches.length > 1) {
      branchesEl.append(
        h('span', { class: 'branches-label' }, 'Branches:'),
        ...state.branches.map((b) =>
          h(
            'button',
            { type: 'button', class: 'branch', 'data-branch': b.index, onclick: () => go(session.next(b.index)) },
            b.lineName ? `${b.san} (${b.lineName})` : b.san,
          ),
        ),
      );
    }

    btnStart.disabled = !state.canPrev;
    btnPrev.disabled = !state.canPrev;
    btnNext.disabled = !state.canNext;
    btnEnd.disabled = !state.canNext;
  }

  function go(state) {
    render(state);
    const n = state.node;
    board.announce(
      !state.path.length ? 'Start position' : `${Math.ceil(n.ply / 2)}${n.ply % 2 === 1 ? '.' : '...'} ${n.san}`,
    );
  }

  render(session.state());

  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    let state = null;
    if (e.key === 'ArrowRight') state = session.next();
    else if (e.key === 'ArrowLeft') state = session.prev();
    else if (e.key === 'Home') state = session.toStart();
    else if (e.key === 'End') state = session.toEnd();
    if (state) {
      e.preventDefault();
      go(state);
    }
  };
  document.addEventListener('keydown', onKey);

  // Swipe on the board area (mobile): left = forward, right = back.
  let touchStart = null;
  const onTouchStart = (e) => {
    const t = e.changedTouches[0];
    touchStart = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e) => {
    const t = e.changedTouches[0];
    if (!touchStart || !t) return;
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    go(dx < 0 ? session.next() : session.prev());
  };
  boardHost.addEventListener('touchstart', onTouchStart, { passive: true });
  boardHost.addEventListener('touchend', onTouchEnd);

  const unsubscribe = ctx.settings.subscribe((s) => {
    render(session.setAdvanced(s.advanced));
  });

  return () => {
    unsubscribe();
    document.removeEventListener('keydown', onKey);
    boardHost.removeEventListener('touchstart', onTouchStart);
    boardHost.removeEventListener('touchend', onTouchEnd);
    board.destroy();
    root.remove();
  };
}
