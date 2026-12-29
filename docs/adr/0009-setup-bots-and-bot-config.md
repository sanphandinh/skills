# Centralize bot harness config, model frame, and SOUL/memory hygiene in `setup-bots`

Each of the five bot skills in `plugins/bots/` (`eng-lead`, `ops-chief`, `brand-marketing`, `growth-support`, `watchdog`) repeated nearly identical **Orca Mechanics** and **Asking the Owner** sections, mixing harness-specific commands with domain authority rules. Adding another harness or changing model mappings meant editing all five skills, and skill updates risked colliding with local bot settings.

We add **`setup-bots`** (`plugins/bots/skills/setup-bots/`, `disable-model-invocation: true`, `bots` `0.9.0`) to configure, update (`change`), or read-only `audit` a set of bots:

- **Generated config outside `skills/`.** `setup-bots` writes `<bot-home>/config/comms.md` and `<bot-home>/config/models.md` outside each bot's `skills/` directory so skill updates never overwrite local configuration, and never touches harness-owned files (for Orca: `AGENTS.md`, `CLAUDE.md`, `bot.json`).
- **One harness doc per harness.** Harness-specific commands live only in `setup-bots/harness/<harness>.md` (`harness/orca.md` today). Supporting another harness means adding one file there without editing the five bot skills.
- **Owner-approved model frame.** Available agents and models are discovered live from the harness and confirmed by the owner into a JSON frame carrying an `ownerApproval` reference, per-tier (`lightweight`, `standard`, `deep`) ordered `allowed` lists plus `current`, and per-bot mappings. `scripts/apply-models.mjs` (zero dependencies, symlink-safe) validates the entire frame before writing anything, refuses any choice outside `allowed` with a non-zero exit, supports `--dry-run` diffs, and writes every bot's `config/models.md` atomically and idempotently. A later automatic routing job may switch `current` only within `allowed`; anything outside the frame requires the owner.
- **Authority stays in the bot skills; fail closed.** Who may approve what (Red Zones, Tier 3 Red Zones, exact-SHA approvals, no confused-deputy approvals, P0 scope) remains in each bot skill. Only the harness-specific way of messaging and verifying an approval moves to `config/comms.md`. If `config/comms.md` is missing or unreadable, a bot stops any work needing approval and reports that `setup-bots` is required. If `config/models.md` is missing, it uses the harness default and reports it.
- **SOUL & memory hygiene.** `setup-bots` checks each `SOUL.md` against a short checklist (no duplicated rules, contradictions, model names/token or turn caps, stale trial limits; points to `config/comms.md` and `config/models.md`), writes edits only after the owner confirms a before/after diff, and enforces harness-safe memory line removal.

## Considered options

- **Keep harness communication and model rules inline in all five bot skills.** Rejected: duplicates dozens of lines across five skills, couples bot domain logic to one harness, and invites drift on every Orca CLI change.
- **Store generated config inside `<bot-home>/skills/<bot>/`.** Rejected: `npx skills update` overwrites the skill directory and would wipe local configuration.
- **Let automatic routing jobs pick any model installed on the host.** Rejected: allows silent cost or quality drift without owner consent. Constraining automatic switches to the owner-approved frame keeps autonomy bounded.

## Consequences

- `plugins/bots/` bumps to `0.9.0` across all three plugin manifests and adds `setup-bots`.
- All five bot skills drop repeated harness mechanics in favour of `## Harness Config` and a lean `## Asking the Owner` pointing to `config/comms.md` and `config/models.md`, with fail-closed rules and zero model names, token caps, or turn caps.
- Existing bots run `setup-bots setup` once after updating to `0.9.0` to generate `config/comms.md`, `config/models.md`, and the approved model frame, and to review `SOUL.md` via diff confirmation.
