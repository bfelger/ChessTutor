// Spec: docs/adr/0004-testing-strategy.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRng } from '../helpers/rng.js';

test('seededRng is deterministic', () => {
  const a = seededRng(1);
  const b = seededRng(1);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});

test('seededRng stays within [0,1)', () => {
  const r = seededRng(1);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});
