// Spec: docs/specs/pgn-parser.md

/** Depth-first, pre-order. Returning `false` from `visit` skips that node's children. */
export function walk(root, visit) {
  const go = (node, parent, depth) => {
    if (visit(node, parent, depth) === false) return;
    for (const child of node.children) go(child, node, depth + 1);
  };
  go(root, null, 0);
}

export function findById(root, id) {
  let node = root;
  if (id === '') return root;
  for (const part of id.split('.')) {
    if (!/^\d+$/.test(part)) return null;
    node = node.children[Number(part)];
    if (!node) return null;
  }
  return node;
}

/** Nodes from the first move down to `id` (root excluded); [] if not found. */
export function pathTo(root, id) {
  if (id === '') return [];
  const path = [];
  let node = root;
  for (const part of id.split('.')) {
    if (!/^\d+$/.test(part)) return [];
    node = node.children[Number(part)];
    if (!node) return [];
    path.push(node);
  }
  return path;
}

export function mainline(root) {
  const line = [];
  let node = root;
  while (node.children.length > 0) {
    node = node.children[0];
    line.push(node);
  }
  return line;
}

export function parentId(id) {
  if (id === '') return null;
  const i = id.lastIndexOf('.');
  return i === -1 ? '' : id.slice(0, i);
}
