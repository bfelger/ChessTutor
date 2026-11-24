# ADR-0004: Testing with node:test for logic and Playwright for UI

**Status:** Accepted · **Date:** 2026-11-23

## Context
We want TDD without a build step and with as few dependencies as possible. Most of the
app's complexity is in logic that doesn't need the DOM: parsing, trees, identification,
trainer state machines, and spaced repetition.

## Decision
- **Unit tests use the built-in `node:test`** (Node ≥ 20) for everything in `src/core/`
  and for pure UI helpers (`src/ui/board/geometry.js`, router parsing). No dependencies.
- **Playwright** (the only dev dependency) for DOM behavior: board rendering, tap and
  drag input, and view flows. It runs two projects, **desktop** and **mobile**
  (Pixel 7 emulation with touch).
- Components get small **harness pages** (`tests/e2e/harness/*.html`) so each can be
  tested on its own before the full app exists.
- Keep views thin: anything decidable without the DOM goes into core, where it's cheap
  to TDD.

## Consequences
- No jsdom.
- Every spec has a *Test cases* section with IDs (TC-n), and test names repeat those IDs.

- **Amendment (T-021):** `@axe-core/playwright` is allowed as a second dev dependency, used only by the
  accessibility scan (TC-A8) in `tests/e2e/board.spec.js`.
