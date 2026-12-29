import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { applyModels, validateFrame } from "./apply-models.mjs";

const SCRIPT_PATH = fileURLToPath(new URL("./apply-models.mjs", import.meta.url));

function makeTmpDir(prefix = "setup-bots-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function validFrame(botHomes) {
  return {
    version: 1,
    harness: "orca",
    ownerApproval: {
      ref: "Item #12 event evt_99",
      date: "2026-02-01",
    },
    tiers: {
      lightweight: {
        allowed: [
          { agent: "agent-a", model: "fast-v1", effort: "low" },
          { agent: "agent-b", model: "fast-v2", effort: "medium" },
        ],
        current: { agent: "agent-a", model: "fast-v1", effort: "low" },
      },
      standard: {
        allowed: [
          { agent: "agent-a", model: "std-v1", effort: "medium" },
          { agent: "agent-b", model: "std-v2" },
        ],
        current: { agent: "agent-a", model: "std-v1", effort: "medium" },
      },
      deep: {
        allowed: [{ agent: "agent-b", model: "deep-v1", effort: "high" }],
        current: { agent: "agent-b", model: "deep-v1", effort: "high" },
      },
    },
    bots: {
      "eng-lead": {
        home: botHomes.engLead,
        ownTier: "standard",
        workerTiers: ["lightweight", "standard", "deep"],
      },
      watchdog: {
        home: botHomes.watchdog,
        ownTier: "lightweight",
        workerTiers: ["lightweight"],
      },
    },
  };
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function runScript(scriptPath, args) {
  return spawnSync(process.execPath, [scriptPath, ...args], { encoding: "utf8" });
}

test("frame validation accepts a well-formed frame and rejects structural errors", () => {
  const tmp = makeTmpDir();
  try {
    const frame = validFrame({
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    });
    assert.equal(validateFrame(frame).ok, true);

    const badVersion = { ...frame, version: 2 };
    assert.equal(validateFrame(badVersion).ok, false);

    const missingTier = structuredClone(frame);
    delete missingTier.tiers.deep;
    const missingRes = validateFrame(missingTier);
    assert.equal(missingRes.ok, false);
    assert.match(missingRes.errors.join("\n"), /tiers\.deep/);

    const dupAllowed = structuredClone(frame);
    dupAllowed.tiers.deep.allowed.push({ agent: "agent-b", model: "deep-v1", effort: "high" });
    const dupRes = validateFrame(dupAllowed);
    assert.equal(dupRes.ok, false);
    assert.match(dupRes.errors.join("\n"), /duplicate choice/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("refuses a choice outside the frame with non-zero exit (both in JSON and via --set-current)", () => {
  const tmp = makeTmpDir();
  try {
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");

    // 1. Choice outside frame in JSON
    const badFrame = validFrame(homes);
    badFrame.tiers.standard.current = { agent: "agent-c", model: "unapproved-v9", effort: "high" };
    writeJson(framePath, badFrame);

    const r1 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /outside the approved frame/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);

    // 2. Choice outside frame via --set-current on an otherwise valid frame
    const goodFrame = validFrame(homes);
    writeJson(framePath, goodFrame);
    const r2 = runScript(SCRIPT_PATH, [
      "--frame",
      framePath,
      "--set-current",
      "standard",
      "--agent",
      "agent-z",
      "--model",
      "rogue-v1",
    ]);
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /outside the approved frame/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);

    // 3. Valid --set-current inside the approved frame succeeds and updates both frame and bot files
    const r3 = runScript(SCRIPT_PATH, [
      "--frame",
      framePath,
      "--set-current",
      "standard",
      "--agent",
      "agent-b",
      "--model",
      "std-v2",
    ]);
    assert.equal(r3.status, 0, r3.stderr);
    const engModels = fs.readFileSync(path.join(homes.engLead, "config", "models.md"), "utf8");
    assert.match(engModels, /agent-b \/ std-v2/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("rejects missing, empty, or placeholder owner approval reference", () => {
  const tmp = makeTmpDir();
  try {
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");

    for (const approval of [
      undefined,
      { ref: "", date: "2026-02-01" },
      { ref: "REPLACE_WITH_OWNER_APPROVAL_REF", date: "2026-02-01" },
      { ref: "<item>", date: "2026-02-01" },
      { ref: "Item #12", date: "not-a-date" },
    ]) {
      const f = validFrame(homes);
      if (approval === undefined) delete f.ownerApproval;
      else f.ownerApproval = approval;
      writeJson(framePath, f);

      const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /ownerApproval/);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("invalid frame leaves every existing file unchanged", () => {
  const tmp = makeTmpDir();
  try {
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");
    const engTarget = path.join(homes.engLead, "config", "models.md");
    const watchTarget = path.join(homes.watchdog, "config", "models.md");

    fs.mkdirSync(path.dirname(engTarget), { recursive: true });
    fs.mkdirSync(path.dirname(watchTarget), { recursive: true });
    fs.writeFileSync(engTarget, "ORIGINAL ENG\n", "utf8");
    fs.writeFileSync(watchTarget, "ORIGINAL WATCHDOG\n", "utf8");

    // eng-lead is valid, watchdog has an invalid ownTier
    const f = validFrame(homes);
    f.bots.watchdog.ownTier = "nonexistent";
    writeJson(framePath, f);

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.notEqual(res.status, 0);
    assert.equal(fs.readFileSync(engTarget, "utf8"), "ORIGINAL ENG\n");
    assert.equal(fs.readFileSync(watchTarget, "utf8"), "ORIGINAL WATCHDOG\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("dry run prints diff and writes nothing", () => {
  const tmp = makeTmpDir();
  try {
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    const res = runScript(SCRIPT_PATH, ["--frame", framePath, "--dry-run"]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /would create /);
    assert.match(res.stdout, /\+# Bot Model Config/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);
    assert.equal(fs.existsSync(path.join(homes.watchdog, "config", "models.md")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("second run is idempotent and changes nothing", () => {
  const tmp = makeTmpDir();
  try {
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    const r1 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r1.status, 0, r1.stderr);
    assert.match(r1.stdout, /created /);

    const engTarget = path.join(homes.engLead, "config", "models.md");
    const stat1 = fs.statSync(engTarget);

    // Ensure no leftover temp files in config/
    const filesInConfig = fs.readdirSync(path.dirname(engTarget));
    assert.deepEqual(filesInConfig, ["models.md"]);

    const r2 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r2.status, 0, r2.stderr);
    assert.match(r2.stdout, /unchanged /);
    assert.doesNotMatch(r2.stdout, /created |updated /);

    const stat2 = fs.statSync(engTarget);
    assert.equal(stat2.ino, stat1.ino);
    assert.equal(stat2.mtimeMs, stat1.mtimeMs);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("works when invoked through a symlink", () => {
  const tmp = makeTmpDir();
  try {
    const linkSkillDir = path.join(tmp, "installed-skills", "setup-bots");
    fs.mkdirSync(path.dirname(linkSkillDir), { recursive: true });
    fs.symlinkSync(path.resolve(path.dirname(SCRIPT_PATH), ".."), linkSkillDir);

    const symlinkScript = path.join(linkSkillDir, "scripts", "apply-models.mjs");
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    const res = runScript(symlinkScript, ["--frame", framePath]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /created /);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("handles frame path and bot home paths with spaces", () => {
  const tmp = makeTmpDir("setup bots with spaces ");
  try {
    const homes = {
      engLead: path.join(tmp, "my bots", "eng lead"),
      watchdog: path.join(tmp, "my bots", "watch dog"),
    };
    const framePath = path.join(tmp, "config folder", "model frame.json");
    writeJson(framePath, validFrame(homes));

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), true);
    assert.equal(fs.existsSync(path.join(homes.watchdog, "config", "models.md")), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("rejects an unknown harness with non-zero exit and writes nothing", () => {
  const tmp = makeTmpDir();
  try {
    const homes = {
      engLead: path.join(tmp, "eng-lead"),
      watchdog: path.join(tmp, "watchdog"),
    };
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame(homes);
    f.harness = "unknown-harness";
    writeJson(framePath, f);

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /unknown harness "unknown-harness"/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);
    assert.equal(applyModels({ framePath }).ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
