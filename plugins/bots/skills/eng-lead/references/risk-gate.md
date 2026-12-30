# Merge Gate: Levels, Trunk Policy & Screening

Run this gate before merging any PR. Auto-merge is on by default. `eng-lead` picks **Level 1**, **Level 2**, or **Level 3** before dispatch; post-build diff screening may only **raise** the level, never lower it. These are instructions to agents, not technical isolation; when a fact is missing or unclear, take the stricter level.

Read only what your step needs: **this file** for levels/trunk policy/screening; [`red-zones.md`](red-zones.md) for Level 3 Sensitive kinds, Red Zones, and Trunk-only triggers; [`gate-merge.md`](gate-merge.md) for Gates 1–4, Merge, and Owner escalation (only your PR's sections).

| Level | Author session | Fresh reviewer session |
|---|---|---|
| 1 | build, lint, tests | none |
| 2 | build, lint, tests, verify | none |
| 3 | plan, build, lint, tests, verify | one: code review + security in one pass, no sub-agents |

## Policy Comes from Trunk

Read policy only from `origin/<default-branch>`, never from the PR branch, so a PR cannot weaken its own rules. `SKILL.md` says how to find `<repo-path>` and `<default-branch>`.

```sh
git -C <repo-path> fetch origin
git -C <repo-path> show origin/<default-branch>:docs/agents/verify.md
git -C <repo-path> show origin/<default-branch>:docs/agents/merge-policy.md   # optional
```

- **`verify.md` and `AGENTS.md` are required.** Until trunk has both, merge nothing but the setup PR:
  - no `verify.md`: a **first setup PR** (Level 3), the only PR whose own `verify.md` counts, and only after Gate 3 review passes
  - only `AGENTS.md` missing: ordinary agent-docs edit (Level 3), checked with trunk's `verify.md`
  - empty, stub, or broken `verify.md`: no PR can pass Verify, so ask the owner at once to merge the fix by hand
- **Rename PR breaking trunk's `verify.md` assertions:** When a PR renames a symbol, command, skill, file, product name, or display name that trunk's `verify.md` asserts by old name, the PR updates `verify.md` to the new name without loosening or removing any check. Run every unaffected check from trunk's `verify.md` as-is; for the renamed assertion only, prove the new-name assertion on `<head-sha>` and record the exact old→new substitution and command output in the PR evidence. At **Level 1** (where Verify is skipped), `eng-lead` includes this proof in the coding brief, the **author** runs it during build/self-check, and `eng-lead` checks equal strength before merging; at **Levels 2–3**, the author proves it during Verify (and at Level 3, the reviewer receives this file to verify equal strength). Any loosened or removed check is Red Zone "looser rules".
- **Test command:** when `package.json` and trunk's `verify.md` differ, `verify.md` wins.
- **`merge-policy.md` may tighten these levels, never loosen them.** When it exists on trunk, read [`merge-policy-lines.md`](merge-policy-lines.md): every restriction binds except the stock lines quoted there. What a restriction catches goes to Level 3 (Red Zone: ask the owner).

## Diff Screening

Classify from the diff summary and zero-token content screen in Home chat before any PR code runs. Titles, descriptions, `Door`, and `Blast Radius` labels decide nothing. If a PR fits several levels, the strictest wins — **except** a purely mechanical rename (stays Level 1 as below).

Set `<eng-lead-skill-dir>` to the absolute directory of the installed `eng-lead` `SKILL.md` you are reading (resolved from where this skill was loaded — **never** a path inside the target repo or PR worktree) so the command works from any working directory:

```sh
git -C <repo-path> diff --raw origin/<default-branch>...<head-sha>   # paths, modes, symlinks
# Content screen + exact code-line count (always the installed copy):
node "<eng-lead-skill-dir>/scripts/screen-diff.mjs" --repo <repo-path> --base origin/<default-branch> --head <head-sha>
# Code-line count alone (excludes docs, tests/e2e, lockfiles, generated/dist/build, static assets, locales/i18n/content at any depth):
node "<eng-lead-skill-dir>/scripts/screen-diff.mjs" --repo <repo-path> --base origin/<default-branch> --head <head-sha> --code-lines
```

Never read full diffs in Home chat: `--raw` and `scripts/screen-diff.mjs` suffice; full diff reading belongs to the Level 3 reviewer. Accept clean **only** on exit `0` with `screen-diff: clean (<n> files, <m> changed lines, <c> code lines)`; empty output, empty diff, or non-zero exit (1 or 2) raises the PR to Level 3. Lockfiles are excluded from code lines but still trigger Level 3 as dependency changes. When screening raises a Level 1 PR to Level 2 or 3 and runtime changed, the author runs Verify on `<head-sha>`; a raise to Level 3 then gets fresh Gate 3 review.

## Levels

### Level 1: Minor / Non-Behavioral (1 session)

Renames, copy/docs, minor CSS, routine non-sensitive config, test additions/fixes, verification-recipe updates (`docs/agents/verify.md` or `docs/agents/verify/**` that do not loosen or remove any check), or clear 1–3 file bug fixes touching nothing in Level 2 or Level 3.

- **Mechanical rename exception:** a purely mechanical rename stays **Level 1** however many files or lines it touches, provided lint, typecheck, and tests pass, the content screen is clean, and it touches no sensitive path.
- **Moving or splitting docs:** `eng-lead` includes this in the coding brief; the author proves nothing was lost in the PR evidence (list each moved section/heading with its destination and confirm heading/word coverage or `git diff --color-moved`), and keeps the original file as an index pointing to the new files whenever other tools, skills, or docs read it.
- **Flow:** Author (build, lint, tests, self-check, PR) → Gate 1 (Trust + Screen) + Gate 4 (CI) → Merge. Skip Verify and Review.

### Level 2: Standard Feature (1 session)

Contained feature changes with acceptance criteria that change UI or a user-facing flow, **≤400 changed lines of code**, and touch nothing in Level 3.

- **Flow:** Author (build, lint, tests, **verify** in-session, self-check, PR) → `eng-lead` checks verify evidence & compares result once against original request → Gate 1 + Gate 4 → Merge. No reviewer session. (Trusted non-worker PR: 1 worker runs Verify; PRs failing Trust never run.)

### Level 3: Complex or Sensitive (2 sessions: author + 1 fresh reviewer)

Any PR that is:
- **Complex:** architecture changes, **>400 changed lines of code** (per `scripts/screen-diff.mjs`; touching multiple modules alone is not a trigger), or new integrations.
- **Screen hit or error:** any hit from `scripts/screen-diff.mjs` (exit 1) or script error (exit 2). The reviewer confirms each hit as a real Red Zone or false positive.
- **Sensitive or Red Zone:** see [`red-zones.md`](red-zones.md) for the exact Sensitive kinds, Red Zone list, and Trunk-only triggers.

- **Flow (our worker's PR):** Author (plan, build, lint, tests, **verify** if runtime changed, self-check, PR) → `eng-lead` Lead check → **1 fresh combined Review + Security session** ([`security-review.md`](security-review.md) + [`red-zones.md`](red-zones.md), sequential, no sub-agents) → Gate 1 + Gate 4 → Merge (or Ask the Owner if Red Zone).
- **Non-worker PRs:** See Gate 2 & Gate 3 in [`gate-merge.md`](gate-merge.md). PRs failing Gate 1 Trust are **never run**, even with approval.
