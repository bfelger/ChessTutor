// Spec: docs/specs/identifier.md
import { createPosition, positionKey } from './chess-adapter.js';

/** Sort comparator: core first, then specific names, then opening order. */
function compareEntries(a, b) {
  if (a.level !== b.level) return a.level === 'core' ? -1 : 1;
  if (a.specific !== b.specific) return a.specific ? -1 : 1;
  return a.order - b.order;
}

export function buildPositionIndex(openings) {
  const index = new Map();
  openings.forEach((opening, order) => {
    const stack = [...opening.root.children];
    while (stack.length) {
      const node = stack.pop();
      const entry = {
        openingId: opening.id,
        nodeId: node.id,
        name: node.lineName,
        eco: opening.eco ?? null,
        ply: node.ply,
        level: node.level,
        order,
        specific: node.lineName !== opening.name,
      };
      const list = index.get(node.key);
      if (list) list.push(entry);
      else index.set(node.key, [entry]);
      for (const child of node.children) stack.push(child);
    }
  });
  for (const list of index.values()) list.sort(compareEntries);
  return index;
}

function match(index, keys) {
  for (let i = keys.length - 1; i >= 0; i--) {
    const entries = index.get(keys[i]);
    if (entries) return { i, entries };
  }
  return null;
}

function toIdentification(m, keys, continuations) {
  const best = m.entries[0];
  return {
    name: best.name,
    eco: best.eco,
    openingId: best.openingId,
    nodeId: best.nodeId,
    matchedPly: m.i + 1,
    exact: m.i === keys.length - 1,
    continuations,
  };
}

export function identifyKeys(index, keys) {
  const m = match(index, keys);
  return m ? toIdentification(m, keys, []) : null;
}

export function identifyMoves(index, moves, openings) {
  const pos = createPosition();
  const keys = [];
  for (const mv of moves) {
    if (!pos.move(mv)) return null;
    keys.push(positionKey(pos.fen()));
  }
  const m = match(index, keys);
  if (!m) return null;

  const byId = new Map(openings.map((o) => [o.id, o]));
  const nodes = new Map(); // `${openingId}\0${nodeId}` -> node, only for matched entries
  const wanted = new Set(m.entries.map((e) => `${e.openingId}\0${e.nodeId}`));
  for (const o of byId.values()) {
    const stack = [...o.root.children];
    while (stack.length) {
      const n = stack.pop();
      const k = `${o.id}\0${n.id}`;
      if (wanted.has(k)) nodes.set(k, n);
      for (const c of n.children) stack.push(c);
    }
  }

  const seen = new Set();
  const continuations = [];
  for (const e of m.entries) {
    const node = nodes.get(`${e.openingId}\0${e.nodeId}`);
    if (!node) continue;
    for (const child of node.children) {
      if (seen.has(child.uci)) continue;
      seen.add(child.uci);
      continuations.push({ san: child.san, uci: child.uci, name: child.lineName, level: child.level });
    }
  }
  return toIdentification(m, keys, continuations);
}

export function namesAt(index, key) {
  const list = index.get(key);
  if (!list) return [];
  return [...new Set(list.map((e) => e.name))];
}

export function findNameConflicts(openings) {
  const index = buildPositionIndex(openings);
  const out = [];
  openings.forEach((opening, order) => {
    const conflictsFor = (node) => {
      const others = [];
      const seen = new Set();
      for (const e of index.get(node.key) ?? []) {
        if (e.order >= order || e.name === node.lineName) continue;
        const k = `${e.openingId}\0${e.name}`;
        if (seen.has(k)) continue;
        seen.add(k);
        others.push({ openingId: e.openingId, name: e.name });
      }
      return others;
    };
    const visit = (node, parentHad) => {
      const others = conflictsFor(node);
      if (others.length && !parentHad) {
        out.push({
          openingId: opening.id,
          nodeId: node.id,
          ply: node.ply,
          san: node.san,
          loc: node.loc,
          name: node.lineName,
          others,
        });
      }
      for (const child of node.children) visit(child, others.length > 0);
    };
    for (const child of opening.root.children) visit(child, false);
  });
  return out;
}
