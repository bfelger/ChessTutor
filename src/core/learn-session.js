// Spec: docs/specs/trainer.md
import { findById, pathTo } from './tree.js';
import { playableChildren } from './practice-session.js';

export function createLearnSession(opening, { advanced = false } = {}) {
  const root = opening.root;
  let adv = advanced;
  let node = root;

  const snapshot = () => {
    const kids = playableChildren(node, adv);
    return {
      node,
      fen: node.fen,
      lastMove: node === root ? null : { from: node.from, to: node.to },
      ply: node.ply,
      lineName: node.lineName,
      comments: [...node.comments],
      nags: [...node.nags],
      path: pathTo(root, node.id),
      branches: kids.map((c, index) => ({ index, san: c.san, level: c.level, lineName: c.lineName })),
      canPrev: node !== root,
      canNext: kids.length > 0,
    };
  };

  return {
    state: snapshot,
    next(branchIndex = 0) {
      const child = playableChildren(node, adv)[branchIndex];
      if (child) node = child;
      return snapshot();
    },
    prev() {
      if (node !== root) node = findById(root, node.id.includes('.') ? node.id.slice(0, node.id.lastIndexOf('.')) : '');
      return snapshot();
    },
    goTo(nodeId) {
      const target = typeof nodeId === 'string' ? findById(root, nodeId) : null;
      if (!target) throw new RangeError(`Unknown node id: ${nodeId}`);
      node = target;
      return snapshot();
    },
    toStart() {
      node = root;
      return snapshot();
    },
    toEnd() {
      for (let kids = playableChildren(node, adv); kids.length > 0; kids = playableChildren(node, adv)) node = kids[0];
      return snapshot();
    },
    setAdvanced(value) {
      adv = Boolean(value);
      if (!adv) {
        // Deepest ancestor (or self) whose whole path is core.
        let target = root;
        for (const n of pathTo(root, node.id)) {
          if (n.level !== 'core') break;
          target = n;
        }
        node = target;
      }
      return snapshot();
    },
  };
}
