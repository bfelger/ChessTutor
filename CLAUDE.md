# Chess Tutor — agent guide

A plain HTML/CSS/JS web app (ES modules, no build step) for learning chess openings:
identify them, learn them, and practice the right moves, on desktop and mobile.

## Start here (read nothing else first)

1. Open `docs/INDEX.md`. It sends you to the few files you need for your kind of work.
2. **Implementing a task?** Read `docs/tasks/T-xxx.md`, plus **only** the files in its
   *Context* list. If something important isn't there, stop and say what's missing.
   Don't go looking through the whole repo.

## Hard rules

1. **Docs first.** Specs in `docs/specs/` are the source of truth. If you change a
   behavior or an API, update its spec in the same change. If code and spec disagree,
   report it. Don't quietly pick one.
2. **Tests first.** Turn the spec's *Test cases* section into failing tests, then
   write the code that makes them pass.
3. **`src/core/**` is pure.** No DOM, `window`, `document`, `localStorage`, `fetch` or
   timers. Pass anything like that in as a parameter. Every core module must run under
   `node --test`.
4. **Direction of imports:** `src/ui/**` may import `src/core/**`; core never imports ui.
5. **Only `src/core/chess-adapter.js` imports `vendor/chess.js`.**
6. **No runtime dependencies and no build step.** The only dev dependency is Playwright.
7. Every source file starts with `// Spec: docs/specs/<name>.md`.
8. **Stay inside the task's *Files* list.** If you need to edit anything else, stop and say so.
9. Commit and mark the task `done` in `docs/tasks/INDEX.md` only when the task finished cleanly: all acceptance criteria met, tests pass, and no open questions, spec gaps or follow-ups. Otherwise leave the status as it is, don't commit, and report. Also mark any tasks whose dependencies are now all `done` as `ready`.
   instructions say to.

## Commands (available once T-001 is done)

| Command | What it does |
|---|---|
| `npm test` | Unit tests for core and UI helpers (`node --test`) |
| `npm run test:e2e` | Playwright browser tests (desktop + mobile) |
| `npm run validate` | Checks every opening in `openings/` and every game in `games/` is parseable and legal |
| `npm run analyze` | Lists doubtful moves, marks and claims in our content, using a local Stockfish (`STOCKFISH_PATH`) |
| `npm run guess-data` | Rewrites the answers for "Guess the move" (`games/guess-moves.json`) with the same Stockfish. Run it after adding a game or changing its moves |
| `npm run serve` | Static server at http://localhost:8080 (ES modules don't work over `file://`) |

Requires Node ≥ 20.
