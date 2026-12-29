// Shared helpers for setup-bots scripts (zero external dependencies, symlink-safe).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TIERS = ["lightweight", "standard", "deep"];
export const CONTACT_MODES = ["sibling", "single-contact", "direct"];
export const HARNESS_OWNED_FILES = new Set(["AGENTS.md", "CLAUDE.md", "bot.json"]);

export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_DRIFT = 2;

const REAL_LIB_PATH = fs.realpathSync(fileURLToPath(import.meta.url));
export const SKILL_ROOT = path.resolve(path.dirname(REAL_LIB_PATH), "..");
export const DEFAULT_HARNESS_DIR = path.join(SKILL_ROOT, "harness");

export const BOT_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
export const HARNESS_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
export const AGENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/;
export const EFFORT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const FINGERPRINT_RE = /^sha256:[0-9a-f]{16}$/;
export const APPROVAL_REF_RE = /^[^\x00-\x1f\x7f`|<>[\]#]{1,200}$/;
export const PLACEHOLDER_RE = /(?:<[^>]+>|REPLACE_WITH|^\s*(?:TODO|TBD|PENDING|NONE|N\/A|PLACEHOLDER)\s*$)/i;

export function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isValidDate(str) {
  if (typeof str !== "string") return false;
  const m = str.match(DATE_RE);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function listSupportedHarnesses(harnessDir = DEFAULT_HARNESS_DIR) {
  if (!fs.existsSync(harnessDir)) return [];
  return fs
    .readdirSync(harnessDir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .sort();
}

export function resolveBotHome(home, frameDir) {
  return path.isAbsolute(home) ? path.resolve(home) : path.resolve(frameDir, home);
}

export function hasSkillsSegment(dirPath) {
  const parts = path.resolve(dirPath).split(path.sep).filter(Boolean);
  return parts.includes("skills");
}

export function isInsideSkillsDir(dirPath) {
  if (hasSkillsSegment(dirPath)) return true;
  try {
    const real = fs.realpathSync(dirPath);
    if (hasSkillsSegment(real)) return true;
  } catch {
    // non-existent paths are rejected by the directory check
  }
  return false;
}

function lstatOrNull(p) {
  try {
    return fs.lstatSync(p);
  } catch (err) {
    if (err && err.code === "ENOENT") return null;
    throw err;
  }
}

export function validateBotHome(botName, home, frameDir, targetFileName, seenTargets, errors) {
  if (typeof home !== "string" || !home.trim() || /[\x00-\x1f\x7f]/.test(home)) {
    errors.push(`bots.${botName}.home: must be a non-empty single-line directory path`);
    return null;
  }
  const botHome = resolveBotHome(home, frameDir);
  if (isInsideSkillsDir(botHome)) {
    errors.push(`bots.${botName}.home: must not be inside a skills/ folder (${botHome})`);
    return null;
  }
  if (!fs.existsSync(botHome)) {
    errors.push(`bots.${botName}.home: directory does not exist (${botHome})`);
    return null;
  }
  let stat;
  let realBotHome;
  try {
    stat = fs.statSync(botHome);
    realBotHome = fs.realpathSync(botHome);
  } catch (err) {
    errors.push(`bots.${botName}.home: cannot inspect directory (${err.message})`);
    return null;
  }
  if (!stat.isDirectory()) {
    errors.push(`bots.${botName}.home: path is not a directory (${botHome})`);
    return null;
  }
  if (hasSkillsSegment(realBotHome)) {
    errors.push(`bots.${botName}.home: resolved path must not be inside a skills/ folder (${realBotHome})`);
    return null;
  }

  // Refuse symlinks at <home>/config and at the target file; require real config path to stay inside real bot home.
  const configDir = path.join(botHome, "config");
  const expectedRealConfigDir = path.join(realBotHome, "config");
  let configLstat;
  try {
    configLstat = lstatOrNull(configDir);
  } catch (err) {
    errors.push(`bots.${botName}.home: cannot inspect config directory (${err.message})`);
    return null;
  }
  if (configLstat) {
    if (configLstat.isSymbolicLink()) {
      errors.push(`bots.${botName}.home: config path must not be a symlink (${configDir})`);
      return null;
    }
    if (!configLstat.isDirectory()) {
      errors.push(`bots.${botName}.home: config path is not a directory (${configDir})`);
      return null;
    }
    let realConfigDir;
    try {
      realConfigDir = fs.realpathSync(configDir);
    } catch (err) {
      errors.push(`bots.${botName}.home: cannot resolve config directory (${err.message})`);
      return null;
    }
    if (realConfigDir !== expectedRealConfigDir || hasSkillsSegment(realConfigDir)) {
      errors.push(`bots.${botName}.home: config directory escapes bot home (${realConfigDir})`);
      return null;
    }
  }

  const target = path.join(configDir, targetFileName);
  const base = path.basename(target);
  if (HARNESS_OWNED_FILES.has(base)) {
    errors.push(`bots.${botName}.home: target path collides with harness-owned file ${base}`);
    return null;
  }

  let targetLstat;
  try {
    targetLstat = lstatOrNull(target);
  } catch (err) {
    errors.push(`bots.${botName}.home: cannot inspect target file (${err.message})`);
    return null;
  }
  if (targetLstat) {
    if (targetLstat.isSymbolicLink()) {
      errors.push(`bots.${botName}.home: target file must not be a symlink (${target})`);
      return null;
    }
    if (!targetLstat.isFile()) {
      errors.push(`bots.${botName}.home: target path is not a regular file (${target})`);
      return null;
    }
  }

  // Deduplicate on real paths so symlinked bot homes pointing to the same real directory are caught.
  const realTarget = path.join(expectedRealConfigDir, targetFileName);
  if (seenTargets.has(realTarget)) {
    errors.push(`bots.${botName}.home: duplicate output target ${realTarget}`);
    return null;
  }
  seenTargets.add(realTarget);
  return { botHome, realBotHome, targetPath: target, realTargetPath: realTarget };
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

// Deterministic fingerprint of everything the owner approves (allowed lists,
// own pools, tier assignments, contact modes, P0 flags — intentionally NOT `current`).
// Catches accidental unapproved edits; not a cryptographic security control.
export function computeApprovalFingerprint(frame) {
  const tiers = {};
  for (const tier of TIERS) {
    const pool = frame?.tiers?.[tier];
    tiers[tier] = Array.isArray(pool?.allowed) ? pool.allowed.map(normalizeChoice) : [];
  }
  const bots = {};
  const botNames = isPlainObject(frame?.bots) ? Object.keys(frame.bots).sort() : [];
  for (const name of botNames) {
    const b = frame.bots[name] ?? {};
    bots[name] = {
      home: b.home ?? null,
      ownTier: b.ownTier ?? null,
      ownAllowed: Array.isArray(b.own?.allowed) ? b.own.allowed.map(normalizeChoice) : null,
      workerTiers: Array.isArray(b.workerTiers) ? [...b.workerTiers] : TIERS,
      contactMode: b.contactMode ?? null,
      p0Fallback: b.p0Fallback ?? false,
    };
  }
  const payload = JSON.stringify({
    version: frame?.version ?? null,
    harness: frame?.harness ?? null,
    tiers,
    bots,
  });
  const hex = crypto.createHash("sha256").update(payload).digest("hex").slice(0, 16);
  return `sha256:${hex}`;
}

export function validateOwnerApproval(frame, { checkFingerprint = true } = {}, errors = []) {
  if (!isPlainObject(frame.ownerApproval)) {
    errors.push("ownerApproval: missing required owner approval reference ({ ref, date, fingerprint })");
    return errors;
  }
  if (typeof frame.ownerApproval.ref !== "string") {
    errors.push("ownerApproval.ref: must be a non-empty single-line string");
  } else {
    const trimmed = frame.ownerApproval.ref.trim();
    if (!trimmed || PLACEHOLDER_RE.test(trimmed)) {
      errors.push("ownerApproval.ref: must be a non-empty owner approval reference (no placeholders)");
    } else if (!APPROVAL_REF_RE.test(trimmed)) {
      errors.push(
        "ownerApproval.ref: must be one line (<= 200 chars) with no control characters, backticks, pipes, angle/square brackets, or #",
      );
    }
  }
  if (!isValidDate(frame.ownerApproval.date)) {
    errors.push("ownerApproval.date: must be a valid YYYY-MM-DD date");
  }
  if (checkFingerprint) {
    const expected = computeApprovalFingerprint(frame);
    const actual = typeof frame.ownerApproval.fingerprint === "string" ? frame.ownerApproval.fingerprint.trim() : "";
    if (!actual || !FINGERPRINT_RE.test(actual) || actual !== expected) {
      errors.push(
        `ownerApproval.fingerprint: mismatch (got ${actual ? `"${actual}"` : "missing"}, expected "${expected}"; record the new fingerprint only after owner approval)`,
      );
    }
  }
  return errors;
}

// Shared full frame validation used identically by both apply-models.mjs and apply-comms.mjs.
export function validateFrame(
  frame,
  { harnessDir = DEFAULT_HARNESS_DIR, frameDir = process.cwd(), checkFingerprint = true, targetFileName = "models.md" } = {},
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
  let singleContactCount = 0;
  let siblingCount = 0;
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

      validateBotHome(botName, bot.home, frameDir, targetFileName, seenTargets, errors);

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

      if (typeof bot.contactMode !== "string" || !CONTACT_MODES.includes(bot.contactMode)) {
        errors.push(`bots.${botName}.contactMode: must be one of ${CONTACT_MODES.join(", ")}`);
      } else {
        if (bot.contactMode === "single-contact") singleContactCount++;
        if (bot.contactMode === "sibling") siblingCount++;
      }

      if (bot.p0Fallback !== undefined && typeof bot.p0Fallback !== "boolean") {
        errors.push(`bots.${botName}.p0Fallback: must be a boolean`);
      } else if (bot.p0Fallback === true && bot.contactMode !== "sibling") {
        errors.push(`bots.${botName}.p0Fallback: p0Fallback: true is only allowed with contactMode "sibling"`);
      }
    }

    if (singleContactCount > 1) {
      errors.push(`bots: at most one bot may have contactMode "single-contact" (found ${singleContactCount})`);
    }
    if (siblingCount > 0 && singleContactCount === 0) {
      errors.push('bots: contactMode "sibling" requires a bot with contactMode "single-contact"');
    }
  }

  // Owner approval (ref, date, fingerprint)
  validateOwnerApproval(frame, { checkFingerprint }, errors);

  return { ok: errors.length === 0, errors };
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

export function checkTargetWritable(targetPath) {
  const dir = path.dirname(targetPath);
  const parent = path.dirname(dir);
  try {
    const targetLstat = lstatOrNull(targetPath);
    if (targetLstat) {
      if (targetLstat.isSymbolicLink()) return `target must not be a symlink: ${targetPath}`;
      if (!targetLstat.isFile()) return `target is not a regular file: ${targetPath}`;
      fs.accessSync(targetPath, fs.constants.W_OK);
    }
    const dirLstat = lstatOrNull(dir);
    if (dirLstat) {
      if (dirLstat.isSymbolicLink()) return `target directory must not be a symlink: ${dir}`;
      if (!dirLstat.isDirectory()) return `target directory path is not a directory: ${dir}`;
      fs.accessSync(dir, fs.constants.W_OK | fs.constants.X_OK);
    } else {
      if (!fs.existsSync(parent)) return `parent directory does not exist: ${parent}`;
      fs.accessSync(parent, fs.constants.W_OK | fs.constants.X_OK);
    }
  } catch (err) {
    return `target is not writable (${targetPath}): ${err.message}`;
  }
  return null;
}

export function writeOneAtomic(targetPath, content) {
  const dir = path.dirname(targetPath);
  const dirExisted = fs.existsSync(dir);
  if (!dirExisted) fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(targetPath);
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, targetPath);
    return { dirExisted };
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      if (!dirExisted && fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

// Pre-check writability of every planned write, then write atomically with rollback on failure.
// If any rollback step fails, report which file(s) could not be restored; never claim a full rollback.
export function executeWritesAtomically(writes, { writeFn = writeOneAtomic, rollbackWriteFn = writeOneAtomic } = {}) {
  const changed = writes.filter((w) => w.existing !== w.content);
  const errors = [];
  for (const w of changed) {
    const err = checkTargetWritable(w.targetPath);
    if (err) errors.push(err);
  }
  if (errors.length) {
    return { ok: false, errors };
  }

  const applied = [];
  try {
    for (const w of changed) {
      const { dirExisted } = writeFn(w.targetPath, w.content);
      applied.push({ targetPath: w.targetPath, previous: w.existing, dirExisted });
    }
    return { ok: true, errors: [] };
  } catch (err) {
    const rollbackErrors = [];
    for (let i = applied.length - 1; i >= 0; i--) {
      const a = applied[i];
      try {
        if (a.previous === null) {
          if (fs.existsSync(a.targetPath)) fs.unlinkSync(a.targetPath);
          const dir = path.dirname(a.targetPath);
          if (!a.dirExisted && fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
        } else {
          rollbackWriteFn(a.targetPath, a.previous);
        }
      } catch (rbErr) {
        rollbackErrors.push(`rollback failed for ${a.targetPath}: ${rbErr.message}`);
      }
    }
    if (rollbackErrors.length > 0) {
      return {
        ok: false,
        errors: [
          `write failed (${err.message}); rollback was incomplete:`,
          ...rollbackErrors,
        ],
      };
    }
    return { ok: false, errors: [`write failed and earlier changes were rolled back: ${err.message}`] };
  }
}

export function isMainModule(importMetaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(importMetaUrl));
  } catch {
    return false;
  }
}
