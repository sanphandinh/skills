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

export function validateBotHome(botName, home, frameDir, targetFileName, seenTargets, errors) {
  if (typeof home !== "string" || !home.trim() || home.includes("\0")) {
    errors.push(`bots.${botName}.home: must be a non-empty directory path`);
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
  try {
    stat = fs.statSync(botHome);
  } catch (err) {
    errors.push(`bots.${botName}.home: cannot inspect directory (${err.message})`);
    return null;
  }
  if (!stat.isDirectory()) {
    errors.push(`bots.${botName}.home: path is not a directory (${botHome})`);
    return null;
  }
  const target = path.join(botHome, "config", targetFileName);
  const base = path.basename(target);
  if (HARNESS_OWNED_FILES.has(base)) {
    errors.push(`bots.${botName}.home: target path collides with harness-owned file ${base}`);
    return null;
  }
  if (seenTargets.has(target)) {
    errors.push(`bots.${botName}.home: duplicate output target ${target}`);
    return null;
  }
  seenTargets.add(target);
  return { botHome, targetPath: target };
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
    if (fs.existsSync(targetPath)) {
      const st = fs.statSync(targetPath);
      if (!st.isFile()) return `target is not a regular file: ${targetPath}`;
      fs.accessSync(targetPath, fs.constants.W_OK);
    }
    if (fs.existsSync(dir)) {
      const st = fs.statSync(dir);
      if (!st.isDirectory()) return `target directory path is not a directory: ${dir}`;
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

function writeOneAtomic(targetPath, content) {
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
export function executeWritesAtomically(writes) {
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
      const { dirExisted } = writeOneAtomic(w.targetPath, w.content);
      applied.push({ targetPath: w.targetPath, previous: w.existing, dirExisted });
    }
    return { ok: true, errors: [] };
  } catch (err) {
    // Roll back every earlier write in reverse order.
    for (let i = applied.length - 1; i >= 0; i--) {
      const a = applied[i];
      try {
        if (a.previous === null) {
          if (fs.existsSync(a.targetPath)) fs.unlinkSync(a.targetPath);
          const dir = path.dirname(a.targetPath);
          if (!a.dirExisted && fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
        } else {
          writeOneAtomic(a.targetPath, a.previous);
        }
      } catch {
        // best-effort rollback
      }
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
