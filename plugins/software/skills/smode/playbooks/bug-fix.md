# Bug fix

A reported defect: reproduce it, find its root cause, fix it there, and prove the fix.

1. Run the `diagnosing-bugs` skill. On a bug issue it finds and claims the bug, checks that the plain-language report is complete and reasonable, and reproduces it by following the reporter's steps; when the report falls short or the bug does not reproduce, it takes its cannot-fix-yet path and this playbook ends there.
2. Reproduce on the same surface the reporter used, before reading code for a cause. Turn the symptom, or each of the reporter's reproduction criteria, into a measurement you design, then into a red reproduction (a test, a command, a script): the feedback loop every later step reruns.
3. Trace the symptom back to the first place the system went wrong, following the skill's phases. A guard that hides the state is a fix only when that state is legitimate.
4. When two fixes built on one premise have failed, write the premise down and test it directly before a third.
5. For a broad fix (>3 files or structural changes), run a brief `plan-ticket` playbook pass first to lock down the file list, seam, and scope before editing code.
6. On a new branch from trunk (never on trunk itself), fix test-first with the `tdd` skill: the reproduction becomes the regression test, red before the fix, green after.
7. Run lint, typecheck, and the local unit/integration/e2e test suite (run slow local checks in the background with a completion notification and wait — never loop-poll status, timers, or `sleep`; >3 repeated checks → stop and report an error), then complete **Self-check (before hand-off)** in `smode` `SKILL.md`.
8. When the caller (an orchestrator or work order) takes over **review** (and the merge), skip the review part of step 9: still run `verify` in this session and fix any verify failures (unless the caller scopes the fix as a minor edit needing no verify, or explicitly takes over verify too), finish the self-check with no open known issues, then go on to the step the caller names (which may be step 10 to open the pull request) and report.
9. Run the `verify` playbook in this session, then run the `review` playbook in a fresh session (one fresh read-only sub-agent; if the harness has none, start again from the ticket and the diff and say so). Fix blocking findings (checking for the same mistake elsewhere), re-verify affected criteria, and re-check with the same reviewer.
10. Open the pull request with the `pr` skill. Merging is an always-pause act.

Step 9 is never skipped unless step 8 ends early because the caller takes over later gates: the author's own checks are not an independent verdict.

**Reply:** the symptom, how each reproduction criterion was measured, the root cause with its file and line, the fix, the reproduction before and after (measured), the self-check result and known issues (empty before review), the verify and review verdicts with their commit, and the pull request link.
