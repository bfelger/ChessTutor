# ADR-0005: Persistence in localStorage behind a storage interface

**Status:** Accepted · **Date:** 2026-11-23

## Context
There's no backend. Progress and settings are small (a few KB to a few hundred KB).

## Decision
- Core modules depend on a `Storage`-like interface `{getItem, setItem, removeItem}`.
- `src/core/storage.js` provides `createMemoryStorage()` (for tests) and
  `createSafeStorage(backing)`, which catches the quota and private-mode errors that
  `localStorage` can throw and falls back to memory.
- Keys are versioned: `chesstutor.v1.progress`, `chesstutor.v1.settings`.
- Progress can be exported and imported as JSON so it can move between devices by hand.

## Consequences
- Progress doesn't sync automatically between devices. IndexedDB can be added later
  behind the same interface if needed.
