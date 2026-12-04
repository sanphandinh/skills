import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { bodyBlockers, triageLabels } from "./frontier.mjs";
import * as res from "./resources.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "frontier.mjs");
const REPO = "acme/app";

const issue = (number, title, labels = [], extra = {}) => ({
  number,
  title,
  state: "open",
  labels: labels.map((name) => ({ name })),
  created_at: `2026-11-${String(number).padStart(2, "0")}T00:00:00Z`,
  body: "",
  issue_dependencies_summary: { blocked_by: 0 },
  ...extra,
});

// A project with factory settings, claims, triage labels mapping ready-for-agent to
// `agent-ok`, and `gh api` fixtures (one JSON file per endpoint; none is a 404).
function setup({ issues, subIssues = {}, blockedBy = {}, claimed = [] }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "factory-frontier-"));
  const agents = path.join(root, "docs", "agents");
  fs.mkdirSync(agents, { recursive: true });
  fs.writeFileSync(path.join(agents, "factory.md"), `# Factory\n\nMax tickets: 9\nMemory: ${path.join(root, "memory")}\n`);
  fs.writeFileSync(
    path.join(agents, "triage-labels.md"),
    "| Role | Label | Meaning |\n|---|---|---|\n| `ready-for-agent` | `agent-ok` | ready |\n| `ready-for-human` | `human` | person |\n",
  );
  const c = res.open(root);
  for (const n of claimed) res.claim(c, n);
  const dir = path.join(root, "fixtures");
  fs.mkdirSync(dir);
  const put = (endpoint, body) => fs.writeFileSync(path.join(dir, endpoint.replace(/\//g, "_") + ".json"), JSON.stringify(body));
  put(`repos/${REPO}/issues?state=open&per_page=100`, issues);
  for (const [spec, children] of Object.entries(subIssues)) put(`repos/${REPO}/issues/${spec}/sub_issues`, children.map((n) => ({ number: n })));
  for (const [n, list] of Object.entries(blockedBy)) put(`repos/${REPO}/issues/${n}/dependencies/blocked_by`, list);
  return { root, dir };
}

function run({ root, dir }) {
  const r = spawnSync(process.execPath, [SCRIPT, "--root", root, "--repo", REPO], {
    encoding: "utf8",
    env: { ...process.env, FACTORY_GH_FIXTURES: dir },
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

const numbers = (list) => list.map((x) => x.number);

test("triageLabels reads the project's label strings and keeps a role's own name when unmapped", () => {
  const { root } = setup({ issues: [] });
  const L = triageLabels(root);
  assert.equal(L["ready-for-agent"], "agent-ok");
  assert.equal(L["ready-for-human"], "human");
  assert.equal(L.wontfix, "wontfix");
});

test("bodyBlockers reads the Blocked by section and line, issue links of this repo included", () => {
  assert.deepEqual(bodyBlockers("## What\n\nsee #9\n\n## Blocked by\n\n- #3\n- https://github.com/acme/app/issues/4\n\n## Notes\n#10", REPO), [3, 4]);
  assert.deepEqual(bodyBlockers("**Blocked by:** #5, #6\n\nText #7", REPO), [5, 6]);
  assert.deepEqual(bodyBlockers("Blocked by: None (can start immediately)", REPO), []);
  assert.deepEqual(bodyBlockers("Blocked by: https://github.com/other/repo/issues/8", REPO), []);
});

test("frontier: open native or body blockers keep a ticket off it; a claimed ticket with an open blocker is reported", () => {
  const out = run(
    setup({
      issues: [
        issue(1, "Spec", ["spec", "agent-ok"]),
        issue(2, "Ready"),
        issue(3, "Native blocked", [], { issue_dependencies_summary: { blocked_by: 1 } }),
        issue(4, "Body blocked", [], { body: "## Blocked by\n\n- #2\n" }),
        issue(5, "Claimed but blocked", [], { issue_dependencies_summary: { blocked_by: 1 } }),
        issue(6, "Blocked by a closed ticket", [], { body: "Blocked by: #40" }),
      ],
      subIssues: { 1: [2, 3, 4, 5, 6, 40] },
      blockedBy: { 3: [{ number: 2, state: "open" }, { number: 41, state: "closed" }], 5: [{ number: 4, state: "open" }] },
      claimed: [5],
    }),
  );
  assert.deepEqual(numbers(out.frontier), [2, 6]);
  assert.deepEqual(out.blocked.map((b) => [b.number, b.blockers]), [[3, [2]], [4, [2]]]);
  assert.deepEqual(out.claimedBlocked.map((b) => [b.number, b.blockers]), [[5, [4]]]);
});

test("frontier: hold, needs-* and wontfix labels, unapproved specs and claims keep tickets off it", () => {
  const out = run(
    setup({
      issues: [
        issue(1, "Approved spec", ["spec", "agent-ok"]),
        issue(2, "Held", ["human"]),
        issue(3, "Needs info", ["needs-info"]),
        issue(4, "Won't", ["wontfix"]),
        issue(5, "Claimed"),
        issue(6, "Draft spec", ["spec"]),
        issue(7, "Of the draft spec", ["agent-ok"]),
      ],
      subIssues: { 1: [2, 3, 4, 5], 6: [7] },
      claimed: [5],
    }),
  );
  assert.deepEqual(numbers(out.frontier), []);
  assert.deepEqual(out.skipped.map((s) => [s.number, s.reason]), [
    [2, "carries human"],
    [3, "carries needs-info"],
    [4, "carries wontfix"],
    [7, "spec #6 is not approved (no agent-ok)"],
  ]);
});

test("frontier order: fix tickets, then specs by priority and age in sub-issue order, then standalone tickets by age", () => {
  const out = run(
    setup({
      issues: [
        issue(1, "Old p2 spec", ["spec", "agent-ok"]),
        issue(2, "p1 spec", ["spec", "agent-ok", "priority:p1"]),
        issue(3, "Standalone old", ["agent-ok"]),
        issue(4, "Fix trunk: test is red at abc1234", ["agent-ok"]),
        issue(5, "Of old p2, listed second"),
        issue(6, "Of old p2, listed first"),
        issue(7, "Of p1"),
        issue(8, "Standalone new", ["agent-ok"]),
        issue(9, "Not agent-ready, no spec"),
      ],
      subIssues: { 1: [6, 5], 2: [7] },
    }),
  );
  assert.deepEqual(numbers(out.frontier), [4, 7, 6, 5, 3, 8]);
  assert.deepEqual(out.frontier.map((x) => x.kind), ["fix", "spec", "spec", "spec", "standalone", "standalone"]);
  assert.equal(out.frontier[1].priority, "p1");
});
