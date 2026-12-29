# SOUL & Memory Reference

Checklist for reviewing every bot's `SOUL.md`, routing new owner rules and facts to the right store, and keeping bot memory healthy during `setup`, `change`, and `audit`.

## SOUL.md Review Checklist

Review each bot's `SOUL.md` against all five criteria:

1. **No duplicated rules:** Remove workflow steps, merge-gate details, or communication procedures that already live in the bot's skill or repeat across sibling bots. Keep only the bot's identity, role boundaries, and short pointers.
2. **No contradictions:** Check `SOUL.md` against the bot's skill, `config/comms.md`, and `config/models.md`. Flag and resolve any conflicting rule (for example, an old `SOUL.md` saying a bot asks the owner directly when `config/comms.md` routes through `ops-chief`).
3. **No models, token caps, or turn caps:** Remove any concrete model names, provider names, token/context budgets, or turn limits from `SOUL.md`. Models live in `config/models.md`.
4. **No stale trial limits:** Remove temporary rollout caps, one-off trial freezes, or dated experiment constraints that no longer apply.
5. **Lean length and config pointers:** Keep `SOUL.md` short (persona + role boundaries + pointers). `SOUL.md` must point to `config/comms.md` and `config/models.md` and **never** copy their contents:
   ```markdown
   - Read `config/comms.md` for harness messaging, owner escalation, and approval checks (fail closed if missing).
   - Read `config/models.md` before starting any worker (fall back to harness default and report if missing).
   ```

### Diff Confirmation Rule

Whenever `SOUL.md` changes are proposed (in `setup` or `change`):

1. Present the exact **before/after diff** to the owner.
2. Explain each removal or edit in one line tied to the checklist above.
3. Write `SOUL.md` **only after the owner explicitly confirms that diff** (exception: an owner's direct instruction to change how the bot works counts as confirmation for **exactly that edit**; everything else needs the diff confirmed).
4. Never touch harness-owned files (`harness/<harness>.md` lists them).

## Where a New Owner Rule or Fact Goes

When the owner gives a new rule, preference, or fact, route it to **exactly one place** and remove any older rule it supersedes in the same change:

| Kind of rule or fact | Where it goes | Who confirms | What it replaces |
| --- | --- | --- | --- |
| Reusable process or authority rule across every deployment of the bot | **Skill** (`skills/<bot>/SKILL.md` or its references, via repo PR) | Owner / repo maintainer (PR review) | Older skill rule or ad-hoc copy in `SOUL.md` |
| Harness comms, contact mode, P0 fallback, or approved model tier/choice | **Config** (`model-frame.json` → `config/comms.md` / `config/models.md` via scripts) | Owner (frame approval + `--dry-run` diff; automatic routing may switch `current` inside `allowed` only) | Previous generated `config/comms.md` or `config/models.md` |
| Local persona, role boundary, or standing bot-specific preference | **`SOUL.md`** | Owner's direct instruction for that exact edit; otherwise owner confirms before/after diff | Conflicting or superseded line in `SOUL.md` |
| Short dated durable fact or lightweight runtime default (allowlist, concurrency, standing automation ID) | **One-line memory** (`MEMORY.md`) | Owner directly for owner-only settings; bot for durable operational facts | Previous line stating the same fact (removed via harness memory-forget command) |
| Structured mutable domain state (`north-star.md`, `brand.md`, `products/*.md`, `faq.md`, `incidents.md`, `content-calendar.md`, `research/*.md`) | **Topic file** (`memory/<topic>.md`) | Owner for strategy/goals/profile facts; bot for operational tracking | Superseded entry in that topic file (and any duplicate line in `MEMORY.md`) |
| Short dated takeaway from finished work or a closed item | **Lessons** (`memory/lessons.md` or `memory/journal/`) | Bot (owner if promoted to a skill or `SOUL.md`) | Superseded lesson (deleted once folded into a skill or check) |
| Active commitment, open question, linked worker, PR, or checkpoint | **Item** (harness tracker) | Bot (owner answers `Needs you` questions) | Previous status/note on that Item; closed when done |

**Update rules:**
- **One place per rule:** Never copy a rule into a second file. If a rule moves (for example, from `SOUL.md` into a skill or `config/`), delete the old copy in the same change.
- **Replace in the same change:** Adding a rule or updated fact removes the older rule or fact it supersedes in the same change.
- **Confirmation scope:** An owner's direct instruction to change how the bot works counts as confirmation for **exactly that edit**; every other edit (audits, cleanups, inferred rewrites, or broader changes) requires the owner to confirm a before/after diff before writing.

## Memory Layout & Pruning

Each bot owns its own private memory inside its home; never sync memory across bots.

| Store | What belongs here | What does NOT belong here | When to prune |
| --- | --- | --- | --- |
| `MEMORY.md` | Short, dated one-line durable facts and lightweight runtime defaults (e.g. concurrency limit, owner-confirmed allowlists, standing automation IDs). | Active incidents, project rosters, multi-line procedures, copied config, or temporary notes. | Whenever a fact is superseded, duplicated in a topic file, or stale/expired. |
| `memory/<topic>.md` | Structured mutable state owned by one bot (`north-star.md`, `brand.md`, `products/<product>.md`, `faq.md`, `incidents.md`, `content-calendar.md`, `research/<topic>.md`). | Another bot's state or rules that belong in a skill. | Archive or trim resolved sections (e.g. old closed incidents, completed drafts) when they stop guiding active work. |
| Lessons (`memory/lessons.md` or `memory/journal/`) | Short dated takeaways from finished work or closed items. | Raw logs, full transcripts, or rules already promoted into a skill. | Remove once superseded or folded into a skill/check. |
| Items (harness tracker) | Active commitments, open questions, linked workers, PRs, and checkpoints. | Long-term reference facts that belong in `MEMORY.md` or a topic file. | Close when done or dropped; remove linked reminders when settled. |

### Removing Lines from `MEMORY.md`

Always use the harness's memory-removal command documented in `harness/<harness>.md`. Never delete lines from `MEMORY.md` by raw file edit on a harness that restores removed lines at turn end.

### Audit Checks for Memory

During `setup-bots audit` (read-only):

- Flag `MEMORY.md` lines that are stale, undated, duplicated in a topic file, or holding active/mutable state (such as open incidents or cached repo rosters).
- Flag topic files containing copied skill rules or another bot's portfolio/state.
- Report exact file paths and lines to prune; write nothing.
