// Spec: docs/specs/ui-views.md#a11y-wiring
// Shared legal-move helpers for the views (replaces their private destsFor copies).
import { createPosition } from '../../core/chess-adapter.js';

/** Legal moves of `fen` as Map<from, to[]>. */
export function destsFor(fen) {
  const dests = new Map();
  for (const m of createPosition(fen).legalMoves()) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

/** Resolves SAN against `fen` to {from,to,promotion?}, or null when illegal. */
export function resolveSanAt(fen, san) {
  const m = createPosition(fen).move(san);
  if (!m) return null;
  return m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to };
}
