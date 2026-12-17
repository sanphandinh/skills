---
name: to-bug
description: Turn a bug described in plain language into one bug issue in the project's bug template, filed on the configured tracker.
argument-hint: "[<what went wrong>]"
disable-model-invocation: true
---

# To Bug

Turn what a person says about a bug, in their own words, into one **bug issue** in the project's fixed shape, filed on the tracker, so whoever fixes it starts from the same complete report every time. The reporter gives what they did, saw and expected; you give it the shape. Commands, scripts and tests are the fixer's work, so ask the reporter only for what they can see.

The issue tracker and triage label vocabulary should have been provided to you. If not, tell the user to run the `setup-software-context` skill. Follow `docs/agents/response-language.md` for natural language. If that file is missing, use the language of the user's latest message.

## Process

### 1. Find the shape

The project's installed bug template is the shape: `.github/ISSUE_TEMPLATE/bug.yml` on GitHub, `.gitlab/issue_templates/Bug.md` on GitLab, `.scratch/bugs/issues/TEMPLATE.md` on a local tracker, or the bug description template the tracker doc names. Use its fields in its order, its required marks and its labels. With none installed, use the seed for the project's tracker in the `setup-software-context` skill's folder, and tell the user that skill's bug template section installs it.

Then read the **Check the report** section of the `diagnosing-bugs` skill: it is the check the fixer applies to this issue before anything else, so your draft must pass it.

### 2. Gather the report

Start from everything the user already gave: the argument, the conversation, screenshots, recordings, logs. Fill each field from it, keeping the reporter's meaning; tidy the wording, never the claim.

Look up what the project can tell you before asking: the version or commit, the page's route, the name of a screen, a command or a setting in the code. Then ask for each field that is still empty or not reasonable, one question at a time, each with your suggested answer when you can infer one. Questions a reporter can answer are about what they did, saw, expected and used.

Shape the **Reproduction criteria** with the reporter: each checkbox is one thing a person can see that is wrong now and will be right once the bug is fixed. Split a criterion that holds two checks into two checkboxes. One issue holds one bug: when the report holds two unrelated bugs, ask whether to file them as two issues.

Stay on the report: reproducing and diagnosing the bug are the fixer's job.

### 3. Look for a duplicate

Search the tracker's open bug issues for the same symptom, by meaning rather than wording. When one matches, show it and ask whether to add the new details to it as a comment instead of filing a new issue.

### 4. Draft and confirm

Write the title (the symptom in a few words) and the body as the template renders it: one heading per field, with the template's field names (a GitHub issue form renders each field as a `### <label>` heading). Show the whole draft to the user and apply their edits.

This step is done when the user approves the draft and it passes every check in **Check the report**: every required field filled, and each one something a developer who never met the reporter could act on.

### 5. File it

Create the issue with the tracker doc's create operation:

- GitHub and GitLab: the approved title and body, with the `bug` label and any other label the template applies.
- Local markdown: a file `.scratch/bugs/issues/<NN>-<slug>.md` with the next free number, starting from the template, with `Status: needs-triage` and `Category: bug`.

A bug never carries the `spec` label. Leave it unassigned: claiming it is the fixer's step.

Evidence you cannot attach yourself (an image pasted into the conversation, a recording on the user's machine) is named in the Evidence field; tell the user to attach it to the issue.

### 6. Report

Give the issue's link or path, its title and its reproduction criteria, and anything the user still has to attach. Offer to fix it now with the `bug-fix` playbook of the `smode` skill, on the new issue.
