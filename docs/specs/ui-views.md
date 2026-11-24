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

---

## Accessibility wiring (T-021) {#a11y-wiring}
Connects the board's accessibility API (`specs/board-view.md#accessibility`) to the views.
No visual redesign: the move entry sits directly under the board, inside the board host.

**Shared helper:** `src/ui/board/legal-dests.js` (new, replaces the private `destsFor`
copies in the practice and identify views):
```js
export function destsFor(fen): Map<from, to[]>                      // legal moves via the adapter
export function resolveSanAt(fen, san): {from,to,promotion?} | null  // adapter; null if illegal
```
A view mounts the entry with `createMoveEntry(boardHost, board, { resolveSan: (s) => resolveSanAt(currentFen, s), getDests })`
and calls `entry.refresh()` after every `board.setMovable(...)`. It calls `entry.destroy()`
in its teardown, next to `board.destroy()`.

| View | Mounts move entry | Announcements (`board.announce`) |
|---|---|---|
| Practice | yes, enabled only on the learner's turn | Opponent's move: `"Opponent played <SAN>"`. Verdicts: correct → `"Correct"`, wrong → `"Wrong, try again"` (plus `"The move was <SAN>"` when revealed), alternative → the same text as the visible feedback. Line complete → `"Line complete"`. |
| Identify, Explore | yes, for the side to move | After each move: `"<SAN>. <opening name>"` (`"Out of book"` when not matched). |
| Identify, Quiz | no (answers are buttons) | The answer verdict, same text as the visible feedback. |
| Learn | no (the learner steps through a line) | On every step: `"<move number and SAN>"` (e.g. `"3. Bc4"`), or `"Start position"`. |

- Announcements use the board's polite live region; the views don't add their own live regions.
- Because `announce` replaces the previous text, one call per event: a final correct move
  announces `"Correct. Line complete"`, and an opponent move that ends the line announces
  `"Opponent played <SAN>. Line complete"`. A revealed wrong move announces
  `"Wrong, try again. The move was <SAN>"`. Learn numbers moves `"3. Bc4"` for White and
  `"3... Nf6"` for Black. The views' own `aria-live` attributes were removed to avoid
  double announcements.
- Quiz choice buttons show the ECO code in the button's text colour (not `--muted`) so the
  filled button meets contrast (axe `color-contrast`).
- A move typed into the entry takes exactly the path of a board move (`onMove` →
  the view's existing handler), so verdicts, progress recording and snap-back behave the same.

### Test cases (e2e, desktop and mobile; in `practice.spec.js`, `identify.spec.js`, `learn.spec.js`)
- **TC-AV1** Practice: typing the expected SAN into the move entry plays it and shows the correct feedback; the live region says `"Correct"`.
- **TC-AV2** Practice: typing a legal but wrong move shows the wrong feedback, snaps back, and the live region says `"Wrong, try again"`.
- **TC-AV3** Practice: after the learner's move the live region later says `"Opponent played …"`; during the opponent's turn the move entry is disabled.
- **TC-AV4** Identify Explore: typing `e4` then `e5` updates the move list; the live region names the opening once matched; typing `Nf9` shows the entry error and leaves the position unchanged.
- **TC-AV5** Identify Quiz: answering puts the verdict in the live region.
- **TC-AV6** Learn: pressing Next updates the live region with the move just shown.
- **TC-AV7** An axe scan of each of the Learn, Practice and Identify (Explore and Quiz) pages reports no `serious` or `critical` violations.
