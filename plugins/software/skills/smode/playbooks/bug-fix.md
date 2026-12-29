# Bug fix

A reported defect: reproduce it, find its root cause, fix it there, and prove the fix.

1. Run the `diagnosing-bugs` skill. On a bug issue it finds and claims the bug, checks that the plain-language report is complete and reasonable, and reproduces it by following the reporter's steps; when the report falls short or the bug does not reproduce, it takes its cannot-fix-yet path and this playbook ends there.
2. Reproduce on the same surface the reporter used, before reading code for a cause. Turn the symptom, or each of the reporter's reproduction criteria, into a measurement you design, then into a red reproduction (a test, a command, a script): the feedback loop every later step reruns.
3. Trace the symptom back to the first place the system went wrong, following the skill's phases. A guard that hides the state is a fix only when that state is legitimate.
4. When two fixes built on one premise have failed, write the premise down and test it directly before a third.
5. For a broad fix (>3 files or structural changes), run a brief `plan-ticket` playbook pass first to lock down the file list, seam, and scope before editing code.
6. On a new branch from trunk (never on trunk itself), fix test-first with the `tdd` skill: the reproduction becomes the regression test, red before the fix, green after.
7. Run lint, typecheck, and the local unit/integration/e2e test suite. When a local check is slow, run it in the background with a completion notification and end the turn to wait — never loop-poll status, timers, or `sleep` (>3 repeated checks → stop and report an error). Remote CI runs later under PR watching.
8. When the caller (an orchestrator or work order) takes over verification, review, or the pull request — or scopes the fix as a minor edit needing no separate verify/review — skip step 9, stop at the step the caller names after step 7 passes (plus a minimal smoke check if needed), and report.
9. Run the `verify` playbook, then the `review` playbook, each as a separate step on the fix's head commit. Fix the blocking findings and repeat.
10. Open the pull request with the `pr` skill. Merging is an always-pause act.

Step 9 is never skipped unless step 8 ends early because the caller takes over later gates: the author's own checks are not an independent verdict.

**Reply:** the symptom, how each reproduction criterion was measured, the root cause with its file and line, the fix, the reproduction before and after (measured), the verify and review verdicts with their commit, and the pull request link.
