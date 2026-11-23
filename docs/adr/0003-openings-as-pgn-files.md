# ADR-0003: Openings are written as PGN files with a manifest

**Status:** Accepted · **Date:** 2026-11-23

## Context
Openings need to be added as "SAN lines with annotations and comments", and Advanced
mode needs variations. PGN already does all of this (`{comments}`, NAGs and `!?`
suffixes, `( variations )`), it's widely known, and lichess and chessbase export it.

## Decision
- One opening (one move tree) per `.pgn` file in `openings/`.
- Required custom headers: `Id`, `Opening`, `Side`. Optional: `ECO`.
- Metadata inside comments uses the lichess-style directive syntax
  (`[%name "..."]`, `[%level core|advanced]`, and later `[%cal]`/`[%csl]`).
- Main line = `core`. Variations = `advanced` unless `[%level core]` says otherwise.
- `openings/manifest.json` lists the files to load, since a static host can't list a
  directory.
- `npm run validate` replays every move and reports problems with line and column.

## Consequences
- We need our own PGN parser that keeps the tree (ADR-0002 explains why we don't use chess.js's).
- Progress is keyed by *position + move* rather than tree path, so editing a PGN
  doesn't wipe progress (`specs/progress.md`).

## Alternatives considered
JSON or YAML with move arrays: easier to parse, but much worse to write by hand and
not interoperable with other tools.
