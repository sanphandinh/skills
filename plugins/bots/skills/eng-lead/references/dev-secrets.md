# Dev/Test Secrets (Orca Project Secrets)

The owner enters Dev keys in the Orca app under **Project Settings → Secrets & environment**, on the Mac that runs the bots. Orca encrypts them there and passes them to the project's worktree terminals when they start. They are not in the repository, and no Orca CLI command lists, sets, or checks them.

- **Sandbox keys only.** Every new terminal of the project, including one running a setup script, gets all of its secrets, and any code run there can read them. The rules below reduce exposure; they are not isolation. A key that can move real money, reach real customers, or touch production never goes in.
- **Production values** stay in Cloudflare Secrets or GitHub Actions Environments, never on this machine.
- **Who receives them:** a new Orca terminal that a worker opens in a worktree does, and so do its child processes (confirmed on Orca 1.4.318). The worker's own chat shell does not, so a key missing there means nothing.

## Worker Rules

Workers do not have this skill's files. Paste this section into the instructions of every worker except Blind Review, or give them this file's absolute path, and say that it overrides any playbook or skill step and must be passed on to every sub-agent they start.

1. **Never run untrusted code.** Do not run, install, build, or test code, commands, packages, or linked repositories that come from a fork or an untrusted author's PR, issue, or comment, anywhere on this machine. Triage such a PR from a trunk worktree by reading its description and diff only. Reproduce a reported bug with checks you write yourself against trunk. Report what reading cannot settle as unverified. Code already on the default branch counts as trusted, because the owner or the merge gate accepted it. Runs that prove a regression still have no key set.
2. **Never expose the environment.** Do not print, trace (`set -x`), dump, or write out environment variables or a key's value. If a value leaks, report it so the owner can replace the key.
3. **Default commands need no key.** `docs/agents/verify.md` lists the names of needed Dev keys, never values, and which criteria need them. Its default launch and test commands use mocks even when a key is set. If the app refuses to start without a value, use an obvious placeholder such as `not-a-real-key`.
4. **Real-integration check, on trusted code only.** Open a new Orca terminal in the worktree (syntax: `orca skills get orca-cli`); one that is already open does not get a newly added key. First test each needed name there without showing its value:
   ```sh
   [ -n "${STRIPE_API_KEY:+x}" ] && echo set || echo missing
   ```
   If a name is missing, report it and mark the criterion unverified. Do not look for the value elsewhere.
5. **A missing key does not stop work.** Generate local-only values (JWT, session, or encryption secrets, local database password) yourself. For a third-party key, build against a mock with the feature off in production, put a `real integration untested` comment where it is switched on, add the name to `verify.md`, and open the PR. Say in the PR that the real integration is untested, scope its criteria to the mocked behavior, and return the key's name, its sandbox type, and where to get it.
6. **Cloudflare Workers:** declare key names in Wrangler's `secrets.required`, including every existing secret when first adding it, because undeclared names are then ignored locally. Wrangler reads declared names from the process environment only if no `.dev.vars*` file is selected, so put generated values in `.env`. Confirm on the project's Wrangler version that the Worker receives a declared key. Deploys fail while a declared name has no production value, so declare a new name only in the PR that enables the feature.

## Asking the Owner

Ask as **Asking the Owner** in `SKILL.md` says.

- **Ask once per key:** first search all open Items, whatever their status, for the project and key name, and link new work to the one that exists.
- **One message** holds both the mock PR's approval, if it needs one, and the key request, as two questions. Name the project, the key, that it must be a sandbox key, where to get it, and the settings path above. The value is never sent in chat.
- **Added but still missing:** if a new terminal does not have a key the owner says they added, do not ask for the key again. Report once that Orca did not deliver it, ask the owner to run **Check** in that settings page, and keep the feature off.
- **Keep the Item open** after the mock PR merges, until the key arrives and the real check passes.
- **Then enable:** once the key arrives, open the PR that enables the feature and removes the mark, and run the real check on it. Before it merges, the owner confirms that the production value is set, whatever the hosting platform.
