# Spec: PGN tokenizer, parser, and tree helpers

**Files:** `src/core/pgn-tokenizer.js` (T-003), `src/core/pgn-parser.js` + `src/core/tree.js` (T-004)
**Tests:** `tests/core/pgn-tokenizer.test.js`, `pgn-parser.test.js`, `tree.test.js`
**Format reference:** `specs/opening-format.md` (what authors write)

## Purpose
Turn PGN text into a **purely syntactic** move tree. These modules know nothing about
chess rules; legality is checked later by `opening-builder`.

---

## Tokenizer (T-003)

```js
/** @typedef {{type:TokenType, value:string, line:number, col:number}} Token
 * TokenType = 'header' | 'comment' | 'move-number' | 'san' | 'nag' | 'open' | 'close' | 'result' */
export function tokenize(text: string): Token[];
export class PgnSyntaxError extends Error { line; col; }  // message includes "line:col"
```

Rules:
- `line` and `col` are 1-based and point at the token's first character.
- `header`: `[Name "Value"]`. The value is `{name, value}`, JSON-encoded in `value`, and
  `\"` and `\\` escapes are unescaped. Headers appear only before movetext.
- `comment`: `{...}` can span lines. `value` is the inner text, trimmed. Braces don't nest.
- `;` to end of line also gives a `comment` token.
- A line starting with `%` (column 1) is ignored.
- `move-number`: `12.`, `12...`, `12. ..`. Value is the digits only.
- `san`: anything matching `/^([NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](=?[NBRQ])?|O-O(-O)?|0-0(-0)?)[+#]?/`.
  If it's immediately followed by a suffix annotation (`!!`, `??`, `!?`, `?!`, `!`, `?`),
  that suffix is emitted as a separate `nag` token mapped to `$3 $4 $5 $6 $1 $2` respectively.
- `nag`: `$` plus digits. Value is the literal text, e.g. `"$14"`.
- `open` / `close`: `(` / `)`.
- `result`: `1-0`, `0-1`, `1/2-1/2`, `*`.
- Anything else throws `PgnSyntaxError` with its line and column.
- Line endings may be `\r\n` or `\n`.

Tokenizer test cases:
- **TC-T1** Headers: `[Opening "Italian Game"]` → header token `{name:'Opening', value:'Italian Game'}`.
- **TC-T2** An escaped quote in a header value is unescaped.
- **TC-T3** `1. e4 e5` → move-number, san, san.
- **TC-T4** `1...e5` (no space) → move-number, san.
- **TC-T5** `d5!` → san `d5`, nag `$1`; `Nf3!?` → san, nag `$5`; `Qh5??` → `$4`.
- **TC-T6** A multi-line `{ }` comment gives one comment token with the correct start line and column.
- **TC-T7** `; to end of line` gives a comment token.
- **TC-T8** `( 3... Nf6 )` → open, move-number, san, close.
- **TC-T9** Castling `O-O`, `O-O-O`, `0-0`, promotion `e8=Q+`, capture `exd5`.
- **TC-T10** `*` and `1-0` → result.
- **TC-T11** An unknown character `@` throws `PgnSyntaxError` that reports line and column.
- **TC-T12** CRLF input gives the same tokens as LF input.

---

## Parser (T-004)

```js
/** @typedef {Object} MoveNode
 * @property {string}   id          path of child indexes: "0", "0.0", "0.0.1"... root is ""
 * @property {string}   san         as written, with suffix annotations removed
 * @property {number}   ply         1 = White's first move; root = 0
 * @property {string[]} nags        e.g. ["$1"]
 * @property {string[]} comments    comments AFTER this move, directives stripped, trimmed, empty ones dropped
 * @property {string[]} preComments comments BEFORE this move (only at the start of a variation)
 * @property {Directives} directives merged from this move's comments
 * @property {{line:number,col:number}} loc  source position of the SAN token
 * @property {MoveNode[]} children  [0] = main continuation, [1..] = variations
 *
 * @typedef {{name?:string, level?:'core'|'advanced', arrows?:string[], highlights?:string[],
 *            raw?:Record<string,string>}} Directives
 *
 * @typedef {{headers:Record<string,string>, root:MoveNode, result:string|null}} ParsedPgn
 *   root: id "", san "", ply 0; root.comments = comments before the first move. */

export function parsePgn(text: string): ParsedPgn;   // throws PgnSyntaxError
```

Semantics:
- A `( … )` after move M holds **alternatives to M**: its first move becomes a sibling
  of M (appended to M's parent's `children`).
- Nested variations follow the same rule recursively.
- Move numbers are ignored.
- Directive syntax inside a comment is `[%key value]`. `name` strips quotes. `level`
  must be `core` or `advanced`, or it's a `PgnSyntaxError`. `cal`/`csl` split on commas
  into `arrows`/`highlights`. Unknown keys go into `raw`.
- After `result`, only whitespace is allowed. A second game is a `PgnSyntaxError`
  ("one game per file").
- An empty variation `()`, or `)` without a matching `(`, is a `PgnSyntaxError`.

Parser test cases (use `tests/fixtures/*.pgn`):
- **TC-P1** Headers are parsed into an object.
- **TC-P2** Mainline `1. e4 e5 2. Nf3` → root → e4 (id "0", ply 1) → e5 ("0.0", ply 2) → Nf3 ("0.0.0", ply 3).
- **TC-P3** A comment after a move goes to that move's `comments`.
- **TC-P4** A comment before the first move goes to `root.comments`.
- **TC-P5** `d5!` gives `san:'d5'`, `nags:['$1']`.
- **TC-P6** `2. Nf3 (2. Bc4 Nf6) 2... Nc6`: root.e4.e5 has children `[Nf3, Bc4]`; Bc4 has child Nf6; Nf3 has child Nc6.
- **TC-P7** Nested variations (a variation inside a variation) have correct parents and ids.
- **TC-P8** Two variations after the same move become children [1] and [2], in order.
- **TC-P9** `[%name "Two Knights"]` → `directives.name`, and the comment text has no directive.
- **TC-P10** `[%level core]` → `directives.level`; `[%level bogus]` throws.
- **TC-P11** `[%cal Ge2e4,Rd1d8]` → `directives.arrows = ['Ge2e4','Rd1d8']`.
- **TC-P12** A comment at the start of a variation → that variation's first move `preComments`.
- **TC-P13** Unbalanced parentheses throw with line and column.
- **TC-P14** A second game after the result throws.
- **TC-P15** `loc` of a move points at its SAN token.
- **TC-P16** The full example from `opening-format.md` parses without throwing (fixture `italian-sample.pgn`).

---

## Tree helpers (T-004) {#tree-helpers}

```js
export function walk(root, visit: (node, parent, depth) => void | false): void; // depth-first, pre-order; returning false skips that node's children
export function findById(root, id: string): MoveNode | null;
export function pathTo(root, id: string): MoveNode[];   // root excluded, target included; [] if not found
export function mainline(root): MoveNode[];             // follows children[0]
export function parentId(id: string): string | null;    // "0.0.1" → "0.0"; "0" → ""; "" → null
```

Tree test cases:
- **TC-H1** `walk` visits in pre-order; returning `false` skips children.
- **TC-H2** `findById` finds deep variation nodes and returns null for a missing id.
- **TC-H3** `pathTo` returns the SAN sequence of a variation.
- **TC-H4** `mainline` follows children[0] only.
- **TC-H5** `parentId` edge cases.

## Out of scope
Legality, FEN, line names and levels (inheritance happens in the builder), and multi-game PGNs.
