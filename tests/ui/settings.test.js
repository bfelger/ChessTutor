// Spec: docs/specs/app-shell.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSettings, SETTINGS_KEY, DEFAULTS } from '../../src/ui/settings.js';
import { createMemoryStorage } from '../../src/core/storage.js';

test('TC-S1 unknown/invalid stored keys dropped, defaults filled', () => {
  const storage = createMemoryStorage({
    [SETTINGS_KEY]: JSON.stringify({ advanced: true, bogus: 1, opponentDelayMs: 'fast', autoFlip: 'yes' }),
  });
  const s = createSettings(storage).get();
  assert.deepEqual(s, { ...DEFAULTS, advanced: true });
  assert.equal('bogus' in s, false);
  const bad = createMemoryStorage({ [SETTINGS_KEY]: '{not json' });
  assert.deepEqual(createSettings(bad).get(), DEFAULTS);
});

test('TC-S2 set persists and notifies subscribers', () => {
  const storage = createMemoryStorage();
  const settings = createSettings(storage);
  const seen = [];
  const off = settings.subscribe((v) => seen.push(v));
  settings.set({ advanced: true, bogus: 5 });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].advanced, true);
  assert.equal(settings.get().advanced, true);
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).advanced, true);
  assert.equal(createSettings(storage).get().advanced, true);
  off();
  settings.set({ advanced: false });
  assert.equal(seen.length, 1);
});
