#!/usr/bin/env node
// The dispatcher's frontier on a GitHub tracker: the tickets it may claim now, in
// claim order, so no model has to work out blockers or labels itself.
//
//   node frontier.mjs --repo <owner/repo> [--root <project>]
//
// It reads the open issues, the sub-issues of every open spec, the native blockers
// (`issue_dependencies_summary.blocked_by`) and the `Blocked by` section or line of
// each body, the labels `docs/agents/triage-labels.md` maps the roles to, and the
// claims in the memory folder. A ticket is on the frontier when it is open, belongs
// to an approved spec (the spec carries the agent-ready label) or is standalone and
// agent-ready, has no open blocker, carries no ready-for-human, needs-* or wontfix,
// and is not claimed. Order: `Fix trunk:` tickets, then specs by priority
// (p1, p2, p3; no label is p2; older first) in sub-issue order, then standalone
// tickets, older first.
//
// Output: `frontier` (claimable, in order), `blocked` (open blockers named),
// `skipped` (with the reason), and `claimedBlocked`: claimed tickets that still
// have an open blocker, which a coordinator must not build yet.
//
// FACTORY_GH_FIXTURES=<dir> answers `gh api` from fixtures (gh.mjs); the tests use it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NotFound, ghList, ghObject } from "./gh.mjs";
import * as res from "./resources.mjs";

const ROLES = ["ready-for-agent", "ready-for-human", "needs-triage", "needs-info", "wontfix", "spec"];

// Role → label string, from the table in triage-labels.md; a role it does not map keeps its own name.
export function triageLabels(root) {
  const labels = Object.fromEntries(ROLES.map((r) => [r, r]));
  const file = path.join(root, "docs", "agents", "triage-labels.md");
  if (!fs.existsSync(file)) return labels;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const cells = line.split("|").map((c) => c.trim().replace(/^`|`$/g, ""));
    if (cells.length >= 4 && ROLES.includes(cells[1]) && cells[2]) labels[cells[1]] = cells[2];
  }
  return labels;
}

// Issue numbers in the body's `## Blocked by` section or `Blocked by:` line.
export function bodyBlockers(body, repo) {
  const text = String(body ?? "");
  const parts = [];
  const section = text.match(/^#+\s*Blocked by\s*$([\s\S]*?)(?=^#+\s|(?![\s\S]))/im);
  if (section) parts.push(section[1]);
  for (const m of text.matchAll(/^[\s>*_-]*Blocked by\**:?\**[ \t]*(.+)$/gim)) parts.push(m[1]);
  const found = new Set();
  const url = new RegExp(`github\\.com/${repo.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}/issues/(\\d+)`, "gi");
  for (const p of parts) {
    for (const m of p.matchAll(url)) found.add(Number(m[1]));
    for (const m of p.replace(url, "").matchAll(/(?:^|[^\w/])#(\d+)\b/g)) found.add(Number(m[1]));
  }
  return [...found].sort((a, b) => a - b);
}

const PRIORITY = { "priority:p1": 1, "priority:p2": 2, "priority:p3": 3 };
const priorityOf = (issue) => Math.min(...issue.labels.map((l) => PRIORITY[l] ?? 2), 2);
const isFix = (issue) => /^Fix trunk:/i.test(issue.title);

export function frontier({ root, repo }) {
  const L = triageLabels(root);
  const claimed = new Set(res.tickets(res.open(root)).tickets.filter((t) => t.claimed).map((t) => String(t.ticket)));

  const open = new Map();
  for (const x of ghList(`repos/${repo}/issues?state=open&per_page=100`)) {
    if (x.pull_request) continue;
    open.set(x.number, { ...x, labels: (x.labels ?? []).map((l) => (typeof l === "string" ? l : l.name)) });
  }
  const has = (issue, role) => issue.labels.includes(L[role]);
  const stop = (issue) =>
    has(issue, "ready-for-human") ? L["ready-for-human"]
    : has(issue, "wontfix") ? L.wontfix
    : issue.labels.find((l) => l === L["needs-info"] || l === L["needs-triage"] || l.startsWith("needs-")) ?? null;

  const byAge = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.number - b.number;
  const specs = [...open.values()].filter((x) => has(x, "spec")).sort((a, b) => priorityOf(a) - priorityOf(b) || byAge(a, b));
  const ofSpec = new Map(); // ticket → spec
  const groups = [];
  for (const spec of specs) {
    const children = ghList(`repos/${repo}/issues/${spec.number}/sub_issues`).map((x) => x.number);
    for (const n of children) if (!ofSpec.has(n)) ofSpec.set(n, spec.number);
    groups.push({ spec, children: children.filter((n) => open.has(n) && ofSpec.get(n) === spec.number) });
  }

  const openBlockers = (issue) => {
    const named = new Set(bodyBlockers(issue.body, repo).filter((n) => open.has(n) && n !== issue.number));
    let unnamed = 0;
    const native = issue.issue_dependencies_summary?.blocked_by ?? 0;
    if (native > 0) {
      try {
        const list = ghList(`repos/${repo}/issues/${issue.number}/dependencies/blocked_by`).filter((b) => b.state === "open");
        for (const b of list) named.add(b.number);
        unnamed = Math.max(0, native - list.length);
      } catch (e) {
        if (!(e instanceof NotFound)) throw e;
        unnamed = native;
      }
    }
    return { blockers: [...named].sort((a, b) => a - b), unnamed };
  };

  const out = { frontier: [], blocked: [], skipped: [], claimedBlocked: [] };
  const consider = (issue, kind, spec) => {
    const entry = { number: issue.number, title: issue.title, kind, ...(spec ? { spec: spec.number, priority: `p${priorityOf(spec)}` } : {}) };
    const { blockers, unnamed } = openBlockers(issue);
    const isBlocked = blockers.length > 0 || unnamed > 0;
    const blockedEntry = { ...entry, blockers, ...(unnamed ? { unnamedOpenBlockers: unnamed } : {}) };
    if (claimed.has(String(issue.number))) {
      if (isBlocked) out.claimedBlocked.push(blockedEntry);
      return;
    }
    const label = stop(issue);
    if (label) return out.skipped.push({ ...entry, reason: `carries ${label}` });
    if (isBlocked) return out.blocked.push(blockedEntry);
    out.frontier.push(entry);
  };

  const standalone = [...open.values()]
    .filter((x) => !has(x, "spec") && !ofSpec.has(x.number) && has(x, "ready-for-agent"))
    .sort(byAge);
  for (const x of standalone.filter(isFix)) consider(x, "fix");
  for (const { spec, children } of groups) {
    if (!has(spec, "ready-for-agent")) {
      for (const n of children) if (!claimed.has(String(n))) out.skipped.push({ number: n, title: open.get(n).title, kind: "spec", spec: spec.number, reason: `spec #${spec.number} is not approved (no ${L["ready-for-agent"]})` });
      continue;
    }
    for (const n of children) consider(open.get(n), "spec", spec);
  }
  for (const x of standalone.filter((x) => !isFix(x))) consider(x, "standalone");
  return out;
}

export function run(argv) {
  const { opts } = res.parseArgs(argv, []);
  if (!opts.repo) throw new res.Refused("--repo <owner/repo> is required");
  return frontier({ root: opts.root ?? process.cwd(), repo: opts.repo });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.stdout.write(JSON.stringify(run(process.argv.slice(2)), null, 2) + "\n");
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exitCode = e instanceof res.Refused ? 2 : 1;
  }
}
