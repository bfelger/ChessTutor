# ADR-0008: Host the app on GitHub Pages

**Status:** Accepted · **Date:** 2026-12-24

## Context
Installing the app on a phone and using it offline (US-6, `specs/pwa.md`) needs a public
HTTPS address. The app is static files with relative paths, and the repository is public.

## Decision
- Every push to `main` runs `.github/workflows/pages.yml`, which publishes to
  <https://bfelger.github.io/ChessTutor/>. It can also be started by hand.
- `npm test` and `npm run validate` must pass first. If they fail, the live site stays as it was.
- Only what the app needs is published: no docs, tests or scripts. **A new top-level file or
  folder that the app loads must be added to the workflow's copy step.**
- The published `sw.js` gets the commit as its `VERSION`, so every release reaches returning
  visitors. This is the only change made to any file, so there is still no build step (ADR-0001).

## Consequences
- Pushing to `main` releases the app, about a minute later.
- The Playwright tests don't run in the workflow, so run `npm run test:e2e` before pushing.
- Each release downloads the app files again (they are small). Openings and games refresh as usual.
- Progress is stored per address, so progress made on `localhost` doesn't appear on the
  live site. Use export and import on the Progress screen to move it.

## Alternatives considered
- **Publishing the `main` branch directly:** simpler, but it skips the tests, publishes
  everything, and relies on someone remembering to bump `VERSION`.
