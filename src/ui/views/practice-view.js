// Spec: docs/specs/ui-views.md
import { h } from '../dom.js';

/** Stub: models the mount/unmount pattern (every listener removed on unmount). */
export function mount(container, ctx, params) {
  const root = h('section', { 'data-view': 'practice' }, 'Coming soon');
  const onClick = () => {};
  root.addEventListener('click', onClick);
  container.append(root);
  return () => {
    root.removeEventListener('click', onClick);
    root.remove();
  };
}
