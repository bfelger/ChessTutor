// Spec: docs/specs/ui-views.md#game
import { h } from '../dom.js';
import { createLearnSession } from '../../core/learn-session.js';
import { createLinePlayer } from './line-player.js';

function info(game) {
  return h(
    'div',
    { class: 'game-info', 'data-role': 'game-info' },
    h('p', null, `${game.white} – ${game.black}`),
    h('p', null, [game.event, game.site, game.year].filter(Boolean).join(', ')),
    h('p', null, `Result: ${game.result}`),
    h('p', null, `Notes: ${game.annotator}`),
  );
}

// Link back to the opening, when it is loaded; otherwise nothing.
function openingLink(ctx, game) {
  const opening = game.openingId ? ctx.repo.get(game.openingId) : null;
  if (!opening) return null;
  return h(
    'p',
    { class: 'game-learn', 'data-role': 'opening-link' },
    h('a', { href: `#/learn/${encodeURIComponent(opening.id)}` }, `Learn the ${opening.name}`),
  );
}

const guessLink = (game) =>
  h('p', { class: 'game-guess' }, h('a', { href: `#/guess/${encodeURIComponent(game.id)}` }, 'Guess the move'));

export function mount(container, ctx, params) {
  const id = params?.id;
  const game = id != null ? ctx.games.get(id) : null;
  if (!game) {
    const nf = h(
      'section',
      { 'data-view': 'game', 'data-state': 'not-found' },
      h('h2', null, 'Game not found'),
      h('p', null, `We couldn't find a game called "${id ?? ''}".`),
      h('a', { class: 'btn', href: '#/games' }, 'Back to games'),
    );
    container.append(nf);
    return () => nf.remove();
  }

  const root = h('section', { 'data-view': 'game' });
  container.append(root);

  // Variations are always available, whatever the Advanced setting says.
  const player = createLinePlayer(root, {
    session: createLearnSession(game, { advanced: true }),
    orientation: game.orientation,
    showCoordinates: ctx.settings.get().showCoordinates,
    title: () => game.title,
    isAdvanced: () => true,
    beforeMoves: info(game),
    afterControls: h('div', { class: 'game-more' }, guessLink(game), openingLink(ctx, game)),
    mainLineReturn: true,
  });

  return () => {
    player.destroy();
    root.remove();
  };
}
