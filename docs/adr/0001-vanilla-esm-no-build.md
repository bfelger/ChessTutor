# ADR-0001: Plain ES modules, no build step, static hosting

**Status:** Accepted · **Date:** 2026-11-23

## Context
The goal is a learning tool written in "pure HTML, CSS and JS". It should be easy to
change, host anywhere, and simple for agents to work on without toolchain overhead.

## Decision
- Native ES modules loaded straight by `index.html` (`<script type="module">`).
- No bundler, transpiler, framework or runtime npm packages.
- `package.json` exists only for scripts and dev dependencies (Playwright).
- Serve statically: `scripts/serve.js` (a zero-dependency Node http server) locally, and
  any static host in production.

## Consequences
- No `file://` usage, because module imports and `fetch` need http(s).
- No TypeScript, so types are written as JSDoc.
- Modern browsers only (ES2022).
