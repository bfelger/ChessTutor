# T-020 · End-to-end user journeys (desktop and mobile)

**Size:** M · **Model tier:** mid · **Depends on:** T-016, T-017, T-018, T-019 · **Stories:** US-1…US-7

## Goal
A few cross-view journey tests that prove the stories work together, plus a manual QA
checklist for real phones.

## Context (read only these)
- `CLAUDE.md`
- `docs/vision.md` (the user stories table)
- `docs/specs/ui-views.md` (skim the headings and E2E bullets)

## Files
- **Create:** `tests/e2e/journeys.spec.js`, `docs/qa-checklist.md`
- **Don't touch:** source code. If a journey fails, report it as a bug with its repro;
  don't fix it here.

## Journeys
1. Home → Learn Italian → step to the end → Practice → complete the core line → Progress shows seen > 0.
2. Toggle Advanced → Practice a black opening → the opponent eventually plays a sideline (seeded) → answer correctly.
3. Identify quiz with `?seed=1` → correct answer → streak 1; Explorer names "Two Knights Defense".
4. Export progress → reset → import → the stats are restored.

## Acceptance criteria
- [ ] All journeys pass in the desktop and mobile projects
- [ ] `docs/qa-checklist.md` covers an iOS Safari and Android Chrome manual pass (touch drag, rotation, dark mode)
