// Spec: docs/specs/quiz.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createQuiz, QuizError } from '../../src/core/quiz.js';
import { buildPositionIndex, identifyKeys } from '../../src/core/identifier.js';
import { buildOpeningFromText } from '../../src/core/opening-builder.js';
import { seededRng } from '../helpers/rng.js';

const fixture = (name) => readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8');
const mustBuild = (text) => {
  const r = buildOpeningFromText(text);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  return r.opening;
};
const openings = ['italian-sample.pgn', 'queens-gambit.pgn', 'sicilian-mini.pgn'].map((f) => mustBuild(fixture(f)));
const index = buildPositionIndex(openings);
const make = (seed, extra = {}) => createQuiz({ openings, index, rng: seededRng(seed), ...extra });

test('TC-1 deterministic with a seeded rng', () => {
  const a = make(7);
  const b = make(7);
  for (let i = 0; i < 10; i++) assert.deepEqual(a.next(), b.next());
});

test('TC-2 choices contain the answer exactly once, names distinct', () => {
  for (let seed = 0; seed < 50; seed++) {
    const q = make(seed).next();
    const names = q.choices.map((c) => c.name);
    assert.equal(new Set(names).size, names.length);
    assert.equal(names.filter((n) => n === q.answer.name).length, 1);
    assert.ok(q.choices.length >= 2 && q.choices.length <= 4);
  }
});

test('TC-3 every question is identifiable as its answer (100 seeds)', async () => {
  const { createPosition, positionKey } = await import('../../src/core/chess-adapter.js');
  for (let seed = 0; seed < 100; seed++) {
    for (const advanced of [false, true]) {
      const q = make(seed, { advanced }).next();
      const pos = createPosition();
      const keys = q.moves.map((m) => {
        assert.ok(pos.move(m.uci), `illegal ${m.uci}`);
        return positionKey(pos.fen());
      });
      assert.equal(identifyKeys(index, keys).name, q.answer.name);
    }
  }
});

test('TC-4 core mode never targets or offers an advanced-only name', () => {
  for (let seed = 0; seed < 200; seed++) {
    const quiz = make(seed);
    assert.ok(!quiz.allNames().some((c) => c.name === 'Møller Attack'));
    const q = quiz.next();
    assert.notEqual(q.answer.name, 'Møller Attack');
    assert.ok(!q.choices.some((c) => c.name === 'Møller Attack'));
  }
});

test('TC-5 advanced mode can target Møller Attack', () => {
  let found = false;
  for (let seed = 0; seed <= 200 && !found; seed++) {
    const quiz = make(seed, { advanced: true });
    for (let i = 0; i < 5 && !found; i++) found = quiz.next().answer.name === 'Møller Attack';
  }
  assert.ok(found);
});

test('TC-6 distractors prefer the same first move', () => {
  let checked = 0;
  for (let seed = 0; seed < 100; seed++) {
    const q = make(seed).next();
    if (q.moves[0].uci !== 'e2e4') continue;
    checked++;
    const d4Names = new Set(["Queen's Gambit", "Queen's Gambit Declined"]);
    assert.ok(!q.choices.some((c) => d4Names.has(c.name)), JSON.stringify(q.choices));
  }
  assert.ok(checked > 0);
});

test('TC-7 only one distinct name -> not-enough-names', () => {
  const solo = mustBuild('[Id "solo"]\n[Opening "Solo"]\n[Side "white"]\n\n1. e4 e5 2. Nf3 Nc6 *\n');
  const quiz = createQuiz({ openings: [solo], index: buildPositionIndex([solo]), rng: seededRng(1) });
  assert.throws(() => quiz.next(), (e) => e instanceof QuizError && e.code === 'not-enough-names');
});

test('TC-8 check is exact and case-sensitive', () => {
  const quiz = make(3);
  const q = quiz.next();
  assert.equal(quiz.check(q, q.answer.name), true);
  assert.equal(quiz.check(q, q.answer.name.toLowerCase()), false);
  assert.equal(quiz.check(q, q.answer.name + ' '), false);
  const other = q.choices.find((c) => c.name !== q.answer.name);
  assert.equal(quiz.check(q, other.name), false);
});

test('TC-9 moves.length >= minPly', () => {
  for (let seed = 0; seed < 100; seed++) {
    for (const minPly of [3, 5]) {
      const q = make(seed, { minPly, advanced: true }).next();
      assert.ok(q.moves.length >= minPly);
    }
  }
});

test('allNames is sorted and distinct', () => {
  const names = make(1).allNames().map((c) => c.name);
  assert.deepEqual(names, [...names].sort());
  assert.equal(new Set(names).size, names.length);
});

// --- Shared positions (TC-10, TC-11) ----------------------------------------
test('TC-10 distractors never include names valid at the final position', async () => {
  const { createPosition, positionKey } = await import('../../src/core/chess-adapter.js');
  const { namesAt } = await import('../../src/core/identifier.js');
  const all = [...openings, mustBuild(fixture('sicilian-open-mini.pgn'))];
  const idx = buildPositionIndex(all);
  const sharedKeys = new Set();
  for (const o of all.filter((x) => x.id === 'sicilian-open-mini')) {
    const st = [...o.root.children];
    while (st.length) {
      const n = st.pop();
      sharedKeys.add(n.key);
      st.push(...n.children);
    }
  }
  let sharedHit = 0;
  for (let seed = 0; seed <= 200; seed++) {
    for (const advanced of [false, true]) {
      let q;
      try {
        q = createQuiz({ openings: all, index: idx, rng: seededRng(seed), advanced }).next();
      } catch (e) {
        if (e instanceof QuizError) continue;
        throw e;
      }
      const pos = createPosition();
      let key;
      for (const m of q.moves) {
        pos.move(m.uci);
        key = positionKey(pos.fen());
      }
      const valid = namesAt(idx, key);
      for (const c of q.choices) if (c.name !== q.answer.name) assert.ok(!valid.includes(c.name), `seed ${seed}`);
      if (sharedKeys.has(key) && valid.length > 1) sharedHit++;
    }
  }
  assert.ok(sharedHit > 0, 'non-vacuous');
});

test('TC-11 no distractor available -> no-question', () => {
  const a = mustBuild('[Id "a"]\n[Opening "Alpha"]\n[Side "white"]\n\n1. e4 e5 2. Nf3 Nc6 *\n');
  const b = mustBuild('[Id "b"]\n[Opening "Beta"]\n[Side "white"]\n\n1. e4 e5 2. Nf3 Nc6 *\n');
  const quiz = createQuiz({ openings: [a, b], index: buildPositionIndex([a, b]), rng: seededRng(1) });
  assert.throws(() => quiz.next(), (e) => e instanceof QuizError && e.code === 'no-question');
});

test('TC-12 continuations:false ends exactly where the name starts', () => {
  // The answer node's parent must not already carry the same name, unless the name
  // is an opening's root-level name (then the target is the node at minPly).
  const parentOf = (q) => {
    const o = openings.find((x) => x.id === q.answer.openingId);
    const walk = (n) => {
      for (const c of n.children) {
        if (c.id === q.answer.nodeId) return n;
        const r = walk(c);
        if (r) return r;
      }
      return null;
    };
    return { o, parent: walk(o.root) };
  };
  const continues = (q) => {
    const { o, parent } = parentOf(q);
    return q.answer.name !== o.name && parent.lineName === q.answer.name;
  };
  let extended = false;
  for (let seed = 0; seed < 200; seed++) {
    assert.equal(continues(make(seed, { continuations: false, advanced: true }).next()), false, `seed ${seed}`);
    assert.equal(continues(make(seed).next()), false, `core seed ${seed}`);
    if (continues(make(seed, { continuations: true, advanced: true }).next())) extended = true;
  }
  assert.ok(extended, 'continuations:true should sometimes extend');
});
