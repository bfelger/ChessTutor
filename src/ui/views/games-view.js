// Spec: docs/specs/ui-views.md#games
import { h } from '../dom.js';

function card(game) {
  const place = [game.site, game.year].filter(Boolean).join(', ');
  const meta = [place, game.result, game.openingName].filter(Boolean).join(' · ');
  return h(
    'article',
    { class: 'game-card', 'data-game': game.id },
    h('h3', null, h('a', { href: `#/game/${encodeURIComponent(game.id)}` }, game.title)),
    h('p', { class: 'game-players' }, `${game.white} – ${game.black}`),
    h('p', { class: 'game-meta' }, meta),
    h('p', { class: 'game-guess' }, h('a', { href: `#/guess/${encodeURIComponent(game.id)}` }, 'Guess the move')),
  );
}

export function mount(container, ctx) {
  const root = h('section', { 'data-view': 'games' }, h('h2', null, 'Famous games'));
  const errors = ctx.gameErrors ?? [];
  if (errors.length) {
    root.append(
      h(
        'details',
        { class: 'warning', 'data-role': 'load-errors' },
        h('summary', null, `${errors.length} game file(s) could not be loaded`),
        h('ul', null, errors.map((e) => h('li', null, `${e.file}: ${e.errors.map((x) => x.message).join('; ')}`))),
      ),
    );
  }
  const games = ctx.games.list();
  root.append(games.length ? h('div', { class: 'card-list' }, games.map(card)) : h('p', null, 'No games available.'));
  container.append(root);
  return () => root.remove();
}
