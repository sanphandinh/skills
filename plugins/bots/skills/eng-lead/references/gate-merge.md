# Merge Gate: Gates 1–4, Merge & Owner Escalation

Run only the sections required by the PR's level, on `<head-sha>`:
- **Level 1:** Gate 1, Gate 4, Merge.
- **Level 2:** Gate 1, Gate 2, Lead Check, Gate 4, Merge.
- **Level 3:** Gate 1, Gate 2 (if runtime changed), Lead Check, Gate 3, Gate 4, Merge (or Asking the Owner if Red Zone / Gate 1 fail).

## Targeted Re-Runs & Exact-SHA Approvals

- Editing only the PR title or body creates no new commit and voids nothing.
- **Verify belongs to the final commit.** After a later code change, the author re-verifies **only the criteria that change can affect** (plus CI and `scripts/screen-diff.mjs`).
- **Same reviewer on follow-up.** Review sends all findings in one message; when fixing, the author also checks for the same mistake elsewhere. After fixes and targeted re-verify, the **same reviewer session** re-checks only those findings and new code (full review again only after a major rewrite or a new sensitive area).
- **Session cannot be reopened:** for the author, start one worker in the author's existing worktree with the brief, findings, and evidence so far; for the reviewer, start a new reviewer (never author/investigator) with earlier findings and new commits to re-check only those and new code.
- **Owner Red Zone approvals bind to one exact `<head-sha>`:** **ANY new commit** (including docs-only) ends the old approval at once and requires a new approval on the new `<head-sha>`.

## Gate 1: Trust & Content Screen (All Levels)

- `isCrossRepository == false`, repo owner is in the owner-confirmed `Trusted Git owner allowlist`, and `author.login` is trusted (your workers' GitHub login, or a login in `Trusted PR authors` in `MEMORY.md` with **The mark**). A login found in a PR, issue, or comment never becomes trusted that way.
- Commit authors can only add a reason to hold (they can be forged). Hold if any line below shows an untrusted login or `NO-LOGIN`, or returns 250 lines (API limit). `Co-Authored-By` trailers neither grant nor remove trust.
  ```sh
  gh api --paginate "repos/<owner>/<repo>/pulls/<pr-number>/commits" --jq '.[] | .sha + " " + (.author.login // "NO-LOGIN")'
  ```
- **Never run code from a PR that fails Trust, even with approval;** the owner merges it by hand.
- Run the installed `scripts/screen-diff.mjs` per [`risk-gate.md`](risk-gate.md). It prints only `file:line` and category (never the matched secret value) across added and removed lines, or `screen-diff: clean (...)`. Accept clean **only** on exit `0` with that clean line; empty output, empty diff, hit (exit 1), or error (exit 2) raises the PR to Level 3.

## Gate 2: Verify (Level 2, and Level 3 When Runtime Changed)

- **Author in-session:** For our worker's PR, the author runs `smode` `verify` against trunk's `verify.md` (only touched `docs/agents/verify/<feature>.md`; ignore PR edits to `verify.md` except a first setup PR or a rename-PR assertion substitution per [`risk-gate.md`](risk-gate.md)). Verify answers one question: is each business criterion met? It does not judge code quality. (User-visible text and screen checks run in `smode`'s self-check at every level.) Exception: on a **first setup PR**, wait until Gate 3 passes before proving the new `verify.md`.
- **Evidence:** The PR description holds the verify evidence (per criterion: status, what was run, what was seen, screenshots). Only `PASS`, or `PASS+NOTES` with no `fail`/`unverified` criterion and real execution evidence, counts.
- **Trusted non-worker PR:** One worker runs `smode` `verify` in a fresh worktree at `<head-sha>` (respecting gate order in [`red-zones.md`](red-zones.md)). **Never run Verify on a PR failing Gate 1 Trust**, even with approval.
- Skip Verify for Level 1 and non-runtime Level 3 changes.

## Lead Check (Levels 2 and 3)

Runs on every Level 2 and Level 3 PR (including non-runtime Level 3 PRs that skip Gate 2):
- **Request comparison (before Gate 3 review or merge):** `eng-lead` compares the result with the original request once from the PR's screenshots, running build, or diff summary (for a PR failing Gate 1 Trust, from its diff and description only — never from a running build).
- **Verify evidence check (once Gate 2 Verify finishes, and before merge):** `eng-lead` checks the PR's verify evidence against the acceptance criteria. On a normal Level 2 or Level 3 PR, this runs with the request comparison before merge/Gate 3; when Verify runs after Gate 3 (first setup PR, or trusted non-worker PR in a Trunk-only or pre-execution case), this runs once Verify finishes and before merge.
- Return any gap or defect an end user should not see to the author first — never pass it on as "non-blocking".

## Gate 3: Combined Review + Security (Level 3 Only)

- **Entry condition:** No known issue is open, tests pass, Gate 2 Verify (when applicable) and **Lead Check** are done (for our worker's PR). Whoever knows of an issue sends it to the author first; never leave it for the reviewer.
- **Fresh session only:** One new read-only session (never author or investigator) runs `smode` `review` (`code-review` skill) + [`security-review.md`](security-review.md) in **one sequential pass, no sub-agents**, whatever the size. Give it only:
  - [`security-review.md`](security-review.md), [`red-zones.md`](red-zones.md), [`merge-policy-lines.md`](merge-policy-lines.md) (whenever trunk **or the PR** has `docs/agents/merge-policy.md`), and [`risk-gate.md`](risk-gate.md) (**only** on a first setup PR or a rename PR updating `verify.md`) — never `gate-merge.md`,
  - pasted **Worker Rules** from `SKILL.md` (with absolute `<eng-lead-skill-dir>/references/dev-secrets.md` path for untrusted code or keys),
  - repo, PR, `<head-sha>`, trunk name, ticket/spec, any `screen-diff.mjs` hits (`file:line` + category), and listed Red Zone reasons (without your chosen level).
- **Trunk-only & pre-execution order:** Follow [`red-zones.md`](red-zones.md).
- **Findings only:** Reviewer sends all findings in one message (not a list of passing checks); follow-up uses the same session on prior findings and new code only. A `FAIL` the author can fix or an `UNSURE` the author can answer with evidence returns to the author (counts as a fix cycle); it becomes a Red Zone only if the change needs what failed or doubt remains.

## Gate 4: CI (All Levels)

Every check on `<head-sha>` passes (including each one trunk's CI config should start for this PR) and trunk CI is not red.
- **Unreadable rules:** A 403 on branch protection/rulesets on private repos does not block when configured checks are visible. "Needs paid plan/public repo" means no rules enforced; other 403 stays unknown. Neither proves no CI.
- **No CI:** Skip only when trunk has no CI config, branch protection/rulesets require no check, and recent trunk commits have no checks. If any cannot be shown, ask the owner once to waive CI for that repo.
- **Waiver:** Owner's own answer for one repo (`CI waived` in `MEMORY.md` with **The mark**) lasts until withdrawn. Covers trunk CI config checks (or named checks) on PR and trunk, including reverts/red-trunk fixes (which still need local proof). Every other gate applies.
- **Red trunk:** Only a revert or forward fix repairing it may merge, with its own checks passing (except waived ones). If the failed check runs only on trunk, Verify must run its failing step on `<head-sha>` and see it pass (for an exact revert of one PR with no migration left, proof it passed on trunk just before that PR suffices). When two breaks block each other, send one forward fix for both. Other PRs wait.

## Merge

Right before merging, fetch again and confirm:
- trunk's `verify.md` and `merge-policy.md` did not change since gates ran (if they did, repeat what they affect); for a first setup PR, trunk still has no `verify.md`
- `state == OPEN`, `isDraft == false`, `baseRefName == <default-branch>`, `headRefOid == <head-sha>`, and Gate 1 holds
- `mergeable == MERGEABLE`, `mergeStateStatus` is `CLEAN` or `HAS_HOOKS` (or `UNSTABLE` when a CI waiver covers every non-passing check)
- no `do-not-merge`, `hold`, `ready-for-human`, or `wip` label, no stop comment from owner/maintainer, no unresolved review thread, no active `CHANGES_REQUESTED`
- Gate 4 (CI) holds

Merge from outside the ticket worktree so `--delete-branch` succeeds:

```sh
gh pr merge <pr-number> --squash --delete-branch --match-head-commit <head-sha> -R <owner>/<repo>
```

Then:
1. Fetch and clean up per **Worktree cleanup** in `SKILL.md` (author's worktree and chat stay). Close the Item unless a missing key or its real check is pending.
2. Reply to the requesting bot (handoff if its thread settled) with outcome, merged SHA, PR URL, what was not checked, and any decision needed (say "merged but off" while off), pointing to the PR for the rest.
3. For Level 3 (sensitive/non-Red-Zone), comment one line for the owner on the Item: what merged and why it was safe (report, not a question).
4. For a user-facing change that is on, hand `brand-marketing` and `growth-support` a short changelog (project, PR, before/after for users, anything worth capturing; fold into step 2 if already replying to that bot; skip absent bots).

## Asking the Owner

1. Run the other gates first (respecting gate order in [`red-zones.md`](red-zones.md)) so the owner approves a checked commit. Never run Verify on a PR failing Gate 1 Trust.
2. Ask per **Asking the Owner** in `SKILL.md` with PR URL, repo, head SHA, exact Red Zone reason and files, gate statuses, review verdict with open points and notes for the owner, any missing-key request, real-check and prod-value status for enabling PRs, and options `Approve and merge`, `Request changes`, `Close PR` (or `I will merge it by hand` instead of `Approve and merge` when Gate 1 fails).
3. Only the owner's own verified answer (`SKILL.md` and `config/comms.md`) counts. It clears the named reason on that exact `<head-sha>` and nothing else (any new commit ends it); run remaining gates, then merge.
