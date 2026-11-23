# T-001 · Bootstrap tooling and skeleton

**Size:** S · **Model tier:** small · **Depends on:** — · **Stories:** —

## Goal
An empty but runnable project: `npm test`, `npm run serve` and `npm run test:e2e` all
work, and there's a placeholder page.

## Context (read only these)
- `CLAUDE.md`
- `docs/architecture.md#directory-layout`
- `docs/adr/0001-vanilla-esm-no-build.md`
- `docs/adr/0004-testing-strategy.md`

## Files
- **Create:**
  - `package.json`: `"type":"module"`, `"private":true`, `"engines":{"node":">=20"}`,
    scripts `test` = `node --test`, `test:e2e` = `playwright test`,
    `serve` = `node scripts/serve.js`, `validate` = `node scripts/validate-openings.js`
    (the script arrives in T-005; leave the entry in place). devDependency `@playwright/test`.
  - `scripts/serve.js`: a zero-dependency static server. `--port` (default 8080), serves
    the repo root, correct MIME types (`.js` → `text/javascript`, `.css`, `.html`,
    `.json`, `.svg`, `.pgn` → `text/plain; charset=utf-8`), 404s, and **rejects path
    traversal** (`..`). Requests for `/` serve `index.html`.
  - `playwright.config.js`: `testDir: 'tests/e2e'`, `webServer` runs `node scripts/serve.js --port 4173`,
    projects `desktop` (1280×800 Chrome) and `mobile` (`devices['Pixel 7']`).
  - `index.html`: placeholder with the viewport meta, `<main id="view">Chess Tutor</main>`, loads `src/app.js`.
  - `src/app.js`: `// Spec: docs/specs/app-shell.md`, sets `document.title`.
  - `styles/base.css`: an empty file with a `:root {}` placeholder.
  - `tests/helpers/rng.js`: `export function seededRng(seed)` (mulberry32), returns `() => [0,1)`.
  - `tests/core/smoke.test.js`: tests that `seededRng(1)` is deterministic and in range.
  - `tests/e2e/smoke.spec.js`: the page loads and `#view` is visible.
  - Empty dirs with `.gitkeep`: `src/core`, `src/ui/board`, `src/ui/views`, `vendor`, `assets/pieces`, `openings`, `tests/fixtures`.
- **Don't touch:** `docs/` (except the INDEX status, if instructed)

## Tests first
The smoke tests above.

## Acceptance criteria
- [ ] Node ≥ 20 is installed (**the current machine has v15.6, so upgrade to 22 LTS first**: `winget install OpenJS.NodeJS.LTS`)
- [ ] `npm install` then `npx playwright install chromium` work
- [ ] `npm test` passes the smoke test
- [ ] `npm run serve` serves the page; `curl localhost:8080/../package.json` doesn't escape the root
- [ ] `npm run test:e2e` passes in both projects

## Out of scope
Any app logic, real styling, and the validate script.

## Notes / gotchas
- With no arguments, `node --test` finds `**/*.test.js` and ignores `*.spec.js`. That's intended: Playwright owns `.spec.js`.
