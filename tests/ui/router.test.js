// Spec: docs/specs/app-shell.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHash } from '../../src/ui/router.js';

test('TC-R1 each route row', () => {
  assert.deepEqual(parseHash(''), { name: 'home', params: {} });
  assert.deepEqual(parseHash('#/'), { name: 'home', params: {} });
  assert.deepEqual(parseHash('#/learn/italian'), { name: 'learn', params: { id: 'italian' } });
  assert.deepEqual(parseHash('#/practice/italian'), { name: 'practice', params: { id: 'italian' } });
  assert.deepEqual(parseHash('#/identify'), { name: 'identify', params: { tab: 'quiz' } });
  assert.deepEqual(parseHash('#/identify/explore'), { name: 'identify', params: { tab: 'explore' } });
  assert.deepEqual(parseHash('#/progress'), { name: 'progress', params: {} });
  assert.deepEqual(parseHash('#/games'), { name: 'games', params: {} });
  assert.deepEqual(parseHash('#/game/opera-game'), { name: 'game', params: { id: 'opera-game' } });
  assert.deepEqual(parseHash('#/guess/opera-game'), { name: 'guess', params: { id: 'opera-game' } });
  assert.equal(parseHash('#/guess').name, 'not-found');
  assert.equal(parseHash('#/game').name, 'not-found');
  assert.equal(parseHash('#/games/opera-game').name, 'not-found');
  assert.deepEqual(parseHash('#/nope'), { name: 'not-found', params: { hash: '#/nope' } });
  assert.equal(parseHash('#/learn').name, 'not-found');
});

test('TC-R2 trailing slash ignored', () => {
  assert.equal(parseHash('#/progress/').name, 'progress');
  assert.deepEqual(parseHash('#/learn/abc/').params, { id: 'abc' });
  assert.equal(parseHash('#/identify/explore/').params.tab, 'explore');
});

test('TC-R3 URI-encoded ids are decoded', () => {
  assert.deepEqual(parseHash('#/learn/queen%27s%20gambit').params, { id: "queen's gambit" });
  assert.equal(parseHash('#/learn/%E0%A4%A').name, 'not-found');
});
