// Spec: docs/specs/ui-views.md#learn
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nagSymbol, nagsToText } from '../../src/ui/nag.js';

test('TC-N1 nag mapping covers the spec symbols', () => {
  const expected = {
    $1: '!', $2: '?', $3: '!!', $4: '??', $5: '!?', $6: '?!', $10: '=', $13: '∞',
    $14: '⩲', $15: '⩱', $16: '±', $17: '∓', $18: '+−', $19: '−+',
  };
  for (const [k, v] of Object.entries(expected)) assert.equal(nagSymbol(k), v);
});

test('TC-N2 unknown nags map to empty string; nagsToText joins known ones', () => {
  assert.equal(nagSymbol('$999'), '');
  assert.equal(nagSymbol('junk'), '');
  assert.equal(nagsToText(['$1', '$999', '$16']), '!±');
  assert.equal(nagsToText([]), '');
});
