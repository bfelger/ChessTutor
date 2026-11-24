// Spec: docs/specs/ui-views.md#identify
import { h } from '../dom.js';
import { createBoardView } from '../board/board-view.js';
import { createQuiz, QuizError } from '../../core/quiz.js';
import { identifyMoves } from '../../core/identifier.js';
import { createPosition, START_FEN } from '../../core/chess-adapter.js';
import { createMoveEntry } from '../board/move-entry.js';
import { destsFor, resolveSanAt } from '../board/legal-dests.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `?seed=N` (a real query string, since the hash is the route) makes the quiz deterministic. */
function seedFromLocation() {
  try {
    const raw = new URLSearchParams(window.location.search).get('seed');
    if (raw === null || raw === '' || !Number.isFinite(Number(raw))) return null;
    return Number(raw);
  } catch {
    return null;
  }
}

function allOpenings(ctx) {
  return ctx.repo.bySide('white').concat(ctx.repo.bySide('black'));
}

function tabs(active) {
  const link = (tab, href, label) =>
    h('a', { class: 'tab', href, 'data-tab': tab, 'aria-current': active === tab ? 'page' : null }, label);
  return h('nav', { class: 'tabs', 'aria-label': 'Identify modes' }, link('quiz', '#/identify', 'Quiz'), link('explore', '#/identify/explore', 'Explore'));
}

function mountQuiz(container, ctx) {
  const seed = seedFromLocation();
  const rng = seed === null ? Math.random : mulberry32(seed);
  const openings = allOpenings(ctx);

  let advanced = ctx.settings.get().advanced;
  let quiz = null;
  let question = null;
  let timer = null;
  let destroyed = false;
  let score = { correct: 0, total: 0 };
  let streak = 0;

  const makeQuiz = () => createQuiz({ openings, index: ctx.index, rng, advanced });

  const boardHost = h('div', { class: 'board-area' });
  const scoreEl = h('p', { class: 'quiz-score', 'data-role': 'score' });
  const promptEl = h('p', { class: 'quiz-prompt', 'data-role': 'prompt' });
  const movesEl = h('p', { class: 'quiz-moves', 'data-role': 'moves' });
  const choicesEl = h('div', { class: 'choices', 'data-role': 'choices' });
  const feedbackEl = h('div', { class: 'feedback', 'data-role': 'feedback' });
  const btnSkip = h('button', { type: 'button', class: 'btn', 'data-action': 'skip', onclick: () => finishAnimation() }, 'Skip');
  const btnNext = h('button', { type: 'button', class: 'btn', 'data-action': 'next', onclick: () => nextQuestion() }, 'Next');
  const controls = h('div', { class: 'controls-bar' }, btnSkip, btnNext);

  const panel = h('div', { class: 'panel' }, scoreEl, promptEl, movesEl, choicesEl, feedbackEl, controls);
  const root = h(
    'section',
    { 'data-view': 'identify', 'data-tab': 'quiz' },
    tabs('quiz'),
    h('div', { class: 'view-layout identify-layout' }, boardHost, panel),
  );
  container.append(root);

  const board = createBoardView(boardHost, {
    orientation: 'white',
    coordinates: ctx.settings.get().showCoordinates,
  });

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function renderScore() {
    scoreEl.textContent = `Score: ${score.correct}/${score.total} · Streak: ${streak}`;
  }

  function setState(state) {
    root.dataset.state = state;
    btnSkip.hidden = state !== 'animating';
    btnNext.hidden = state !== 'answered';
  }

  function showError(message) {
    clearTimer();
    question = null;
    delete root.dataset.answer;
    choicesEl.replaceChildren();
    movesEl.textContent = '';
    promptEl.textContent = message;
    board.setPosition(START_FEN, { animate: false });
    board.setLastMove(null, null);
    setState('error');
  }

  function showChoices() {
    promptEl.textContent = 'Which opening is this?';
    choicesEl.replaceChildren(
      ...question.choices.map((c) =>
        h(
          'button',
          { type: 'button', class: 'btn choice', 'data-choice': c.name, onclick: () => answer(c.name) },
          c.name,
          c.eco ? h('span', { class: 'eco' }, ` ${c.eco}`) : null,
        ),
      ),
    );
    setState('asking');
  }

  // Plays question.moves one ply at a time; cancelled by clearTimer (skip, next, unmount).
  function animate() {
    const pos = createPosition();
    let i = 0;
    const step = () => {
      timer = null;
      if (destroyed || !question) return;
      if (i >= question.moves.length) {
        showChoices();
        return;
      }
      const m = question.moves[i++];
      pos.move(m.uci);
      board.setPosition(pos.fen());
      board.setLastMove(m.from, m.to);
      timer = setTimeout(step, ctx.settings.get().opponentDelayMs);
    };
    setState('animating');
    promptEl.textContent = 'Watch the moves…';
    choicesEl.replaceChildren();
    step();
  }

  function finishAnimation() {
    if (destroyed || !question || root.dataset.state !== 'animating') return;
    clearTimer();
    const pos = createPosition();
    for (const m of question.moves) pos.move(m.uci);
    const last = question.moves[question.moves.length - 1];
    board.setPosition(pos.fen(), { animate: false });
    board.setLastMove(last.from, last.to);
    showChoices();
  }

  function nextQuestion() {
    clearTimer();
    feedbackEl.dataset.kind = '';
    feedbackEl.replaceChildren();
    try {
      quiz = quiz ?? makeQuiz();
      question = quiz.next();
    } catch (err) {
      if (err instanceof QuizError) {
        showError(
          err.code === 'not-enough-names'
            ? 'Not enough openings are loaded to build a quiz.'
            : "Couldn't build a question. Try again.",
        );
        return;
      }
      throw err;
    }
    if (seed !== null) root.dataset.answer = question.answer.name;
    movesEl.textContent = '';
    board.setPosition(START_FEN, { animate: false });
    board.setLastMove(null, null);
    animate();
  }

  function answer(name) {
    if (destroyed || !question || root.dataset.state !== 'asking') return;
    const ok = quiz.check(question, name);
    score = { correct: score.correct + (ok ? 1 : 0), total: score.total + 1 };
    streak = ok ? streak + 1 : 0;
    renderScore();
    for (const b of choicesEl.querySelectorAll('button')) {
      b.disabled = true;
      if (b.dataset.choice === question.answer.name) b.classList.add('correct');
      else if (b.dataset.choice === name) b.classList.add('wrong');
    }
    feedbackEl.dataset.kind = ok ? 'correct' : 'wrong';
    feedbackEl.replaceChildren(
      ok ? '✓ Correct' : '✗ Not quite',
      ' — ',
      h('strong', null, question.answer.name),
      question.answer.eco ? ` (${question.answer.eco})` : '',
    );
    movesEl.textContent = question.moves.map((m) => m.san).join(' ');
    board.announce(feedbackEl.textContent);
    setState('answered');
  }

  const unsubscribe = ctx.settings.subscribe((s) => {
    if (s.advanced === advanced) return;
    advanced = s.advanced;
    quiz = null;
    nextQuestion();
  });

  renderScore();
  nextQuestion();

  return () => {
    destroyed = true;
    clearTimer();
    unsubscribe();
    board.destroy();
    root.remove();
  };
}

function mountExplore(container, ctx) {
  const openings = allOpenings(ctx);
  let advanced = ctx.settings.get().advanced;
  let pos = createPosition();
  let ucis = [];
  let sans = [];
  let destroyed = false;

  const boardHost = h('div', { class: 'board-area' });
  const nameEl = h('h2', { class: 'learn-title', 'data-role': 'name' });
  const ecoEl = h('p', { class: 'eco-line', 'data-role': 'eco' });
  const badgeEl = h('p', { class: 'badge', 'data-role': 'badge' });
  const movesEl = h('p', { class: 'quiz-moves', 'data-role': 'moves' });
  const contsEl = h('div', { class: 'branches', 'data-role': 'continuations' });
  const btnUndo = h('button', { type: 'button', class: 'btn', 'data-action': 'undo', onclick: undo }, '◀ Undo');
  const btnReset = h('button', { type: 'button', class: 'btn', 'data-action': 'reset', onclick: reset }, '↺ Reset');
  const btnFlip = h('button', { type: 'button', class: 'btn', 'data-action': 'flip', 'aria-label': 'Flip board', onclick: () => board.flip() }, '⇅ flip');
  const controls = h('div', { class: 'controls-bar' }, btnUndo, btnReset, btnFlip);

  const panel = h('div', { class: 'panel' }, nameEl, ecoEl, badgeEl, movesEl, h('p', { class: 'quiz-prompt' }, 'Book continuations:'), contsEl, controls);
  const root = h(
    'section',
    { 'data-view': 'identify', 'data-tab': 'explore' },
    tabs('explore'),
    h('div', { class: 'view-layout identify-layout' }, boardHost, panel),
  );
  container.append(root);

  const board = createBoardView(boardHost, {
    orientation: 'white',
    coordinates: ctx.settings.get().showCoordinates,
  });

  let currentDests = null;
  const entry = createMoveEntry(boardHost, board, {
    resolveSan: (s) => resolveSanAt(pos.fen(), s),
    getDests: () => currentDests,
  });

  let prevFen = null;

  function render(lastMove) {
    const fen = pos.fen();
    board.setPosition(fen, { animate: prevFen !== null && prevFen !== fen });
    prevFen = fen;
    board.setLastMove(lastMove?.from ?? null, lastMove?.to ?? null);
    currentDests = pos.isGameOver() ? null : destsFor(fen);
    board.setMovable(currentDests ? { color: pos.turn(), dests: currentDests } : null);
    entry.refresh();

    root.dataset.ply = String(ucis.length);
    btnUndo.disabled = ucis.length === 0;
    btnReset.disabled = ucis.length === 0;
    movesEl.textContent = sans
      .map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}.${s}` : s))
      .join(' ');

    const id = ucis.length ? identifyMoves(ctx.index, ucis, openings) : null;
    if (id) {
      nameEl.textContent = id.name;
      ecoEl.textContent = id.eco ?? '';
      badgeEl.textContent = id.exact ? '' : `Out of book after move ${Math.ceil(id.matchedPly / 2)}`;
    } else {
      nameEl.textContent = ucis.length ? 'Out of book' : 'Start position';
      ecoEl.textContent = '';
      badgeEl.textContent = '';
    }
    root.dataset.exact = id ? String(id.exact) : '';

    const conts = id?.exact ? id.continuations.filter((c) => advanced || c.level === 'core') : [];
    contsEl.replaceChildren(
      ...conts.map((c) =>
        h(
          'button',
          { type: 'button', class: 'btn branch', 'data-continuation': c.uci, onclick: () => play(c.uci) },
          c.san,
          c.name ? h('span', { class: 'eco' }, ` ${c.name}`) : null,
        ),
      ),
    );
  }

  function play(move) {
    if (destroyed) return;
    const m = pos.move(move);
    if (!m) {
      render(null);
      return;
    }
    ucis.push(m.uci ?? `${m.from}${m.to}${m.promotion ?? ''}`);
    sans.push(m.san);
    render(m);
    board.announce(`${m.san}. ${nameEl.textContent}`);
  }

  function replay() {
    pos = createPosition();
    let last = null;
    for (const u of ucis) last = pos.move(u);
    return last;
  }

  function undo() {
    if (destroyed || !ucis.length) return;
    ucis.pop();
    sans.pop();
    render(replay());
  }

  function reset() {
    if (destroyed) return;
    ucis = [];
    sans = [];
    pos = createPosition();
    render(null);
  }

  const offMove = board.onMove((move) => play(move));
  const unsubscribe = ctx.settings.subscribe((s) => {
    if (s.advanced === advanced) return;
    advanced = s.advanced;
    render(null);
  });
  render(null);

  return () => {
    destroyed = true;
    unsubscribe();
    offMove();
    entry.destroy();
    board.destroy();
    root.remove();
  };
}

export function mount(container, ctx, params) {
  return params?.tab === 'explore' ? mountExplore(container, ctx) : mountQuiz(container, ctx);
}
