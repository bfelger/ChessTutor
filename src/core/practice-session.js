// Spec: docs/specs/trainer.md

/** Children of `node` that are in play for the given mode. */
export function playableChildren(node, advanced) {
  return advanced ? node.children : node.children.filter((c) => c.level === 'core');
}
