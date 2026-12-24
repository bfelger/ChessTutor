// Spec: docs/specs/guess.md#cli
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, needsConfirming, shortlist } from '../../scripts/analysis/guess-moves.js';

const EVEN = { cp: 0 };
/** Scores given from the hero's side, turned into White's point of view. */
const scoresFor = (side, cps) =>
  new Map(Object.entries(cps).map(([uci, cp]) => [uci, { cp: side === 'white' ? cp : 0 - cp }]));

// From an even position, 8 points is between 87 and 88 cp, 3 is between 32 and 33, 5 between 54 and 55,
// and 15 between 168 and 169.
for (const side of ['white', 'black']) {
  test(`TC-GM1: classify at and just under 3 and 8 points, for ${side}`, () => {
    const scores = scoresFor(side, { lost: -400, bad: -33, ok: -32, same: 0, nearly: 87, better: 88, best: 300 });
    assert.deepEqual(classify(EVEN, scores, side), { good: ['nearly', 'same', 'ok'], better: ['best', 'better'] });
  });

  test(`TC-GM3: shortlist at and just under 15 points, for ${side}`, () => {
    const scores = scoresFor(side, { out: -169, in: -168, best: 500 });
    assert.deepEqual(shortlist(EVEN, scores, side), ['in', 'best']);
  });

  test(`TC-GM4: moves at least 5 points better are confirmed, for ${side}`, () => {
    const scores = scoresFor(side, { under: 54, at: 55, best: 500, worse: -100 });
    assert.deepEqual(needsConfirming(EVEN, scores, side), ['at', 'best']);
  });
}

test('TC-GM2: a move that mates counts as 100, and one that stalemates as 50', () => {
  const scores = new Map([['mates', { over: 'checkmate' }], ['stalemates', { over: 'stalemate' }]]);
  for (const [side, sign] of [['white', 1], ['black', -1]]) {
    assert.deepEqual(classify(EVEN, scores, side), { good: ['stalemates'], better: ['mates'] });
    assert.deepEqual(classify({ cp: 900 * sign }, scores, side), { good: ['mates'], better: [] });
    assert.deepEqual(classify({ cp: -200 * sign }, scores, side), { good: [], better: ['mates', 'stalemates'] });
    assert.deepEqual(classify({ over: 'checkmate' }, scores, side), { good: ['mates'], better: [] });
  }
});

test('TC-GM2: among mates the fastest comes first', () => {
  const mates = { slow: 5, fast: 2 };
  for (const [side, sign] of [['white', 1], ['black', -1]]) {
    const scores = new Map(Object.entries(mates).map(([uci, n]) => [uci, { mate: n * sign }]));
    scores.set('now', { over: 'checkmate' });
    assert.deepEqual(classify(EVEN, scores, side).better, ['now', 'fast', 'slow']);
  }
});
