// Spec: docs/specs/ui-views.md
import { h } from '../dom.js';
import { createBoardView } from '../board/board-view.js';
import { createPracticeSession, playableChildren } from '../../core/practice-session.js';
import { createMoveEntry } from '../board/move-entry.js';
import { destsFor, resolveSanAt } from '../board/legal-dests.js';

const ALT_TEXT = "That's a known move, but this drill wants a different one. Try again.";

function weightedPick(candidates, weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r < 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function mount(container, ctx, params) {
  const id = params?.id;
  const opening = id != null ? ctx.repo.get(id) : null;
  if (!opening) {
    const nf = h(
      'section',
      { 'data-view': 'practice', 'data-state': 'not-found' },
      h('h2', null, 'Opening not found'),
      h('p', null, `We couldn't find an opening called "${id ?? ''}".`),
      h('a', { class: 'btn', href: '#/' }, 'Back to openings'),
    );
    container.append(nf);
    return () => nf.remove();
  }

  const settings = ctx.settings.get();
  const learnerColor = opening.side === 'black' ? 'b' : 'w';
  let advanced = settings.advanced;
  let replayIds = null; // Set of node ids to follow on [Again], else null
  let timer = null;
  let destroyed = false;

  // Advanced mode: weight each reply by progress.nodeWeight.
  // SPEC-QUESTION: nodeWeight scores learner-move records, and an opponent reply has
  // none (it would always score 3). We weight a reply by the highest nodeWeight among
  // the learner moves that follow it, falling back to the reply itself at a leaf.
  const chooseReply = (candidates, { rng }) => {
    if (replayIds) {
      const again = candidates.find((c) => replayIds.has(c.id));
      if (again) return again;
    }
    if (!advanced) return candidates[Math.floor(rng() * candidates.length)];
    const weights = candidates.map((c) => {
      const next = playableChildren(c, true);
      if (!next.length) return ctx.progress.nodeWeight(opening, c);
      return Math.max(...next.map((n) => ctx.progress.nodeWeight(opening, n)));
    });
    return weightedPick(candidates, weights, rng);
  };

  const makeSession = () => createPracticeSession(opening, { advanced, chooseReply });
  let session = makeSession();

  const boardHost = h('div', { class: 'board-area' });
  const title = h('h2', { class: 'learn-title', 'data-role': 'title' });
  const statusEl = h('p', { class: 'practice-status', 'data-role': 'status' });
  const feedbackEl = h('div', { class: 'feedback', 'data-role': 'feedback' });
  const commentEl = h('div', { class: 'comment', 'data-role': 'comment' });
  const hintEl = h('p', { class: 'hint-text', 'data-role': 'hint' });
  const summaryHost = h('div', { class: 'summary-host' });

  const btnHint = h('button', { type: 'button', 'data-action': 'hint', 'aria-label': 'Hint', onclick: onHint }, '💡 Hint');
  const btnRestart = h(
    'button',
    { type: 'button', 'data-action': 'restart', 'aria-label': 'Restart', onclick: () => restart(false) },
    '↺ Restart',
  );
  const btnFlip = h('button', { type: 'button', 'data-action': 'flip', 'aria-label': 'Flip board', onclick: () => board.flip() }, '⇅ flip');
  const controls = h('div', { class: 'controls-bar' }, btnHint, btnRestart, btnFlip);

  const panel = h('div', { class: 'panel' }, title, statusEl, feedbackEl, hintEl, commentEl, summaryHost, controls);
  const root = h('section', { 'data-view': 'practice' }, h('div', { class: 'view-layout practice-layout' }, boardHost, panel));
  container.append(root);

  const board = createBoardView(boardHost, {
    orientation: opening.side,
    coordinates: settings.showCoordinates,
  });

  let currentDests = null;
  let currentFen = null;
  const entry = createMoveEntry(boardHost, board, {
    resolveSan: (s) => resolveSanAt(currentFen, s),
    getDests: () => currentDests,
  });

  let prevFen = null;

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function setFeedback(kind, ...content) {
    feedbackEl.dataset.kind = kind || '';
    feedbackEl.replaceChildren(...content);
  }

  function showComments(node) {
    commentEl.replaceChildren(...(node.comments || []).map((c) => h('p', null, c)));
  }

  function renderSummary() {
    const s = session.summary();
    const pct = Math.round(s.accuracy * 100);
    const card = h(
      'div',
      { class: 'summary-card', 'data-role': 'summary' },
      h('h3', null, 'Line complete'),
      h('p', null, `Accuracy: ${pct}% (${s.firstTryCorrect}/${s.learnerMoves} first try)`),
      h('p', null, `Mistakes: ${s.mistakes}`),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn', 'data-action': 'again', onclick: () => restart(true) }, 'Again'),
        h('button', { type: 'button', class: 'btn', 'data-action': 'next-line', onclick: () => restart(false) }, 'Next line'),
      ),
    );
    summaryHost.replaceChildren(card);
  }

  function render() {
    const state = session.state();
    board.setPosition(state.fen, { animate: prevFen !== null && prevFen !== state.fen });
    prevFen = state.fen;
    board.setLastMove(state.lastMove?.from ?? null, state.lastMove?.to ?? null);

    root.dataset.status = state.status;
    root.dataset.ply = String(state.path.length);
    title.textContent = state.lineName ? `${opening.name} › ${state.lineName}` : opening.name;

    const learnerTurn = state.status === 'learner-to-move';
    currentFen = state.fen;
    currentDests = learnerTurn ? destsFor(state.fen) : null;
    board.setMovable(learnerTurn ? { color: learnerColor, dests: currentDests } : null);
    entry.refresh();

    statusEl.textContent =
      state.status === 'complete' ? 'Line complete' : learnerTurn ? 'Your move' : 'Opponent is thinking…';

    // Hints
    const marks = [];
    hintEl.replaceChildren();
    if (learnerTurn && state.hintLevel >= 1 && state.expected[0]) {
      marks.push({ square: state.expected[0].from, kind: 'hint' });
    }
    if (learnerTurn && state.hintLevel >= 2 && state.expected[0]) {
      marks.push({ square: state.expected[0].to, kind: 'target' });
      hintEl.append('The move is ', h('strong', null, state.expected[0].san));
    }
    board.setMarks(marks);
    btnHint.disabled = !learnerTurn || state.hintLevel >= 2;

    if (state.status === 'complete') renderSummary();
    else summaryHost.replaceChildren();

    if (state.status === 'opponent-to-move') scheduleOpponent();
  }

  function scheduleOpponent() {
    clearTimer();
    const delay = ctx.settings.get().opponentDelayMs;
    timer = setTimeout(() => {
      timer = null;
      if (destroyed || session.state().status !== 'opponent-to-move') return;
      const pick = session.playOpponent();
      showComments(pick);
      render();
      board.announce(`Opponent played ${pick.san}${session.state().status === 'complete' ? '. Line complete' : ''}`);
    }, delay);
  }

  function onBoardMove(move) {
    if (destroyed || session.state().status !== 'learner-to-move') return;
    const result = session.submit(move);
    if (result.attempt) ctx.progress.recordAttempt(result.attempt.moveKey, result.attempt.correct);

    if (result.verdict === 'correct') {
      render();
      board.flash(move.to, 'correct');
      setFeedback('correct', '✓');
      showComments(result.node);
      board.announce(session.state().status === 'complete' ? 'Correct. Line complete' : 'Correct');
      return;
    }
    // Snap back: re-render the unchanged position.
    render();
    if (result.verdict === 'alternative') {
      setFeedback('alternative', ALT_TEXT);
      board.announce(ALT_TEXT);
    } else if (result.verdict === 'wrong') {
      board.flash(move.to, 'wrong');
      if (result.revealed) {
        setFeedback('wrong', '✗ Try again. The move was ', h('strong', null, result.expectedSan[0] ?? ''));
        board.announce(`Wrong, try again. The move was ${result.expectedSan[0] ?? ''}`);
      } else {
        setFeedback('wrong', '✗ Try again');
        board.announce('Wrong, try again');
      }
    }
    // illegal: nothing
  }

  function onHint() {
    if (session.state().status !== 'learner-to-move') return;
    session.hint();
    render();
  }

  function restart(again) {
    clearTimer();
    replayIds = again ? new Set(session.summary().lineNodeIds) : null;
    session.restart();
    setFeedback('');
    commentEl.replaceChildren();
    render();
  }

  const offMove = board.onMove(onBoardMove);
  render();

  // SPEC-QUESTION: the practice session has no setAdvanced; toggling Advanced here
  // starts a fresh session in the new mode.
  const unsubscribe = ctx.settings.subscribe((s) => {
    if (s.advanced === advanced) return;
    advanced = s.advanced;
    clearTimer();
    replayIds = null;
    session = makeSession();
    setFeedback('');
    commentEl.replaceChildren();
    render();
  });

  return () => {
    destroyed = true;
    clearTimer();
    unsubscribe();
    offMove();
    entry.destroy();
    board.destroy();
    root.remove();
  };
}
