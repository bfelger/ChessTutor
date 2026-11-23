// Spec: docs/specs/progress.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage, createSafeStorage } from '../../src/core/storage.js';

test('memory storage get/set/remove and initial values', () => {
  const m = createMemoryStorage({ a: '1' });
  assert.equal(m.getItem('a'), '1');
  assert.equal(m.getItem('b'), null);
  m.setItem('b', '2');
  assert.equal(m.getItem('b'), '2');
  m.removeItem('a');
  assert.equal(m.getItem('a'), null);
});

test('TC-S1 createSafeStorage(null) is degraded and works in memory', () => {
  const s = createSafeStorage(null);
  assert.equal(s.degraded, true);
  s.setItem('k', 'v');
  assert.equal(s.getItem('k'), 'v');
  s.removeItem('k');
  assert.equal(s.getItem('k'), null);
});

test('healthy backing is used and not degraded', () => {
  const backing = createMemoryStorage();
  const s = createSafeStorage(backing);
  assert.equal(s.degraded, false);
  s.setItem('k', 'v');
  assert.equal(backing.getItem('k'), 'v');
  assert.equal(s.getItem('k'), 'v');
});

test('TC-S2 a backing store that throws on setItem degrades; value still readable', () => {
  const backing = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => {},
  };
  const s = createSafeStorage(backing);
  assert.equal(s.degraded, false);
  s.setItem('k', 'v');
  assert.equal(s.degraded, true);
  assert.equal(s.getItem('k'), 'v');
});

test('degradation is permanent and reads never throw', () => {
  let fail = false;
  const data = new Map();
  const backing = {
    getItem: (k) => {
      if (fail) throw new Error('boom');
      return data.has(k) ? data.get(k) : null;
    },
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  const s = createSafeStorage(backing);
  s.setItem('k', 'v');
  fail = true;
  assert.doesNotThrow(() => s.getItem('k'));
  assert.equal(s.degraded, true);
  fail = false;
  s.setItem('x', 'y');
  assert.equal(data.has('x'), false); // stays in memory
  assert.equal(s.getItem('x'), 'y');
});
