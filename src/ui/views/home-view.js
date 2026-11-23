// Spec: docs/specs/ui-views.md
import { h } from '../dom.js';

function statsText(stats) {
  const pct = stats.learnerMoves === 0 ? 0 : Math.round((stats.mastered / stats.learnerMoves) * 100);
  return `${pct}% mastered · ${stats.due} due`;
}

function card(opening, ctx, advanced) {
  const stats = ctx.progress.openingStats(opening, { advanced });
  const id = encodeURIComponent(opening.id);
  return h(
    'article',
    { class: 'opening-card', 'data-opening': opening.id },
    h('h3', null, opening.name, opening.eco ? h('span', { class: 'eco' }, ' ' + opening.eco) : null),
    h('p', { class: 'stats' }, statsText(stats)),
    h(
      'div',
      { class: 'actions' },
      h('a', { class: 'btn', href: `#/learn/${id}` }, 'Learn'),
      h('a', { class: 'btn', href: `#/practice/${id}` }, 'Practice'),
    ),
  );
}

export function mount(container, ctx) {
  const root = h('section', { 'data-view': 'home' });
  const body = h('div', { class: 'home-body' });
  root.append(body);

  const render = () => {
    const advanced = ctx.settings.get().advanced;
    body.replaceChildren();
    const errors = ctx.loadErrors ?? [];
    if (errors.length) {
      body.append(
        h(
          'details',
          { class: 'warning', 'data-role': 'load-errors' },
          h('summary', null, `${errors.length} opening file(s) could not be loaded`),
          h('ul', null, errors.map((e) => h('li', null, `${e.file}: ${e.errors.map((x) => x.message).join('; ')}`))),
        ),
      );
    }
    for (const [side, label] of [['white', 'As White'], ['black', 'As Black']]) {
      const list = ctx.repo.bySide(side);
      if (!list.length) continue;
      body.append(
        h('h2', null, label),
        h('div', { class: 'card-list' }, list.map((o) => card(o, ctx, advanced))),
      );
    }
    if (!ctx.repo.list().length) body.append(h('p', null, 'No openings available.'));
  };

  render();
  const unsubscribe = ctx.settings.subscribe(render);
  container.append(root);
  return () => {
    unsubscribe();
    root.remove();
  };
}
