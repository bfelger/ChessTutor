# ADR-0006: Famous games are a curated set of PGN files with original notes

**Status:** Accepted · **Date:** 2026-12-24

## Context
US-8 adds historical over-the-board games to explore, with commentary. Game scores are
easy to find as PGN and are generally treated as facts. Annotations are different: they
are creative work, and most published ones are under copyright. We also have a parser,
a rules adapter, a Learn session and a board that already handle annotated PGN trees.

## Decision
- Games live in `games/`, one game per `.pgn` file, listed in `games/manifest.json`.
  They're separate from `openings/` because they need different headers and must never
  feed Identify, Practice or Progress.
- The set is **small and hand-picked**. It is not a game database.
- Notes are **original prose**. Public-domain annotations may be used only with a credit
  in the required `Annotator` header. Rules: `specs/game-format.md#content-rules`.
- A `Game` has the same `root: PositionNode` tree as an `Opening`, so the Learn session
  steps through it unchanged.
- Broken or missing game content never stops the app from starting.

## Consequences
- The tree-building code moves out of `opening-builder` into a shared module, and the
  loading code moves out of `opening-repository` in the same way.
- Each game costs real writing and human review, which keeps the set small.

## Alternatives considered
- **Put games in `openings/` with a flag:** every opening consumer would need to filter them out.
- **Fetch games from an online service at runtime:** needs a network connection, ties us to
  someone else's terms, and doesn't solve the commentary problem.
- **Import a large PGN collection:** no commentary, unclear terms, and a non-goal in `vision.md`.
