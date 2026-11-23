// Spec: docs/specs/ui-views.md#learn
const NAGS = {
  $1: '!', $2: '?', $3: '!!', $4: '??', $5: '!?', $6: '?!', $10: '=', $13: '∞',
  $14: '⩲', $15: '⩱', $16: '±', $17: '∓', $18: '+−', $19: '−+',
};

export function nagSymbol(nag) {
  return Object.hasOwn(NAGS, nag) ? NAGS[nag] : '';
}

export function nagsToText(nags) {
  return (nags ?? []).map(nagSymbol).join('');
}
