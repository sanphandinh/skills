# Ticket

Build exactly one ticket, on the branch you are given or a new one from trunk, from plan to pull request.

1. Read the ticket the way `docs/agents/issue-tracker.md` says, its spec, and the handoff of every ticket that blocked it. When a handoff contradicts the ticket, follow the handoff (it describes merged code) and report the conflict, saying whether it changes what an acceptance criterion can mean.
2. With no plan for the ticket yet, run the `plan-ticket` playbook and write its plan, every heading, onto the ticket as a comment headed `## Plan` (where `docs/agents/issue-tracker.md` keeps comments) before writing any code. A worker whose work order asks for a result object returns the plan in it instead. A plan only in your head is a deviation. A plan with open questions stops here: ask the user, or report them when a work order started you.
3. Build test-first with the `tdd` skill at the seams the plan names. Make its decisions, change the files it lists to change, and leave alone the files it lists not to touch. Record every departure from it, with the reason, as a deviation. At any point from planning through building, when a requirement is unclear in a way that would change behaviour and no person can answer, stop and return the question to the caller (never assume and carry on; reversible technical choices are still made and noted).
4. Commit each finished unit on the branch. When the branch has a remote, push after each commit.
5. Run local lint, typecheck, and unit/integration/e2e tests (compare typecheck errors with the base branch; add none; run slow local checks in the background with a completion notification and wait — never loop-poll status, timers, or `sleep`; >3 repeated checks → stop and report an error), then complete **Self-check (before hand-off)** in `smode` `SKILL.md`.
6. Write the ticket's handoff from the template in `docs/agents/issue-tracker.md`, naming interfaces by name and behaviour, never by file path.
7. When the caller (such as `implement-spec`, an orchestrator, or a work order) takes over **review** and the pull request/merge, still run the `verify` playbook in this session (unless the caller scopes the change as a minor edit needing no verify, or explicitly takes over verify too), finish the self-check with no open known issues, stop at the step the caller names, and report.
8. Run the `verify` playbook in this session on the head you pushed, then run the `review` playbook in a fresh session (one fresh read-only sub-agent; if the harness has none, start again from the ticket and the diff and say so).
9. Fix blocking findings (looking for the same mistake elsewhere), re-verify only affected criteria, and re-check those findings and the new code with the same reviewer (full review again only after a major rewrite or a new sensitive area).
10. Write the pull request body with the `pr` skill, including its Merge Danger section and a "Deviations from the plan" section, and open the pull request. Merging is an always-pause act.

Steps 2, 5, 8 and 9 are never skipped, except that step 7 ends early when the caller takes over later steps. Never let your self-check stand in for step 8, force-push a shared branch, deploy, or delete data.

**Reply:** what now works against each acceptance criterion, the self-check result and known issues (empty before review), deviations, the verify and review verdicts with their head commit, and the pull request link. When a work order asks for a result object, give the `build` object of smode's `RESULTS.md`.
