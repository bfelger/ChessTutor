// Spec: docs/specs/trainer.md
import { createPosition } from './chess-adapter.js';
import { pathTo } from './tree.js';

/** Children of `node` that are in play for the given mode. */
export function playableChildren(node, advanced) {
  return advanced ? node.children : node.children.filter((c) => c.level === 'core');
}

export class StateError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StateError';
  }
}

export function createPracticeSession(
  opening,
  {
    advanced = false,
    rng = Math.random,
    chooseReply = (candidates, ctx) => candidates[Math.floor(ctx.rng() * candidates.length)],
    maxWrongBeforeReveal = 3,
  } = {},
) {
  const root = opening.root;
  const learnerColor = opening.side === 'white' ? 'w' : 'b';
  let node;
  let wrongThisMove;
  let hintLevel;
  let attempted; // node ids that already produced an attempt
  let learnerMoves;
  let firstTryCorrect;
  let mistakes;

  const turnOf = (n) => n.fen.split(' ')[1];

  const statusOf = (n) => {
    if (playableChildren(n, advanced).length === 0) return 'complete';
    return turnOf(n) === learnerColor ? 'learner-to-move' : 'opponent-to-move';
  };

  const reset = () => {
    node = root;
    wrongThisMove = 0;
    hintLevel = 0;
    attempted = new Set();
    learnerMoves = 0;
    firstTryCorrect = 0;
    mistakes = 0;
  };
  reset();

  const snapshot = () => {
    const status = statusOf(node);
    return {
      status,
      node,
      fen: node.fen,
      lastMove: node === root ? null : { from: node.from, to: node.to },
      lineName: node.lineName,
      expected: status === 'learner-to-move' ? playableChildren(node, advanced) : [],
      wrongThisMove,
      hintLevel,
      path: pathTo(root, node.id),
    };
  };

  const advance = (child) => {
    node = child;
    wrongThisMove = 0;
    hintLevel = 0;
  };

  return {
    state: snapshot,

    submit(input) {
      if (statusOf(node) !== 'learner-to-move') throw new StateError('submit is only valid when learner-to-move');
      const expected = playableChildren(node, advanced);
      const expectedSan = expected.map((c) => c.san);
      const info = createPosition(node.fen).move(input);
      if (!info) return { verdict: 'illegal', expectedSan, revealed: false };

      const hit = expected.find((c) => c.uci === info.uci);
      if (hit) {
        const result = { verdict: 'correct', node: hit, expectedSan, revealed: false };
        if (!attempted.has(node.id)) {
          attempted.add(node.id);
          const correct = hintLevel === 0;
          if (correct) firstTryCorrect++;
          result.attempt = { moveKey: `${opening.id}|${node.key}|${expected[0].uci}`, correct };
        }
        learnerMoves++;
        advance(hit);
        return result;
      }

      if (node.children.some((c) => c.uci === info.uci)) {
        return { verdict: 'alternative', node: node.children.find((c) => c.uci === info.uci), expectedSan, revealed: false };
      }

      wrongThisMove++;
      mistakes++;
      let revealed = false;
      if (wrongThisMove >= maxWrongBeforeReveal) {
        revealed = true;
        hintLevel = 2;
      }
      const result = { verdict: 'wrong', expectedSan, revealed };
      if (!attempted.has(node.id)) {
        attempted.add(node.id);
        result.attempt = { moveKey: `${opening.id}|${node.key}|${expected[0].uci}`, correct: false };
      }
      return result;
    },

    playOpponent() {
      if (statusOf(node) !== 'opponent-to-move') throw new StateError('playOpponent is only valid when opponent-to-move');
      const candidates = playableChildren(node, advanced);
      const pick = chooseReply(candidates, { rng, node, opening });
      advance(pick);
      return pick;
    },

    hint() {
      if (statusOf(node) === 'learner-to-move' && hintLevel < 2) hintLevel++;
      return snapshot();
    },

    restart() {
      reset();
      return snapshot();
    },

    summary() {
      const path = pathTo(root, node.id);
      return {
        plies: path.length,
        learnerMoves,
        firstTryCorrect,
        mistakes,
        accuracy: learnerMoves === 0 ? 0 : firstTryCorrect / learnerMoves,
        lineNodeIds: path.map((n) => n.id),
      };
    },
  };
}
