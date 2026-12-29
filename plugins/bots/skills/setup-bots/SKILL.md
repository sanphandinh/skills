---
name: setup-bots
description: "Configure, update, or audit a set of autonomous company bots: harness communication config, owner-approved model frame and per-bot model files, SOUL hygiene, and memory rules. Use when setting up bots for the first time, changing bot models or settings, or auditing bot configuration."
disable-model-invocation: true
argument-hint: "[setup|change|audit] [<bot>...]"
---

# setup-bots

Configures harness-specific communication, owner-approved model routing, `SOUL.md` hygiene, and memory rules for a set of autonomous company bots so each bot's own skill stays focused on its job. Generated config lives inside each bot's home, **outside** its `skills/` folder (`config/comms.md` and `config/models.md`), so skill updates never overwrite it. Never overwrite files the harness owns.

## Modes

Pick the mode from the user's request (default `setup` when configuring bots for the first time):

- **`setup`**: first-time configuration of a set of bots.
- **`change`**: update chosen settings later (for example, models or communication), leaving untouched settings and bots alone.
- **`audit`**: report only; writes nothing. Finds missing or outdated config, models no longer available, `SOUL.md` problems, and stale or duplicated memory.

## Disclosed References

Read each file when its branch triggers:

- `harness/<harness>.md` (currently [`harness/orca.md`](harness/orca.md)): harness-specific commands, bot-home layout, harness-owned files never to overwrite, agent/model discovery, communication and approval-check mechanics, and memory line removal. Read the matching harness doc first; stop if the harness has no file here.
- [`references/soul-and-memory.md`](references/soul-and-memory.md): `SOUL.md` review checklist, before/after diff rule, and memory layout and pruning rules. Read before reviewing any `SOUL.md` or auditing memory.
- [`templates/comms.md`](templates/comms.md): template rendered into each bot's `config/comms.md`.
- [`templates/model-frame.json`](templates/model-frame.json): starter schema for the owner-approved model frame.
- `scripts/apply-models.mjs`: validates the model frame and renders `<bot-home>/config/models.md` for every bot in one atomic, idempotent run.

## Fail-Closed Contract

Every bot configured by this skill follows two fail-closed rules:

- **Missing or unreadable `config/comms.md`:** the bot stops any work that needs an approval and tells the owner that `setup-bots` is required. It never assumes approval.
- **Missing or unreadable `config/models.md`:** the bot uses the harness default for workers and reports the missing file.

## Mode 1: `setup`

Run these steps in order. Confirm each owner decision before writing.

1. **Identify harness and bots.** Read `harness/<harness>.md`. Discover existing bots and their home directories, confirm which bots are in scope, and note the harness-owned files that must never be edited.
2. **Configure communication (`config/comms.md`).** Using `harness/<harness>.md` and `templates/comms.md`, prepare `<bot-home>/config/comms.md` for each bot covering:
   - handoff, question, answer, and passive status mechanics;
   - item and thread usage;
   - asking the owner (one-contact routing through `ops-chief` when present, `ops-chief`'s own owner channels and long-material doc flow, direct fallback when `ops-chief` is absent or paused, and P0 fallback for bots whose skill defines one);
   - verifying an owner approval in this harness;
   - removing a line from `MEMORY.md` the harness's way.
   Confirm the plan with the owner, then write each bot's `config/comms.md`.
3. **Configure models (approved frame + `config/models.md`).**
   - Detect which agents and models the user actually has using the discovery commands in `harness/<harness>.md`. Never invent or hardcode model IDs.
   - Propose a **model frame** (`templates/model-frame.json`): for each capability tier (`lightweight`, `standard`, `deep`), an ordered `allowed` list of `{ agent, model, effort }` entries plus the `current` choice, and each bot's own tier (or explicit `own` allowed/current entry) and worker tiers.
   - Confirm the frame with the owner before writing anything. Record the owner's approval reference and date in `ownerApproval` (`ref` and `date`) in the frame file.
   - Run `scripts/apply-models.mjs --frame <frame-path> --dry-run` and show the diff.
   - Once confirmed, run `scripts/apply-models.mjs --frame <frame-path>` to write every bot's `config/models.md` atomically, and apply each bot's own default agent/model/effort in the harness using `harness/<harness>.md` if the owner wants live bot defaults updated now.
4. **Review each `SOUL.md`.** Follow [`references/soul-and-memory.md`](references/soul-and-memory.md) to check every bot's `SOUL.md` against the checklist. Ensure `SOUL.md` points to `config/comms.md` and `config/models.md` and does not copy them. Propose edits as a before/after diff and write only after the owner confirms that diff.
5. **Confirm memory rules.** Check `MEMORY.md`, topic files, lessons, and open items against [`references/soul-and-memory.md`](references/soul-and-memory.md). Report any cleanup needed and remove lines only with the harness command in `harness/<harness>.md` after owner confirmation.

## Mode 2: `change`

1. Ask which setting to change (`comms`, `models`, `soul`, or `memory`) and which bots are affected. Leave every other setting and bot untouched.
2. **Model changes:**
   - Switching `current` to another entry already in that tier's `allowed` list: run `scripts/apply-models.mjs --frame <frame-path> --set-current <tier> --agent <a> --model <m> [--effort <e>] --dry-run`, inspect the diff, then run without `--dry-run` and sync affected bots' own defaults in the harness if needed.
   - Adding, removing, or reordering entries in `allowed` (or changing a bot's tier assignment): re-detect available agents/models via `harness/<harness>.md`, confirm the updated frame with the owner, update `ownerApproval`, preview with `--dry-run`, then apply.
3. **Communication, SOUL, or memory changes:** follow the matching step from `setup`, showing a before/after diff for any `SOUL.md` edit and writing only after owner confirmation.

## Mode 3: `audit` (Read-Only)

Write nothing in this mode. Inspect every bot in scope and report findings grouped by bot:

1. **Config presence and freshness:** check for missing or unreadable `config/comms.md` and `config/models.md`, and verify no harness-owned file was modified by hand where detectable.
2. **Model frame and availability:** run `scripts/apply-models.mjs --frame <frame-path> --check` and `--dry-run` to detect invalid frames or drift between the frame and any bot's `config/models.md`. Compare every entry in the frame against currently available agents/models from `harness/<harness>.md` and flag any unavailable agent or model.
3. **SOUL hygiene:** check each bot's `SOUL.md` against every item in the checklist in [`references/soul-and-memory.md`](references/soul-and-memory.md).
4. **Memory health:** check `MEMORY.md`, topic files, and lessons for stale, duplicated, or misplaced lines per [`references/soul-and-memory.md`](references/soul-and-memory.md).

## Automatic Routing Within the Frame

A later automatic job may switch a tier's `current` choice **only** among the entries already listed in that tier's `allowed` array in the approved frame:

1. Run `scripts/apply-models.mjs --frame <frame-path> --set-current <tier> --agent <a> --model <m> [--effort <e>]`. The script validates the entire frame and refuses any choice outside `allowed` with a non-zero exit before writing anything.
2. Update affected bots' own defaults in the harness using the command in `harness/<harness>.md`.
3. Any model, agent, or effort outside the approved frame requires the owner via `setup-bots change`.
