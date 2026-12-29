#!/usr/bin/env node
// Validate an owner-approved bot model frame and render each bot's config/models.md.
//
// Usage:
//   node apply-models.mjs --frame <path> [--dry-run] [--check]
//   node apply-models.mjs --frame <path> --set-current <tier> --agent <a> --model <m> [--effort <e>] [--dry-run]
//
// Zero external dependencies; safe when invoked through a symlink and with paths containing spaces.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const TIERS = ["lightweight", "standard", "deep"];
export const HARNESS_OWNED_FILES = new Set(["AGENTS.md", "CLAUDE.md", "bot.json"]);

const REAL_SCRIPT_PATH = fs.realpathSync(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.resolve(path.dirname(REAL_SCRIPT_PATH), "..");
export const DEFAULT_HARNESS_DIR = path.join(SKILL_ROOT, "harness");

const BOT_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const HARNESS_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const AGENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/;
const EFFORT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PLACEHOLDER_RE = /(?:<[^>]+>|REPLACE_WITH|^\s*(?:TODO|TBD|PENDING|NONE|N\/A|PLACEHOLDER)\s*$)/i;

export function listSupportedHarnesses(harnessDir = DEFAULT_HARNESS_DIR) {
  if (!fs.existsSync(harnessDir)) return [];
  return fs
    .readdirSync(harnessDir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .sort();
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isValidDate(str) {
  if (typeof str !== "string") return false;
  const m = str.match(DATE_RE);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function normalizeChoice(entry) {
  return {
    agent: entry.agent,
    model: entry.model,
    ...(entry.effort ? { effort: entry.effort } : {}),
  };
}

export function choiceKey(entry) {
  return `${entry.agent}\0${entry.model}\0${entry.effort ?? ""}`;
}

export function formatChoice(entry) {
  return entry.effort ? `${entry.agent} / ${entry.model} (effort: ${entry.effort})` : `${entry.agent} / ${entry.model}`;
}

function validateChoice(entry, label, errors) {
  if (!isPlainObject(entry)) {
    errors.push(`${label}: must be an object with { agent, model, effort? }`);
    return false;
  }
  let ok = true;
  if (typeof entry.agent !== "string" || !AGENT_RE.test(entry.agent) || PLACEHOLDER_RE.test(entry.agent)) {
    errors.push(`${label}.agent: must be a valid agent id`);
    ok = false;
  }
  if (typeof entry.model !== "string" || !MODEL_RE.test(entry.model) || PLACEHOLDER_RE.test(entry.model)) {
    errors.push(`${label}.model: must be a valid model id`);
    ok = false;
  }
  if (entry.effort !== undefined && entry.effort !== null && entry.effort !== "") {
    if (typeof entry.effort !== "string" || !EFFORT_RE.test(entry.effort) || PLACEHOLDER_RE.test(entry.effort)) {
      errors.push(`${label}.effort: must be a valid effort level`);
      ok = false;
    }
  }
  return ok;
}

function validateChoicePool(pool, label, errors) {
  if (!isPlainObject(pool)) {
    errors.push(`${label}: must be an object with { allowed, current }`);
    return;
  }
  if (!Array.isArray(pool.allowed) || pool.allowed.length === 0) {
    errors.push(`${label}.allowed: must be a non-empty array`);
    return;
  }
  const seen = new Set();
  for (let i = 0; i < pool.allowed.length; i++) {
    const item = pool.allowed[i];
    if (!validateChoice(item, `${label}.allowed[${i}]`, errors)) continue;
    const key = choiceKey(item);
    if (seen.has(key)) errors.push(`${label}.allowed[${i}]: duplicate choice (${formatChoice(item)})`);
    seen.add(key);
  }
  if (validateChoice(pool.current, `${label}.current`, errors)) {
    if (!seen.has(choiceKey(pool.current))) {
      errors.push(`${label}.current: choice (${formatChoice(pool.current)}) is outside the approved frame`);
    }
  }
}

export function validateFrame(frame, { harnessDir = DEFAULT_HARNESS_DIR } = {}) {
  const errors = [];
  if (!isPlainObject(frame)) {
    return { ok: false, errors: ["frame must be a JSON object"] };
  }
  if (frame.version !== 1) {
    errors.push(`version: expected 1, got ${JSON.stringify(frame.version)}`);
  }

  // Harness validation
  const supported = listSupportedHarnesses(harnessDir);
  if (typeof frame.harness !== "string" || !HARNESS_NAME_RE.test(frame.harness)) {
    errors.push(`harness: must be a lowercase harness name (supported: ${supported.join(", ") || "none"})`);
  } else if (!supported.includes(frame.harness)) {
    errors.push(`harness: unknown harness "${frame.harness}" (supported: ${supported.join(", ") || "none"})`);
  }

  // Owner approval reference validation
  if (!isPlainObject(frame.ownerApproval)) {
    errors.push("ownerApproval: missing required owner approval reference ({ ref, date })");
  } else {
    const ref = typeof frame.ownerApproval.ref === "string" ? frame.ownerApproval.ref.trim() : "";
    if (!ref || PLACEHOLDER_RE.test(ref)) {
      errors.push("ownerApproval.ref: must be a non-empty owner approval reference (no placeholders)");
    }
    if (!isValidDate(frame.ownerApproval.date)) {
      errors.push("ownerApproval.date: must be a valid YYYY-MM-DD date");
    }
  }

  // Tiers validation
  if (!isPlainObject(frame.tiers)) {
    errors.push(`tiers: must define ${TIERS.join(", ")}`);
  } else {
    for (const tier of TIERS) {
      if (!(tier in frame.tiers)) errors.push(`tiers.${tier}: missing required tier`);
      else validateChoicePool(frame.tiers[tier], `tiers.${tier}`, errors);
    }
    for (const key of Object.keys(frame.tiers)) {
      if (!TIERS.includes(key)) errors.push(`tiers.${key}: unknown tier (allowed: ${TIERS.join(", ")})`);
    }
  }

  // Bots validation
  if (!isPlainObject(frame.bots) || Object.keys(frame.bots).length === 0) {
    errors.push("bots: must be a non-empty object mapping bot names to config");
  } else {
    const seenTargets = new Set();
    for (const [botName, bot] of Object.entries(frame.bots)) {
      if (!BOT_NAME_RE.test(botName)) {
        errors.push(`bots.${botName}: invalid bot name`);
        continue;
      }
      if (!isPlainObject(bot)) {
        errors.push(`bots.${botName}: must be an object`);
        continue;
      }
      if (typeof bot.home !== "string" || !bot.home.trim() || bot.home.includes("\0")) {
        errors.push(`bots.${botName}.home: must be a non-empty directory path`);
      } else {
        const resolved = path.resolve(bot.home);
        const target = path.join(resolved, "config", "models.md");
        const base = path.basename(target);
        if (HARNESS_OWNED_FILES.has(base)) {
          errors.push(`bots.${botName}.home: target path collides with harness-owned file ${base}`);
        }
        if (seenTargets.has(target)) {
          errors.push(`bots.${botName}.home: duplicate output target ${target}`);
        }
        seenTargets.add(target);
      }

      const hasOwnTier = bot.ownTier !== undefined;
      const hasOwn = bot.own !== undefined;
      if (!hasOwnTier && !hasOwn) {
        errors.push(`bots.${botName}: must set ownTier (${TIERS.join("|")}) or own ({ allowed, current })`);
      } else if (hasOwnTier && hasOwn) {
        errors.push(`bots.${botName}: set either ownTier or own, not both`);
      } else if (hasOwnTier) {
        if (typeof bot.ownTier !== "string" || !TIERS.includes(bot.ownTier)) {
          errors.push(`bots.${botName}.ownTier: must be one of ${TIERS.join(", ")}`);
        }
      } else {
        validateChoicePool(bot.own, `bots.${botName}.own`, errors);
      }

      if (bot.workerTiers !== undefined) {
        if (!Array.isArray(bot.workerTiers)) {
          errors.push(`bots.${botName}.workerTiers: must be an array of tier names`);
        } else {
          const seenTiers = new Set();
          for (const t of bot.workerTiers) {
            if (!TIERS.includes(t)) errors.push(`bots.${botName}.workerTiers: unknown tier "${t}"`);
            else if (seenTiers.has(t)) errors.push(`bots.${botName}.workerTiers: duplicate tier "${t}"`);
            seenTiers.add(t);
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function renderBotModelsMd(botName, bot, frame) {
  const ownPool = bot.own ? bot.own : frame.tiers[bot.ownTier];
  const ownLabel = bot.own ? "custom (approved)" : `tier \`${bot.ownTier}\``;
  const workerTiers = bot.workerTiers ?? TIERS;

  const lines = [
    `# Bot Model Config (\`${botName}\`)`,
    "",
    `Generated by \`setup-bots\` from the owner-approved model frame. Do not edit by hand; update via \`setup-bots\` or the routing script.`,
    "",
    `- **Harness:** \`${frame.harness}\``,
    `- **Owner approval:** ${frame.ownerApproval.ref} (${frame.ownerApproval.date})`,
    `- **Own model (${ownLabel}):** ${formatChoice(ownPool.current)}`,
    `- **Own allowed choices:** ${ownPool.allowed.map(formatChoice).join("; ")}`,
    "",
    "## Worker Tiers",
    "",
    "Read this table before starting any worker. An automatic routing job may switch `Current` only among entries in `Allowed`; anything outside this frame requires the owner.",
    "",
    "| Tier | Current | Allowed (in order) |",
    "| --- | --- | --- |",
  ];

  for (const tier of workerTiers) {
    const pool = frame.tiers[tier];
    lines.push(`| \`${tier}\` | ${formatChoice(pool.current)} | ${pool.allowed.map(formatChoice).join("; ")} |`);
  }

  lines.push(
    "",
    "## Missing File Fallback",
    "",
    "If this file is missing or unreadable, fall back to the harness default for workers and report the missing file to the owner.",
    "",
  );
  return lines.join("\n");
}

export function formatDiff(filePath, oldText, newText) {
  const oldLines = oldText === null ? [] : oldText.split("\n");
  const newLines = newText.split("\n");
  const out = [`--- ${oldText === null ? "/dev/null" : filePath}`, `+++ ${filePath}`];
  const max = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < max; i++) {
    const a = oldLines[i];
    const b = newLines[i];
    if (a === b) continue;
    if (a !== undefined) out.push(`-${a}`);
    if (b !== undefined) out.push(`+${b}`);
  }
  return out.join("\n");
}

function writeFileAtomic(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(targetPath);
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function applyModels({
  framePath,
  dryRun = false,
  checkOnly = false,
  setCurrent = null,
  harnessDir = DEFAULT_HARNESS_DIR,
} = {}) {
  if (!framePath) {
    return { ok: false, errors: ["missing required --frame <path>"], reports: [], diffs: [] };
  }
  const resolvedFramePath = path.resolve(framePath);
  if (!fs.existsSync(resolvedFramePath)) {
    return { ok: false, errors: [`frame file not found: ${resolvedFramePath}`], reports: [], diffs: [] };
  }

  let rawFrameText;
  let frame;
  try {
    rawFrameText = fs.readFileSync(resolvedFramePath, "utf8");
    frame = JSON.parse(rawFrameText);
  } catch (err) {
    return { ok: false, errors: [`failed to parse frame JSON: ${err.message}`], reports: [], diffs: [] };
  }

  const initialCheck = validateFrame(frame, { harnessDir });
  if (!initialCheck.ok) {
    return { ok: false, errors: initialCheck.errors, reports: [], diffs: [] };
  }

  let updatedFrameText = null;
  if (setCurrent) {
    const { tier, agent, model, effort } = setCurrent;
    if (!TIERS.includes(tier)) {
      return { ok: false, errors: [`--set-current: unknown tier "${tier}" (allowed: ${TIERS.join(", ")})`], reports: [], diffs: [] };
    }
    const candidate = normalizeChoice({ agent, model, effort });
    const pool = frame.tiers[tier];
    const allowedMatch = pool.allowed.find((e) => choiceKey(e) === choiceKey(candidate));
    if (!allowedMatch) {
      return {
        ok: false,
        errors: [`--set-current: choice (${formatChoice(candidate)}) is outside the approved frame for tier "${tier}"`],
        reports: [],
        diffs: [],
      };
    }
    frame = structuredClone(frame);
    frame.tiers[tier].current = normalizeChoice(allowedMatch);
    const afterCheck = validateFrame(frame, { harnessDir });
    if (!afterCheck.ok) {
      return { ok: false, errors: afterCheck.errors, reports: [], diffs: [] };
    }
    updatedFrameText = `${JSON.stringify(frame, null, 2)}\n`;
  }

  if (checkOnly) {
    return { ok: true, errors: [], reports: [`valid ${resolvedFramePath}`], diffs: [] };
  }

  // Prepare every render in memory before writing anything.
  const frameDir = path.dirname(resolvedFramePath);
  const plan = [];
  for (const botName of Object.keys(frame.bots).sort()) {
    const bot = frame.bots[botName];
    const botHome = path.isAbsolute(bot.home) ? path.resolve(bot.home) : path.resolve(frameDir, bot.home);
    const targetPath = path.join(botHome, "config", "models.md");
    const content = renderBotModelsMd(botName, bot, frame);
    const existing = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, "utf8") : null;
    plan.push({ botName, targetPath, content, existing });
  }

  const reports = [];
  const diffs = [];

  if (updatedFrameText !== null && updatedFrameText !== rawFrameText) {
    if (dryRun) {
      reports.push(`would update ${resolvedFramePath}`);
      diffs.push(formatDiff(resolvedFramePath, rawFrameText, updatedFrameText));
    } else {
      writeFileAtomic(resolvedFramePath, updatedFrameText);
      reports.push(`updated ${resolvedFramePath}`);
    }
  }

  for (const item of plan) {
    if (item.existing === item.content) {
      reports.push(`unchanged ${item.targetPath}`);
      continue;
    }
    if (dryRun) {
      reports.push(`${item.existing === null ? "would create" : "would update"} ${item.targetPath}`);
      diffs.push(formatDiff(item.targetPath, item.existing, item.content));
    } else {
      writeFileAtomic(item.targetPath, item.content);
      reports.push(`${item.existing === null ? "created" : "updated"} ${item.targetPath}`);
    }
  }

  return { ok: true, errors: [], reports, diffs };
}

function usage() {
  return [
    "Usage:",
    "  node apply-models.mjs --frame <path> [--dry-run] [--check]",
    "  node apply-models.mjs --frame <path> --set-current <tier> --agent <a> --model <m> [--effort <e>] [--dry-run]",
  ].join("\n");
}

function runCli(argv = process.argv.slice(2)) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        frame: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        check: { type: "boolean", default: false },
        "set-current": { type: "string" },
        agent: { type: "string" },
        model: { type: "string" },
        effort: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
      strict: true,
    }));
  } catch (err) {
    console.error(err.message);
    console.error(usage());
    return 1;
  }

  if (values.help) {
    console.log(usage());
    return 0;
  }

  let setCurrent = null;
  if (values["set-current"] !== undefined) {
    if (!values.agent || !values.model) {
      console.error("--set-current requires --agent and --model");
      return 1;
    }
    setCurrent = {
      tier: values["set-current"],
      agent: values.agent,
      model: values.model,
      effort: values.effort,
    };
  }

  const res = applyModels({
    framePath: values.frame,
    dryRun: values["dry-run"],
    checkOnly: values.check,
    setCurrent,
  });

  if (!res.ok) {
    for (const e of res.errors) console.error(`error: ${e}`);
    return 1;
  }
  for (const r of res.reports) console.log(r);
  for (const d of res.diffs) {
    console.log("");
    console.log(d);
  }
  return 0;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === REAL_SCRIPT_PATH;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exit(runCli());
}
