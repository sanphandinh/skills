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
- **`audit`**: report only; writes nothing. Finds missing or outdated config, drifted files, models no longer available, `SOUL.md` problems, and stale or duplicated memory.

## Disclosed References

Read each file when its branch triggers:

- `harness/<harness>.md` (currently [`harness/orca.md`](harness/orca.md)): harness-specific commands, bot-home layout, harness-owned files never to overwrite, agent/model discovery, marked communication sections, and memory line removal. Read the matching harness doc first; stop if the harness has no file here.
- [`references/soul-and-memory.md`](references/soul-and-memory.md): `SOUL.md` review checklist, before/after diff rule, routing table for new owner rules and facts, and memory layout and pruning rules. Read before reviewing any `SOUL.md` or auditing/updating memory.
- [`templates/comms.md`](templates/comms.md): layout rendered deterministically into each bot's `config/comms.md`.
- [`templates/model-frame.json`](templates/model-frame.json): starter schema for the shared bot frame file.
- `scripts/apply-comms.mjs`: validates the frame and renders `<bot-home>/config/comms.md` deterministically from marked sections of `harness/<harness>.md` (never retype `config/comms.md` by hand).
- `scripts/apply-models.mjs`: validates the frame (including `ownerApproval.fingerprint`) and renders `<bot-home>/config/models.md` for every bot in one atomic, idempotent run.

## Fail-Closed Contract

Every bot configured by this skill follows two fail-closed rules:

- **Missing or unreadable `config/comms.md`:** the bot stops any work that needs an approval and reports that `setup-bots` is required using the harness's own default way of asking the owner. It never assumes approval. A bot whose skill defines a P0 fallback still raises a P0 emergency to the owner at once using that same default way; this never grants an approval.
- **Missing or unreadable `config/models.md`:** the bot uses the harness default for workers and reports the missing file.

## Mode 1: `setup`

Run these steps in order. Confirm each owner decision before writing.

1. **Identify harness and bots.** Read `harness/<harness>.md`. Discover existing bots and their home directories, confirm which bots are in scope, and note the harness-owned files that must never be edited.
2. **Build the frame (communication + models).**
   - Detect which agents and models the user actually has using the discovery commands in `harness/<harness>.md`. Never invent or hardcode model IDs.
   - Propose the frame (`templates/model-frame.json`): per tier (`lightweight`, `standard`, `deep`), an ordered `allowed` list of `{ agent, model, effort }` entries plus `current`; per bot, its existing `home` directory (never inside `skills/`), `ownTier` (or custom `own` `{ allowed, current }`), `workerTiers`, `contactMode` (`sibling`, `single-contact`, or `direct`), and `p0Fallback` (`true` only for bots whose skill defines P0 fallback).
   - Confirm the frame with the owner before writing anything. Record the owner's approval reference (`ref`), `date`, and `fingerprint` (computed with `node scripts/apply-models.mjs --frame <frame-path> --print-fingerprint`). The approval fingerprint catches accidental unapproved edits to allowed lists or bot assignments; it is a mistake-catcher, not a security control.
3. **Render `config/comms.md` and `config/models.md`.**
   - Preview both with `--dry-run`:
     - `node scripts/apply-comms.mjs --frame <frame-path> --dry-run`
     - `node scripts/apply-models.mjs --frame <frame-path> --dry-run`
   - Once confirmed, run both without `--dry-run` to write every bot's `config/comms.md` and `config/models.md` atomically, and apply each bot's own default agent/model/effort in the harness using `harness/<harness>.md` if the owner wants live bot defaults updated now.
4. **Review each `SOUL.md`.** Follow [`references/soul-and-memory.md`](references/soul-and-memory.md) to check every bot's `SOUL.md` against the checklist. Ensure `SOUL.md` points to `config/comms.md` and `config/models.md` and does not copy them. Propose edits as a before/after diff and write only after the owner confirms that diff.
5. **Confirm memory rules.** Check `MEMORY.md`, topic files, lessons, and open items against [`references/soul-and-memory.md`](references/soul-and-memory.md). Report any cleanup needed and remove lines only with the harness command in `harness/<harness>.md` after owner confirmation.

## Mode 2: `change`

1. Ask which setting to change (`comms`, `models`, `soul`, or `memory`) and which bots are affected. Leave every other setting and bot untouched.
2. **Model changes:**
   - Switching `current` to another entry already in `allowed`: run `node scripts/apply-models.mjs --frame <frame-path> --set-current <tier> --agent <a> --model <m> [--effort <e>] --dry-run` (or `--set-current own --bot <name> ...` for a bot with a custom `own` pool), inspect the diff, then run without `--dry-run` and sync affected bots' own defaults in the harness if needed. Switching `current` does not change `ownerApproval.fingerprint`.
   - Adding, removing, or reordering entries in `allowed` (or changing a bot's tiers, `contactMode`, or `p0Fallback`): re-detect available agents/models via `harness/<harness>.md`, confirm the updated frame with the owner, update `ownerApproval` (`ref`, `date`, and `fingerprint` from `--print-fingerprint`), preview with `--dry-run`, then apply.
3. **Communication, SOUL, or memory changes:** re-render `config/comms.md` with `node scripts/apply-comms.mjs --frame <frame-path>`, and follow [`references/soul-and-memory.md`](references/soul-and-memory.md) for any `SOUL.md` or memory edit (an owner's direct instruction counts as confirmation for that exact edit; everything else needs a confirmed before/after diff).

## Mode 3: `audit` (Read-Only)

Write nothing in this mode. Inspect every bot in scope and report findings grouped by bot:

1. **Config presence and drift:** run `node scripts/apply-comms.mjs --frame <frame-path> --check` and `node scripts/apply-models.mjs --frame <frame-path> --check`. Both write nothing, exit `0` when valid and in sync, exit `1` on an invalid frame or fingerprint mismatch, and exit `2` on missing or drifted generated files.
2. **Model availability:** compare every entry in the frame against currently available agents/models from `harness/<harness>.md` and flag any unavailable agent or model.
3. **SOUL hygiene:** check each bot's `SOUL.md` against every item in the checklist in [`references/soul-and-memory.md`](references/soul-and-memory.md).
4. **Memory health:** check `MEMORY.md`, topic files, and lessons for stale, duplicated, or misplaced lines per [`references/soul-and-memory.md`](references/soul-and-memory.md).

## Automatic Routing Within the Frame

A later automatic job may switch a tier's (or a bot's custom `own` pool's) `current` choice **only** among the entries already listed in `allowed` in the approved frame:

1. Run `node scripts/apply-models.mjs --frame <frame-path> --set-current <tier> --agent <a> --model <m> [--effort <e>]` (or `--set-current own --bot <name> ...`). The script validates the entire frame and refuses any choice outside `allowed` with exit `1` before writing anything.
2. Update affected bots' own defaults in the harness using the command in `harness/<harness>.md`.
3. Any model, agent, or effort outside the approved frame requires the owner via `setup-bots change`.
