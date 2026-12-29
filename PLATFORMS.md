# Platforms

This repo ships three shared plugins, `core`, `software` and `bots`, to four harnesses:
Claude Code, OpenCode, Antigravity and Cursor (ADR-0006), plus per-bot `skills/` installs for Orca Bots (ADR-0008). Each installs them
with what its maker ships; nothing is copied into projects by a script of ours.

| | Claude Code | Cursor | Antigravity | OpenCode |
|---|---|---|---|---|
| Installs from | `.claude-plugin/marketplace.json` | `.cursor-plugin/marketplace.json` | `plugins/<p>/.antigravity-plugin/plugin.json` | the skills folders (`.agents/skills/`) |
| Plugin manifest | `.claude-plugin/plugin.json` | `.cursor-plugin/plugin.json` | `.antigravity-plugin/plugin.json` | none: OpenCode plugins are JS modules and carry no skills |
| smode harness doc | `harness/claude-code.md` | `harness/cursor.md` | `harness/antigravity.md` | `harness/opencode.md` |
| Checked | plugin install and `npx skills` (yes) | through T3; plugin install not yet | `agy plugin validate --strict`, `agy plugin install` and an `agy -p` session (yes) | `npx skills` and an `opencode run` session (yes) |

No plugin carries agents (ADR-0005). smode works alone: it starts no worker
and picks no model; a skill that uses sub-agents by design runs them on the
harness's default sub-agent and the session's model. Choosing a model per step
is the factory's job (`docs/agents/roles.md`, ADR-0006).

## Plugin layout

```
plugins/<domain>/            shared: skills every harness loads
  .claude-plugin/plugin.json
  .cursor-plugin/plugin.json
  .antigravity-plugin/plugin.json
  skills/<skill>/SKILL.md            name, description, disable-model-invocation, argument-hint
plugins/<domain>-claude/     Claude Code only (hooks); none today
```

All three manifests of a plugin carry the same version; the validator checks it.

A user-invoked skill sets `disable-model-invocation: true` in `SKILL.md`; all
four harnesses honour it. In `software`, every skill except `smode` is
user-invoked, so `smode` is the one entry point; it reads the other skills'
files directly, which runs them even when a harness's skill command would refuse.

Claude Code shows `argument-hint` after the skill's name when a person types
`/`; on every harness the text after the skill's name is its argument. `smode`
takes `[<playbook>] <task>`.

## Install in a project

### Claude Code

```bash
claude plugin marketplace add sanphandinh/skills
claude plugin install core@sanphan-skills --scope project
claude plugin install software@sanphan-skills --scope project
```

Commit `.claude/settings.json`; teammates run the install commands once. Do **not** install `bots@sanphan-skills` globally (`--scope user`) on coding or multi-bot machines — model-invoked bot skills would pollute coding workspaces and sibling bots; install each bot's single skill per Orca Bot instead (see **Orca Bots** below).

### Cursor (not yet installed by hand)

```bash
cursor-agent plugin marketplace add sanphandinh/skills
```

Then install `core` and `software` from `/plugin` in `cursor-agent` (or
Customize in the app), choosing project scope. Cursor has no non-interactive
install command yet.

### Antigravity

```bash
git clone https://github.com/sanphandinh/skills ~/src/sanphan-skills
agy plugin install ~/src/sanphan-skills/plugins/core
agy plugin install ~/src/sanphan-skills/plugins/software
```

`agy plugin validate --strict <folder>` checks a manifest, and `agy plugin list`
shows what is installed. Installed plugins live in `~/.gemini/config/plugins/`
and load in every workspace. Do **not** run `agy plugin install ~/src/sanphan-skills/plugins/bots` on a coding or multi-bot machine: because `~/.gemini/config/plugins/` loads everywhere, all the model-invoked bot skills would pollute coding workspaces and sibling bots. Install `bots` per Orca Bot only (see **Orca Bots** below).

### OpenCode, and any harness without plugins

```bash
# Every core and software skill; the exclusions keep the `bots` skills out.
npx skills add sanphandinh/skills --skill '*' --exclude eng-lead ops-chief brand-marketing growth-support watchdog video-craft setup-bots -a opencode
```

`-a opencode`, `-a cursor` and `-a antigravity` all write `.agents/skills/`
(measured), which the three harnesses read; `-a claude-code` writes
`.claude/skills/`. Every skill lands side by side, without the plugin prefix
and without per-plugin versions; `npx skills update` updates them. Install all
of them, or at least `smode` with every skill it runs: smode finds a skill by
name (its **Running a skill by name**), next to its own folder first.

Then, on any harness, run smode's `setup` playbook ("smode setup"): it writes
the project's agent docs and its `### Entry point` rule.

### Orca Bots (`bots` plugin, ADR-0008)

Install **only** each bot's own skill, plus the companions shown below, inside `~/.orca/bots/<bot>/` using `npx skills` (versioned per-bot install) rather than manual copy-paste. `npx skills` writes a local `skills-lock.json` that pins SHA-256 content hashes (`computedHash`) for each installed skill, supports `npx skills check -p` and `npx skills update -p`, and supports Git tag/ref pinning (`sanphandinh/skills#<tag>` or `https://github.com/sanphandinh/skills/tree/<tag>`). Orca pre-creates `.agents/skills` and `.claude/skills` symlinks pointing into each bot's `skills/` directory, so running with `-p -a universal` lands the skill cleanly in `~/.orca/bots/<bot>/skills/<bot>` without touching unrelated bots or coding workspaces:

```bash
# Example for eng-lead (repeat per bot: ops-chief, brand-marketing, growth-support, watchdog)
# Recommended for production bots: pin a specific Git tag or commit SHA instead of tracking main
cd ~/.orca/bots/eng-lead
npx skills add sanphandinh/skills#<tag-or-sha> -p -a universal --skill eng-lead -y

# Or track main during active rollout:
# npx skills add sanphandinh/skills -p -a universal --skill eng-lead -y

# ops-chief also uses the `research` skill (include it too if `core` is not installed globally)
cd ~/.orca/bots/ops-chief
npx skills add sanphandinh/skills#<tag-or-sha> -p -a universal --skill ops-chief --skill research -y

# brand-marketing also uses the `video-craft` skill (an existing bot runs this once to add it)
cd ~/.orca/bots/brand-marketing
npx skills add sanphandinh/skills#<tag-or-sha> -p -a universal --skill brand-marketing --skill video-craft -y

# Inspect upstream changes first, then update interactively (omit -y on production bots)
npx skills check -p
npx skills update -p
```

Follow three strict guardrails when installing `bots`:

1. **Never install `bots` globally:** Never use `-g` / `--global` (nor `claude plugin install bots@sanphan-skills --scope user`, `agy plugin install .../plugins/bots`, or `npx skills add ... --skill '*'`) on coding or multi-bot machines — model-invoked bot skills would pollute non-bot coding workspaces and sibling bots.
2. **Never overwrite or break Orca's `.agents/skills` or `.claude/skills` symlinks:** Always pass `-p -a universal` inside `~/.orca/bots/<bot>/`. `-a universal` writes into the canonical `.agents/skills` path (following Orca's symlink into `skills/<bot>`), preserves both `.agents/skills` and `.claude/skills`, avoids `-a '*'` (which creates extra unused agent directories), and avoids `-a claude-code` (non-canonical path). Use a direct symlink from a local checkout (`ln -s ~/src/sanphan-skills/plugins/bots/skills/<bot> ~/.orca/bots/<bot>/skills/<bot>`) **only** during local development/authoring of this repository.
3. **Keep `core` and `software` installed globally or via project plugins:** Workers spawned by `eng-lead` in project Git worktrees rely on `smode` and its playbooks (reading each repo's `<repo>/docs/agents/`), without copying skills into project repos.

**Orca-managed bot home files & generated config:** Never manually edit `~/.orca/bots/<bot>/AGENTS.md`, `CLAUDE.md`, or `bot.json` — Orca regenerates and overwrites those files automatically. Run the `setup-bots` skill (`setup`, `change`, or read-only `audit`) to generate `~/.orca/bots/<bot>/config/comms.md` and `~/.orca/bots/<bot>/config/models.md` outside `skills/` (so skill updates never overwrite them), validate the owner-approved model frame via `scripts/apply-models.mjs`, and review `~/.orca/bots/<bot>/SOUL.md` with before/after diff confirmation. Put bot workflows in `skills/<bot>/SKILL.md`, structured/mutable state in `memory/<topic>.md`, and dated one-line durable facts (or lightweight runtime defaults) only in `MEMORY.md` (removing or replacing lines via `orca bot memory forget --fact '<its words>'`).

## Running the factory

The factory is the only part that delegates. It runs on one agent manager
today, T3 Code (`references/t3.md` of the `factory` skill); another manager is
one more reference plus a passing setup smoke test.

Each project needs, from `setup-software-context` and `setup-verification`:
`docs/agents/issue-tracker.md` with its `## Factory` section,
`triage-labels.md`, `merge-policy.md`, `response-language.md`, and `verify.md`.
Each machine needs T3 Code with the providers the routes name, and `gh` signed
in. Then, in a T3 thread on the project root, in full-access mode:

```text
factory setup    write docs/agents/factory.md and docs/agents/roles.md, check each provider, smoke-test T3
factory run      schedule the watcher and keep building
factory once     one dispatcher run now
factory pause    start nothing new; resume and stop work the same way
```

`docs/agents/roles.md` maps the five roles (`scout`, `worker`, `thinker`,
`reviewer`, `coordinator`) to candidates in order; `factory setup override`
changes chosen roles, and `node <factory>/scripts/roles.mjs show --channels
anthropic,cursor,antigravity` shows where each role runs now. `setup` also
converts older settings: a `docs/agents/factory-v2.md` is renamed and keeps its
memory, version 1 settings (Orca) get a proposed new file, a factory with one
coordinator for life is converted (its `factory:hold` labels become
`ready-for-human`), and old roles in `~/.claude/rules/smode-roles.md` become
the project's `roles.md`.

A watcher on T3's scheduler, on the `scout` route, looks at the board every
`Wake timeout` and starts a dispatcher only when the issues, the pull requests
or trunk's checks changed, or when something in the memory folder is due. The
dispatcher, a fresh thread each run, claims ready tickets and launches one
coordinator per ticket, on the `coordinator` route, in that ticket's own
worktree; its workers share it. Finished workers, worker questions and watched
pull requests wake the coordinator directly; the dispatcher wakes it when a
hold is released, a due passed, or someone with write access commented. The
factory asks you through a `## Factory brief` on the ticket and the
`ready-for-human` role; answer there and hand the ticket back. Set the T3
project's worktree cleanup as the reference asks, so a held ticket keeps its
worktree.

State lives in three places: the tracker and the git host (tickets, plans,
briefs, pull requests and the verdict statuses `factory/verify` and
`factory/review`), T3 (sessions in flight), and the memory folder outside the
repository (default `~/.local/share/factory/<repo>`: claims, resources and dues
written through `scripts/resources.mjs`, each ticket's story, the journal, the
wiki, worker results, `providers.md`, `quota.md`). A worker that stops on a usage limit
blocks that candidate in `quota.md`, and the step restarts on the next
candidate of its route.
