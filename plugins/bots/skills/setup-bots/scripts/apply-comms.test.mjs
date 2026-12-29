import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { computeApprovalFingerprint } from "./lib.mjs";

const SCRIPT_PATH = fileURLToPath(new URL("./apply-comms.mjs", import.meta.url));

function makeTmpDir(prefix = "setup-bots-comms-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeBotHomes(tmp, names) {
  const homes = {};
  for (const [key, rel] of Object.entries(names)) {
    const dir = path.join(tmp, rel);
    fs.mkdirSync(dir, { recursive: true });
    homes[key] = dir;
  }
  return homes;
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function runScript(scriptPath, args, opts = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], { encoding: "utf8", ...opts });
}

function sampleFrame(homes) {
  const frame = {
    version: 1,
    harness: "orca",
    ownerApproval: {
      ref: "Item 22 event evt_01",
      date: "2026-02-01",
      fingerprint: "",
    },
    tiers: {
      lightweight: {
        allowed: [{ agent: "agent-a", model: "fast-v1", effort: "low" }],
        current: { agent: "agent-a", model: "fast-v1", effort: "low" },
      },
      standard: {
        allowed: [{ agent: "agent-a", model: "std-v1", effort: "medium" }],
        current: { agent: "agent-a", model: "std-v1", effort: "medium" },
      },
      deep: {
        allowed: [{ agent: "agent-b", model: "deep-v1", effort: "high" }],
        current: { agent: "agent-b", model: "deep-v1", effort: "high" },
      },
    },
    bots: {
      "eng-lead": {
        home: homes.engLead,
        ownTier: "standard",
        workerTiers: ["lightweight", "standard", "deep"],
        contactMode: "sibling",
        p0Fallback: false,
      },
      "ops-chief": {
        home: homes.opsChief,
        ownTier: "standard",
        workerTiers: ["lightweight", "standard", "deep"],
        contactMode: "single-contact",
        p0Fallback: false,
      },
      watchdog: {
        home: homes.watchdog,
        ownTier: "lightweight",
        workerTiers: ["lightweight"],
        contactMode: "sibling",
        p0Fallback: true,
      },
    },
  };
  frame.ownerApproval.fingerprint = computeApprovalFingerprint(frame);
  return frame;
}

test("apply-comms renders per-contact-mode approval verification and P0 bot-list dedup (Findings 7 & 9)", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp, { engLead: "eng-lead", opsChief: "ops-chief", watchdog: "watchdog" });
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, sampleFrame(homes));

    // Dry run prints diff and writes nothing
    const rDry = runScript(SCRIPT_PATH, ["--frame", framePath, "--dry-run"]);
    assert.equal(rDry.status, 0, rDry.stderr);
    assert.match(rDry.stdout, /would create /);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "comms.md")), false);

    // Apply writes all three files atomically
    const rApply = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rApply.status, 0, rApply.stderr);

    const engText = fs.readFileSync(path.join(homes.engLead, "config", "comms.md"), "utf8");
    const opsText = fs.readFileSync(path.join(homes.opsChief, "config", "comms.md"), "utf8");
    const watchText = fs.readFileSync(path.join(homes.watchdog, "config", "comms.md"), "utf8");

    // Sibling mode
    assert.match(engText, /orca bot item show <n> --json/);
    assert.match(engText, /not `ops-chief`'s words/);
    assert.doesNotMatch(engText, /## P0 Emergency Fallback/);

    // Single-contact mode (Finding 7): no self-contradictory "not ops-chief's words" or "reply to ops-chief"
    assert.match(opsText, /orca docs create/);
    assert.match(opsText, /Google commands run as the owner's account/);
    assert.match(opsText, /note the rest on your Item/);
    assert.match(opsText, /not a Telegram DM/);
    assert.doesNotMatch(opsText, /not `ops-chief`'s words/);
    assert.doesNotMatch(opsText, /reply to `ops-chief` with what is missing/);

    // P0 fallback (Finding 9): checks every bot shown by `orca bot list`
    assert.match(watchText, /## P0 Emergency Fallback/);
    assert.match(watchText, /every bot shown by `orca bot list`/);
    assert.match(watchText, /still raise the P0 to the owner at once/);

    // Direct mode (Finding 7): no relay through another bot
    const directHome = path.join(tmp, "solo-bot");
    fs.mkdirSync(directHome, { recursive: true });
    const directFrame = sampleFrame(homes);
    directFrame.bots = {
      "solo-bot": {
        home: directHome,
        ownTier: "standard",
        workerTiers: ["lightweight"],
        contactMode: "direct",
        p0Fallback: false,
      },
    };
    directFrame.ownerApproval.fingerprint = computeApprovalFingerprint(directFrame);
    const directFramePath = path.join(tmp, "direct-frame.json");
    writeJson(directFramePath, directFrame);
    const rDirect = runScript(SCRIPT_PATH, ["--frame", directFramePath]);
    assert.equal(rDirect.status, 0, rDirect.stderr);
    const directText = fs.readFileSync(path.join(directHome, "config", "comms.md"), "utf8");
    assert.match(directText, /no relay through another bot/);

    // Second run is idempotent
    const rAgain = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rAgain.status, 0, rAgain.stderr);
    assert.match(rAgain.stdout, /unchanged /);
    assert.doesNotMatch(rAgain.stdout, /created |updated /);

    // --check passes when in sync, exits 2 on drift
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]).status, 0);
    fs.writeFileSync(path.join(homes.opsChief, "config", "comms.md"), "DRIFT\n", "utf8");
    const rDrift = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(rDrift.status, 2);
    assert.match(rDrift.stderr, /drift /);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Finding 1: apply-comms rejects missing ownerApproval or tampered contactMode/p0Fallback on apply, dry-run, and check", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp, { engLead: "eng-lead", opsChief: "ops-chief", watchdog: "watchdog" });
    const framePath = path.join(tmp, "model-frame.json");

    // 1. Missing ownerApproval
    const noApproval = sampleFrame(homes);
    delete noApproval.ownerApproval;
    writeJson(framePath, noApproval);
    for (const args of [["--frame", framePath], ["--frame", framePath, "--dry-run"], ["--frame", framePath, "--check"]]) {
      const r = runScript(SCRIPT_PATH, args);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /ownerApproval/);
    }
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "comms.md")), false);

    // 2. Tampered contactMode without updating fingerprint
    const tampered = sampleFrame(homes);
    tampered.bots["eng-lead"].contactMode = "direct";
    writeJson(framePath, tampered);
    for (const args of [["--frame", framePath], ["--frame", framePath, "--dry-run"], ["--frame", framePath, "--check"]]) {
      const r = runScript(SCRIPT_PATH, args);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /ownerApproval\.fingerprint: mismatch/);
    }
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "comms.md")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("apply-comms enforces symlink protection, home validation, skills/ ban, unknown harness, symlink call, and spaces", () => {
  const tmp = makeTmpDir("comms with spaces ");
  try {
    const homes = makeBotHomes(tmp, {
      engLead: path.join("my bots", "eng lead"),
      opsChief: path.join("my bots", "ops chief"),
      watchdog: path.join("my bots", "watch dog"),
    });
    const framePath = path.join(tmp, "cfg dir", "model frame.json");
    writeJson(framePath, sampleFrame(homes));

    // Symlink invocation + spaces
    const linkSkillDir = path.join(tmp, "link", "setup-bots");
    fs.mkdirSync(path.dirname(linkSkillDir), { recursive: true });
    fs.symlinkSync(path.resolve(path.dirname(SCRIPT_PATH), ".."), linkSkillDir);
    const symlinkScript = path.join(linkSkillDir, "scripts", "apply-comms.mjs");
    const rLink = runScript(symlinkScript, ["--frame", framePath]);
    assert.equal(rLink.status, 0, rLink.stderr);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "comms.md")), true);

    // Symlink at <home>/config rejected (Finding 2)
    const escHome = path.join(tmp, "esc-bot");
    const outsideDir = path.join(tmp, "outside-comms");
    fs.mkdirSync(escHome, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.symlinkSync(outsideDir, path.join(escHome, "config"));
    const badEsc = sampleFrame({ ...homes, engLead: escHome });
    writeJson(framePath, badEsc);
    const rEsc = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rEsc.status, 1);
    assert.match(rEsc.stderr, /config path must not be a symlink/);
    assert.equal(fs.existsSync(path.join(outsideDir, "comms.md")), false);

    // Missing home directory rejected
    const badMissing = sampleFrame({ ...homes, watchdog: path.join(tmp, "does-not-exist") });
    writeJson(framePath, badMissing);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 1);

    // Home inside skills/ rejected
    const skillsHome = path.join(tmp, "bot", "skills", "eng-lead");
    fs.mkdirSync(skillsHome, { recursive: true });
    const badSkills = sampleFrame({ ...homes, engLead: skillsHome });
    writeJson(framePath, badSkills);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 1);

    // Unknown harness rejected
    const badHarness = sampleFrame(homes);
    badHarness.harness = "nope";
    badHarness.ownerApproval.fingerprint = computeApprovalFingerprint(badHarness);
    writeJson(framePath, badHarness);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
