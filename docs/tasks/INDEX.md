# Task backlog

**This table is the only place task status is tracked.** Status values:
`todo` · `ready` (all dependencies are `done`) · `in-progress` · `review` · `done` · `blocked`.

Model tier: **small** = Haiku-class, **mid** = Sonnet-class, **large** = Opus-class
(see `conventions.md#writing-tasks`).

| ID | Title | Phase | Depends on | Tier | Status |
|---|---|---|---|---|---|
| [T-001](T-001-bootstrap.md) | Bootstrap tooling and skeleton | 0 Foundation | — | small | done |
| [T-002](T-002-chess-adapter.md) | Vendor chess.js and build the adapter | 0 Foundation | T-001 | small | done |
| [T-003](T-003-pgn-tokenizer.md) | PGN tokenizer | 1 Core | T-001 | mid | done |
| [T-004](T-004-pgn-parser.md) | PGN parser and tree helpers | 1 Core | T-003 | mid | done |
| [T-005](T-005-opening-builder.md) | Opening builder and validate CLI | 1 Core | T-002, T-004 | mid | done |
| [T-006](T-006-opening-repository.md) | Opening repository (manifest loader) | 1 Core | T-005 | small | done |
| [T-007](T-007-identifier.md) | Position index and identifier | 1 Core | T-005 | mid | done |
| [T-008](T-008-learn-session.md) | Learn session state machine | 1 Core | T-005 | mid | done |
| [T-009](T-009-practice-session.md) | Practice session state machine | 1 Core | T-008 | mid | done |
| [T-010](T-010-quiz.md) | Quiz generator | 1 Core | T-007 | mid | done |
| [T-011](T-011-progress.md) | Storage wrapper and progress/SRS | 1 Core | T-008 | mid | done |
| [T-012](T-012-seed-content.md) | Seed opening content (3 openings) | 1 Content | T-005 | large + human review | done |
| [T-013](T-013-board-view.md) | Board geometry and rendering | 2 UI | T-001 | mid | done |
| [T-014](T-014-board-input.md) | Board input: tap, drag, promotion | 2 UI | T-013 | large | done |
| [T-015](T-015-app-shell.md) | App shell: router, settings, layout, Home | 2 UI | T-006, T-011, T-013 | mid | done |
| [T-016](T-016-learn-view.md) | Learn view | 2 UI | T-008, T-015 | mid | done |
| [T-017](T-017-practice-view.md) | Practice view (core and advanced) | 2 UI | T-009, T-014, T-016 | large | done |
| [T-018](T-018-identify-view.md) | Identify view (quiz and explorer) | 2 UI | T-010, T-014, T-015 | mid | done |
| [T-019](T-019-progress-view.md) | Progress view (stats, export/import) | 2 UI | T-011, T-015 | small | done |
| [T-020](T-020-e2e-journeys.md) | End-to-end user journeys (desktop and mobile) | 3 Polish | T-016…T-019 | mid | done |
| [T-021](T-021-accessibility.md) | Accessibility: keyboard and SAN entry, ARIA | 3 Polish | T-014 | mid | done |
| [T-022](T-022-pwa-offline.md) | PWA / offline (optional) | 3 Polish | T-015 | small | done |
| [T-023](T-023-shared-position-names.md) | Shared positions: quiz distractors + validate warning | 4 Content tooling | T-005, T-007, T-010 | mid | done |
| [T-024](T-024-game-builder.md) | Shared position tree and game builder | 5 Famous games | T-005 | mid | done |
| [T-025](T-025-game-repository.md) | Shared content loader and game repository | 5 Famous games | T-006, T-024 | small | done |
| [T-026](T-026-validate-games.md) | Validate games CLI and the Opera Game | 5 Famous games | T-024 | small + human review | done |
| [T-027](T-027-line-player.md) | Extract the line player from the Learn view | 5 Famous games | T-016, T-021 | mid | done |
| [T-028](T-028-games-views.md) | Games list and game view | 5 Famous games | T-025, T-026, T-027 | mid | done |
| [T-029](T-029-game-opening-links.md) | Link games and openings | 5 Famous games | T-028 | small | done |
| [T-030](T-030-early-games.md) | Famous games, part 1 (1851–1910) | 5 Content | T-026 | large + human review | done |
| [T-031](T-031-modern-games.md) | Famous games, part 2 (1918–1999) | 5 Content | T-030 | large + human review | done |
| [T-032](T-032-engine-analysis.md) | Engine analysis tool (Stockfish) | 6 Content tooling | T-024, T-026 | large | done |
| [T-033](T-033-analyze-content.md) | First engine review of all content | 6 Content tooling | T-031, T-032 | large + human review | done |
| [T-034](T-034-guess-session.md) | Guess-the-move session and answer data | 7 Guess the move | T-025 | mid | done |
| [T-035](T-035-guess-data-script.md) | Script that prepares the guess answers | 7 Guess the move | T-032, T-034 | large | in-progress |
| [T-036](T-036-guess-view.md) | Guess-the-move screen | 7 Guess the move | T-028, T-034 | large | done |
| [T-037](T-037-guess-content.md) | Answer data and challenge notes for the ten games | 7 Guess the move | T-035, T-036 | large + human review | todo |

## Tracks that can run in parallel

```
Core:     T-001 ─┬─ T-002 ─┐
                 └─ T-003 ─ T-004 ─┴─ T-005 ─┬─ T-006
                                             ├─ T-007 ─ T-010
                                             ├─ T-008 ─┬─ T-009
                                             │         └─ T-011
                                             └─ T-012 (content)
Board UI: T-001 ─ T-013 ─ T-014
Views:    (T-006, T-011, T-013) ─ T-015 ─┬─ T-016 ─ T-017
                                         ├─ T-018
                                         └─ T-019        ─── T-020
```
Famous games (US-8):
```
T-024 ─┬─ T-025 ───────────┐
       └─ T-026 ─┬─────────┼─ T-028 ─ T-029
T-027 ───────────┼─────────┘
                 └─ T-030 ─ T-031 (content)
```
Guess the move (US-9): T-034, then T-035 and T-036 in parallel, then T-037 (content).

Up to three agents can work at once without touching the same files: one on the core
track, one on the board track, and one on content.

## Workflow for delegating a task
1. Pick a `ready` task and set it to `in-progress`.
2. Hand the implementer **only** the task file path (the `/do-task T-xxx` skill does this).
3. Review the diff against the acceptance criteria, run `npm test`, and set the status to `done`.
4. Mark tasks whose dependencies are now all `done` as `ready`.
5. If the implementer reported a gap in a spec, fix the spec **before** starting dependent tasks.
