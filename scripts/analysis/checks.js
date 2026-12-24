// Spec: docs/specs/analysis.md#checks
import { createPosition } from '../../src/core/chess-adapter.js';
import { walk } from '../../src/core/tree.js';

/** @typedef {{cp:number} | {mate:number}} Score  From White's point of view. */
/** @typedef {Score | {over:'checkmate'|'stalemate'}} Entry */
/** @typedef {{file:string, line:number, col:number, code:string, message:string, nodeId:string}} Finding */

const LOSS = { learner: 10, opponent: 15, game: 15 };
const KIND_LOSS = 5; // a "!" or "!!" may lose less than this
const DUBIOUS_LOSS = 15; // a "?!" may lose less than this
const HARSH_LOSS = 5; // a "?" or "??" must lose at least this
const BAD_LINE = 35;
const BETTER_CP = 60;
const WINS_CP = 250;

const MARKS = { $1: '!', $2: '?', $3: '!!', $4: '??', $5: '!?', $6: '?!' };
const SAN = /^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|(?:[a-h]x)?[a-h][1-8](?:=?[QRBN])?|O-O(?:-O)?|0-0(?:-0)?)[+#]?$/;

/** White's chances, 0–100. */
export function winPercent(score) {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}

const turnOf = (fen) => fen.split(' ')[1];
const other = (color) => (color === 'w' ? 'b' : 'w');
const colorName = (color) => (color === 'w' ? 'White' : 'Black');
const rootOf = (item) => (item.kind === 'opening' ? item.opening : item.game).root;

/** Win percent of an entry for `color`; `fen` is the entry's position. */
function chances(entry, fen, color) {
  if (entry.over === 'stalemate') return 50;
  if (entry.over === 'checkmate') return turnOf(fen) === color ? 0 : 100;
  const white = winPercent(entry);
  return color === 'w' ? white : 100 - white;
}

function formatEntry(entry) {
  if (entry.over) return entry.over;
  if ('mate' in entry) return `#${entry.mate}`;
  const pawns = (entry.cp / 100).toFixed(2);
  if (Number(pawns) === 0) return '0.00';
  return entry.cp > 0 ? `+${pawns}` : pawns;
}

/** The position if the side to move passed, or null if it's in check and can't. */
function passedFen(fen) {
  if (createPosition(fen).isCheck()) return null;
  const fields = fen.split(' ');
  fields[1] = other(fields[1]);
  fields[3] = '-';
  return fields.join(' ');
}

/** @returns parsed claim, or null if it isn't one we know */
function parseClaim(text) {
  if (text === 'equal') return { type: 'equal' };
  let m = /^(white|black)-(better|wins|mates)(?:-([1-9]\d*))?$/.exec(text);
  if (m && (m[3] === undefined || m[2] === 'mates')) {
    return { type: m[2], color: m[1][0], within: m[3] ? Number(m[3]) : Infinity };
  }
  m = /^threatens-mate-([1-9]\d*)$/.exec(text);
  if (m) return { type: 'threatens-mate', within: Number(m[1]) };
  m = /^threatens-(.+)$/.exec(text);
  if (m && SAN.test(m[1])) return { type: 'threatens-san', san: m[1] };
  return null;
}

function claimsOf(node) {
  // Tags belong to moves; checkItem reports any on the root.
  const raw = node.id === '' ? undefined : node.directives.raw?.claim;
  if (raw === undefined) return [];
  return raw.split(',').map((part) => ({ text: part.trim(), claim: parseClaim(part.trim()) }));
}

/** 'none', 'empty' (no reason, so it has no effect) or 'given' */
function acceptOf(node) {
  const raw = node.directives.raw?.accept;
  if (raw === undefined) return 'none';
  return raw.trim().replace(/^"(.*)"$/s, '$1').trim() === '' ? 'empty' : 'given';
}

/** Tags without a value. The parser doesn't read these, so they stay in the text. */
function emptyTagsOf(node) {
  return [...node.preComments, ...node.comments].flatMap((text) => text.match(/\[%(?:claim|accept)\b[^\]]*\]/g) ?? []);
}

/** Every FEN that checkItem will look up, each once, "passed" positions included. */
export function positionsNeeded(item) {
  const fens = new Set();
  walk(rootOf(item), (node) => {
    fens.add(node.fen);
    for (const { claim } of claimsOf(node)) {
      if (claim?.type !== 'threatens-mate') continue;
      const fen = passedFen(node.fen);
      if (fen !== null) fens.add(fen);
    }
  });
  return [...fens];
}

function scoreClaimHolds(claim, entry, fen) {
  if (claim.type === 'equal') {
    return entry.over === 'stalemate' || ('cp' in entry && Math.abs(entry.cp) <= BETTER_CP);
  }
  if (entry.over) return entry.over === 'checkmate' && turnOf(fen) !== claim.color;
  const sign = claim.color === 'w' ? 1 : -1;
  if ('mate' in entry) return entry.mate * sign > 0 && Math.abs(entry.mate) <= claim.within;
  if (claim.type === 'better') return entry.cp * sign >= BETTER_CP;
  if (claim.type === 'wins') return entry.cp * sign >= WINS_CP;
  return false;
}

function threatHolds(san, passed) {
  const position = createPosition(passed);
  const move = position.move(san);
  if (move === null) return { ok: false, why: 'that move would not be legal' };
  // The adapter is lenient about "x"; a claim that names a capture means one.
  if (san.includes('x') && !move.captured) return { ok: false, why: 'that move would not be a capture' };
  if (san.endsWith('#') && !move.san.endsWith('#')) return { ok: false, why: 'that move would not be mate' };
  return { ok: true };
}

/** @returns {{code:string, message:string} | null} */
function checkClaim({ text, claim }, node, label, lookup) {
  if (claim === null) return { code: 'bad-claim', message: `${label}: unknown claim "${text}"` };
  const entry = lookup(node.fen);
  const isFalse = (detail) => ({ code: 'false-claim', message: `${label}: "${text}" does not hold; ${detail}` });

  if (!claim.type.startsWith('threatens')) {
    return scoreClaimHolds(claim, entry, node.fen) ? null : isFalse(`the engine says ${formatEntry(entry)}`);
  }
  const passed = passedFen(node.fen);
  const opponent = turnOf(node.fen);
  if (passed === null) {
    return { code: 'bad-claim', message: `${label}: "${text}" can't be checked; ${colorName(opponent)} is in check and can't pass` };
  }
  if (claim.type === 'threatens-san') {
    const { ok, why } = threatHolds(claim.san, passed);
    return ok ? null : isFalse(`if ${colorName(opponent)} passed, ${why} (the engine says ${formatEntry(entry)} now)`);
  }
  const threat = lookup(passed);
  const holds = scoreClaimHolds({ type: 'mates', color: other(opponent), within: claim.within }, threat, passed);
  return holds ? null : isFalse(`if ${colorName(opponent)} passed, the engine says ${formatEntry(threat)}`);
}

function lossFinding(node, marks, loss, item) {
  if (marks.includes('?') || marks.includes('??') || marks.includes('?!')) return false;
  if (item.kind === 'game') return loss >= LOSS.game;
  return loss >= (node.learnerMove ? LOSS.learner : LOSS.opponent);
}

/** @returns {Finding[]} in file order */
export function checkItem(item, evals) {
  const findings = [];
  const learner = item.kind === 'opening' ? item.opening.side[0] : null;
  const lookup = (fen) => {
    const entry = evals.get(fen);
    if (entry === undefined) throw new Error(`No evaluation for ${fen}`);
    return entry;
  };

  // `lineSettled`: a bad-line was already reported above, or the line was accepted.
  const visit = (node, parent, lineSettled) => {
    const mover = turnOf(parent.fen);
    const before = lookup(parent.fen);
    const after = lookup(node.fen);
    const loss = Math.max(0, chances(before, parent.fen, mover) - chances(after, node.fen, mover));
    const marks = node.nags.map((nag) => MARKS[nag]).filter(Boolean);
    const moveNumber = parent.fen.split(' ')[5];
    const label = `${moveNumber}${mover === 'w' ? '.' : '...'}${node.san}${marks.join('')}`;
    const change = `loses ${loss.toFixed(1)} points (${formatEntry(before)} to ${formatEntry(after)})`;
    const add = (code, message) =>
      findings.push({ file: item.file, line: node.loc.line, col: node.loc.col, code, message, nodeId: node.id });
    const accept = acceptOf(node);
    const settled = lineSettled || accept === 'given';

    if (accept !== 'given' && !marks.includes('!?')) {
      const praised = marks.includes('!') || marks.includes('!!');
      if ((praised && loss >= KIND_LOSS) || (marks.includes('?!') && loss >= DUBIOUS_LOSS)) {
        add('mark-too-kind', `${label} ${change}`);
      } else if (lossFinding(node, marks, loss, item)) {
        add('loss', `${label} ${change}`);
      }
      if ((marks.includes('?') || marks.includes('??')) && loss < HARSH_LOSS) {
        add('mark-too-harsh', `${label} ${change}`);
      }
    }
    const share = learner === null ? 100 : chances(after, node.fen, learner);
    const badLine = !settled && share < BAD_LINE;
    if (badLine) {
      add('bad-line', `${label} leaves the learner (${colorName(learner)}) a ${share.toFixed(1)}% win chance; it ${change}`);
    }
    for (const claim of claimsOf(node)) {
      const problem = checkClaim(claim, node, label, lookup);
      if (problem) add(problem.code, problem.message);
    }
    if (accept === 'empty') add('bad-claim', `${label}: [%accept] needs a reason`);
    for (const tag of emptyTagsOf(node)) add('bad-claim', `${label}: ${tag} is empty`);
    for (const child of node.children) visit(child, node, settled || badLine);
  };

  const root = rootOf(item);
  const misplaced = ['claim', 'accept'].filter((tag) => root.directives.raw?.[tag] !== undefined).map((tag) => `[%${tag}]`);
  for (const tag of [...misplaced, ...emptyTagsOf(root)]) {
    const message = `${tag} comes before the first move; tags belong after a move`;
    findings.push({ file: item.file, line: root.loc.line, col: root.loc.col, code: 'bad-claim', message, nodeId: root.id });
  }
  for (const child of root.children) visit(child, root, false);
  // The tree lists the main line first, but a variation is written before the rest of it.
  return findings.sort((a, b) => a.line - b.line || a.col - b.col);
}
