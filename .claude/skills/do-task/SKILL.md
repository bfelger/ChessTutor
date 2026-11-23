---
name: do-task
description: Delegate a Chess Tutor backlog task (e.g. "/do-task T-004") to the task-implementer subagent on the model tier the task asks for, then review its result against the acceptance criteria and update the backlog.
---

# /do-task T-xxx

You are the **coordinator**. Keep your own context small, because the implementer does
the coding.

1. Open `docs/tasks/INDEX.md`. Check that the task's dependencies are all `done`. If
   they aren't, stop and say which ones are missing.
2. Set the task to `in-progress` in INDEX.md.
3. Read the task file's header for its **Model tier** and map it: small → `haiku`,
   mid → `sonnet`, large → `opus`.
4. Launch the `task-implementer` agent with that `model` and this prompt only:
   `Implement docs/tasks/<file>.md` (don't paste the spec, because the agent reads it itself).
5. When it reports back:
   - Run `npm test` yourself (and e2e/validate if relevant). Don't trust the report alone.
   - Check the diff only touches the files listed in the task.
   - Check each acceptance criterion.
   - If there are `SPEC-QUESTIONS`, decide them, update the spec, and either fix it
     yourself or send the implementer back with the decision.
6. Set the status to `review` (if a human must sign off, as with T-012 and T-013 pieces) or `done`.
   Then mark any task whose dependencies are now all `done` as `ready`.
7. Summarize for the user in 5 lines or fewer: the result, test counts, follow-ups.
   Offer to commit; don't commit unasked.
