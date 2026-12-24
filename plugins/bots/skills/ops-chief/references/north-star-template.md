# North Star (`memory/north-star.md`)

Keep this file under ~80 lines in `ops-chief`'s private memory so every prioritization decision stays anchored to current goals. Write "owner has not said" for any value the owner has not given, and give it a row in **Open Gaps**. The metric rows are optional.

```markdown
# North Star

Last updated: YYYY-MM-DD
Next weekly review: YYYY-MM-DD (Monday)

## Vision
- <1–2 sentences describing what the company builds and for whom.> (owner, <Home Chat or Item #n>, confirmed YYYY-MM-DD)
- Draft, not confirmed: <owner's Telegram answer, YYYY-MM-DD; delete once confirmed on the Item>

## Quarterly Goals (Metrics)
| # | Goal, deadline, and what "done" means | Latest real progress (date, source) | Owner last confirmed (date, source) |
|---|---|---|---|
| 1 | **Revenue:** <target MRR / conversion / retention goal> | <order, customer, or release that serves it; or "none since YYYY-MM-DD"> | YYYY-MM-DD, <source> |
| 2 | **Acquisition:** <organic traffic / activation target> | <...> | <...> |
| 3 | **Reliability:** <uptime / zero-regression / support SLA target> | <...> | <...> |

## Priority Projects (Ranked)
Ranking last confirmed by the owner: YYYY-MM-DD, <source>

| Rank | Project | Repo (`owner/repo`) | Current Focus | Revenue / Business Goal |
|---|---|---|---|---|
| 1 | <project-a> | <owner>/<repo-a> | <core initiative> | <measurable MRR / conversion / activation goal> |
| 2 | <project-b> | <owner>/<repo-b> | <maintenance / growth> | <measurable outcome> |

## Active Constraints & Guardrails
Last confirmed by the owner: YYYY-MM-DD, <source>

- Monthly burn / ad budget cap: <cap the owner gave; any spend still needs approval>
- Non-goals this quarter: <explicitly deferred bets>

## Open Gaps (Ranked)
Only what the owner has not given. Delete a row once the owner's answer is recorded above.

| Rank | Missing value | Level (critical / important / nice to have) | What it holds up | Last asked | Postponed until |
|---|---|---|---|---|---|
| 1 | <vision, or the next level of a reached goal> | critical | <decision or work that waits> | YYYY-MM-DD | <date or "-"> |

## Reached
| Goal or vision | Reached on | Evidence (real results, source) |
|---|---|---|
| <goal as the owner gave it> | YYYY-MM-DD | <orders, customers, or numbers that prove it> |
```
