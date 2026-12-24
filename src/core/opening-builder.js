// Spec: docs/specs/opening-builder.md
import { ID_RE, buildPositionTree, buildFromText } from './position-tree.js';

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

  const { root, errors: moveErrors } = buildPositionTree(parsed, { side, lineName: headers.Opening ?? '' });
  errors.push(...moveErrors);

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
  return buildFromText(text, buildOpening);
}
