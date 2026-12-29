#!/usr/bin/env node
// Validate an owner-approved bot model frame and render each bot's config/models.md.
//
// Usage:
//   node apply-models.mjs --frame <path> [--dry-run] [--check] [--print-fingerprint]
//   node apply-models.mjs --frame <path> --set-current <tier> --agent <a> --model <m> [--effort <e>] [--dry-run]
//   node apply-models.mjs --frame <path> --set-current own --bot <name> --agent <a> --model <m> [--effort <e>] [--dry-run]
//
// Exit codes: 0 = ok, 1 = validation/argument/write error, 2 = drift or missing file on --check.
// Zero external dependencies; safe when invoked through a symlink and with paths containing spaces.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  AGENT_RE,
  BOT_NAME_RE,
  CONTACT_MODES,
  DEFAULT_HARNESS_DIR,
  EFFORT_RE,
  EXIT_DRIFT,
  EXIT_ERROR,
  EXIT_OK,
  HARNESS_NAME_RE,
  MODEL_RE,
  PLACEHOLDER_RE,
  TIERS,
  choiceKey,
  computeApprovalFingerprint,
  executeWritesAtomically,
  formatChoice,
  formatDiff,
  isMainModule,
  isPlainObject,
  isValidDate,
  listSupportedHarnesses,
  normalizeChoice,
  resolveBotHome,
  validateBotHome,
} from "./lib.mjs";

export { TIERS, computeApprovalFingerprint, listSupportedHarnesses };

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

export function validateFrame(
  frame,
  { harnessDir = DEFAULT_HARNESS_DIR, frameDir = process.cwd(), checkFingerprint = true } = {},
) {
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
    errors.push("ownerApproval: missing required owner approval reference ({ ref, date, fingerprint })");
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

      validateBotHome(botName, bot.home, frameDir, "models.md", seenTargets, errors);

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

      if (bot.contactMode !== undefined && !CONTACT_MODES.includes(bot.contactMode)) {
        errors.push(`bots.${botName}.contactMode: must be one of ${CONTACT_MODES.join(", ")}`);
      }
      if (bot.p0Fallback !== undefined && typeof bot.p0Fallback !== "boolean") {
        errors.push(`bots.${botName}.p0Fallback: must be a boolean`);
      }
    }
  }

  // Approval fingerprint check (catches accidental unapproved edits to allowed lists / bot assignments)
  if (checkFingerprint && isPlainObject(frame.ownerApproval)) {
    const expected = computeApprovalFingerprint(frame);
    const actual = typeof frame.ownerApproval.fingerprint === "string" ? frame.ownerApproval.fingerprint.trim() : "";
    if (!actual || actual !== expected) {
      errors.push(
        `ownerApproval.fingerprint: mismatch (got ${actual ? `"${actual}"` : "missing"}, expected "${expected}"; record the new fingerprint only after owner approval)`,
      );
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
    `Generated by \`setup-bots\` from the owner-approved model frame. Do not edit by hand; update via \`setup-bots\` or \`scripts/apply-models.mjs\`.`,
    "",
    `- **Harness:** \`${frame.harness}\``,
    `- **Owner approval:** ${frame.ownerApproval.ref} (${frame.ownerApproval.date})`,
    `- **Approval fingerprint:** \`${frame.ownerApproval.fingerprint}\``,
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

export function applyModels({
  framePath,
  dryRun = false,
  checkOnly = false,
  printFingerprint = false,
  setCurrent = null,
  harnessDir = DEFAULT_HARNESS_DIR,
} = {}) {
  if (!framePath) {
    return { ok: false, exitCode: EXIT_ERROR, errors: ["missing required --frame <path>"], reports: [], diffs: [] };
  }
  const resolvedFramePath = path.resolve(framePath);
  const frameDir = path.dirname(resolvedFramePath);
  if (!fs.existsSync(resolvedFramePath)) {
    return { ok: false, exitCode: EXIT_ERROR, errors: [`frame file not found: ${resolvedFramePath}`], reports: [], diffs: [] };
  }

  let rawFrameText;
  let frame;
  try {
    rawFrameText = fs.readFileSync(resolvedFramePath, "utf8");
    frame = JSON.parse(rawFrameText);
  } catch (err) {
    return { ok: false, exitCode: EXIT_ERROR, errors: [`failed to parse frame JSON: ${err.message}`], reports: [], diffs: [] };
  }

  if (printFingerprint) {
    const check = validateFrame(frame, { harnessDir, frameDir, checkFingerprint: false });
    if (!check.ok) {
      return { ok: false, exitCode: EXIT_ERROR, errors: check.errors, reports: [], diffs: [] };
    }
    return { ok: true, exitCode: EXIT_OK, errors: [], reports: [computeApprovalFingerprint(frame)], diffs: [] };
  }

  const initialCheck = validateFrame(frame, { harnessDir, frameDir, checkFingerprint: true });
  if (!initialCheck.ok) {
    return { ok: false, exitCode: EXIT_ERROR, errors: initialCheck.errors, reports: [], diffs: [] };
  }

  let updatedFrameText = null;
  if (setCurrent) {
    const { tier, bot: targetBot, agent, model, effort } = setCurrent;
    const candidate = normalizeChoice({ agent, model, effort });
    if (tier === "own") {
      if (!targetBot) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: ["--set-current own requires --bot <name>"],
          reports: [],
          diffs: [],
        };
      }
      const botCfg = frame.bots[targetBot];
      if (!botCfg) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: [`--bot: unknown bot "${targetBot}"`],
          reports: [],
          diffs: [],
        };
      }
      if (!botCfg.own) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: [`--bot "${targetBot}" uses shared tier "${botCfg.ownTier}", not a custom own pool`],
          reports: [],
          diffs: [],
        };
      }
      const allowedMatch = botCfg.own.allowed.find((e) => choiceKey(e) === choiceKey(candidate));
      if (!allowedMatch) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: [`--set-current own: choice (${formatChoice(candidate)}) is outside the approved frame for bot "${targetBot}"`],
          reports: [],
          diffs: [],
        };
      }
      frame = structuredClone(frame);
      frame.bots[targetBot].own.current = normalizeChoice(allowedMatch);
    } else {
      if (targetBot) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: ["--bot may only be used with --set-current own"],
          reports: [],
          diffs: [],
        };
      }
      if (!TIERS.includes(tier)) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: [`--set-current: unknown tier "${tier}" (allowed: ${TIERS.join(", ")}, own)`],
          reports: [],
          diffs: [],
        };
      }
      const pool = frame.tiers[tier];
      const allowedMatch = pool.allowed.find((e) => choiceKey(e) === choiceKey(candidate));
      if (!allowedMatch) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: [`--set-current: choice (${formatChoice(candidate)}) is outside the approved frame for tier "${tier}"`],
          reports: [],
          diffs: [],
        };
      }
      frame = structuredClone(frame);
      frame.tiers[tier].current = normalizeChoice(allowedMatch);
    }
    const afterCheck = validateFrame(frame, { harnessDir, frameDir, checkFingerprint: true });
    if (!afterCheck.ok) {
      return { ok: false, exitCode: EXIT_ERROR, errors: afterCheck.errors, reports: [], diffs: [] };
    }
    updatedFrameText = `${JSON.stringify(frame, null, 2)}\n`;
  }

  // Render every file in memory before touching disk.
  const plan = [];
  for (const botName of Object.keys(frame.bots).sort()) {
    const bot = frame.bots[botName];
    const botHome = resolveBotHome(bot.home, frameDir);
    const targetPath = path.join(botHome, "config", "models.md");
    const content = renderBotModelsMd(botName, bot, frame);
    let existing = null;
    if (fs.existsSync(targetPath)) {
      try {
        existing = fs.readFileSync(targetPath, "utf8");
      } catch (err) {
        return {
          ok: false,
          exitCode: EXIT_ERROR,
          errors: [`cannot read existing file ${targetPath}: ${err.message}`],
          reports: [],
          diffs: [],
        };
      }
    }
    plan.push({ botName, targetPath, content, existing });
  }

  if (checkOnly) {
    const driftErrors = [];
    for (const item of plan) {
      if (item.existing === null) driftErrors.push(`missing ${item.targetPath}`);
      else if (item.existing !== item.content) driftErrors.push(`drift ${item.targetPath}`);
    }
    if (driftErrors.length) {
      return { ok: false, exitCode: EXIT_DRIFT, errors: driftErrors, reports: [], diffs: [] };
    }
    return {
      ok: true,
      exitCode: EXIT_OK,
      errors: [],
      reports: [`valid ${resolvedFramePath}`, ...plan.map((p) => `in-sync ${p.targetPath}`)],
      diffs: [],
    };
  }

  const writes = [];
  if (updatedFrameText !== null) {
    writes.push({ targetPath: resolvedFramePath, content: updatedFrameText, existing: rawFrameText });
  }
  for (const item of plan) {
    writes.push({ targetPath: item.targetPath, content: item.content, existing: item.existing });
  }

  const reports = [];
  const diffs = [];

  if (dryRun) {
    for (const w of writes) {
      if (w.existing === w.content) {
        reports.push(`unchanged ${w.targetPath}`);
      } else {
        reports.push(`${w.existing === null ? "would create" : "would update"} ${w.targetPath}`);
        diffs.push(formatDiff(w.targetPath, w.existing, w.content));
      }
    }
    return { ok: true, exitCode: EXIT_OK, errors: [], reports, diffs };
  }

  const writeRes = executeWritesAtomically(writes);
  if (!writeRes.ok) {
    return { ok: false, exitCode: EXIT_ERROR, errors: writeRes.errors, reports: [], diffs: [] };
  }

  for (const w of writes) {
    if (w.existing === w.content) reports.push(`unchanged ${w.targetPath}`);
    else reports.push(`${w.existing === null ? "created" : "updated"} ${w.targetPath}`);
  }
  return { ok: true, exitCode: EXIT_OK, errors: [], reports, diffs };
}

function usage() {
  return [
    "Usage:",
    "  node apply-models.mjs --frame <path> [--dry-run] [--check] [--print-fingerprint]",
    "  node apply-models.mjs --frame <path> --set-current <tier> --agent <a> --model <m> [--effort <e>] [--dry-run]",
    "  node apply-models.mjs --frame <path> --set-current own --bot <name> --agent <a> --model <m> [--effort <e>] [--dry-run]",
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
        "print-fingerprint": { type: "boolean", default: false },
        "set-current": { type: "string" },
        bot: { type: "string" },
        agent: { type: "string" },
        model: { type: "string" },
        effort: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
      strict: true,
    }));
  } catch (err) {
    console.error(`error: ${err.message}`);
    console.error(usage());
    return EXIT_ERROR;
  }

  if (values.help) {
    console.log(usage());
    return EXIT_OK;
  }

  const switchOnlyFlags = ["agent", "model", "effort", "bot"].filter((k) => values[k] !== undefined);
  if (values["set-current"] === undefined && switchOnlyFlags.length > 0) {
    console.error(`error: ${switchOnlyFlags.map((k) => `--${k}`).join(", ")} require --set-current`);
    return EXIT_ERROR;
  }
  if (values.check && values["set-current"] !== undefined) {
    console.error("error: --check cannot be combined with --set-current");
    return EXIT_ERROR;
  }

  let setCurrent = null;
  if (values["set-current"] !== undefined) {
    if (!values.agent || !values.model) {
      console.error("error: --set-current requires --agent and --model");
      return EXIT_ERROR;
    }
    setCurrent = {
      tier: values["set-current"],
      bot: values.bot,
      agent: values.agent,
      model: values.model,
      effort: values.effort,
    };
  }

  const res = applyModels({
    framePath: values.frame,
    dryRun: values["dry-run"],
    checkOnly: values.check,
    printFingerprint: values["print-fingerprint"],
    setCurrent,
  });

  if (!res.ok) {
    for (const e of res.errors) console.error(`error: ${e}`);
    return res.exitCode ?? EXIT_ERROR;
  }
  for (const r of res.reports) console.log(r);
  for (const d of res.diffs) {
    console.log("");
    console.log(d);
  }
  return EXIT_OK;
}

if (isMainModule(import.meta.url)) {
  process.exit(runCli());
}
