# T-006 · Opening repository (manifest loader)

**Size:** S · **Model tier:** small · **Depends on:** T-005 · **Stories:** US-5

## Goal
`createRepository({fetchText})` loads every opening listed in the manifest, keeps the
good ones and reports the bad ones.

## Context (read only these)
- `CLAUDE.md`
- `docs/specs/opening-repository.md`
- `docs/specs/opening-builder.md` (the API block only)

## Files
- **Create:** `src/core/opening-repository.js`, `tests/core/opening-repository.test.js`
- **Modify:** add fixtures under `tests/fixtures/repo/` if needed (reuse the T-005 ones)
- **Don't touch:** everything else

## Tests first
`specs/opening-repository.md` TC-1…TC-8. Use an in-memory fake `fetchText`.

## Acceptance criteria
- [ ] Every TC passes
- [ ] No `fetch` or `fs` in the module itself (both are injected)

## Out of scope
Browser wiring (T-015), caching.
