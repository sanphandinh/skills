# Level 3 Sensitive Kinds, Red Zones & Trunk-Only Triggers

Single source of truth for Level 3 classification, Red Zone owner approvals, and read-only Trunk-only review triggers. Read when classifying Level 3, handling `scripts/screen-diff.mjs` hits, or running Level 3 combined review.

## Sensitive (Level 3, Reversible, Auto-Mergeable After Combined Review)

- First setup PR of a repo, or later edits to `AGENTS.md`, `CLAUDE.md`, or `docs/agents/` **other than** `docs/agents/verify.md` and `docs/agents/verify/**` (verification recipes alone are not Level 3 unless they loosen or remove a check, which is Red Zone "looser rules").
- Build and project files: `package.json` scripts, `Makefile`, `*.pbxproj`, and **custom build, packaging, release, or code-generation scripts** (e.g., `scripts/build*`, `build.sh`, build-invoked generators); containers; non-secret deploy config (e.g., Wrangler bindings).
- CI workflows, lint/type/test/coverage config used by CI or `verify.md`, removed or skipped tests, dependency manifests and lockfiles.
- Additive-only migrations; new external APIs with sandbox keys and the feature off in production.
- Every revert (whole or partial) or forward fix for a red trunk.

## Red Zones (Level 3 — Ask the Owner Before Merging)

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

## Trunk-Only & Pre-Execution Review Triggers

The reviewer **always** works read-only from a trunk checkout (`git fetch origin pull/<pr-number>/head`, `git diff origin/<default-branch>...<head-sha>`, `git show <head-sha>:<path>`) without checking out or running `<head-sha>`, whoever wrote the PR, when the PR hits:

- **Trunk-only cases:** secret exposure, agent/Git steering files, unknown parties (untrusted author, fork, non-allowlisted owner), or sensitive agent docs.
- **Pre-execution cases:** dependency manifest/lockfile changes or build-script changes (including custom build scripts).

Order of gates for these cases:
- **Our worker's PR:** author verifies first in-session — except a **first setup PR**, where Gate 3 runs from trunk first and the author proves `verify.md` after Gate 3 passes.
- **Non-worker PR:** Gate 3 runs **before** anything is checked out or run (including Gate 2). For a trusted non-worker PR in a Trunk-only case, wait for owner approval before Gate 2 Verify runs. Never run code from a PR failing Gate 1 Trust, even with approval.
