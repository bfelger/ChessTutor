# T-008 · Learn session state machine

**Size:** M · **Model tier:** mid · **Depends on:** T-005 · **Stories:** US-2, US-4

## Goal
`createLearnSession(opening, {advanced})` supports stepping through the tree forward,
back, into branches and to a node by id.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/trainer.md` (the shared "playableChildren" section and **Learn session**)
- `docs/specs/opening-builder.md` (the typedefs only)

## Files
- **Create:** `src/core/learn-session.js`, `tests/core/learn-session.test.js`
- **Create (temporary owner):** `src/core/practice-session.js` containing **only**
  `export function playableChildren(node, advanced)`. T-009 fills in the rest of the file.
- **Don't touch:** everything else

## Tests first
`specs/trainer.md` TC-L1…TC-L8, using `tests/fixtures/italian-sample.pgn`.

## Acceptance criteria
- [ ] Every TC passes
- [ ] The returned state objects are fresh snapshots (changing one doesn't affect the session)

## Out of scope
Practice logic, UI.
