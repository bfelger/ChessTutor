// Spec: docs/specs/board-view.md
// A text field that resolves SAN or UCI against the legal moves and emits it through
// the board's normal onMove path.
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/i;
let uid = 0;

export function createMoveEntry(container, board, { resolveSan, getDests }) {
  const doc = container.ownerDocument;
  const id = `move-entry-${++uid}`;
  const form = doc.createElement('form');
  form.className = 'move-entry';
  form.noValidate = true;

  const label = doc.createElement('label');
  label.htmlFor = `${id}-input`;
  label.textContent = 'Enter a move, e.g. Nf3 or g1f3';
  const input = doc.createElement('input');
  input.type = 'text';
  input.id = `${id}-input`;
  input.autocomplete = 'off';
  input.setAttribute('autocapitalize', 'off');
  input.spellcheck = false;
  input.setAttribute('aria-describedby', `${id}-error`);
  const button = doc.createElement('button');
  button.type = 'submit';
  button.textContent = 'Move';
  const error = doc.createElement('div');
  error.id = `${id}-error`;
  error.className = 'move-entry-error';
  error.setAttribute('aria-live', 'assertive');
  form.append(label, input, button, error);
  container.appendChild(form);

  const dests = () => getDests() || new Map();

  function fail(message) {
    error.textContent = message;
    input.setAttribute('aria-invalid', 'true');
  }

  function resolve(text) {
    const d = dests();
    const legal = (m) => !!m && (d.get(m.from) || []).includes(m.to);
    const illegal = { error: `'${text}' is not a legal move here` };
    if (UCI.test(text)) {
      const t = text.toLowerCase();
      const from = t.slice(0, 2);
      const to = t.slice(2, 4);
      const promotion = t[4];
      const piece = board.element.querySelector(`[data-square="${from}"] .pc`)?.dataset.piece;
      const promotes = (piece === 'wP' && to[1] === '8') || (piece === 'bP' && to[1] === '1');
      if (!legal({ from, to })) return illegal;
      if (promotes && !promotion) return { error: 'Add a promotion piece, e.g. e7e8q' };
      if (promotion && !promotes) return illegal;
      return { move: promotion ? { from, to, promotion } : { from, to } };
    }
    const san = text.replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O');
    const m = resolveSan(san);
    if (!legal(m)) return illegal;
    return { move: m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to } };
  }

  function onSubmit(e) {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const r = resolve(text);
    if (r.error) { fail(r.error); return; }
    input.value = '';
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    board.emitMove(r.move);
  }

  // SPEC-QUESTION: the spec says "disabled when not movable" but gives no signal for it;
  // using "getDests() is empty". Callers invoke refresh() after setMovable.
  function refresh() {
    const off = dests().size === 0;
    input.disabled = off;
    button.disabled = off;
  }

  form.addEventListener('submit', onSubmit);
  refresh();

  return {
    element: form,
    refresh,
    destroy() {
      form.removeEventListener('submit', onSubmit);
      form.remove();
    },
  };
}
