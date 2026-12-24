// Spec: docs/specs/ui-views.md#guess
import { h } from '../dom.js';
import { createBoardView } from '../board/board-view.js';
import { createMoveEntry } from '../board/move-entry.js';
import { destsFor, resolveSanAt } from '../board/legal-dests.js';
import { createGuessSession } from '../../core/guess-session.js';

const OPENING_DELAY_MS = 300;
const CHALLENGE = "Can you beat the Grandmaster's move?";

const moveNumber = (ply) => Math.ceil(ply / 2);
/** "24. Rxd4", or "24... Rxd4" for Black. */
const moveText = (ply, san) => `${moveNumber(ply)}${ply % 2 === 1 ? '.' : '...'} ${san}`;
const strong = (text) => h('strong', null, text);

export function mount(container, ctx, params) {
  const id = params?.id;
  const game = id != null ? ctx.games.get(id) : null;
  if (!game) {
    const nf = h(
      'section',
      { 'data-view': 'guess', 'data-state': 'not-found' },
      h('h2', null, 'Game not found'),
      h('p', null, `We couldn't find a game called "${id ?? ''}".`),
      h('a', { class: 'btn', href: '#/games' }, 'Back to games'),
    );
    container.append(nf);
    return () => nf.remove();
  }

  const heroIsWhite = game.orientation !== 'black';
  const heroName = heroIsWhite ? game.white : game.black;
  const surname = heroName.trim().split(/\s+/).pop();
  const session = createGuessSession(game, ctx.games.guessEntries(id));
  let timer = null;
  let prevFen = null;
  let currentFen = null;
  let currentDests = null;

  const boardHost = h('div', { class: 'board-area' });
  const promptEl = h('div', { class: 'guess-prompt', 'data-role': 'prompt' });
  const feedbackEl = h('div', { class: 'feedback', 'data-role': 'feedback' });
  const hintEl = h('p', { class: 'hint-text', 'data-role': 'hint' });
  const commentEl = h('div', { class: 'comment', 'data-role': 'comment' });
  const summaryHost = h('div', { class: 'summary-host' });

  const control = (action, label, text, onclick) =>
    h('button', { type: 'button', 'data-action': action, 'aria-label': label, onclick }, text);
  const btnHint = control('hint', 'Hint', '💡 Hint', onHint);
  const btnRestart = control('restart', 'Restart', '↺ Restart', restart);
  const btnFlip = control('flip', 'Flip board', '⇅ flip', () => board.flip());

  const panel = h(
    'div',
    { class: 'panel' },
    h('h2', { class: 'learn-title', 'data-role': 'title' }, game.title),
    promptEl,
    feedbackEl,
    hintEl,
    commentEl,
    summaryHost,
    h('div', { class: 'controls-bar' }, btnHint, btnRestart, btnFlip),
  );
  const root = h('section', { 'data-view': 'guess' }, h('div', { class: 'view-layout' }, boardHost, panel));
  container.append(root);

  const board = createBoardView(boardHost, {
    orientation: game.orientation,
    coordinates: ctx.settings.get().showCoordinates,
  });
  const entry = createMoveEntry(boardHost, board, {
    resolveSan: (s) => resolveSanAt(currentFen, s),
    getDests: () => currentDests,
  });

  function clearTimer() {
    clearTimeout(timer);
    timer = null;
  }

  function setFeedback(kind, ...content) {
    feedbackEl.dataset.kind = kind;
    feedbackEl.replaceChildren(...content);
  }

  /** Notes stay up while the player thinks: each accepted guess starts a new list. */
  function addNotes(node) {
    const [first, ...rest] = node.comments ?? [];
    if (first === undefined) return;
    commentEl.append(h('p', null, strong(moveText(node.ply, node.san)), ` ${first}`), ...rest.map((c) => h('p', null, c)));
  }

  function showIntroduction() {
    commentEl.replaceChildren(...(game.root.comments ?? []).map((c) => h('p', null, c)));
  }

  const challengeText = (target) => `${surname} played ${moveText(target.ply, target.san)}. Find better.`;

  function renderPrompt({ status, target }) {
    delete promptEl.dataset.kind;
    promptEl.replaceChildren();
    if (status === 'guess') {
      promptEl.append(h('p', null, `Your move as ${heroName}`));
    } else if (status === 'challenge') {
      promptEl.dataset.kind = 'challenge';
      promptEl.append(
        h('h3', null, CHALLENGE),
        h('p', null, challengeText(target)),
      );
    }
  }

  function renderHint({ status, hintLevel, hint }) {
    const marks = [];
    hintEl.replaceChildren();
    if (hint) marks.push({ square: hint.from, kind: 'hint' });
    if (hintLevel >= 2) {
      marks.push({ square: hint.to, kind: 'target' });
      hintEl.append(status === 'challenge' ? 'A strong move is ' : 'The move is ', strong(hint.san));
    }
    board.setMarks(marks);
  }

  function renderSummary() {
    const s = session.summary();
    summaryHost.replaceChildren(
      h(
        'div',
        { class: 'summary-card', 'data-role': 'summary' },
        h('h3', null, 'Game complete'),
        h('p', null, `Matched: ${s.matched} · Just as good: ${s.good} · Needed help: ${s.helped}`),
        s.challenges > 0 && h('p', null, `You beat the Grandmaster ${s.beaten} of ${s.challenges} times`),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'btn', 'data-action': 'again', onclick: restart }, 'Play again'),
          h('a', { class: 'btn', href: `#/game/${encodeURIComponent(game.id)}` }, 'See the game with its notes'),
        ),
      ),
    );
  }

  function render() {
    const state = session.state();
    const guessing = state.status === 'guess' || state.status === 'challenge';
    board.setPosition(state.fen, { animate: prevFen !== null && prevFen !== state.fen });
    prevFen = state.fen;
    board.setLastMove(state.lastMove?.from ?? null, state.lastMove?.to ?? null);

    root.dataset.status = state.status;
    root.dataset.ply = String(state.path.length);

    currentFen = state.fen;
    currentDests = guessing ? destsFor(state.fen) : null;
    board.setMovable(guessing ? { color: heroIsWhite ? 'w' : 'b', dests: currentDests } : null);
    entry.refresh();

    renderPrompt(state);
    renderHint(state);
    btnHint.disabled = !guessing || state.hintLevel >= 2;

    if (state.status === 'complete') renderSummary();
    else summaryHost.replaceChildren();

    if (state.status === 'auto') scheduleNext(state.path.length + 1);
  }

  /** Announce an event, adding the end of the game when it is over (one call per event). */
  function announce(text) {
    const done = session.state().status === 'complete';
    board.announce(done ? `${text.replace(/\.$/, '')}. Game complete` : text);
  }

  function scheduleNext(ply) {
    clearTimer();
    const delay = moveNumber(ply) < game.guessFrom ? OPENING_DELAY_MS : ctx.settings.get().opponentDelayMs;
    timer = setTimeout(() => {
      timer = null;
      const node = session.playNext();
      if (session.summary().guesses > 0) addNotes(node); // until then the introduction stays
      render();
      const byHero = (node.ply % 2 === 1) === heroIsWhite;
      const { status, target } = session.state();
      const challenge = status === 'challenge' ? `. ${CHALLENGE} ${challengeText(target)}` : '';
      announce(`${byHero ? surname : 'Opponent'} played ${node.san}${challenge}`);
    }, delay);
  }

  /** Feedback for an accepted guess: [symbol, ...content], announced without the symbol. */
  function acceptedFeedback({ verdict, san, played }) {
    const playedText = moveText(played.ply, played.san);
    if (verdict === 'matched') return ['✓ ', `That's what ${surname} played.`];
    if (verdict === 'good') return ['✓ ', `Just as good! ${surname} played `, strong(playedText), '.'];
    return ['★ ', 'You beat the Grandmaster! ', strong(moveText(played.ply, san)), ` is stronger than ${playedText}.`];
  }

  function onBoardMove(move) {
    const before = session.state();
    if (before.status !== 'guess' && before.status !== 'challenge') return;
    const result = session.submit(move);

    if (result.played) {
      setFeedback('correct', ...acceptedFeedback(result));
      commentEl.replaceChildren();
      addNotes(result.played);
      render();
      announce(feedbackEl.textContent.slice(2));
      return;
    }
    render(); // snap back
    if (result.verdict === 'equal') {
      const { ply, san } = before.target;
      const what = result.san === san ? "That's the move to beat." : `That's no better than ${moveText(ply, san)}.`;
      const text = `${what} Look for something stronger.`;
      setFeedback('equal', text);
      board.announce(text);
    } else if (result.verdict === 'wrong') {
      board.flash(move.to, 'wrong');
      if (result.revealed) {
        const { san } = session.state().hint;
        const lead = before.status === 'challenge' ? 'A strong move is' : 'The move was';
        setFeedback('wrong', `✗ Try again. ${lead} `, strong(san));
        board.announce(`Wrong, try again. ${lead} ${san}`);
      } else {
        setFeedback('wrong', '✗ Try again');
        board.announce('Wrong, try again');
      }
    }
    // illegal: nothing
  }

  function onHint() {
    session.hint();
    render();
  }

  function start() {
    setFeedback('');
    showIntroduction();
    render();
  }

  function restart() {
    clearTimer();
    session.restart();
    start();
  }

  const offMove = board.onMove(onBoardMove);
  start();

  return () => {
    clearTimer();
    offMove();
    entry.destroy();
    board.destroy();
    root.remove();
  };
}
