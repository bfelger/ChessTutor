// Spec: docs/specs/game-builder.md
import { ID_RE, buildPositionTree, buildFromText } from './position-tree.js';

/** @typedef {import('./pgn-parser.js').ParsedPgn} ParsedPgn */

/**
 * @typedef {{id:string, title:string, white:string, black:string,
 *   event:string, site:string, date:string, year:number|null,
 *   result:'1-0'|'0-1'|'1/2-1/2', annotator:string,
 *   eco:string|null, openingName:string|null, openingId:string|null,
 *   orientation:'white'|'black', guessFrom:number, description:string,
 *   headers:Record<string,string>, root:object}} Game
 */

const DATE_RE = /^(\d{4}|\?{4})\.(\d{2}|\?\?)\.(\d{2}|\?\?)$/;
const RESULTS = ['1-0', '0-1', '1/2-1/2'];
const DEFAULT_GUESS_FROM = 6;

const notBlank = [(v) => v.trim() !== '', 'must not be empty'];
const kebabId = [(v) => ID_RE.test(v), 'use lowercase letters, digits and single hyphens'];

/** [name, [isValid, hint], required], in the order errors are reported. */
const HEADER_RULES = [
  ['Id', kebabId, true],
  ['Title', notBlank, true],
  ['White', notBlank, true],
  ['Black', notBlank, true],
  ['Event', notBlank, true],
  ['Site', notBlank, true],
  ['Date', [(v) => DATE_RE.test(v), 'expected YYYY.MM.DD, with ?? for unknown parts'], true],
  ['Result', [(v) => RESULTS.includes(v), 'expected "1-0", "0-1" or "1/2-1/2"'], true],
  ['Annotator', notBlank, true],
  ['OpeningId', kebabId, false],
  ['Orientation', [(v) => v === 'white' || v === 'black', 'expected "white" or "black"'], false],
  ['GuessFrom', [(v) => /^\d+$/.test(v) && Number(v) >= 1, 'expected a whole number from 1'], false],
];

/** Validate the headers, pushing BuildErrors. */
function checkHeaders(headers, errors) {
  for (const [name, [isValid, hint], required] of HEADER_RULES) {
    const value = headers[name];
    if (value === undefined) {
      if (required) errors.push({ code: 'missing-header', message: `Missing required header [${name}]` });
    } else if (!isValid(value)) {
      errors.push({ code: 'bad-header', message: `Bad [${name}] header "${value}": ${hint}` });
    }
  }
}

/**
 * Turn a ParsedPgn into a validated Game. Never mutates its input.
 * @param {ParsedPgn} parsed
 * @returns {{ok:true, game:Game} | {ok:false, errors:object[]}}
 */
export function buildGame(parsed) {
  const errors = [];
  const headers = { ...parsed.headers };
  checkHeaders(headers, errors);

  if (RESULTS.includes(headers.Result) && parsed.result !== headers.Result) {
    errors.push({
      code: 'result-mismatch',
      message: `The movetext must end with the [Result] header value "${headers.Result}"`,
    });
  }
  if (parsed.root.children.length === 0) {
    errors.push({ code: 'no-moves', message: 'The game has no moves' });
  }

  const { root, errors: moveErrors } = buildPositionTree(parsed, { side: null, lineName: '' });
  errors.push(...moveErrors);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    game: {
      id: headers.Id,
      title: headers.Title,
      white: headers.White,
      black: headers.Black,
      event: headers.Event,
      site: headers.Site,
      date: headers.Date,
      year: headers.Date.startsWith('?') ? null : Number(headers.Date.slice(0, 4)),
      result: headers.Result,
      annotator: headers.Annotator,
      eco: headers.ECO ?? null,
      openingName: headers.Opening ?? null,
      openingId: headers.OpeningId ?? null,
      orientation: headers.Orientation ?? 'white',
      guessFrom: Number(headers.GuessFrom ?? DEFAULT_GUESS_FROM),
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
export function buildGameFromText(text) {
  return buildFromText(text, buildGame);
}
