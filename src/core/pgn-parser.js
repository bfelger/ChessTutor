// Spec: docs/specs/pgn-parser.md
import { tokenize, PgnSyntaxError } from './pgn-tokenizer.js';

const DIRECTIVE_RE = /\[%(\w+)\s+([^\]]*)\]/g;

function makeNode(id, san, ply, loc) {
  return { id, san, ply, nags: [], comments: [], preComments: [], directives: {}, loc, children: [] };
}

const splitList = (v) => v.split(',').map((s) => s.trim()).filter(Boolean);

function applyDirective(directives, key, rawValue, tok) {
  const value = rawValue.trim();
  switch (key) {
    case 'name':
      directives.name = value.replace(/^"(.*)"$/s, '$1');
      break;
    case 'level':
      if (value !== 'core' && value !== 'advanced') {
        throw new PgnSyntaxError(`Invalid level '${value}' (expected core or advanced)`, tok.line, tok.col);
      }
      directives.level = value;
      break;
    case 'cal':
      directives.arrows = splitList(value);
      break;
    case 'csl':
      directives.highlights = splitList(value);
      break;
    default:
      (directives.raw ??= {})[key] = value;
  }
}

/** Split a comment token into plain text and directives. */
function readComment(tok) {
  const directives = {};
  const text = tok.value
    .replace(DIRECTIVE_RE, (_, key, value) => {
      applyDirective(directives, key, value, tok);
      return '';
    })
    .trim();
  return { text, directives };
}

/**
 * @param {string} text
 * @returns {{headers: Record<string,string>, root: object, result: string|null}}
 */
export function parsePgn(text) {
  const tokens = tokenize(text);
  const headers = {};
  const root = makeNode('', '', 0, { line: 1, col: 1 });
  let result = null;

  // Each frame is one line of play. `last` is the move the next move extends;
  // `prev` is the node before `last` (the parent of the move a "(" gives alternatives to).
  const base = { prev: null, last: root, pre: [], preDirectives: {}, open: null };
  const stack = [base];
  const top = () => stack[stack.length - 1];

  const addChild = (frame, tok) => {
    const parent = frame.last;
    const id = parent.id === '' ? String(parent.children.length) : `${parent.id}.${parent.children.length}`;
    const node = makeNode(id, tok.value, parent.ply + 1, { line: tok.line, col: tok.col });
    parent.children.push(node);
    node.preComments = frame.pre;
    Object.assign(node.directives, frame.preDirectives);
    frame.pre = [];
    frame.preDirectives = {};
    frame.prev = parent;
    frame.last = node;
    return node;
  };

  for (const tok of tokens) {
    if (result !== null) {
      throw new PgnSyntaxError('Unexpected content after result (one game per file)', tok.line, tok.col);
    }
    const frame = top();
    switch (tok.type) {
      case 'header': {
        const { name, value } = JSON.parse(tok.value);
        headers[name] = value;
        break;
      }
      case 'move-number':
        break;
      case 'san':
        addChild(frame, tok);
        break;
      case 'nag':
        if (frame.last === root) throw new PgnSyntaxError('NAG before any move', tok.line, tok.col);
        frame.last.nags.push(tok.value);
        break;
      case 'comment': {
        const { text: body, directives } = readComment(tok);
        if (frame.last === root || (frame.prev === null && stack.length > 1)) {
          // Before the first move of the file, or of a variation.
          if (frame.last === root && stack.length === 1) {
            if (body) root.comments.push(body);
            Object.assign(root.directives, directives);
          } else {
            if (body) frame.pre.push(body);
            Object.assign(frame.preDirectives, directives);
          }
        } else {
          if (body) frame.last.comments.push(body);
          Object.assign(frame.last.directives, directives);
        }
        break;
      }
      case 'open':
        if (frame.prev === null) {
          throw new PgnSyntaxError('Variation must follow a move', tok.line, tok.col);
        }
        stack.push({ prev: null, last: frame.prev, pre: [], preDirectives: {}, open: tok, moved: false });
        break;
      case 'close':
        if (stack.length === 1) throw new PgnSyntaxError("Unmatched ')'", tok.line, tok.col);
        if (frame.prev === null) throw new PgnSyntaxError('Empty variation', tok.line, tok.col);
        stack.pop();
        break;
      case 'result':
        if (stack.length > 1) throw new PgnSyntaxError('Result inside a variation', tok.line, tok.col);
        result = tok.value;
        break;
      default:
        throw new PgnSyntaxError(`Unexpected token '${tok.type}'`, tok.line, tok.col);
    }
  }

  if (stack.length > 1) {
    const { open } = top();
    throw new PgnSyntaxError("Unclosed '('", open.line, open.col);
  }
  return { headers, root, result };
}
