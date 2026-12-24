# Docs index: what to read for which job

**Rule:** read the row that matches your job, and nothing more. Each file is short and
focused on one thing, so you shouldn't need to skim the rest.

## Routing table

| You are… | Read | Then |
|---|---|---|
| Implementing task T-xxx | `tasks/T-xxx.md` → its *Context* list | Follow `conventions.md#tdd-loop` |
| Picking the next task / planning | `tasks/INDEX.md` | |
| Writing a new task | `tasks/_TEMPLATE.md`, `conventions.md#writing-tasks`, `architecture.md#module-map` | Add a row to `tasks/INDEX.md` |
| Adding or editing an opening (content) | `specs/opening-format.md` | `npm run validate` |
| Adding or editing a famous game (content) | `specs/game-format.md` | `npm run validate` |
| Checking content with an engine (from T-032) | `specs/analysis.md` | `npm run analyze` |
| Changing a core module | `architecture.md#module-map` → that module's spec | |
| Changing UI / layout | `specs/app-shell.md`, `specs/ui-views.md`, and `specs/board-view.md` if it's board work | |
| Asking "why is it built like this?" | `adr/` (titles below) | |
| Confused by a term (ply, SAN, key…) | `glossary.md` | |
| Product questions ("should it do X?") | `vision.md` | |

## All documents

### Product and architecture
- `vision.md`: goals, user stories (US-1…US-9), and non-goals
- `architecture.md`: layers, directory layout, **module map** (module → spec → task → tests), data flow
- `conventions.md`: code style, TDD loop, definition of done, how to write tasks
- `glossary.md`: chess and project terms

### Specs (one per module or feature, each with its API and *Test cases*)
| Spec | Covers | Layer |
|---|---|---|
| `specs/opening-format.md` | The PGN authoring format and manifest (**for humans adding openings**) | data |
| `specs/chess-adapter.md` | Rules facade over chess.js; position keys | core |
| `specs/pgn-parser.md` | Tokenizer, parser, move-tree helpers | core |
| `specs/opening-builder.md` | Parsed tree → validated `Opening`; validate CLI | core |
| `specs/opening-repository.md` | Loading the manifest and openings | core |
| `specs/identifier.md` | Position index; naming the opening from moves | core |
| `specs/trainer.md` | Learn and Practice sessions (state machines) | core |
| `specs/quiz.md` | Questions for the Identify quiz | core |
| `specs/progress.md` | Storage wrapper, progress records, spaced repetition | core |
| `specs/game-format.md` | The PGN format and content rules for famous games (**for humans adding games**) | data |
| `specs/analysis.md` | Checking openings and games with a local Stockfish; `[%claim]` and `[%accept]` tags | tooling |
| `specs/game-builder.md` | Shared position tree; parsed game → validated `Game`; validate CLI | core |
| `specs/game-repository.md` | Shared content loader; loading the famous games | core |
| `specs/guess.md` | "Guess the move": session, answer data and the script that makes it | core, tooling |
| `specs/board-view.md` | Board rendering, move input, geometry helpers | ui |
| `specs/app-shell.md` | index.html, router, settings, layout, view lifecycle | ui |
| `specs/ui-views.md` | Home, Learn, Practice, Identify, Progress and Games screens | ui |

### Decisions (ADRs)
- `adr/0001-vanilla-esm-no-build.md`
- `adr/0002-chess-rules-via-vendored-chess-js.md`
- `adr/0003-openings-as-pgn-files.md`
- `adr/0004-testing-strategy.md`
- `adr/0005-local-storage-persistence.md`
- `adr/0006-famous-games-as-pgn-files.md`
- `adr/0007-stockfish-as-dev-tool.md`
- `adr/0008-github-pages-hosting.md`
- `adr/0009-precomputed-guess-answers.md`

### Tasks
- `tasks/INDEX.md`: the backlog, with status, dependencies and suggested model tier
- `tasks/_TEMPLATE.md`
