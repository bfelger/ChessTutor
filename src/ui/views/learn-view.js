// Spec: docs/specs/ui-views.md
import { h } from '../dom.js';
import { createLearnSession } from '../../core/learn-session.js';
import { createLinePlayer } from './line-player.js';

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

  const root = h('section', { 'data-view': 'learn' });
  container.append(root);

  const player = createLinePlayer(root, {
    session,
    orientation: opening.side,
    showCoordinates: settings.showCoordinates,
    title: (state) => (state.lineName ? `${opening.name} › ${state.lineName}` : opening.name),
    isAdvanced: () => ctx.settings.get().advanced,
  });

  const unsubscribe = ctx.settings.subscribe((s) => {
    player.update(session.setAdvanced(s.advanced));
  });

  return () => {
    unsubscribe();
    player.destroy();
    root.remove();
  };
}
