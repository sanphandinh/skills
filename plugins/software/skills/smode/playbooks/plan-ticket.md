# Plan ticket

Plan exactly one ticket so that whoever builds it never has to invent a design decision. Change no file and make no commit.

1. Read the ticket the way `docs/agents/issue-tracker.md` says, its spec, the handoff of every ticket that blocked it, `GLOSSARY.md`, the ADRs that touch the area, and the code on the base branch around the seams the ticket names.
   - The ticket's **Decisions** and **Not in this ticket** sections, and later comments on the ticket, are settled: follow them. When an older source (the spec, an earlier decision ticket) says otherwise, the ticket wins, being the later copy; note the conflict under **Decisions**, and ask nothing about it.
   - A ticket that blocks this one and is still open is no question for a person: say so in the summary, and plan against the base branch as it is.
2. Write the plan, one heading per part:
   - **Decisions**: every technical choice the ticket leaves open (where the logic lives, which seam owns it, data shapes, errors, what to reuse), each with its reason and the ADR or existing code it follows. Name the data shape first.
   - **Change map**: the files to change, each with what changes; then the files not to touch, each with why (another ticket's scope, a public contract, generated code). Name the sibling tickets whose files stay untouched.
   - **Interfaces**: the signature of every function, type, endpoint or event the ticket adds or changes.
   - **Tests**: for each acceptance criterion and each of its branches (normal case, edges, errors), the test to write first and where it lives.
   - **Verify**: the commands from `docs/agents/verify.md` that prove each criterion on the real product. Check the environment can reach each one today. When it needs a fixture, account, file, device state or service it lacks, add a question naming what to stage, with test-only coverage as one option.
   - **Door**: `one-way` when the change is hard to walk back (a destructive migration, a published API, a deletion, an outside side effect), else `two-way`, with the reason. A migration is destructive when it drops or renames a table or column, changes a column's type, adds a constraint (`NOT NULL`, `UNIQUE`, foreign key) that existing rows must meet, rebuilds a table, or deletes or rewrites existing rows. A migration that only adds (a table, a nullable column or one with a default, a non-unique index), and that the code of the previous release still runs against, is `two-way`; filling only the columns it adds still counts as adding.
   - **Questions**: every product question the ticket leaves open (what users see or get, scope, wording, which behaviour wins) that neither the ticket's Decisions, its comments, the spec nor an ADR settles, each with options and your recommendation. A part that depends on an open question says `open until question <n> is answered`, never a default to build with. Splitting is not a question: it goes under **Split**.
   - **Split**: apply the size rule. A ticket fits when it makes one user-facing flow work end to end (or, with no user-facing change, changes one seam), has at most six acceptance criteria, and moves the ownership of at most one seam, so one build session finishes it and one review round holds it. When it does not fit, propose smaller tickets in build order, each with what it builds, its acceptance criteria with `Verify:` lines, and which of them blocks it; the first keeps this ticket's number. Otherwise `none`.
3. Keep it reviewable in one sitting: decisions and lists, not prose.
4. Check `git status`: still clean.

**Reply:** the plan. When a work order asks for a result object, give the `plan` object of smode's `RESULTS.md`.
