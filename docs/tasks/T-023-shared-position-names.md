# T-023 · Handle openings that share positions (quiz distractors + validate warning)

**Size:** M · **Model tier:** mid · **Depends on:** T-005, T-007, T-010 · **Stories:** US-1

## Goal
When two openings reach the same position with different names, the quiz never offers
the other valid name as a wrong choice, and `npm run validate` warns the author where
such a conflict starts.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/identifier.md`: the API block, *Name conflicts*, and TC-11…TC-16
- `docs/specs/quiz.md`: *Generation algorithm* steps 5–6, and TC-10…TC-11
- `docs/specs/opening-builder.md#cli`, and TC-14

## Files
- **Create:** `tests/fixtures/sicilian-open-mini.pgn` (`Id sicilian-open-mini`,
  `Opening "Open Sicilian"`, `ECO B32`, `Side black`,
  `1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 *`, no `[%name]`)
- **Modify:** `src/core/identifier.js`, `src/core/quiz.js`, `scripts/validate-openings.js`,
  `tests/core/identifier.test.js`, `tests/core/quiz.test.js`,
  `tests/core/opening-builder.test.js`
- **Don't touch:** everything else (in particular `openings/**`: fixing the real content is a separate task)

## Tests first
- `specs/identifier.md` TC-11…TC-16
- `specs/quiz.md` TC-10…TC-11
- `specs/opening-builder.md` TC-14 (CLI; follow the existing temp-dir CLI tests in that file)

## Acceptance criteria
- [ ] `namesAt` and `findNameConflicts` are exported from `identifier.js` exactly as specified
- [ ] The quiz leaves out every name valid at the final position, and a target with no distractor left counts as a failed try
- [ ] The validate CLI prints name-conflict warnings, and warnings never change the error count or the exit code
- [ ] Existing quiz TC-1…TC-9 and identifier TC-1…TC-10 still pass unchanged
- [ ] `npm test` and `npm run validate` are green
- [ ] Definition of done in `docs/conventions.md#definition-of-done`

## Out of scope
- Editing `openings/*.pgn` or the manifest (`npm run validate` will now warn that the
  Italian and Najdorf files both name `1.e4`; that's expected and fixed separately).
- UI changes: no "also known as" in the Explorer, no change to the Identify view.
- Changing the identifier tie-break or `quiz.check`.

## Notes / gotchas
- `findNameConflicts` must stay pure (it's in `src/core`). It may call `buildPositionIndex`
  internally. The CLI only formats its output.
- "Earlier opening" means a lower index in the input array, not a lower ply.
- A conflict's `loc` comes from the node's `MoveNode.loc` (set by the parser). If it's
  missing, the CLI prints `1:1` like other position-less messages.
- In quiz TC-10, the non-vacuous case comes from sicilian-mini's root-level target
  (`1.e4 c5 2.Nf3`, plus up to 2 more plies), which sicilian-open-mini also reaches.
