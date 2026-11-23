// Spec: docs/specs/pgn-parser.md

export class PgnSyntaxError extends Error {
  constructor(message, line, col) {
    super(`${message} at ${line}:${col}`);
    this.name = 'PgnSyntaxError';
    this.line = line;
    this.col = col;
  }
}

const SAN_RE = /(?:O-O(?:-O)?|0-0(?:-0)?|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[NBRQ])?)[+#]?/y;

// Longest first, so "!!" is not read as "!" followed by "!".
const SUFFIX_NAGS = [['!!', '$3'], ['??', '$4'], ['!?', '$5'], ['?!', '$6'], ['!', '$1'], ['?', '$2']];

const RESULTS = ['1/2-1/2', '1-0', '0-1', '*'];

const isDigit = (c) => c >= '0' && c <= '9';
const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === '\v';

/**
 * @typedef {{type: string, value: string, line: number, col: number}} Token
 * @param {string} input
 * @returns {Token[]}
 */
export function tokenize(input) {
  const text = input.replace(/\r\n/g, '\n');
  const n = text.length;
  const tokens = [];
  let i = 0;
  let line = 1;
  let lineStart = 0; // index of the first character of the current line
  let sawMovetext = false;

  const col = () => i - lineStart + 1;
  const fail = (msg, atIndex = i, atLine = line, atLineStart = lineStart) => {
    throw new PgnSyntaxError(msg, atLine, atIndex - atLineStart + 1);
  };
  // Move i forward to j, keeping line bookkeeping in step.
  const advanceTo = (j) => {
    for (; i < j; i++) {
      if (text[i] === '\n') { line++; lineStart = i + 1; }
    }
  };
  const push = (type, value, tLine, tCol) => tokens.push({ type, value, line: tLine, col: tCol });

  while (i < n) {
    const c = text[i];

    if (isSpace(c)) { advanceTo(i + 1); continue; }

    if (c === '%' && i === lineStart) { // escape line
      let j = i;
      while (j < n && text[j] !== '\n') j++;
      advanceTo(j);
      continue;
    }

    const tLine = line;
    const tCol = col();

    if (c === '[') {
      if (sawMovetext) fail('Header after movetext');
      let j = i + 1;
      while (j < n && (text[j] === ' ' || text[j] === '\t')) j++;
      const nameStart = j;
      while (j < n && !isSpace(text[j]) && text[j] !== '"' && text[j] !== ']') j++;
      const name = text.slice(nameStart, j);
      if (!name) fail('Malformed header: missing name');
      while (j < n && (text[j] === ' ' || text[j] === '\t')) j++;
      if (text[j] !== '"') fail('Malformed header: expected "', j);
      j++;
      let value = '';
      for (;;) {
        if (j >= n || text[j] === '\n') fail('Unterminated header value');
        const ch = text[j];
        if (ch === '\\' && (text[j + 1] === '"' || text[j + 1] === '\\')) { value += text[j + 1]; j += 2; continue; }
        if (ch === '"') { j++; break; }
        value += ch;
        j++;
      }
      while (j < n && (text[j] === ' ' || text[j] === '\t')) j++;
      if (text[j] !== ']') fail('Malformed header: expected ]', j);
      push('header', JSON.stringify({ name, value }), tLine, tCol);
      advanceTo(j + 1);
      continue;
    }

    if (c === '{') {
      const end = text.indexOf('}', i + 1);
      if (end === -1) fail('Unterminated comment');
      push('comment', text.slice(i + 1, end).trim(), tLine, tCol);
      advanceTo(end + 1);
      continue;
    }

    if (c === ';') {
      let j = i + 1;
      while (j < n && text[j] !== '\n') j++;
      push('comment', text.slice(i + 1, j).trim(), tLine, tCol);
      advanceTo(j);
      continue;
    }

    if (c === '(' || c === ')') {
      sawMovetext = true;
      push(c === '(' ? 'open' : 'close', c, tLine, tCol);
      advanceTo(i + 1);
      continue;
    }

    if (c === '$') {
      let j = i + 1;
      while (j < n && isDigit(text[j])) j++;
      if (j === i + 1) fail('Expected digits after $');
      sawMovetext = true;
      push('nag', text.slice(i, j), tLine, tCol);
      advanceTo(j);
      continue;
    }

    const result = RESULTS.find((r) => text.startsWith(r, i));
    if (result) {
      sawMovetext = true;
      push('result', result, tLine, tCol);
      advanceTo(i + result.length);
      continue;
    }

    if (isDigit(c)) {
      // "0-0" castling starts with a digit too; try SAN when no dot follows the digits.
      let j = i;
      while (j < n && isDigit(text[j])) j++;
      if (text[j] === '.') {
        const digits = text.slice(i, j);
        while (text[j] === '.') j++;
        // "12. .." — further dots after whitespace belong to the same number.
        let k = j;
        while (k < n && (text[k] === ' ' || text[k] === '\t')) k++;
        if (k > j && text[k] === '.') {
          j = k;
          while (text[j] === '.') j++;
        }
        sawMovetext = true;
        push('move-number', digits, tLine, tCol);
        advanceTo(j);
        continue;
      }
    }

    SAN_RE.lastIndex = i;
    const m = SAN_RE.exec(text);
    if (m) {
      sawMovetext = true;
      push('san', m[0], tLine, tCol);
      let j = i + m[0].length;
      advanceTo(j);
      const suffix = SUFFIX_NAGS.find(([s]) => text.startsWith(s, j));
      if (suffix) {
        push('nag', suffix[1], line, col());
        advanceTo(j + suffix[0].length);
      }
      continue;
    }

    fail(`Unexpected character '${c}'`);
  }

  return tokens;
}
