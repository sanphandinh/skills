# Dev/Test Secrets & Untrusted-Code Details

Open this file **only** when a task involves Dev/Test keys, real-integration checks, Cloudflare Workers secrets, or untrusted code. Baseline **Worker Rules** live in `SKILL.md` (pasted into every worker brief) and apply to all workers and sub-agents.

## How Orca Project Secrets Work

The owner enters Dev keys in the Orca app under **Project Settings → Secrets & environment**, on the Mac running the bots. Orca encrypts them there and passes them to the project's new worktree terminals; no Orca CLI command lists, sets, or checks them.

- **Sandbox keys only.** Every new terminal of the project (including setup scripts) receives all project secrets, and code run there can read them. The rules below reduce exposure; they are not isolation. Never put a key that moves real money, reaches real customers, or touches production here.
- **Production values** stay in Cloudflare Secrets or GitHub Actions Environments, never on this machine.
- **Who receives them:** a new Orca terminal opened in a worktree (and its child processes) receives them; a worker's own chat shell does not, so a key missing there means nothing.

## Untrusted Code Details

- Triage a fork or untrusted PR from a trunk worktree by reading its description and diff only.
- Reproduce a reported bug with checks you write yourself against trunk; report what reading cannot settle as unverified.
- Code already on the default branch counts as trusted (accepted by the owner or merge gate). Regression runs still have no key set.

## Dev/Test Keys & Real-Integration Checks

1. **Key names in `verify.md`:** `docs/agents/verify.md` lists needed Dev key names (never values) and which criteria need them. Its default launch and test commands use mocks even when a key is set; if an app refuses to start without a value, use an obvious placeholder such as `not-a-real-key`.
2. **Real-integration check (trusted code only):** Open a new Orca terminal in the worktree (`orca skills get orca-cli`); an already-open terminal does not receive a newly added key. Test each needed name without showing its value:
   ```sh
   [ -n "${STRIPE_API_KEY:+x}" ] && echo set || echo missing
   ```
   If missing, report it and mark the criterion unverified; do not look for the value elsewhere.
3. **Missing key never stops work:** Generate local-only values (JWT, session, encryption secrets, local DB password) yourself. For a third-party key, build against a mock with the feature off in production, add a `real integration untested` comment where it is switched on, add the name to `verify.md`, and open the PR. State in the PR that real integration is untested, scope its criteria to mocked behavior, and return the key's name, sandbox type, and where to get it.
4. **Cloudflare Workers:** Declare key names in Wrangler's `secrets.required` (including every existing secret when first adding it, since undeclared names are then ignored locally). Wrangler reads declared names from the process environment only when no `.dev.vars*` file is selected, so put generated values in `.env`. Confirm on the project's Wrangler version that the Worker receives a declared key. Deploys fail while a declared name lacks a production value, so declare a new name only in the PR that enables the feature.

## Asking the Owner

Ask per **Asking the Owner** in `SKILL.md`:

- **Ask once per key:** search open Items (any status) for the project and key name, and link new work to an existing one.
- **One message** holds both the mock PR's approval (if needed) and the key request as two questions. Name the project, key, that it must be a sandbox key, where to get it, and the settings path above. Never send values in chat.
- **Added but still missing:** if a new terminal lacks a key the owner says they added, do not ask for it again. Report once that Orca did not deliver it, ask the owner to run **Check** in that settings page, and keep the feature off.
- **Keep the Item open** after the mock PR merges until the key arrives and the real check passes.
- **Then enable:** once the key arrives, open the PR that enables the feature and removes the mark, and run the real check on it. Before merge, the owner confirms the production value is set, whatever the hosting platform.
