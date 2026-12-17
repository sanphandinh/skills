---
name: setup-software-context
description: "Configure this repo for the engineering skills: set up its issue tracker, triage label vocabulary, domain doc layout, agent reply language, and optionally a bug issue template. Run once before first use of the other engineering skills."
disable-model-invocation: true
argument-hint: "[override]"
---

# Setup Software Context

Scaffold the per-repo configuration that the engineering skills assume:

- **Issue tracker**: where issues live (GitHub by default; local markdown is also supported out of the box)
- **Triage labels**: the strings used for the five canonical triage roles
- **Domain docs**: where `GLOSSARY.md` and ADRs live, and the consumer rules for reading them
- **Response language**: which natural language agents use for user-facing prose
- **Bug template**: a fixed-shape bug issue template in the tracker, so every bug reaches an agent with the steps and criteria it needs to reproduce it

This is a prompt-driven skill, not a deterministic script. Explore, present what you found, confirm with the user, then write.

## Override

With `override` as the argument, change chosen parts of a project already set up instead of setting it up again. Explore as step 1 says, then list each section (A to E, and the merge policy when the `factory` skill is installed) with what the files in `docs/agents/` hold for it now, and ask which ones to change; the default is to keep each one. Run steps 2 to 4 for the picked sections only: leave the files and lines of every other section byte for byte, including the `## Agent skills` block's other sub-blocks. Show the diff, then commit the change on its own as "Override software context: <sections>". Without the argument, the skill keeps what it finds, as below.

## Process

### 1. Explore

Look at the current repo to understand its starting state. Read whatever exists; don't assume:

- `git remote -v` and `.git/config`: is this a GitHub repo? Which one?
- `AGENTS.md` and `CLAUDE.md` at the repo root: does either exist? Is there already an `## Agent skills` section in either?
- `GLOSSARY.md` and `GLOSSARY-MAP.md` at the repo root, and the legacy `CONTEXT.md` / `CONTEXT-MAP.md`. If a legacy file exists and is a glossary of domain terms (not, say, the agent context file `CLAUDE.md` links to), offer to `git mv` it to its `GLOSSARY` name and rewrite those names in `docs/agents/domain.md`.
- `docs/adr/` and any `src/*/docs/adr/` directories
- `docs/agents/`: does this skill's prior output already exist? In particular `response-language.md` and its `Reply language:` line
- `.scratch/`: a sign that a local-markdown issue tracker convention is already in use
- Is the `triage` skill installed? (a `triage` skill folder alongside this one, or `triage` in your available skills.) This decides whether Section B runs at all.
- Is the `factory` skill installed? (same check.) This decides whether `docs/agents/merge-policy.md` is written; the factory's own `setup` mode writes `docs/agents/factory.md` later.
- [Bounded contexts](https://martinfowler.com/bliki/BoundedContext.html), in the DDD sense. Almost every repo has just one.

### 2. Present findings and ask

Summarise what's present and what's missing. Then take the sections in order. One section, one answer, then the next.

Lead each section with the recommended answer so the user can accept it in a word. Give a one-line explainer only when the choice genuinely branches; skip the section entirely when exploration already settled it (Section B when `triage` isn't installed, Section C when there's only one bounded context).

**Section A: Issue tracker.**

> Explainer: The "issue tracker" is where issues live for this repo. Skills like `to-tickets`, `triage`, and `to-spec` read from and write to it. They need to know whether to call `gh issue create`, write a markdown file under `.scratch/`, or follow some other workflow you describe. Pick the place you actually track work for this repo.

Default posture: these skills were designed for GitHub. If a `git remote` points at GitHub, propose that. If a `git remote` points at GitLab (`gitlab.com` or a self-hosted host), propose GitLab. Otherwise (or if the user prefers), offer:

- **GitHub**: issues live in the repo's GitHub Issues (uses the `gh` CLI)
- **GitLab**: issues live in the repo's GitLab Issues (uses the [`glab`](https://gitlab.com/gitlab-org/cli) CLI)
- **Local markdown**: issues live as files under `.scratch/<feature>/` in this repo (good for solo projects or repos without a remote)
- **Jira**: issues live in a Jira Cloud project; code and pull requests stay on GitHub or GitLab. Ask for the site URL, the project key, the code host, and the workflow status names for each triage role
- **Other** (Linear, etc.): ask the user to describe the workflow in one paragraph; the skill will record it as freeform prose

Record the choice in `docs/agents/issue-tracker.md`, filling its `Tracker:` line (and for Jira its `Pull requests:` and `Jira statuses:` lines); the `factory` skill reads them. For a local-markdown tracker in a repo hosted on GitHub, fill its `Pull requests:` line with the repository pull requests go to; when several remotes exist, confirm which one with the user instead of guessing. The GitHub and GitLab templates carry a "PRs as a request surface" flag, defaulted **off**. Leave it off: a user who wants external PRs in the triage queue can flip the flag in the file later.

A GitHub or GitLab tracker needs a reachable repo. When the user picks one and no `git remote` points at that host, get the repo URL from them and wire it up (`git init` if needed, `git remote add origin <url>`) before going further. Done when `gh repo view` / `glab repo view` prints the project from inside this directory; if it can't, stop and tell the user what's missing.

**Section B: Triage label vocabulary.** Skip this section entirely if the `triage` skill isn't installed (exploration told you), since an uninstalled skill needs no labels.

If it is installed, ask exactly one question:

> Do you want to keep the default triage labels? (recommended: **yes**)

The defaults are the five canonical roles, each label string equal to its name: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. The `triage-labels.md` seed also has a `spec` row (default string `spec`): it is not a triage role, but the factory uses it to tell a spec from a standalone ticket, so keep the row and create the label too. On **yes**, write them as-is. Only if the user says no, usually because their tracker already uses other names (e.g. `bug:triage` for `needs-triage`), collect the overrides so `triage` applies existing labels instead of creating duplicates.

**Section C: Domain docs.** Default to **single-context** (one `GLOSSARY.md` + `docs/adr/` at the repo root). This fits almost every repo; write it without asking.

Offer **multi-context** (a root `GLOSSARY-MAP.md` pointing to per-context `GLOSSARY.md` files) only when exploration found several bounded contexts. Then confirm which layout they want.

**Section D: Response language.**

> Explainer: Engineering skills draft chat, briefs, and sometimes pull request prose. This setting keeps that text in one language policy for the repo. It does not change domain vocabulary in `GLOSSARY.md`.

Ask exactly one question:

> Should agents **match the language you write in** each message? (recommended: **yes**)

On **yes**, set `Reply language: match-user`. On **no**, ask which fixed language the team wants (`en`, `vi`, or another BCP 47 tag) and set `Reply language:` to that value. If exploration already found a `docs/agents/response-language.md`, propose keeping its current line unless the user wants to change it.

**Section E: Bug issue template.** Ask exactly one question:

> Do you want a bug issue template installed in your tracker? (recommended: **yes**)

> Explainer: A person who hits a bug files it in a fixed shape, in plain language: summary, actual and expected behavior, steps, environment, and reproduction criteria saying what is wrong now and right once fixed. The agent turns those into its own checks. Without the template, a bug reaches an agent in whatever shape the reporter chose, and the agent can only guess which behavior is the bug. The `to-bug` skill writes a report in this shape from a conversation.

On **yes**, the template is installed for the tracker chosen in Section A; see step 4. Skip the section when the user declined bug templates before, or when exploration found a bug template already installed (a `bug.yml` form, a `Bug.md` template, or `.scratch/bugs/`). Other issue templates in the project are left alone either way.

### 3. Confirm and edit

Show the user a draft of:

- The `## Agent skills` block to add to `AGENTS.md` (see step 4)
- The bug template to install and where it goes (or, for Jira and other trackers, the text that will be printed), when Section E was accepted
- The contents of `docs/agents/issue-tracker.md`, `docs/agents/domain.md`, `docs/agents/response-language.md`, `docs/agents/triage-labels.md` (only when `triage` is installed), and `docs/agents/merge-policy.md` (only when `factory` is installed, written from its seed as is)

Let them edit before writing.

### 4. Write

**Pick the file to edit:**

`AGENTS.md` is the single source of project context; every agent reads it.

- If `AGENTS.md` exists, edit it.
- If only `CLAUDE.md` exists, propose moving its content into a new `AGENTS.md` and replacing `CLAUDE.md` with the single line `@AGENTS.md`. Do it only after the user agrees; otherwise edit `CLAUDE.md`.
- If neither exists, create `AGENTS.md`, plus a `CLAUDE.md` containing only `@AGENTS.md`.

If an `## Agent skills` block already exists in the chosen file, update its contents in-place rather than appending a duplicate. Don't overwrite user edits to the surrounding sections. When updating `### Response language`, set the line to the trigger wording below and copy **Reply language:** from `docs/agents/response-language.md` verbatim; do not paraphrase the value.

The block:

```markdown
## Agent skills

### Entry point

Start every software request (a question about the code, a bug, a feature, a refactor, a review, a ticket, a spec, a handoff, setup, the factory) by running the `smode` skill before anything else; it routes the request to a playbook and names it in its first line.

### Issue tracker

[one-line summary of where issues are tracked]. See `docs/agents/issue-tracker.md`.

### Triage labels

[one-line summary of the label vocabulary]. See `docs/agents/triage-labels.md`.

### Domain docs

[one-line summary of layout: "single-context" or "multi-context"]. See `docs/agents/domain.md`.

### Response language

Before writing prose for a person (chat, issue, spec, ticket, brief, PR body), read `docs/agents/response-language.md`. **Reply language:** [copy the `Reply language:` value from that file verbatim, e.g. `match-user`].
```

On GitLab, end the `### Issue tracker` summary with: "Write merge request (MR) descriptions with the `pr` skill."

Always include the `### Entry point` sub-block, worded as above: it makes `smode` the default for every session, since a skill's description alone does not make an agent start it. Include the `### Triage labels` sub-block, and write `docs/agents/triage-labels.md`, only when `triage` is installed and Section B ran. When it isn't, both are omitted.

When Section B ran on GitHub or GitLab, create each configured label the tracker lacks (`gh label create` / `glab label create`).

Then write the docs files using the seed templates in this skill folder as a starting point:

- [issue-tracker-github.md](./issue-tracker-github.md): GitHub issue tracker
- [issue-tracker-gitlab.md](./issue-tracker-gitlab.md): GitLab issue tracker
- [issue-tracker-local.md](./issue-tracker-local.md): local-markdown issue tracker
- [issue-tracker-jira.md](./issue-tracker-jira.md): Jira issue tracker with pull requests on GitHub or GitLab
- [triage-labels.md](./triage-labels.md): label mapping (only if `triage` is installed)
- [merge-policy.md](./merge-policy.md): when pull requests merge without a human (only if `factory` is installed)
- [domain.md](./domain.md): domain doc consumer rules + layout
- [response-language.md](./response-language.md): reply language policy

For "other" issue trackers, write `docs/agents/issue-tracker.md` from scratch using the user's description.

**Bug template.** When the user accepted Section E, install the bug template for the tracker chosen in Section A, from the seed in this skill folder. The seeds carry the whole field contract; copy them as they are.

- [bug-template-github.yml](./bug-template-github.yml): GitHub issue form, written to `.github/ISSUE_TEMPLATE/bug.yml`. Its required fields are enforced by GitHub, and it applies the `bug` label.
- [bug-template-gitlab.md](./bug-template-gitlab.md): GitLab issue template, written to `.gitlab/issue_templates/Bug.md`. GitLab cannot enforce required fields, so the template marks them in text.
- [bug-template-local.md](./bug-template-local.md): local-markdown template, written to `.scratch/bugs/issues/TEMPLATE.md` (create the folder). A bug file is a copy named `.scratch/bugs/issues/<NN>-<slug>.md`, numbered from `01`, with a `Status:` line from the triage vocabulary and a `Category: bug` line. Never write a `spec.md` in `.scratch/bugs/`: a bug is not a spec.
- [bug-template-text.md](./bug-template-text.md): Jira and other trackers. Write no file; print the text for the maintainer to paste into the tracker's bug description template.

Rules for every kind:

- Never overwrite or edit an existing issue template or issue file. When the target file already exists, stop and tell the user instead of replacing it.
- On GitHub and GitLab, create the `bug` label when the tracker lacks it (`gh label create bug` / `glab label create bug`). The string is fixed at `bug`; it is not part of the triage label mapping, so create it even when Section B was skipped.
- Write no bug doc under `docs/agents/`, and add nothing to the `## Agent skills` block.
- A bug never carries the `spec` label.

When updating an existing `docs/agents/response-language.md`, change only the `Reply language:` line (and any user-edited notes) unless the user asked to replace the whole file from the seed.

### 5. Done

Tell the user the setup is complete. Mention they can edit `docs/agents/*.md` directly later (including `Reply language:` in `response-language.md`); re-running this skill is only necessary if they want to switch issue trackers or restart from scratch. When the bug template was installed, say where it went (or that it was printed). When `factory` is installed, the next steps are the `setup-verification` skill, then the `factory` skill's `setup` mode.
