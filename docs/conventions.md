# Conventions

## Code style
- ES2022 modules and **named exports only** (no default exports), so grep finds them.
- Factory functions that return plain objects (`createX(deps)`) rather than classes.
- Type the public API with JSDoc (`@param`, `@returns`, `@typedef`). Don't use TypeScript.
- First line of every source file: `// Spec: docs/specs/<name>.md`.
- File names are kebab-case. One module per file.
- Inject anything with side effects: `fetchText`, `storage`, `rng`, `now`.
- Core functions don't throw for expected outcomes; they return `null` or `{ok:false}`.
  Throw only when the caller has broken the contract, and then throw a named Error subclass.
- CSS: custom properties in `styles/base.css` (`--sq-light`, `--sq-dark`, …). Write
  mobile styles first and add a `min-width: 768px` breakpoint for desktop.

## Tests
- Unit tests: `tests/core/<module>.test.js` with `node:test` and `node:assert/strict`.
- Use **fixtures** from `tests/fixtures/` (small, purpose-built PGNs), never the real
  `openings/` content, so a content edit can't break unit tests.
- Name each test after the spec's test case, e.g. `test('TC-4: suffix !? becomes $5', …)`.
  That keeps spec and tests traceable both ways.
- Randomness is always injected. In tests, pass a seeded rng (`tests/helpers/rng.js`,
  created in T-001).
- E2E specs replace `openings/` and `games/` with fixtures (`tests/helpers/game-routes.js`).
- E2E: Playwright with two projects, `desktop` (1280×800) and `mobile` (Pixel 7).

## TDD loop

1. Read the spec section the task points at.
2. Write the tests for every *Test case* in it, then run `npm test` and **watch them fail**.
3. Write the least code that makes them pass.
4. Refactor while the tests stay green.
5. If you found a missing or ambiguous behavior, **add a test case to the spec**, then
   repeat from step 2.

## Docs-driven loop (when a change touches behavior)

```
spec edit (API + Test cases) ─► tests ─► code ─► check the module map is still accurate
```

If there's no spec for the change, write one first using the structure of existing specs:
*Purpose · API · Behavior · Test cases · Out of scope*.

## Definition of done (every task)
- [ ] Every acceptance criterion in the task file is met
- [ ] `npm test` is green (and `npm run test:e2e` if the task touches ui)
- [ ] `npm run validate` is green if the task touches openings or the parser/builder
- [ ] The spec matches the code, and any new test cases are in the spec
- [ ] Only files in the task's *Files* list changed
- [ ] There's a short report: what changed, any deviations, follow-ups found

## Writing tasks

A task must make sense **on its own** to an agent that has read nothing but the task
file and its *Context* list.
- Aim for 1–3 hours of human work. Split anything larger.
- Keep *Context* to **3–5 files** and name sections where you can (`specs/x.md#section`).
  If you need more than that, the spec is too big or the task is too broad.
- Put the exact API in the spec, not the task. The task says *which* part of the spec to
  build.
- Fill in *Out of scope*. Cheaper models tend to gold-plate.
- Give a model tier:
  - `small`: mechanical work, fully specified (Haiku-class)
  - `mid`: normal implementation (Sonnet-class)
  - `large`: design judgment or tricky interaction (Opus-class)
