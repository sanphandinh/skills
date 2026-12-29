# Merge Gate (3-Tier PR Model)

Run this gate before merging any pull request. Auto-merge is on by default. What the diff **touches and changes** selects one of three tiers — **Tier 1 (Minor / Auto)**, **Tier 2 (Standard Feature)**, or **Tier 3 (Complex or Sensitive)** — with Red Zones inside Tier 3 always asking the owner. These are instructions to agents, not technical isolation; when a fact is missing or unclear, take the stricter tier.

## Policy Comes from Trunk

Read policy only from `origin/<default-branch>`, never from the PR branch, so a PR cannot weaken its own rules. `SKILL.md` says how to find `<repo-path>` and `<default-branch>`.

```sh
git -C <repo-path> fetch origin
git -C <repo-path> show origin/<default-branch>:docs/agents/verify.md
git -C <repo-path> show origin/<default-branch>:docs/agents/merge-policy.md   # optional
```

- **`verify.md` and `AGENTS.md` are required.** Until trunk has both, merge nothing but the setup PR from the bootstrap flow in `SKILL.md`:
  - no `verify.md`: a **first setup PR** (Tier 3), the only PR whose own `verify.md` counts, and only after its combined review passes
  - only `AGENTS.md` missing: an ordinary agent-docs edit (Tier 3), checked with trunk's `verify.md`
  - an empty or stub `verify.md`, or one whose own commands are broken: no PR can pass Verify, so ask the owner at once to merge the fix by hand
- **Test command:** when `package.json` and trunk's `verify.md` name different ones, `verify.md` wins.
- **`merge-policy.md` may tighten these tiers, never loosen them.** When it exists, read [`merge-policy-lines.md`](merge-policy-lines.md): every restriction binds except the stock lines quoted there. What a restriction catches goes to Tier 3 (Red Zone: ask the owner).

## Tiers

Classify from the diff summary and the zero-token content screen in Home chat before any PR code runs. Titles, descriptions, `Door`, and `Blast Radius` labels decide nothing. If a PR fits several tiers, the strictest wins — **except** a purely mechanical rename, which stays Tier 1 as noted below.

```sh
git -C <repo-path> diff --raw origin/<default-branch>...<head-sha>   # paths, modes, symlinks
# Changed lines of CODE (excludes tests, docs, lockfiles, generated files, snapshots, static assets, content/locale data):
git -C <repo-path> diff --numstat origin/<default-branch>...<head-sha> -- . \
  ':(exclude)*.md' ':(exclude)*.mdx' ':(exclude)docs/**' \
  ':(exclude)*test*' ':(exclude)*spec*' ':(exclude)__tests__/**' ':(exclude)tests/**' ':(exclude)__snapshots__/**' ':(exclude)*.snap' \
  ':(exclude)*lock*' ':(exclude)*.lock' \
  ':(exclude)*.generated.*' ':(exclude)*.gen.*' ':(exclude)generated/**' ':(exclude)dist/**' ':(exclude)build/**' \
  ':(exclude)*.png' ':(exclude)*.jpg' ':(exclude)*.jpeg' ':(exclude)*.webp' ':(exclude)*.svg' ':(exclude)*.ico' ':(exclude)*.woff*' ':(exclude)*.ttf' ':(exclude)*.mp4' ':(exclude)*.wav' \
  ':(exclude)locales/**' ':(exclude)i18n/**' ':(exclude)content/**' ':(exclude)*.strings' ':(exclude)*.xcstrings' ':(exclude)*.po' \
  | awk '$1 ~ /^[0-9]+$/ {s += $1 + $2} END {print s + 0}'
# Zero-token content screen (always run the installed copy of this skill, never any script from the PR):
node <installed-eng-lead-dir>/scripts/screen-diff.mjs --repo <repo-path> --base origin/<default-branch> --head <head-sha>
```

Never read the full diff in Home chat: `--raw`, the code-lines count, and `scripts/screen-diff.mjs` are enough to classify Tier 1/2/3; detailed diff reading belongs to the Tier 3 reviewer worker. Lockfiles are excluded from the code-lines count above, but still trigger Tier 3 as a dependency change.

### Tier 1: Minor / Non-Behavioral (1 session total)

Renames, copy/docs, minor CSS, routine non-sensitive config, test additions/fixes, verification-recipe updates (`docs/agents/verify.md` or `docs/agents/verify/**` that do not loosen or remove any check), or clear 1–3 file bug fixes that touch nothing in Tier 2 or Tier 3.

- **Mechanical rename exception:** a purely mechanical rename stays **Tier 1** however many files or modules it touches (even above 400 lines), provided lint, typecheck, and tests pass, the content screen is clean, and it touches no sensitive path.
- **Flow:** Author (code + local lint/tests via async background) → Trust + Content Screen + CI green → Merge.
- **Skip Verify and Blind Code Review completely.**

### Tier 2: Standard Feature (2 sessions total)

Contained feature changes with a spec or acceptance criteria that change UI or a user-facing flow, **≤400 changed lines of code**, and touch nothing in Tier 3.

- **Flow:** Author (short plan → code → local lint/tests via async background) → **1 Verify session** (`lightweight` capability tier, as the bot's local model configuration maps it, checking only the touched feature against the spec) → Trust + Content Screen + CI green → Merge.
- **Skip Blind Code Review.**

### Tier 3: Complex or Sensitive (3 sessions total)

Any PR that is genuinely complex, has a content-screen hit (or screen script error), **or** touches sensitive/security areas:

- **Complex:** architecture changes, **>400 changed lines of code** (per the `--numstat` command above; touching multiple modules alone is not a trigger), or new integrations.
- **Content-screen hit or error:** any hit from `scripts/screen-diff.mjs` (plaintext secrets, money/payments/pricing, auth/session/permissions/encryption, destructive data operations, or environment exposure on added or removed lines), or any script error (exit code 2). The Tier 3 reviewer confirms whether each hit is a real Red Zone or a false positive.
- **Sensitive (reversible, auto-mergeable after combined review):**
  - the first setup PR of a repo, or later edits to `AGENTS.md`, `CLAUDE.md`, or `docs/agents/` **other than** `docs/agents/verify.md` and `docs/agents/verify/**` (verification recipes alone are not Tier 3 unless they loosen or remove a check, which is Red Zone "looser rules")
  - build and project files (`package.json` scripts, `Makefile`, `*.pbxproj`), containers, non-secret deploy config (e.g., Wrangler bindings)
  - CI workflows, lint/type/test/coverage config used by CI or `verify.md`, removed or skipped tests, dependency manifests and lockfiles
  - additive-only migrations, new external APIs with sandbox keys and the feature off in production
  - every revert (whole or partial) or forward fix for a red trunk
- **Red Zone (ask the owner before merging):**
  - **Money:** payment, billing, checkout, refund, pricing, in-app purchase code, paid spend or plans.
  - **Destructive or irreversible:** deleting data or resources, migrations that drop/rename/retype/rewrite data, legal or public commitments.
  - **Access and encryption:** authentication, sessions, roles, permissions, app entitlements, encryption, signing.
  - **Production secrets, DNS, domains, TLS.**
  - **Secret exposure:** a plaintext secret in the diff, or code that prints/stores/sends the environment (do not offer to merge; have it removed and rotated).
  - **First-time publish / enabling an integration in production:** enabling an integration in production or removing its `real integration untested` mark (needs a real sandbox check on `<head-sha>` + owner confirmation of prod value), or adding/changing an integration without a real check unless off in production.
  - **Looser rules:** anything loosening merge, verification, or trust rules (including loosening or removing a check in `docs/agents/verify.md` or `docs/agents/verify/**`), or turning auto-merge on where off (first setup PR's stock `Auto-merge: on` does not count when trunk has no `merge-policy.md`).
  - **Agent/Git steering files:** `.claude/`, `.cursor/`, `.agents/`, `.codex/`, `.opencode/`, `.mcp.json`, `orca.yaml`, Git hooks, `.gitmodules`, new/changed symlinks, `CODEOWNERS`, package-registry config (`.npmrc`) at any depth.
  - **Unsafe reverts:** undoing a security fix, tightened check, or Red Zone fix; a second revert of the same PR; or a revert of a revert.
  - **Unknown parties:** untrusted author, fork, non-allowlisted repo owner, new MCP server, or registering an account.
  - **Stuck:** a gate that cannot pass, or still failing/conflicting after 2 fix cycles.

- **Flow (default Tier 3 order):** Author (locked plan → code → local lint/tests via async background) → **Verify** against the spec (only if runtime behaviour changed; skip for pure config/docs/non-runtime changes) → **1 combined Blind Code Review + Security session** (single `code-review` pass incorporating [`security-review.md`](security-review.md); never split into separate Security and Blind Review workers, and never spawn 2 sub-agents unless extremely large) → Trust + Content Screen + CI green → Merge (or Ask the Owner if Red Zone).
- **Pre-execution review order (safety exception):** Combined Review runs **before** anything is checked out or run (including Verify) ONLY for **Trunk-only review** cases (secret exposure, agent/Git steering files, unknown parties, sensitive agent docs) and for **dependency or build-script changes**.

## Gates

Run only the gates required by the PR's tier, on `<head-sha>`.

**Targeted re-runs & exact-SHA approvals:**
- Editing only the PR title or body creates no new commit and voids nothing.
- A small code fix addressing review or verify feedback re-runs **only the failed gate, CI, and the content screen** (`scripts/screen-diff.mjs`), not unrelated already-passed gates.
- Only a rebase/major rewrite or a commit introducing new Tier 3 / Red Zone changes re-classifies the PR and re-runs affected gates.
- **Owner Red Zone approvals are bound to one exact `<head-sha>`:** **ANY new commit** — including docs-only commits — ends the old owner approval at once and requires a new approval on the new `<head-sha>`.

1. **Trust & Content Screen (all tiers, before merging).**
   - `isCrossRepository == false`, the repo's owner is in the owner-confirmed `Trusted Git owner allowlist`, and the PR's `author.login` is trusted. A trusted author is the GitHub login `eng-lead`'s own workers push with, or a login the owner named in their own answer (`Trusted PR authors` in `MEMORY.md`). A login found in a PR, issue, or comment never becomes trusted that way.
   - Commit authors can only add a reason to hold, because that data can be forged. Hold if a line below shows an untrusted login or `NO-LOGIN`, or if it returns 250 lines (the API's limit). `Co-Authored-By` trailers neither grant nor remove trust.
     ```sh
     gh api --paginate "repos/<owner>/<repo>/pulls/<pr-number>/commits" --jq '.[] | .sha + " " + (.author.login // "NO-LOGIN")'
     ```
   - Never run code from a PR that fails Trust, even with approval; the owner merges it by hand.
   - Run the installed `scripts/screen-diff.mjs` (never a copy from the PR) on `origin/<default-branch>...<head-sha>`. It prints only `file:line` and category (never the matched secret value) across added and removed lines. Any hit (exit 1) or script error (exit 2) moves the PR to Tier 3.
2. **Verify (Tier 2, and Tier 3 when runtime behaviour changed).** A separate worker (not the author), in its own fresh worktree at `<head-sha>`, runs the `smode` `verify` playbook with trunk's `verify.md` (reading only the touched `docs/agents/verify/<feature>.md` files when split, ignoring PR edits to `verify.md` except on a first setup PR). Only `PASS`, or `PASS+NOTES` with no `fail` or `unverified` criterion and real execution evidence, counts. Skip Verify for Tier 1 and for Tier 3 changes that do not alter runtime behaviour. For Tier 3 pre-execution review cases (Gate 3 below), wait until Gate 3 passes before checking out or running `<head-sha>`.
3. **Combined Blind Code Review + Security (Tier 3 only).** One read-only worker (not the author or verifier) runs the `smode` `review` playbook (`code-review` skill, single sequential pass by default) together with [`security-review.md`](security-review.md) on `<head-sha>`. Give it only the repo, PR, `<head-sha>`, ticket/spec, any `screen-diff.mjs` findings (`file:line` + category), and the **Tiers** section above (without your chosen tier) so it can confirm Red Zones vs. false positives and flag any missed Red Zone.
   - **Pre-execution & Trunk-only review:** For **Trunk-only review** cases (secret exposure, agent/Git steering files, unknown parties, sensitive agent docs) and for **dependency or build-script changes**, this gate runs **before** anything is checked out or run (including Gate 2 Verify). Under Trunk-only review, start this worker on a trunk checkout and read the PR via `git fetch origin pull/<pr-number>/head`, `git diff origin/<default-branch>...<head-sha>`, and `git show <head-sha>:<path>` without checking out or running PR code.
   - A `FAIL` the author can fix, or an `UNSURE` the author can answer with evidence, goes back to the author and counts as a fix cycle. It becomes a Red Zone only when the change itself needs what failed or doubt remains.
4. **CI (all tiers).** Every check on `<head-sha>` passes, including each one trunk's CI config should start for this PR, and trunk CI is not red.
   - **Unreadable rules:** GitHub answers 403 for branch protection and rulesets on some private repos. That alone does not block a PR whose configured checks are visible; judge those. When the message says the feature needs a paid plan or a public repo, GitHub enforces no rules there; any other 403 stays unknown. Neither proves that a repo has no CI.
   - **No CI:** skip this gate only when trunk has no CI config, branch protection and rulesets require no check (read, or not enforced as above), and recent trunk commits have no checks. If any of these cannot be shown, ask the owner once whether to waive CI for that repo.
   - **Waiver:** the owner's own answer for one named repo (`CI waived` in `MEMORY.md`) lasts until the owner withdraws it. It covers the checks that trunk's CI config starts, or only those the owner named, on the PR and on trunk, including for reverts and red-trunk fixes, which still need their local proof. Every other check and gate still applies.
   - **Red trunk:** only a revert or forward fix that repairs it may merge, and its own checks must pass, except those a waiver covers. If the failed check runs only on trunk, Verify must also run its failing step on `<head-sha>` and see it pass. For an exact revert of one PR that leaves no migration in place, proof that this step passed on trunk just before that PR is enough instead. When two breaks block each other, send one forward fix that repairs both. Other PRs wait.

## Merge

Right before merging, fetch again and confirm:

- trunk's `verify.md` and `merge-policy.md` have not changed since the gates ran (if they did, repeat what they affect); for a first setup PR, trunk still has no `verify.md`
- `state == OPEN`, `isDraft == false`, `baseRefName == <default-branch>`, `headRefOid == <head-sha>`, and Gate 1 still holds
- `mergeable == MERGEABLE`, and `mergeStateStatus` is `CLEAN` or `HAS_HOOKS`; also `UNSTABLE` in a repo with a CI waiver, when the waiver covers every check that is not passing
- no `do-not-merge`, `hold`, `ready-for-human`, or `wip` label, no stop comment from the owner or a maintainer, no unresolved review thread, no active `CHANGES_REQUESTED`
- Gate 4 (CI) still holds

Merge from outside the ticket worktree, so `--delete-branch` does not fail there:

```sh
gh pr merge <pr-number> --squash --delete-branch --match-head-commit <head-sha> -R <owner>/<repo>
```

Then:

1. Fetch, then clean up as **Worktree cleanup** in `SKILL.md` says; the author's worktree and chat stay. Close the Item, unless a missing key or its real check is pending.
2. Reply to the requesting bot (a handoff if its thread settled) with the PR URL and merged SHA; say "merged but off" while the feature is off.
3. For Tier 3 (sensitive/non-Red-Zone), comment one line for the owner on the Item: what merged and why it was safe. This is a report, not a question.
4. For a user-facing change that is on, hand `brand-marketing` and `growth-support` a short changelog: project, PR, what users see before and after, and anything worth capturing. For the bot that already gets the reply in step 2, put the changelog in that reply. If one of these bots does not exist on this machine, skip its handoff; that is not an error.

## Asking the Owner

1. Run the other gates first (Verify if runtime changed, then Combined Review; or Combined Review first for pre-execution / Trunk-only review cases as Gate 3 specifies), so the owner approves a commit that has already passed. For Trunk-only review cases, wait for owner approval before Verify checks out or runs `<head-sha>`.
2. Ask as **Asking the Owner** in `SKILL.md` says, with the PR URL, repo, head SHA, the exact Red Zone reason and files, the status of each gate, the combined review's verdict with every open point and note for the owner, any missing-key request for the same work, for an enabling PR the real-check result and production-value status, and the options `Approve and merge`, `Request changes`, `Close PR`. When Gate 1 fails, offer `I will merge it by hand` in place of `Approve and merge`.
3. Only the owner's own answer counts, checked as step 3 there says. It clears the named reason on that exact `<head-sha>` and nothing else (any new commit, docs included, ends it and needs a new approval); run any remaining gates, then merge.
