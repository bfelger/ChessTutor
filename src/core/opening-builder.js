// Spec: docs/specs/opening-builder.md
import { createPosition, positionKey, START_FEN } from './chess-adapter.js';
import { parsePgn } from './pgn-parser.js';
import { PgnSyntaxError } from './pgn-tokenizer.js';

/** @typedef {import('./pgn-parser.js').MoveNode} MoveNode */

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Validate the Id / Opening / Side headers, pushing BuildErrors. */
function checkHeaders(headers, errors) {
  const need = (name, valid, hint) => {
    const value = headers[name];
    if (value === undefined) {
      errors.push({ code: 'missing-header', message: `Missing required header [${name}]` });
    } else if (!valid(value)) {
      errors.push({ code: 'bad-header', message: `Bad [${name}] header "${value}": ${hint}` });
    }
  };
  need('Id', (v) => ID_RE.test(v), 'use lowercase letters, digits and single hyphens');
  need('Opening', (v) => v.trim() !== '', 'must not be empty');
  need('Side', (v) => v === 'white' || v === 'black', 'expected "white" or "black"');
}

/** Copy a parsed node's own data (never its children) into a fresh object. */
const cloneOwn = (node) => {
  const { children, ...own } = node;
  return structuredClone(own);
};

/**
 * Turn a ParsedPgn into a validated Opening. Never mutates its input.
 * @param {import('./pgn-parser.js').ParsedPgn} parsed
 * @returns {{ok:true, opening:object} | {ok:false, errors:object[]}}
 */
export function buildOpening(parsed) {
  const errors = [];
  const headers = { ...parsed.headers };
  checkHeaders(headers, errors);
  const side = headers.Side === 'black' ? 'black' : 'white';

  const root = {
    ...cloneOwn(parsed.root),
    uci: '',
    from: '',
    to: '',
    fen: START_FEN,
    key: positionKey(START_FEN),
    keyBefore: '',
    level: 'core',
    lineName: headers.Opening ?? '',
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
        learnerMove: side === 'white' ? child.ply % 2 === 1 : child.ply % 2 === 0,
        children: [],
      };
      parent.children.push(node);
      addChildren(child, node);
    });
  };
  addChildren(parsed.root, root);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    opening: {
      id: headers.Id,
      name: headers.Opening,
      eco: headers.ECO ?? null,
      side,
      description: root.comments.join('\n\n'),
      headers,
      root,
    },
  };
}

/**
 * Parse then build. Syntax errors come back as a `syntax` BuildError.
 * @param {string} text
 */
export function buildOpeningFromText(text) {
  let parsed;
  try {
    parsed = parsePgn(text);
  } catch (err) {
    if (err instanceof PgnSyntaxError) {
      return { ok: false, errors: [{ code: 'syntax', message: err.message, line: err.line, col: err.col }] };
    }
    throw err;
  }
  return buildOpening(parsed);
}
