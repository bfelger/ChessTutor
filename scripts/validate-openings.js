// Spec: docs/specs/opening-builder.md#cli
// Usage: node scripts/validate-openings.js [dir=openings]
import { readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { findNameConflicts } from '../src/core/identifier.js';
import { buildOpeningFromText } from '../src/core/opening-builder.js';

const dir = process.argv[2] ?? 'openings';
const manifestPath = join(dir, 'manifest.json');

if (!existsSync(manifestPath)) {
  console.error(`Cannot find ${manifestPath}. Create it (see docs/specs/opening-format.md) or pass a directory.`);
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (err) {
  console.error(`${manifestPath}: invalid JSON (${err.message})`);
  process.exit(1);
}
if (!Array.isArray(manifest?.openings)) {
  console.error(`${manifestPath}: expected an "openings" array`);
  process.exit(1);
}

let errorCount = 0;
const report = (file, line, col, code, message) => {
  console.log(`${file}:${line ?? 1}:${col ?? 1}  ${code}  ${message}`);
};
const fail = (...args) => {
  errorCount++;
  report(...args);
};

const built = []; // { opening, file }
const ids = new Map(); // Id -> first file that used it
for (const entry of manifest.openings) {
  const file = join(dir, entry.file ?? '');
  if (!entry.file || !existsSync(file)) {
    fail(file, 1, 1, 'missing-file', `File listed in the manifest does not exist`);
    continue;
  }
  const result = buildOpeningFromText(readFileSync(file, 'utf8'));
  if (!result.ok) {
    for (const e of result.errors) fail(file, e.line, e.col, e.code, e.message);
    continue;
  }
  const { id } = result.opening;
  built.push({ opening: result.opening, file });
  if (ids.has(id)) {
    fail(file, 1, 1, 'duplicate-id', `Id "${id}" is already used by ${ids.get(id)}`);
  } else {
    ids.set(id, file);
  }
  if (basename(entry.file) !== `${id}.pgn`) {
    report(file, 1, 1, 'warning', `File name should be ${id}.pgn`);
  }
}

const fileOf = new Map(built.map((b) => [b.opening.id, b.file]));
for (const c of findNameConflicts(built.map((b) => b.opening))) {
  const clauses = c.others.map((o) => `${o.openingId} calls this position "${o.name}"`).join('; ');
  report(
    fileOf.get(c.openingId),
    c.loc?.line,
    c.loc?.col,
    'warning',
    `"${c.name}" here, but ${clauses}. The quiz and Explorer will use only one name; give the shared moves the same [%name] in both files.`,
  );
}

console.log(`${manifest.openings.length} openings, ${errorCount} errors`);
process.exit(errorCount === 0 ? 0 : 1);
