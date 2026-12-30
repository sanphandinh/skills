# Personal Skills

Agent skills for Claude Code, OpenCode, Antigravity and Cursor, and for every provider T3 Code runs. Each harness installs them per project with its own tools: plugins on Claude Code, Cursor and Antigravity, the skills folder on OpenCode, and per-bot `skills/` folders on Orca Bots. There are three plugins: `core` (cross-domain process skills), `software` (`smode`, the software skills, and the factory), and `bots` (lean 5-bot autonomous company skills).

- [PLATFORMS.md](PLATFORMS.md): what each agent supports and how to install in a project.
- [UPSTREAM.md](UPSTREAM.md): syncing the skills derived from mattpocock/skills.
- [AGENTS.md](AGENTS.md): rules for writing skills in this repo.
- `templates/`: `AGENTS.md`, `CLAUDE.md`, `CONTEXT.software.md` for a project.

## Start here: `smode`

Every software request starts in `smode` on its own: ask for what you want ("fix the failing login test", "review PR 12", "build ticket 03"), and it routes the request to a playbook, says which one in its first line, and runs this repo's skills at the steps that need them, in your session and on its model, on Claude Code, OpenCode, Antigravity, Cursor or inside T3 Code. The other software skills start only when smode or you name them. Run `smode setup` once per project to write its agent docs. See ADR-0003, ADR-0005 and ADR-0006.

## The pipeline

A human takes part at three points. First, the problem goes through `grill-with-docs` and `to-spec` until the spec, with its test seams, is approved, and `to-tickets` splits it into tickets whose acceptance criteria each carry a `Verify:` line. Second, the human answers the factory's briefs: a product question a plan raised, a one-way door, a protected path, anything stuck. Third, the human reviews only the pull requests the merge policy holds.

In between, the `factory` skill runs inside an agent manager (T3 Code): a watcher starts a dispatcher when the board changes, the dispatcher claims each ready ticket and gives it its own coordinator in its own workspace, and that coordinator takes the ticket through plan (a `plan` worker settles the design before any code), build (a fresh `build` worker, test-first), check (an independent `verify` worker that drives the real product per `docs/agents/verify.md`, and a `review` worker on the Spec and Standards axes, each verdict a commit status on the exact head commit), rework, and an automatic merge when every gate in `docs/agents/merge-policy.md` holds. Every worker runs a `smode` playbook on the model its role routes to, skipping providers that are out of quota. Each merged ticket leaves a handoff for the tickets it unblocks, and the memory folder outside the repository keeps each ticket's story, a journal and a wiki of lessons. See [PLATFORMS.md](PLATFORMS.md#running-the-factory).

## Autonomous bots (`bots`)

The `bots` plugin (`0.10.0`, `smode-index: false`, ADR-0008, ADR-0009, ADR-0010) ships five lean bot skills, `video-craft` for `brand-marketing`, and `setup-bots` to configure harness communication (`config/comms.md`), owner-approved model routing (`config/models.md`), `SOUL.md` hygiene, and memory rules outside each bot's `skills/` folder. Bots operate with high autonomy (two-way doors execute autonomously; only Red Zones (for `eng-lead`, Level 3 Red Zones of its merge gate), deadlocks, missing Dev keys, missing or stalled goals, drafts that need approval, and, without `eng-lead`, a P1 bug or a regression go to the owner, and only through `ops-chief`) and zero cross-bot shared-memory sync. Install each skill **per Orca Bot only** inside `~/.orca/bots/<bot>/` via `npx skills add sanphandinh/skills -p -a universal --skill <bot> -y` (pinning SHA-256 content hashes in `skills-lock.json` for `npx skills check -p` / `npx skills update -p` and optional Git tag/ref pinning; never `-g` on coding or multi-bot machines; see [PLATFORMS.md](PLATFORMS.md#orca-bots-bots-plugin-adr-0008)):

- `setup-bots` (user-invoked): configures (`setup`), updates (`change`), or audits (`audit`, read-only) a set of bots — generating `<bot-home>/config/comms.md` from `harness/<harness>.md` (`harness/orca.md` today), validating an owner-approved model frame and rendering `<bot-home>/config/models.md` atomically via `scripts/apply-models.mjs`, reviewing `SOUL.md` via before/after diff confirmation, and checking memory hygiene.

- `eng-lead`: clarifies every request before any worker writes code (investigating unclear work with one `investigation`/`prototype` worker, judging results, picking level and playbook before dispatch, sending a settled 7-part coding brief), discovers registered repos live via `orca repo list`, onboards trusted-org repos, bootstraps missing `docs/agents/verify.md` / `AGENTS.md` via `smode` `setup`, runs the 3-level merge gate (Level 1 build/tests; Level 2 + author verify in-session; Level 3 + author verify + one fresh combined review/security pass without sub-agents; `--match-head-commit`), runs Spec/Prototype ROI cycles only for new products or large multi-ticket / open-choice features, and provisions isolated synthetic demo servers for `brand-marketing` (2h TTL).
- `ops-chief`: business brain owning the business project portfolio (`owner/repo`, priority rank, revenue/business goals) in `memory/north-star.md` and the brand portfolio in `memory/brand-portfolio.md`, asking the owner for missing or stalled direction until it is settled, running market/revenue research, handing goals, audience, context, and owner limits to `eng-lead` without technical requirements (marking own ideas as suggestions), briefing and reviewing content, evaluating Specs/Prototypes for new products or large features, delegating via Orca `handoff` messages, delivering an honest Daily Autonomy Digest, and acting as the owner's one contact for the other bots' questions, on Orca Items and, when connected, Telegram.
- `brand-marketing`: drafts, for the owner to approve and post, brand image (`memory/brand.md`, one profile per product in `memory/products/`), product demo videos (using temporary synthetic demo servers from `eng-lead`), SEO blogs, and social content (`memory/content-calendar.md`).
- `video-craft`: no bot of its own; installed next to `brand-marketing`, it holds nine video formats and how to run Google Flow, Google Vids, Remotion, and a local HTML/SVG and `ffmpeg` build.
- `growth-support`: FAQ/support (`memory/faq.md`), private security-vulnerability intake, deduplicated reproducible bug handoffs to `eng-lead`, customer pain-point insights to `ops-chief`, and user stories to `brand-marketing`.
- `watchdog`: read-only 24/7 monitoring, two-layer alert deduplication (Orca native webhook `subject-from` filter + Orca Items and `memory/incidents.md`), max-1 Auto-Revert PR triggers to `eng-lead`, cost anomaly reports to `ops-chief`, and urgent P0 questions through `ops-chief`, with a direct fallback after 10 minutes.

## Work on this repo

```bash
npm install
npm run validate
npm run index
npm test
npm run list
npm run upstream -- status
```

Run `npm run index` after adding, removing or renaming a skill, when `npm run validate` reports "skills index is stale; run `npm run index`": it regenerates the `skills-index.md` of every mode skill.

## Release notes

### bots 0.10.0, software 0.18.0 (ADR-0010)

- **Clarify before building (`eng-lead`, `ops-chief`).** `eng-lead` answers four questions before dispatching any coding worker, uses one `investigation` (or `prototype`) worker when unclear, picks Level 1/2/3 and the playbook before dispatch (diff classification only raises), and sends a 7-part coding brief where extra ideas are marked as suggestions. `ops-chief` passes goals, audience, context, and owner limits without technical requirements. Spec/Prototype ROI rounds apply only to new products or large features needing more than one ticket or an open product choice.
- **Author verifies in-session; only review needs a fresh session.** Level 1 runs build/lint/tests; Level 2 adds author `verify` in-session; Level 3 adds one completely fresh combined review + security session (one pass, no sub-agents). Review requires no open known issues, sends all findings in one message, and reuses the same reviewer session on follow-ups. Trusted PRs our workers did not write keep one worker for Verify and pre-execution / Trunk-only review; untrusted PRs are never run.
- **`smode` alignment.** Non-interactive workers stop and ask the caller on unclear behaviour-changing requirements instead of assuming; code playbooks share one **Self-check (before hand-off)** in `smode` `SKILL.md`; caller takeover covers review and merge (not verify); `spec-run` and `implement-spec` verify before one whole-spec review.
- **Existing bots:** update `eng-lead`, `ops-chief`, and `software`, and refresh the Role & Boundaries lines in `eng-lead` and `ops-chief` `SOUL.md` from `references/soul-template.md`.

### bots 0.9.0 (ADR-0009)

- **New skill `setup-bots` (`setup`, `change`, `audit`).** Moves harness-specific communication mechanics, model selection, `SOUL.md` review, and memory pruning out of the five bot skills into one user-invoked skill with `harness/orca.md`. Adding another harness means adding one file under `harness/`.
- **Generated config outside `skills/`.** Writes `<bot-home>/config/comms.md` and `<bot-home>/config/models.md` so skill updates never overwrite local settings, and never touches harness-owned files (`AGENTS.md`, `CLAUDE.md`, `bot.json` on Orca).
- **Owner-approved model frame + atomic `scripts/apply-models.mjs`.** Validates the frame (requiring an `ownerApproval` reference, known harness, and choices inside `allowed`), prints `--dry-run` diffs, refuses any choice outside the frame with a non-zero exit, and updates every bot's `config/models.md` atomically and idempotently in one run (including through symlinks).
- **Slimmed five bot skills with fail-closed rules.** Every authority/safety rule stays in the bot skills; missing `config/comms.md` fails closed on approvals, and missing `config/models.md` falls back to the harness default and reports it.
- **Existing bots:** update all five bot skills, then run `setup-bots setup` to generate `config/comms.md`, `config/models.md`, and the approved model frame, and to review each `SOUL.md` with diff confirmation.

### bots 0.8.0 (ADR-0008)

- **A fourth video type: knowledge.** The viewer learns one useful thing about their own world, from a real question and checked sources, with the product only lightly at the end. It ends with save or share, and is judged by saves and shares against the channel's own past.
- **Every format has a type.** Myth or comparison, explainer, and quick list belong to knowledge, so no format needs `ops-chief`'s confirmation any more. A product need not use all four types.
- **Existing bots:** update the skills of `brand-marketing` (with `video-craft`) and `ops-chief`. `brand-marketing` then adds a `Saves` column to each channel table in its product profiles, with "not given" for past weeks.

### bots 0.7.0 (ADR-0008)

- **New skill `video-craft`, for `brand-marketing`.** Nine video formats, each tied to a video type, and how to run Google Flow, Google Vids, Remotion, and a local HTML/SVG and `ffmpeg` build together. Tool limits carry the date they were gathered.
- **One set of rules.** `brand-marketing`'s video standard keeps the order of work, approvals, and quality bar, and wins where the two differ. A format may set its own length; a format that fits no type needs `ops-chief`'s confirmation.
- **Existing bots:** in `brand-marketing`'s home, update its skill and add `video-craft` ([PLATFORMS.md](PLATFORMS.md#orca-bots-bots-plugin-adr-0008)). Product values, such as approved voices and accounts, stay in the product profile.

### bots 0.6.0 (ADR-0008)

- **Three video types.** The brief names one: story (rules unchanged), product introduction (the real result first, then at most 4 benefits), or how-to (one task, every step). Picture, identity, sound, honesty, and approval rules stay shared.
- **Two frame shapes.** A video for both short-form and normal players gets a vertical and a landscape version, each composed for its frame.
- **Live pages for capture.** A public product page may replace the demo server when `ops-chief` agrees and the app keeps its data only in the browser.
- **Existing bots:** update the skills of `brand-marketing` and `ops-chief`.

### bots 0.5.0 (ADR-0008)

- **`ops-chief` keeps the direction defined.** `memory/north-star.md` now lists every value the owner has not given, ranked. The top critical one, such as the vision or the first revenue target, is asked every day until the owner answers or says "later"; important ones weekly. Each ask carries a suggested answer. Other questions still get one reminder at most.
- **Stalls and a weekly review.** After 3 days without real progress on a goal, or with work waiting on the owner, `ops-chief` asks for direction with options. Monday's digest reviews every goal; every digest opens with the direction question of the day and shows progress per goal.
- **Always a next level.** When a goal or the vision is reached, `ops-chief` shows the results that prove it, records it with its date, and asks daily for the next level, with higher options. Only the owner raises it.
- **Same-turn notes.** What the owner says about goals, projects, limits, or priorities is recorded in that turn. A Telegram answer is a draft until the owner confirms it on the Item.
- **Existing bots:** update `ops-chief`'s skill, and in its `SOUL.md` add the direction line and replace the "For my own work" line. It then adds the new sections to its own `memory/north-star.md`.

### bots 0.4.0 (ADR-0008)

- **`brand-marketing` only drafts.** The owner approves every draft and posts it. Before, the bot could publish reversible organic content itself.
- **A marketing standard.** New references: a video standard (story, hooks, script, stills the owner approves, motion and sound), platform rules with source, date, and confidence, a self-check, and a template for one profile per product with a section per channel. Channel numbers are read weekly, in a fixed order.
- **Lessons from the first video.** The first frame must tell the story by itself, each video shows whose it is, the owner listens because a bot cannot hear, customs are checked at the script step, and a short plan comes before any posting calendar.
- **Portfolio, brief, review.** `ops-chief` keeps which product is on which channel, sends a short brief with each content job, and reviews the original file before the owner sees it. `growth-support` also lists the real questions customers keep asking.
- **Existing bots:** update the skills of `brand-marketing`, `ops-chief`, and `growth-support`, and the draft, memory, and "Ask the owner" lines in `brand-marketing`'s `SOUL.md`. `brand-marketing` then moves product values from `memory/brand.md` into `memory/products/<product>.md`.

### bots 0.3.0 (ADR-0008)

- **Telegram as a second channel.** `ops-chief` still puts every request on an Item, and also sends it on Telegram when connected, with a short daily digest. An answer there settles drafts and other reversible work; owner-only decisions still need the owner's answer on the Item. The other four bots need no Telegram.
- **Long material in a Google Doc.** `ops-chief` keeps one private Doc per set and reads the owner's comments there. Without Google it attaches the file to the Item. A pull request needs only its URL.
- **Existing bots:** update each bot's skill, and the one-contact line in `ops-chief`'s `SOUL.md`. Telegram and Google must be connected for `ops-chief` in Orca.

### bots 0.2.0 (ADR-0008)

- **One contact.** Only `ops-chief` asks the owner. The other four send it their questions and wait. An owner-only approval counts only when the asking bot itself reads the owner's answer on the `ops-chief` Item. `watchdog` (P0 list) and `growth-support` (active leak, usable exposed credential, or takeover) ask directly if `ops-chief` has not asked within 10 minutes; any bot does when `ops-chief` does not exist or is paused.
- **Existing bots:** update each bot's skill, and replace the "Escalate to the owner" line in its `SOUL.md` with the one in `references/soul-template.md`; `ops-chief` also gains its one-contact line. Questions already open stay where they are until answered.

### bots 0.1.0 (ADR-0008)

- **New `bots` shared plugin.** Ships `eng-lead`, `ops-chief`, `brand-marketing`, `growth-support`, and `watchdog` for the Lean 5-Bot Autonomous Company model, with synchronized manifests for Claude Code, Cursor, and Antigravity, plus concise `SOUL.md`, `north-star.md`, merge gate, security review, and Marketing Dev-Server references.

### software 0.13.0 (ADR-0007)

- **A coordinator per ticket.** The factory no longer runs one coordinator for life. A watcher starts a fresh dispatcher only when the board changed or something is due; the dispatcher claims tickets and launches one coordinator per ticket, in that ticket's own workspace, which its workers share. `run` only schedules the watcher; `once`, `pause`, `resume` and `stop` are modes. See `COORDINATOR.md`, `DISPATCHER.md` and `MEMORY.md` of the `factory` skill.
- **Shared state in the memory folder**, written through the new `scripts/resources.mjs` (claims, resources `slot`/scarce/`merge` with queues, dues, the dispatcher lock, the run status, quota) and read with `scripts/comments.mjs` (trusted comments since the claim).
- **Land updates from trunk** and checks again while holding `merge`, unless the branch already contains trunk.
- **No `factory:hold`.** A hold is the triage role `ready-for-human` with a `## Factory brief`, on every tracker; a pull request carries `ready-for-human` only when a person must merge it. A claim is a `## Factory claim` comment.
- **Settings:** `docs/agents/factory.md` drops `Coordinator:` and gains `Max tickets`, `Conflict rounds` and `Reset keeps`. In each project that runs the factory, stop it, update the plugin, and run `factory setup`: it converts the settings, the memory folder and the `factory:hold` labels. On T3, set the project's worktree cleanup as the reference asks (merged on; inactive, settled and unchanged off) and every setup script to wait for setup (`async: false`).

### software 0.12.0, core 0.6.0 (ADR-0006)

- **Four harnesses.** Claude Code, OpenCode, Antigravity and Cursor, each with a smode harness doc. Cursor and Antigravity get plugin manifests (`.cursor-plugin/`, `.antigravity-plugin/`) and Cursor a marketplace; OpenCode reads the skills `npx skills add … -a opencode` puts in `.agents/skills/`. See `PLATFORMS.md`.
- **OMP and Codex are gone**: their harness docs, manifests, catalogs, every `agents/openai.yaml`, and the OMP grant template.
- **smode works alone.** It starts no worker and picks no model; `verify` and `review` run as separate steps in the same session, starting again from the ticket and the diff. Skills that use sub-agents (`code-review`, `implement-spec`, `research`) run them on the harness's default sub-agent and the session's model.
- **Roles are the factory's.** `docs/agents/roles.md`, its template and `roles.mjs` moved to the `factory` skill; `factory setup` writes the file and `factory setup override` changes chosen roles. smode's `setup` playbook no longer asks for roles. An existing `roles.md` keeps working; only its first paragraph names the factory now.

Remove the OMP and Codex installs, then update:

```bash
omp plugin uninstall core@sanphan-skills --scope project
omp plugin uninstall software@sanphan-skills --scope project
claude plugin update core@sanphan-skills
claude plugin update software@sanphan-skills
```

For Codex, delete the `[plugins."core@sanphan-skills"]` and `[plugins."software@sanphan-skills"]` tables from the project's `.codex/config.toml`. On Oh My Pi, the `smode-<repo>-*` grant keys and `task.perCallModel` in `~/.omp/agent/config.yml` are no longer needed.

### software 0.11.0 (ADR-0005)

- **One factory.** `factory-v2` is now the `factory` skill in the `software` plugin. The `factory` plugin, factory version 1 and its Orca reference are gone. In each project that ran the factory, run `factory setup`: it renames `docs/agents/factory-v2.md` to `docs/agents/factory.md` and keeps its memory, or, for version 1 settings, proposes new ones and upgrades the memory folder in place. A watcher scheduled before this release sends the old wake prompt: run `factory run` again to replace it.
- **No platform agents.** `software-claude` and `software-omp` are gone, with their agents and the OMP TDD rules; `ROLES.md` is gone. Models per role come only from the project's `docs/agents/roles.md`.
- **smode is the entry point.** It starts on its own; every other software skill is user-invoked.
- **Any install.** smode finds a skill by name: next to its own folder, then the harness's skills folders and installed plugins (any marketplace), then up from its folder in a checkout. Skills copied by `npx skills add` work the same as plugins (`PLATFORMS.md`, **Without plugins**). The factory's T3 wake prompt now always reads `factory/SKILL.md` by path.
- **Arguments.** `smode` takes `[<playbook>] <task>`: a first word that names a playbook (`/smode bug-fix the list prints 0 skills`) runs that playbook without routing. Every user-invoked skill that takes an input shows a hint for it (`code-review`, `implement`, `to-tickets`, `triage`, `diagnosing-bugs` and others); `core` 0.5.1 adds one to `grill-me`.

Remove the old plugins from each project, then update `software`:

```bash
claude plugin uninstall factory@sanphan-skills --scope project
claude plugin uninstall software-claude@sanphan-skills --scope project
omp plugin uninstall factory@sanphan-skills --scope project
omp plugin uninstall software-omp@sanphan-skills --scope project
claude plugin update software@sanphan-skills
omp plugin upgrade software@sanphan-skills
```

For Codex, delete the `[plugins."factory@sanphan-skills"]` table from the project's `.codex/config.toml`. Plugins installed at user scope are removed the same way without `--scope project`. On Oh My Pi, plain role keys (`thinker`, `worker`, `reviewer`) left in `~/.omp/agent/config.yml` for the old agents are no longer read; smode's `setup` offers to remove them.
