// Spec: docs/specs/game-builder.md
import { createPosition, positionKey, START_FEN } from './chess-adapter.js';
import { parsePgn } from './pgn-parser.js';
import { PgnSyntaxError } from './pgn-tokenizer.js';

/** @typedef {import('./pgn-parser.js').ParsedPgn} ParsedPgn */

export const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Copy a parsed node's own data (never its children) into a fresh object. */
const cloneOwn = (node) => {
  const { children, ...own } = node;
  return structuredClone(own);
};

/**
 * Replay every move of a parsed game into a tree of PositionNodes. Never mutates its input.
 * Illegal and duplicate moves are collected; their subtrees are skipped.
 * @param {ParsedPgn} parsed
 * @param {{side:'white'|'black'|null, lineName:string}} options side null: no learner moves
 * @returns {{root:object, errors:object[]}}
 */
export function buildPositionTree(parsed, { side, lineName }) {
  const errors = [];
  const root = {
    ...cloneOwn(parsed.root),
    uci: '',
    from: '',
    to: '',
    fen: START_FEN,
    key: positionKey(START_FEN),
    keyBefore: '',
    level: 'core',
    lineName,
    learnerMove: false,
    children: [],
  };

  const addChildren = (parsedParent, parent) => {
    const seen = new Set();
    parsedParent.children.forEach((child, index) => {
      const info = createPosition(parent.fen).move(child.san);
      if (!info) {
        errors.push({
          code: 'illegal-move',
          message: `Illegal move ${child.san} in position ${parent.fen}`,
          nodeId: child.id,
          san: child.san,
          line: child.loc.line,
          col: child.loc.col,
        });
        return; // skip this subtree, keep validating siblings
      }
      if (seen.has(info.san)) {
        errors.push({
          code: 'duplicate-move',
          message: `Duplicate sibling move ${info.san}`,
          nodeId: child.id,
          san: info.san,
          line: child.loc.line,
          col: child.loc.col,
        });
        return;
      }
      seen.add(info.san);

      const node = {
        ...cloneOwn(child),
        san: info.san,
        uci: info.uci,
        from: info.from,
        to: info.to,
        fen: info.fenAfter,
        key: positionKey(info.fenAfter),
        keyBefore: parent.key,
        level: child.directives.level ?? (index === 0 ? parent.level : 'advanced'),
        lineName: child.directives.name ?? parent.lineName,
        learnerMove: side !== null && child.ply % 2 === (side === 'white' ? 1 : 0),
        children: [],
      };
      parent.children.push(node);
      addChildren(child, node);
    });
  };
  addChildren(parsed.root, root);

  return { root, errors };
}

/**
 * Parse then build. Syntax errors come back as a `syntax` BuildError.
 * @template R
 * @param {string} text
 * @param {(parsed:ParsedPgn) => R} build
 * @returns {R | {ok:false, errors:object[]}}
 */
export function buildFromText(text, build) {
  let parsed;
  try {
    parsed = parsePgn(text);
  } catch (err) {
    if (err instanceof PgnSyntaxError) {
      return { ok: false, errors: [{ code: 'syntax', message: err.message, line: err.line, col: err.col }] };
    }
    throw err;
  }
  return build(parsed);
}
