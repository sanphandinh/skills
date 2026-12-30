# Spec run

Build every ticket of an approved spec on one integration branch, with the parallel implementers of the `implement-spec` skill.

1. Read the spec and its tickets, and draw the frontier: every open ticket whose blockers are all closed.
2. Run the `implement-spec` skill. It creates the integration branch, gives each frontier ticket to a fresh implementer in its own worktree, merges finished work, and widens the frontier as tickets close.
3. Each implementer runs the `ticket` playbook on its ticket, stopping before the pull request: the integration branch is the pull request.
4. When every ticket is merged, run the `verify` playbook on the integration branch's head in this session, then complete **Self-check (before hand-off)** in `smode` `SKILL.md`. When the caller takes over **review** and the pull request/merge, stop at the step the caller names and report. Otherwise run one `review` playbook pass for the whole spec in a fresh session (one fresh read-only sub-agent; if the harness has none, start again from the spec and the diff and say so). Fix blocking findings (checking for the same mistake elsewhere), re-verify affected criteria, and re-check with the same reviewer.
5. Open or ready the pull request with the `pr` skill. Merging is an always-pause act.
6. Clean up the implementer worktrees.

**Reply:** follow the PR-reply rule in `smode` `SKILL.md` (put each ticket's state and handoff, dropped scope, self-check, and verify/review verdicts in the PR body).
