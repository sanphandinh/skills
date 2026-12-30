# Feature

New or changed behaviour. You own the design, the build and the checks.

1. Locate and read the relevant parts of the subsystem (**Reading code and output** in `smode` `SKILL.md`), `GLOSSARY.md`, and ADRs in the area.
2. When the request is unclear, run the `grilling` skill until the behaviour and its edges are agreed; when no person can answer and a behaviour-changing requirement is unclear, stop and return the question to the caller (see `smode` `SKILL.md`). New or fuzzy domain terms go through the `domain-modeling` skill.
3. When the work needs more than one ticket, run the `spec` playbook instead and stop here.
4. When a design fork can be settled by building something cheap, run the `prototype` skill before planning.
5. For a module whose interface is new or changing shape, run the `codebase-design` skill.
6. Run the `ticket` playbook for the feature. It plans with the `plan-ticket` playbook, builds test-first, self-checks, runs the `verify` playbook in this session, and runs the `review` playbook in a fresh session (unless the caller takes over review).
7. When the design is contested after review, take it back to the user with the options and your recommendation.

**Reply:** follow the PR-reply rule in `smode` `SKILL.md` (put what now works, design decisions/alternatives, self-check, and verify/review verdicts in the PR body).
