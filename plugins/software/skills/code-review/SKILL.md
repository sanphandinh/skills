---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (logic, architecture, security, and documented repo standards) and Spec (does the code match what the originating issue/spec asked for?). Defaults to one sequential pass; splits into parallel sub-agents only for large or multi-module diffs. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."
argument-hint: "[<fixed point: commit, branch, tag or PR>]"
disable-model-invocation: true
---

Two-axis review of the changes since a fixed point the user supplies:

- **Standards & Security**: does the code conform to this repo's documented architecture/coding standards and hold up on logic and security?
- **Spec**: does the code faithfully implement the originating issue / spec?

Automated linters, type checkers, and test suites own formatting, conventions, and test execution; do not spend review effort re-checking what tooling already enforces. Focus on **logic, architecture, spec conformance, and security**.

By default, run **both axes in one sequential pass** inside the current session (Standards & Security first, then Spec), keeping the two reports strictly separate under `## Standards` and `## Spec`. When the caller asks for a single pass, always run one sequential pass whatever the diff size; otherwise split into **two parallel read-only sub-agents** only when the diff exceeds **400 changed lines of code**. Start any spawned sub-agent with a fresh context window.

The issue tracker should have been provided to you. If not, tell the user to run the `setup-software-context` skill. Follow `docs/agents/response-language.md` for natural language. If that file is missing, use the language of the user's latest message when there is one; otherwise the language of the ticket or spec when it has prose, else the latest human comment on it, else English.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

The diff is `git diff --merge-base <fixed-point>` plus the untracked files (`git ls-files --others --exclude-standard`). List the commits with `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, not inside two parallel sub-agents.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.), fetched via the workflow in the tracker doc.
2. A path the user passed as an argument.
3. A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the standards sources

Search the repo for every file that documents how code should be written. When `CODING_STANDARDS.md` or `CONTRIBUTING.md` exists, it must be on the list.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

### 4. Run both axes (single pass by default; parallel sub-agents only on large diffs)

- **Default (single pass, or ≤400 changed lines of code):** run the Standards & Security brief yourself first, then the Spec brief, in one sequential pass, keeping the two reports strictly separate. When the caller asks for a single pass, use this path regardless of size.
- **Large diff (>400 changed lines of code, when the caller did not ask for a single pass):** issue both read-only sub-agent calls together in the foreground (default read-only kind, on the session's model; pass no model) and aggregate the reports they return. If sub-agents are unavailable, fall back to the single sequential pass.

**Standards & Security brief** (also used as the Standards sub-agent prompt):

- Both diff commands and the commit list.
- The list of standards-source files you found in step 3, **plus the smell baseline from step 3** pasted in full (when delegating to a sub-agent).
- The brief: "Report, per file/hunk where relevant: (a) security risks (auth/access checks, secrets/PII exposure, injection, unsafe dependencies/config); (b) logic or architectural defects and every place the diff violates a documented standard (cite file + rule); and (c) any baseline smell you spot (name it and quote the hunk). Distinguish hard violations from judgement calls: security defects and documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Skip anything a formatter, linter, or type checker already enforces. Review this one axis only: do not comment on whether the change matches its spec. Do not edit files."

**Spec brief** (also used as the Spec sub-agent prompt):

- Both diff commands and the commit list.
- The path or fetched contents of the spec.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Review this one axis only: do not comment on style or conventions. Do not edit files."

If the spec is missing, skip the Spec axis and note "no spec available" in the final report.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. List findings only (or `No findings.` when clean) — do not list everything that passed. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

End with a one-line summary: total findings per axis, the worst issue _within each axis_ (if any), and what was not checked. Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.
