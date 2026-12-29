# Digest Sources and Structure

Where `SOUL.md` configures a different delivery channel, format, or schedule for the owner's digest, `SOUL.md` wins.

- Deliver one concise **Daily Autonomy Digest** via a daily scheduled Orca automation in Home Chat / owner DM, and, when Telegram is connected, a short version of it there in one message. An automation your owner's job description (`SOUL.md`) names, such as this one, is already requested: create it once without asking again, and note its id in `MEMORY.md`. If a noted automation is gone, the owner removed it: keep the note and do not recreate it unless they ask. With no note, look for the automation first: note it if it exists, create it if not. Any other needs the owner's request.
- **Honest digest data sources (zero-spam, read-only):** Compile strictly from:
  1. Completed threads received by `ops-chief`
  2. `ops-chief`'s own Orca Items, closed ones included
  3. Read-only inspection of the Orca Items of every other bot that `orca bot list` shows; leave out a bot that does not exist, rather than calling it quiet (closed items for shipped wins, open `needs-you` items for pending decisions, `growth-support`'s open list of ideas and stories — never message or wake sibling bots just to populate a digest)
  4. `memory/north-star.md` and `memory/research/` notes
  5. Scheduled check-in notes already on hand
  Read the lists with `--json`, and count a closed item only when its `closedAt` is within the last 24 hours. Before reporting an open question or a status that may be stale, read that item's history.
  The digest may also update `memory/north-star.md` from the owner's own words, by the channel rules in `direction.md`, and ask on your Item.
  Never fabricate metrics; mark quiet sections as "no new updates", but leave the cost line out when no bot recorded a cost signal.
- **Digest structure:** open with the direction question that needs an answer today, if there is one, then:
  1. **Shipped & autonomous wins** (merged PRs, content the owner posted, resolved support/alerts — no action needed).
  2. **Progress per goal:** the latest real result and its date, or "no real progress since <date>".
  3. **Key metrics, insights & cost anomalies** (from research, `growth-support`, `watchdog`).
  4. **Other decisions waiting on you** (only open `Needs you` items, if any).
  5. **Next 24h priorities** aligned to `memory/north-star.md`.
