# Refactor

A change to structure that keeps behaviour: rename, extract, inline, deepen a module, move code.

1. State the behaviour that must not change, and find the tests that pin it. When a part has none, add characterisation tests with the `tdd` skill first, green before the refactor.
2. For an open-ended "make this better", run the `improve-codebase-architecture` skill to find candidates and choose one with the user.
3. For a module's new shape, run the `codebase-design` skill. Name the interface before moving code.
4. For a broad refactor (>3 files or structural changes), run a brief `plan-ticket` playbook pass first to lock down the file list, seam, and scope before touching code.
5. Remove dead code before you build on what is left.
6. Make the change in small units, each green: run lint, typecheck, and tests locally after every unit, one commit per unit. When a local check is slow, run it in the background with a completion notification and end the turn to wait — never loop-poll status, timers, or `sleep` (>3 repeated checks → stop and report an error). Remote CI runs later under PR watching. A mechanical change that fans out across the codebase goes expand, migrate in batches, contract.
7. Migrate every caller of an old interface and delete it in the same change, then complete **Self-check (before hand-off)** in `smode` `SKILL.md`.
8. When the caller (an orchestrator or work order) takes over **review** and the pull request/merge — or scopes the refactor as a minor edit needing no review — skip step 9, stop at the step the caller names after local lint/typecheck/tests and the self-check (known issues empty) pass, and report.
9. Run the `review` playbook in a fresh session (one fresh read-only sub-agent; if the harness has none, start again from the ticket and the diff and say so). Behaviour stays the same, so verification is the unchanged test suite plus one real run of the affected path.
10. Open the pull request with the `pr` skill.

**Reply:** what changed in structure and what did not change in behaviour, the tests that prove it (measured), the self-check result and known issues (empty before review), the review verdict, and the pull request link.
