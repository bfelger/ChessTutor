# T-011 · Storage wrapper and progress/SRS

**Size:** M · **Model tier:** mid · **Depends on:** T-008 (for `playableChildren`) · **Stories:** US-7

## Goal
Safe key-value storage, plus a progress store with simplified SM-2 scheduling, stats,
due lists and export/import.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/progress.md`
- `docs/specs/trainer.md#practice-session` (only rule 3, about `attempt.moveKey`, and `playableChildren`)
- `docs/specs/opening-builder.md` (the typedefs only)

## Files
- **Create:** `src/core/storage.js`, `src/core/progress.js`, `tests/core/storage.test.js`, `tests/core/progress.test.js`
- **Don't touch:** everything else

## Tests first
`specs/progress.md` TC-S1, TC-S2, TC-1…TC-12. Inject `now`.

## Acceptance criteria
- [ ] Every TC passes
- [ ] No direct `localStorage` reference anywhere in `src/core`
- [ ] TC-12: if T-009 isn't done yet, test `moveKeyFor` against the documented key format
  and add a TODO in the test to cross-check later

## Out of scope
The Progress UI (T-019).

## Notes / gotchas
- `playableChildren` lives in `src/core/practice-session.js` (created in T-008), so import it from there.
