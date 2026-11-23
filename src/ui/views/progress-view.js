// Spec: docs/specs/ui-views.md#progress
import { h } from '../dom.js';

const pct = (x) => `${Math.round(x * 100)}%`;

function pair(stat, core, adv) {
  return h(
    'td',
    { 'data-stat': stat },
    h('span', { 'data-mode': 'core' }, core),
    ' / ',
    h('span', { 'data-mode': 'advanced' }, adv),
  );
}

function statRow(opening, core, adv) {
  const acc = (s) => (s.seen === 0 ? '–' : pct(s.accuracy));
  return h(
    'tr',
    { 'data-opening': opening.id },
    h('th', { scope: 'row' }, opening.name),
    pair('seen', String(core.seen), String(adv.seen)),
    pair('coverage', `${pct(core.coverage)} (${core.seen}/${core.learnerMoves})`, `${pct(adv.coverage)} (${adv.seen}/${adv.learnerMoves})`),
    pair('mastered', `${core.mastered}/${core.learnerMoves}`, `${adv.mastered}/${adv.learnerMoves}`),
    pair('accuracy', acc(core), acc(adv)),
    pair('due', String(core.due), String(adv.due)),
  );
}

export function mount(container, ctx) {
  const root = h('section', { 'data-view': 'progress' });
  const tableBox = h('div', { class: 'table-scroll', 'data-role': 'table-scroll', tabindex: '0' });
  const fileInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    hidden: true,
    'data-role': 'import-input',
    'aria-label': 'Import progress file',
  });
  const resetSelect = h('select', { 'aria-label': 'Reset scope', 'data-role': 'reset-scope' });

  const render = () => {
    const openings = [...ctx.repo.bySide('white'), ...ctx.repo.bySide('black')];
    const rows = openings.map((o) =>
      statRow(o, ctx.progress.openingStats(o, { advanced: false }), ctx.progress.openingStats(o, { advanced: true })),
    );
    tableBox.replaceChildren(
      openings.length
        ? h(
            'table',
            { class: 'progress-table' },
            h(
              'thead',
              null,
              h('tr', null, ['Opening', 'Seen', 'Coverage', 'Mastered', 'Accuracy', 'Due'].map((t) => h('th', { scope: 'col' }, t))),
            ),
            h('tbody', null, rows),
          )
        : h('p', null, 'No openings available.'),
    );
    const prev = resetSelect.value;
    resetSelect.replaceChildren(
      h('option', { value: '' }, 'All openings'),
      ...openings.map((o) => h('option', { value: o.id }, o.name)),
    );
    if (openings.some((o) => o.id === prev)) resetSelect.value = prev;
  };

  const onExport = () => {
    const blob = new Blob([ctx.progress.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'chess-tutor-progress.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const onImportClick = () => fileInput.click();

  const onFile = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      ctx.progress.importJson(text, { merge: true });
      ctx.toast('Progress imported');
      render();
    } catch (err) {
      ctx.toast(`Import failed: ${err?.message ?? err}`);
    } finally {
      fileInput.value = '';
    }
  };

  const onReset = () => {
    const id = resetSelect.value;
    const label = id ? resetSelect.selectedOptions[0].textContent : 'all openings';
    if (!window.confirm(`Reset progress for ${label}? This cannot be undone.`)) return;
    ctx.progress.reset(id || undefined);
    ctx.toast('Progress reset');
    render();
  };

  const actions = h(
    'div',
    { class: 'actions progress-actions' },
    h('button', { class: 'btn', type: 'button', 'data-role': 'export', onclick: onExport }, 'Export'),
    h('button', { class: 'btn', type: 'button', 'data-role': 'import', onclick: onImportClick }, 'Import'),
    fileInput,
    resetSelect,
    h('button', { class: 'btn', type: 'button', 'data-role': 'reset', onclick: onReset }, 'Reset'),
  );
  fileInput.addEventListener('change', onFile);

  root.append(h('h2', null, 'Progress'), actions, tableBox);
  render();
  container.append(root);
  return () => {
    fileInput.removeEventListener('change', onFile);
    root.remove();
  };
}
