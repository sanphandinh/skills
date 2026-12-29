# Ticket

Build exactly one ticket, on the branch you are given or a new one from trunk, from plan to pull request.

1. Read the ticket the way `docs/agents/issue-tracker.md` says, its spec, and the handoff of every ticket that blocked it. When a handoff contradicts the ticket, follow the handoff (it describes merged code) and report the conflict, saying whether it changes what an acceptance criterion can mean.
2. With no plan for the ticket yet, run the `plan-ticket` playbook and write its plan, every heading, onto the ticket as a comment headed `## Plan` (where `docs/agents/issue-tracker.md` keeps comments) before writing any code. A worker whose work order asks for a result object returns the plan in it instead. A plan only in your head is a deviation. A plan with open questions stops here: ask the user, or report them when a work order started you.
3. Build test-first with the `tdd` skill at the seams the plan names. Make its decisions, change the files it lists to change, and leave alone the files it lists not to touch. Record every departure from it, with the reason, as a deviation.
4. Commit each finished unit on the branch. When the branch has a remote, push after each commit.
5. Check your own work before anyone else does, because every finding a reviewer makes costs a full round:
   - let automated tooling handle conventions and testing: run lint, typecheck, and unit/integration/e2e tests locally, and compare typecheck errors with the base branch's (you add none). When a local check is slow, start it in the background with a completion notification and end the turn to wait — never loop-poll status, timers, or `sleep` (if a status check repeats more than 3 times, stop and report an error). Remote CI runs later under PR watching;
   - list the files the branch changes against its base: each is in the plan's files to change or in the deviations, and none is in its files not to touch;
   - for every acceptance criterion, name the test that proves it, and walk its edges (repeats, order, the second call, cleanup on every exit path).
6. Write the ticket's handoff from the template in `docs/agents/issue-tracker.md`, naming interfaces by name and behaviour, never by file path.
7. When the caller (such as `implement-spec`, an orchestrator, or a work order) takes over verification, review, or the pull request — or scopes the change as a minor edit needing no separate verify/review — skip steps 8 and 9, run only local lint/typecheck/tests (and a minimal smoke check if needed), stop at the step the caller names, and report.
8. Run the `verify` playbook and then the `review` playbook on the head you pushed, each as a separate step that starts again from the ticket and the diff.
9. Fix the blocking findings, then repeat step 8 on the new head.
10. Write the pull request body with the `pr` skill, including its Merge Danger section and a "Deviations from the plan" section, and open the pull request. Merging is an always-pause act.

Steps 2, 5, 8 and 9 are never skipped, except that step 7 ends early when the caller takes over later steps. Never let your self-check stand in for step 8, force-push a shared branch, deploy, or delete data.

**Reply:** what now works against each acceptance criterion, the self-check results, deviations, the verify and review verdicts with their head commit, and the pull request link. When a work order asks for a result object, give the `build` object of smode's `RESULTS.md`.
