# Spec: UI views

**Files:** `src/ui/views/{home,learn,practice,identify,progress,games,game,guess}-view.js`, `src/ui/views/line-player.js`, `styles/views.css`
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

## Line player (T-027) {#line-player}
The stepping UI shared by Learn and Game: board, title, move list, comment, branches, and
the control bar. It keeps the layout, class names, `data-role`/`data-action` attributes,
keyboard, swipe and announcements described in *Learn*.
```js
export function createLinePlayer(container, {
  session,                       // LearnSession
  orientation,                   // 'white' | 'black'
  showCoordinates,               // boolean
  title,                         // (LearnState) => string
  isAdvanced,                    // () => boolean; which moves the move list shows
  beforeMoves = null,            // Node placed under the title
  afterControls = null,          // Node placed under the control bar
  mainLineReturn = false,        // see Game
}): { update(state: LearnState), destroy() };
```
- The view creates the session and the `data-view` root, and handles "not found".
- `update` renders a state the view got from the session itself (Learn uses it after `setAdvanced`).
- `destroy` removes every listener, the board and the DOM it added.

## Games (T-028) {#games}
```
│ Famous games                                            │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ The Opera Game                                      │ │
│ │ Paul Morphy – Duke of Brunswick and Count Isouard   │ │
│ │ Paris, 1858 · 1-0 · Philidor Defense                │ │
│ └─────────────────────────────────────────────────────┘ │
```
- One card per `ctx.games.list()` entry, in manifest order. The title links to `#/game/:id`.
- An unknown year or missing opening name is left out, along with its separator.
- `ctx.gameErrors` appear as a collapsible warning list, like Home's. With no games, show "No games available."
- **E2E** (`tests/e2e/games.spec.js`, games fixtures):
  - **TC-GL1** The Games nav link opens the list, with title, players, year and result on each card.
  - **TC-GL2** Clicking a title opens that game.
  - **TC-GL3** With `games/manifest.json` returning 404, Home still works, and Games shows the warning and "No games available."

## Game (T-028) {#game}
- A line player with `createLearnSession(game, {advanced:true})` and `isAdvanced: () => true`.
  The Advanced setting has no effect here: variations are always available.
- Orientation = `game.orientation`. Title = `game.title`.
- Under the title: players, event, site, year, result, and "Notes: <annotator>". On phones
  (< 768px) this block moves below the control bar, so the comment stays in view.
- At the start position the comment area shows the introduction (the root comments).
- **`mainLineReturn`:** while the current node is off the main line (its id has a segment
  other than `0`), show a **[Back to game]** button that goes to the last main-line move
  before the variation (or the start position, if the variation replaces the first move).
  Hidden on the main line. It sits between the branches and the controls, with
  `data-action="back-to-game"`.
- An unknown id shows a friendly "Game not found" with a link to `#/games`.
- Nothing is recorded in progress.
- **E2E:**
  - **TC-GW1** The start position shows the introduction, players, result and annotator.
  - **TC-GW2** Next shows the move's comment; End reaches the last move and disables Next.
  - **TC-GW3** With Advanced off, a branch button still appears where the fixture has a variation.
  - **TC-GW4** Entering the variation shows [Back to game]; clicking it returns to the main line and hides the button.
  - **TC-GW5** A game with `Orientation "black"` starts with Black at the bottom.
  - **TC-GW7** On a 412×839 screen the comment is fully above the control bar without scrolling, and
    the game details come after the bar; at 1280px the details are between the title and the moves.
  - **TC-GW6** An unknown id shows "Game not found"; an axe scan of the list and a game reports no `serious` or `critical` violations.

## Guess the move (T-036) {#guess}
Route `#/guess/:id`. Linked as **[Guess the move]** from each Games card and from the Game view (under the controls).
```
Desktop: [ board ] [ Kasparov's Immortal                       ]
                   [ Can you beat the Grandmaster's move?      ]  ← challenge; otherwise "Your move as Garry Kasparov"
                   [ Kasparov played 28. Qc3. Find better.     ]  ← challenge only
                   [ feedback                                  ]
                   [ notes since your last guess               ]
                   [ 💡 Hint   ↺ Restart   ⇅ flip              ]
Mobile: board, prompt, feedback, notes, sticky control bar, then the title.
```
- Uses `createGuessSession(game, ctx.games.guessEntries(id))`, the board, the move entry and the
  `opponentDelayMs` pause, all as in *Practice*. Orientation = `game.orientation`.
- While the status is `auto`, moves play by themselves. Moves before `guessFrom` use a 300 ms pause.
- The surname is the last word of the hero's name. The heading says "Grandmaster" for every player.
- **Notes:** the introduction stays until the first accepted guess, and notes on moves before it are
  skipped. From then on, the notes of every move since the last accepted guess (that move included)
  stay up, each starting with its move (`28. Qc3`), so there is time to read them. A note appears
  only **after** its move, so it never gives a guess away.
- The challenge prompt has its own style (`data-kind="challenge"`), not color alone. When a challenge
  starts, its text is announced together with the opponent's move.

| Verdict | Board | Feedback (also announced) |
|---|---|---|
| matched | continues | "✓ That's what Kasparov played." |
| good | continues with the played move | "✓ Just as good! Kasparov played **24. Rxd4**." |
| beat | continues with the played move | "★ You beat the Grandmaster! **28. Ra7** is stronger than 28. Qc3." |
| equal | snaps back | "That's no better than 28. Qc3. Look for something stronger." (the played move itself: "That's the move to beat. Look for something stronger.") |
| wrong | snaps back, `flash(to,'wrong')` | "✗ Try again" (revealed: "✗ Try again. A strong move is **Ra7**", or in a normal guess "The move was …") |

- **Complete:** a card with `Matched · Just as good · Needed help`, "You beat the Grandmaster n of m
  times" when there were challenges, **[Play again]**, and a link to the game with its notes.
- An unknown id shows "Game not found", like *Game*. Nothing is recorded in progress.
- **E2E** (`tests/e2e/guess.spec.js`, games fixtures with their own `guess-moves.json`):
  - **TC-GU1** The card and the Game view link here; opening moves play by themselves, then the prompt appears.
  - **TC-GU2** Matched and good guesses show their feedback, and the game continues with the played move.
  - **TC-GU3** A wrong guess snaps back; the third reveals the move.
  - **TC-GU4** A challenge shows the heading and the move to beat; the played move gives "the move to beat"; a better one gives "You beat the Grandmaster!".
  - **TC-GU5** The note appears only after the move is made.
  - **TC-GU6** Finishing shows the summary; Play again restarts.
  - **TC-GU7** A Black hero sits at the bottom, and White moves by itself.
  - **TC-GU8** Without `guess-moves.json` the game still works with exact moves.
  - **TC-GU9** On a 412×839 screen the prompt and feedback are above the control bar without scrolling; an axe scan of a guess and a challenge finds no `serious` or `critical` violations.
  - **TC-GU10** Leaving the page while a move is about to play causes no error.

## Links between games and openings (T-029) {#game-links}
- **Learn:** if `ctx.games.byOpening(opening.id)` isn't empty, show "Famous games" with a link
  to each one (`title (year)`, or just the title if the year is unknown) under the controls.
- **Game:** if `game.openingId` is a loaded opening, show a "Learn the <opening name>" link to
  `#/learn/:id` under the controls. If it isn't loaded, show nothing.
- **E2E:** **TC-LK1** Learn for `italian-game` links to the fixture game, and the link works.
  **TC-LK2** An opening with no games shows no "Famous games" heading. **TC-LK3** The game links
  back to Learn; a game with no `OpeningId` has no link. **TC-LK4** A game with a known year is
  listed as `title (year)`, and one without as the title alone. **TC-LK5** Both kinds of link
  pass the axe `color-contrast` rule.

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
