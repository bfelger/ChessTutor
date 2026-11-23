# Spec: UI views

**Files:** `src/ui/views/{home,learn,practice,identify,progress}-view.js`, `styles/views.css`
**Lifecycle and layout:** `specs/app-shell.md` · **Board:** `specs/board-view.md`
Each section is one task. Views stay thin: all decisions come from core APIs.
Each view root carries `data-view="<name>"` for tests.

---

## Home (T-015) {#home}
```
┌ Chess Tutor          Openings · Identify · Progress   [Advanced ◯] ┐
│ As White                                                          │
│ ┌──────────────────────────────┐                                  │
│ │ Italian Game  C50            │  42% mastered · 3 due            │
│ │ [Learn] [Practice]           │                                  │
│ └──────────────────────────────┘                                  │
│ As Black …                                                        │
```
- Openings are grouped by side, in manifest order. Stats come from `progress.openingStats(opening, {advanced})`.
- Load errors (from `repo.loadAll`) appear as a collapsible warning list.

## Learn (T-016) {#learn}
```
Desktop: [ board ] [ Italian Game › Giuoco Piano        ]
                   [ 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 …      ]  ← move list, current move highlighted, clickable
                   [ comment text                        ]
                   [ Branches: 3...Nf6 (Two Knights)     ]  ← only when branches.length > 1
                   [ ⏮  ◀  ▶  ⏭   ⇅ flip                 ]
Mobile: board, then the name, then the comment, then a sticky control bar; the move list is collapsible.
```
- Uses `createLearnSession`. Board orientation = `opening.side`. Not interactive.
- NAGs are shown as symbols ($1 `!`, $2 `?`, $3 `!!`, $4 `??`, $5 `!?`, $6 `?!`, $14 `⩲`, $15 `⩱`, $16 `±`, $17 `∓`, $18 `+−`, $19 `−+`, $10 `=`, $13 `∞`).
  Put this mapping in `src/ui/nag.js`, with a node unit test (`tests/ui/nag.test.js`).
- Keyboard: ← → Home End. Swipe left or right on the board area also moves back and forward (mobile).
- Responds to the Advanced setting via `session.setAdvanced`.
- **E2E:** stepping forward shows the comment for 1.e4; branch buttons appear only in advanced mode; ◀ at the start is disabled.

## Practice (T-017) {#practice}
- `createPracticeSession(opening, {advanced, chooseReply})`. In advanced mode,
  `chooseReply` is weighted by `progress.nodeWeight`.
- Reply weighting: `nodeWeight` scores learner-move records only, so a reply is weighted
  by the highest `nodeWeight` among the learner moves that follow it (the reply itself at a leaf).
- Toggling Advanced on the practice page discards the current session and starts a new one
  in the new mode (the practice session has no `setAdvanced`).
- **[Again]** replays the same line (opponent replies from the last `summary().lineNodeIds`).
- Loop: when the status is `opponent-to-move`, wait `settings.opponentDelayMs` and then call `playOpponent()`.
- Board movable for the learner color, with dests from `createPosition(fen).legalMoves()`.
- What happens after each verdict:
  | verdict | board | panel |
  |---|---|---|
  | correct | apply the move, `flash(to,'correct')` | "✓", then the node's comments |
  | alternative | snap back | "That's a known move, but this drill wants a different one. Try again." |
  | wrong | snap back, `flash(to,'wrong')` | "✗ Try again" (if revealed: "The move was **Bd2**", with a hint arrow/mark) |
  | illegal | snap back | nothing |
- `attempt` → `progress.recordAttempt(moveKey, correct)`.
- Hint button: level 1 marks the from-square (`hint`), level 2 shows the SAN.
- Complete: a summary card (accuracy, mistakes) with **[Again]** and **[Next line]**
  buttons (Next line restarts; in advanced mode a new branch is likely).
- **E2E:** playing the full core line of the fixture reaches the summary; a wrong move
  shows "Try again" and doesn't advance; as Black, the opponent moves first.

## Identify (T-018) {#identify}
Two tabs:
- **Quiz** (`#/identify`): `createQuiz`. Animate `question.moves` on the board
  (`opponentDelayMs` per ply; a Skip button shows the final position at once), then show
  the choice buttons. After an answer: ✓/✗, the correct name, **[Next]**. Keep a session
  score and streak in memory (not persisted).
- **Explore** (`#/identify/explore`): a free-play board where both colors are movable.
  After each move, `identifyMoves` updates the panel: the name and ECO, an
  "out of book after move N" badge when `exact` is false, and the continuations list
  (clicking one plays it). [Undo] and [Reset].
- **Seeding:** a `?seed=N` query parameter seeds the quiz rng. It is read from
  `location.search` (e.g. `/?seed=3#/identify`), not from the hash, because the router
  matches the hash exactly.
- **Test hook:** when a seed is present, the view root carries `data-answer` (the correct
  name) so E2E tests can answer deterministically. It is absent without a seed.
- **Explore details:** "out of book after move N" uses the full-move number,
  `ceil(matchedPly / 2)`. Continuations are listed only after an exact match, and only
  core ones unless Advanced is on.
- **E2E:** answering a quiz with the correct choice shows ✓; playing 1.e4 e5 2.Nf3 Nc6
  3.Bc4 Nf6 in Explore shows "Two Knights Defense".

## Progress (T-019) {#progress}
- A table per opening: Coverage, Mastered, Accuracy, Due (core and advanced columns).
- Buttons: **Export** (download `chess-tutor-progress.json` through a Blob),
  **Import** (file input, then `importJson` with merge), **Reset** (asks for
  confirmation, per opening or all).
- **E2E:** after one practice attempt, the table shows Seen ≥ 1; export and then
  import round-trips.
