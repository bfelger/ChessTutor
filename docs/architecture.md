# Architecture

## Layers

```
 ┌──────────────────────────── browser ────────────────────────────┐
 │ index.html + styles/*.css                                        │
 │ src/app.js  (wires everything; the only place that touches       │
 │              window, localStorage and fetch)                     │
 │   │                                                              │
 │   ├── src/ui/**     DOM: router, views, board view               │
 │   │      │ imports                                               │
 │   └── src/core/**   PURE logic. No DOM or I/O; dependencies are  │
 │          │          passed in. Unit-tested in Node.              │
 │          └── src/core/chess-adapter.js ── vendor/chess.js        │
 └──────────────────────────────────────────────────────────────────┘
   data: openings/manifest.json + openings/*.pgn, and the same in games/  (fetched at startup)
```

Dependency rules (see `CLAUDE.md`):
- core never imports ui
- only the adapter imports vendor
- side effects (fetch, storage, timers, randomness) are passed into core as parameters

## Directory layout

```
index.html                 app entry (served statically)
styles/                    base.css, board.css, views.css
src/
  app.js                   composition root
  core/                    pure modules (see module map)
  ui/
    router.js
    settings.js
    board/                 board-view.js, board-input.js, geometry.js
    views/                 home-, learn-, practice-, identify-, progress-, games-, game-view.js,
                           line-player.js (shared by Learn and Game)
vendor/chess.js            vendored rules library (ADR-0002)
assets/pieces/             piece SVGs + LICENSE
openings/                  manifest.json + *.pgn (content)
games/                     manifest.json + *.pgn (famous games, US-8)
scripts/                   serve.js, validate-openings.js, validate-games.js,
                           analyze.js + analysis/ (dev tool, needs Stockfish)
tests/
  core/*.test.js           node:test unit tests, one per core module
  ui/*.test.js             node:test tests for pure UI helpers (geometry, router parsing)
  fixtures/*.pgn           small, purpose-built PGNs for tests
  e2e/*.spec.js            Playwright (desktop + mobile projects)
  e2e/harness/*.html       pages that mount a single component for testing
docs/                      you are here
.github/workflows/         pages.yml: tests and publishes the app (ADR-0008)
```

## Module map

There's one row per module. A task's *Context* list is mostly taken from this table.

| Module | File | Spec | Task | Tests |
|---|---|---|---|---|
| Chess adapter | `src/core/chess-adapter.js` | `specs/chess-adapter.md` | T-002 | `tests/core/chess-adapter.test.js` |
| PGN tokenizer | `src/core/pgn-tokenizer.js` | `specs/pgn-parser.md` | T-003 | `tests/core/pgn-tokenizer.test.js` |
| PGN parser | `src/core/pgn-parser.js` | `specs/pgn-parser.md` | T-004 | `tests/core/pgn-parser.test.js` |
| Tree helpers | `src/core/tree.js` | `specs/pgn-parser.md#tree-helpers` | T-004 | `tests/core/tree.test.js` |
| Opening builder | `src/core/opening-builder.js` | `specs/opening-builder.md` | T-005 | `tests/core/opening-builder.test.js` |
| Validate CLI | `scripts/validate-openings.js` | `specs/opening-builder.md#cli` | T-005 | (run against fixtures) |
| Repository | `src/core/opening-repository.js` | `specs/opening-repository.md` | T-006 | `tests/core/opening-repository.test.js` |
| Identifier | `src/core/identifier.js` | `specs/identifier.md` | T-007 | `tests/core/identifier.test.js` |
| Learn session | `src/core/learn-session.js` | `specs/trainer.md#learn-session` | T-008 | `tests/core/learn-session.test.js` |
| Practice session | `src/core/practice-session.js` | `specs/trainer.md#practice-session` | T-009 | `tests/core/practice-session.test.js` |
| Quiz | `src/core/quiz.js` | `specs/quiz.md` | T-010 | `tests/core/quiz.test.js` |
| Storage + progress | `src/core/storage.js`, `src/core/progress.js` | `specs/progress.md` | T-011 | `tests/core/progress.test.js` |
| Board geometry | `src/ui/board/geometry.js` | `specs/board-view.md#geometry` | T-013 | `tests/ui/geometry.test.js` |
| Board view | `src/ui/board/board-view.js` | `specs/board-view.md` | T-013 | `tests/e2e/board.spec.js` |
| Board input | `src/ui/board/board-input.js` | `specs/board-view.md#input` | T-014 | `tests/e2e/board.spec.js` |
| Router / settings / shell | `src/ui/router.js`, `src/ui/settings.js`, `src/ui/dom.js`, `src/app.js`, `index.html` | `specs/app-shell.md` | T-015 | `tests/ui/router.test.js`, `tests/ui/settings.test.js`, `tests/e2e/shell.spec.js` |
| NAG symbols | `src/ui/nag.js` | `specs/ui-views.md#learn` | T-016 | `tests/ui/nag.test.js` |
| Views | `src/ui/views/*.js` | `specs/ui-views.md` | T-016–T-019 | `tests/e2e/*.spec.js` |
| Position tree | `src/core/position-tree.js` | `specs/game-builder.md#position-tree` | T-024 | `tests/core/position-tree.test.js` |
| Game builder | `src/core/game-builder.js` | `specs/game-builder.md` | T-024 | `tests/core/game-builder.test.js` |
| Content loader | `src/core/content-loader.js` | `specs/game-repository.md#content-loader` | T-025 | `tests/core/content-loader.test.js` |
| Game repository | `src/core/game-repository.js` | `specs/game-repository.md` | T-025 | `tests/core/game-repository.test.js` |
| Guess session + data | `src/core/guess-session.js`, `src/core/guess-data.js` | `specs/guess.md` | T-034 | `tests/core/guess-session.test.js`, `tests/core/guess-data.test.js` |
| Guess-data CLI | `scripts/guess-data.js`, `scripts/analysis/guess-moves.js` | `specs/guess.md#cli` | T-035 | `tests/scripts/guess-moves.test.js`, `tests/scripts/guess-data.test.js` |
| Guess view | `src/ui/views/guess-view.js` | `specs/ui-views.md#guess` | T-036 | `tests/e2e/guess.spec.js` |
| Validate games CLI | `scripts/validate-games.js` | `specs/game-builder.md#cli` | T-026 | `tests/core/validate-games.test.js` |
| Engine analysis | `scripts/analyze.js`, `scripts/analysis/*.js` | `specs/analysis.md` | T-032 | `tests/scripts/*.test.js` |
| Line player | `src/ui/views/line-player.js` | `specs/ui-views.md#line-player` | T-027 | `tests/e2e/learn.spec.js`, `games.spec.js` |
| Games views | `src/ui/views/games-view.js`, `game-view.js` | `specs/ui-views.md#games` | T-028, T-029 | `tests/e2e/games.spec.js` |

Modules from T-024 on exist only once their task is `done` (`tasks/INDEX.md`).

## Shared data shapes

Their full definitions are in the specs. This is the summary.

- `ParsedPgn { headers, root: MoveNode }`: syntax only (pgn-parser)
- `Opening { id, name, eco, side, description, root: PositionNode }`: validated and enriched (opening-builder)
- `Game { id, title, white, black, year, result, openingId, …, root: PositionNode }`: validated famous game (game-builder)
- `PositionNode`: a MoveNode plus `fen`, `key`, `keyBefore`, `uci`, `from`, `to`, `level`, `lineName`, `learnerMove` (opening-builder)
- `MoveInfo { san, uci, from, to, piece, color, promotion?, captured?, fenAfter }` (chess-adapter)

## Startup data flow

```
app.js → repository.loadAll(fetchText) → parsePgn → buildOpening → Opening[]
       → identifier.buildPositionIndex(openings)
app.js → games.loadAll(fetchText) → parsePgn → buildGame → Game[]   (in parallel; never blocks startup; T-028)
       → progress = createProgressStore(safeLocalStorage())
       → router.start() → view.mount(container, ctx)
ctx = { repo, index, progress, settings, router, games, gameErrors }
```

## Runtime constraints

- ES modules and `fetch` don't work over `file://`, so always use `npm run serve`
  (or any static host, such as GitHub Pages).
- Target browsers: current Chrome, Safari (iOS 16 and later), Firefox and Edge. No
  transpiling, so ES2022 is fine.
