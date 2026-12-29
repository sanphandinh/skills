# SOUL & Memory Reference

Checklist for reviewing every bot's `SOUL.md` and keeping bot memory healthy during `setup`, `change`, and `audit`.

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
3. Write `SOUL.md` **only after the owner explicitly confirms that diff**.
4. Never touch harness-owned files (`harness/<harness>.md` lists them).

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
