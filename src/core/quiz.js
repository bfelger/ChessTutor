// Spec: docs/specs/quiz.md
import { identifyKeys, namesAt } from './identifier.js';

export class QuizError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'QuizError';
    this.code = code;
  }
}

const MAX_TRIES = 20;

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function shuffle(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createQuiz({
  openings,
  index,
  rng = Math.random,
  advanced = false,
  numChoices = 4,
  minPly = 3,
  continuations = advanced,
}) {
  const playable = (node) => advanced || node.level === 'core';

  const candidates = []; // { opening, path: PositionNode[] }
  const names = new Map(); // name -> { name, eco, firstMoves:Set, ecoLetters:Set }

  const noteName = (name, eco, firstUci) => {
    let e = names.get(name);
    if (!e) {
      e = { name, eco, firstMoves: new Set(), ecoLetters: new Set() };
      names.set(name, e);
    }
    e.firstMoves.add(firstUci);
    if (eco) e.ecoLetters.add(eco[0]);
  };

  for (const opening of openings) {
    const eco = opening.eco ?? null;
    const walk = (node, parentName, path) => {
      if (!playable(node)) return;
      const here = [...path, node];
      noteName(node.lineName, eco, here[0].uci);
      if (node.ply >= minPly && node.lineName !== parentName) {
        candidates.push({ opening, path: here });
      }
      for (const child of node.children) walk(child, node.lineName, here);
    };
    for (const child of opening.root.children) walk(child, opening.name, []);

    // Root-level name: a node at minPly (or the last node) on the mainline.
    const mainline = [];
    let n = opening.root.children[0];
    while (n && playable(n)) {
      mainline.push(n);
      n = n.children[0];
    }
    if (mainline.length) {
      const at = mainline.findIndex((m) => m.ply >= minPly);
      const end = at === -1 ? mainline.length - 1 : at;
      candidates.push({ opening, path: mainline.slice(0, end + 1) });
    }
  }

  const allNames = () =>
    [...names.values()]
      .map(({ name, eco }) => ({ name, eco }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  function buildQuestion() {
    const { opening, path: base } = pick(rng, candidates);
    const target = base[base.length - 1];
    const path = [...base];
    const extra = continuations ? Math.floor(rng() * 3) : 0;
    for (let i = 0; i < extra; i++) {
      const next = path[path.length - 1].children[0];
      if (!next || !playable(next) || next.lineName !== target.lineName) break;
      path.push(next);
    }
    const last = path[path.length - 1];
    const found = identifyKeys(index, path.map((p) => p.key));
    if (!found || found.name !== last.lineName) return null;

    const answer = {
      name: last.lineName,
      eco: opening.eco ?? null,
      openingId: opening.id,
      nodeId: last.id,
    };
    const first = path[0].uci;
    const letter = answer.eco ? answer.eco[0] : null;
    const valid = new Set(namesAt(index, last.key));
    valid.add(answer.name);
    const others = [...names.values()].filter((e) => !valid.has(e.name));
    if (others.length === 0) return null;
    const sameMove = others.filter((e) => e.firstMoves.has(first));
    const rest = others.filter((e) => !e.firstMoves.has(first));
    const sameEco = rest.filter((e) => letter && e.ecoLetters.has(letter));
    const anyOther = rest.filter((e) => !(letter && e.ecoLetters.has(letter)));
    const distractors = [...shuffle(rng, sameMove), ...shuffle(rng, sameEco), ...shuffle(rng, anyOther)]
      .slice(0, Math.max(2, numChoices) - 1)
      .map(({ name, eco }) => ({ name, eco }));
    const choices = shuffle(rng, [{ name: answer.name, eco: answer.eco }, ...distractors]);

    return {
      moves: path.map(({ san, uci, from, to }) => ({ san, uci, from, to })),
      answer,
      choices,
    };
  }

  return {
    next() {
      if (names.size < 2) throw new QuizError('not-enough-names', 'Need at least 2 distinct line names');
      for (let i = 0; i < MAX_TRIES; i++) {
        const q = buildQuestion();
        if (q) return q;
      }
      throw new QuizError('no-question', 'Could not generate an answerable question');
    },
    check: (question, choiceName) => choiceName === question.answer.name,
    allNames,
  };
}
