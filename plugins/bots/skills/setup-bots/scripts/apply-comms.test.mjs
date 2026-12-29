import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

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

function sampleConfig(homes) {
  return {
    version: 1,
    harness: "orca",
    bots: {
      "eng-lead": { home: homes.engLead, contactMode: "sibling", p0Fallback: false },
      "ops-chief": { home: homes.opsChief, contactMode: "single-contact", p0Fallback: false },
      watchdog: { home: homes.watchdog, contactMode: "sibling", p0Fallback: true },
    },
  };
}

test("apply-comms renders deterministic config/comms.md from harness/orca.md for each contactMode and P0 flag", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp, { engLead: "eng-lead", opsChief: "ops-chief", watchdog: "watchdog" });
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, sampleConfig(homes));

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

    assert.match(engText, /orca bot item show <n> --json/);
    assert.doesNotMatch(engText, /## P0 Emergency Fallback/);
    assert.match(opsText, /orca docs create/);
    assert.match(opsText, /Google commands run as the owner's account/);
    assert.match(opsText, /note the rest on your Item/);
    assert.match(watchText, /## P0 Emergency Fallback/);
    assert.match(watchText, /still raise the P0 to the owner at once/);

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

test("apply-comms enforces home validation, skills/ ban, unknown harness, symlink call, and spaces in paths", () => {
  const tmp = makeTmpDir("comms with spaces ");
  try {
    const homes = makeBotHomes(tmp, {
      engLead: path.join("my bots", "eng lead"),
      opsChief: path.join("my bots", "ops chief"),
      watchdog: path.join("my bots", "watch dog"),
    });
    const framePath = path.join(tmp, "cfg dir", "model frame.json");
    writeJson(framePath, sampleConfig(homes));

    // Symlink invocation + spaces
    const linkSkillDir = path.join(tmp, "link", "setup-bots");
    fs.mkdirSync(path.dirname(linkSkillDir), { recursive: true });
    fs.symlinkSync(path.resolve(path.dirname(SCRIPT_PATH), ".."), linkSkillDir);
    const symlinkScript = path.join(linkSkillDir, "scripts", "apply-comms.mjs");
    const rLink = runScript(symlinkScript, ["--frame", framePath]);
    assert.equal(rLink.status, 0, rLink.stderr);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "comms.md")), true);

    // Missing home directory rejected
    const badMissing = sampleConfig(homes);
    badMissing.bots.watchdog.home = path.join(tmp, "does-not-exist");
    writeJson(framePath, badMissing);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 1);

    // Home inside skills/ rejected
    const skillsHome = path.join(tmp, "bot", "skills", "eng-lead");
    fs.mkdirSync(skillsHome, { recursive: true });
    const badSkills = sampleConfig(homes);
    badSkills.bots["eng-lead"].home = skillsHome;
    writeJson(framePath, badSkills);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 1);

    // Unknown harness rejected
    const badHarness = sampleConfig(homes);
    badHarness.harness = "nope";
    writeJson(framePath, badHarness);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
