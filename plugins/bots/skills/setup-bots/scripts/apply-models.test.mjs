import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { applyModels, computeApprovalFingerprint, validateFrame } from "./apply-models.mjs";

const SCRIPT_PATH = fileURLToPath(new URL("./apply-models.mjs", import.meta.url));

function makeTmpDir(prefix = "setup-bots-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeBotHomes(tmp, names = { engLead: "eng-lead", watchdog: "watchdog" }) {
  const homes = {};
  for (const [key, rel] of Object.entries(names)) {
    const dir = path.join(tmp, rel);
    fs.mkdirSync(dir, { recursive: true });
    homes[key] = dir;
  }
  return homes;
}

function validFrame(botHomes) {
  const frame = {
    version: 1,
    harness: "orca",
    ownerApproval: {
      ref: "Item #12 event evt_99",
      date: "2026-02-01",
      fingerprint: "",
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
        contactMode: "sibling",
        p0Fallback: false,
      },
      watchdog: {
        home: botHomes.watchdog,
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

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function runScript(scriptPath, args, opts = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], { encoding: "utf8", ...opts });
}

test("frame validation accepts a well-formed frame and rejects structural errors", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const frame = validFrame(homes);
    assert.equal(validateFrame(frame, { frameDir: tmp }).ok, true);

    const badVersion = { ...frame, version: 2 };
    assert.equal(validateFrame(badVersion, { frameDir: tmp }).ok, false);

    const missingTier = structuredClone(frame);
    delete missingTier.tiers.deep;
    const missingRes = validateFrame(missingTier, { frameDir: tmp });
    assert.equal(missingRes.ok, false);
    assert.match(missingRes.errors.join("\n"), /tiers\.deep/);

    const dupAllowed = structuredClone(frame);
    dupAllowed.tiers.deep.allowed.push({ agent: "agent-b", model: "deep-v1", effort: "high" });
    const dupRes = validateFrame(dupAllowed, { frameDir: tmp });
    assert.equal(dupRes.ok, false);
    assert.match(dupRes.errors.join("\n"), /duplicate choice/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("refuses a choice outside the frame with non-zero exit (both in JSON and via --set-current)", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");

    // 1. Choice outside frame in JSON
    const badFrame = validFrame(homes);
    badFrame.tiers.standard.current = { agent: "agent-c", model: "unapproved-v9", effort: "high" };
    writeJson(framePath, badFrame);

    const r1 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r1.status, 1);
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
    assert.equal(r2.status, 1);
    assert.match(r2.stderr, /outside the approved frame/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);

    // 3. Valid --set-current inside the approved frame succeeds and preserves fingerprint validity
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

    const r4 = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(r4.status, 0, r4.stderr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("rejects missing, empty, or placeholder owner approval reference", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    const fp = computeApprovalFingerprint(validFrame(homes));

    for (const approval of [
      undefined,
      { ref: "", date: "2026-02-01", fingerprint: fp },
      { ref: "REPLACE_WITH_OWNER_APPROVAL_REF", date: "2026-02-01", fingerprint: fp },
      { ref: "<item>", date: "2026-02-01", fingerprint: fp },
      { ref: "Item #12", date: "not-a-date", fingerprint: fp },
    ]) {
      const f = validFrame(homes);
      if (approval === undefined) delete f.ownerApproval;
      else f.ownerApproval = approval;
      writeJson(framePath, f);

      const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /ownerApproval/);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C1: refuses a bot home directory that does not exist instead of creating it", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp, { engLead: "eng-lead" });
    const missingHome = path.join(tmp, "typo-watchdog");
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame({ engLead: homes.engLead, watchdog: missingHome });
    writeJson(framePath, f);

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /directory does not exist/);
    assert.equal(fs.existsSync(missingHome), false);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C2: refuses a bot home inside a skills/ folder", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp, { engLead: "eng-lead", watchdog: path.join("bot", "skills", "watchdog") });
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /inside a skills\/ folder/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C3: resolves relative bot homes consistently from the frame directory regardless of cwd", () => {
  const tmp = makeTmpDir();
  try {
    const frameSubdir = path.join(tmp, "frames");
    const otherCwd = path.join(tmp, "elsewhere");
    fs.mkdirSync(frameSubdir, { recursive: true });
    fs.mkdirSync(otherCwd, { recursive: true });
    const sharedBotDir = path.join(frameSubdir, "shared-bot");
    fs.mkdirSync(sharedBotDir, { recursive: true });

    // Both bots point to the same directory: one relative to frameDir, one absolute
    const f = validFrame({ engLead: "./shared-bot", watchdog: sharedBotDir });
    const framePath = path.join(frameSubdir, "model-frame.json");
    writeJson(framePath, f);

    const res = runScript(SCRIPT_PATH, ["--frame", framePath], { cwd: otherCwd });
    assert.equal(res.status, 1);
    assert.match(res.stderr, /duplicate output target/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C4: unwritable target leaves earlier files and frame unchanged with a clean error", () => {
  if (process.getuid && process.getuid() === 0) return; // root bypasses chmod 0o555
  const tmp = makeTmpDir();
  const homes = makeBotHomes(tmp);
  const watchConfigDir = path.join(homes.watchdog, "config");
  try {
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame(homes);
    writeJson(framePath, f);
    const originalFrame = fs.readFileSync(framePath, "utf8");

    // Pre-create eng-lead file and make watchdog's config dir read-only
    const engTarget = path.join(homes.engLead, "config", "models.md");
    fs.mkdirSync(path.dirname(engTarget), { recursive: true });
    fs.writeFileSync(engTarget, "BEFORE\n", "utf8");
    fs.mkdirSync(watchConfigDir, { recursive: true });
    fs.chmodSync(watchConfigDir, 0o555);

    const res = runScript(SCRIPT_PATH, [
      "--frame",
      framePath,
      "--set-current",
      "standard",
      "--agent",
      "agent-b",
      "--model",
      "std-v2",
    ]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /error:.*not writable/);
    assert.doesNotMatch(res.stderr, /^\s+at\s+/m); // no raw stack trace
    assert.equal(fs.readFileSync(engTarget, "utf8"), "BEFORE\n");
    assert.equal(fs.readFileSync(framePath, "utf8"), originalFrame);
  } finally {
    fs.chmodSync(watchConfigDir, 0o755);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C5: --check writes nothing and exits 2 on missing or drifted file (distinct from exit 1 on invalid frame)", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    // Missing files -> exit 2, writes nothing
    const rMissing = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(rMissing.status, 2);
    assert.match(rMissing.stderr, /missing /);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);

    // Apply -> --check exits 0
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 0);
    const rSync = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(rSync.status, 0, rSync.stderr);

    // Drift one file -> --check exits 2 and does not repair it
    const engTarget = path.join(homes.engLead, "config", "models.md");
    fs.writeFileSync(engTarget, "DRIFTED\n", "utf8");
    const rDrift = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(rDrift.status, 2);
    assert.match(rDrift.stderr, /drift /);
    assert.equal(fs.readFileSync(engTarget, "utf8"), "DRIFTED\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C6: refuses --agent, --model, --effort, or --bot without --set-current", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    for (const extra of [
      ["--agent", "agent-a"],
      ["--model", "std-v1"],
      ["--effort", "low"],
      ["--bot", "eng-lead"],
    ]) {
      const res = runScript(SCRIPT_PATH, ["--frame", framePath, ...extra]);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /require --set-current/);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C7: switches a bot custom own pool via --set-current own --bot <name> and refuses outside choices", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame(homes);
    delete f.bots["eng-lead"].ownTier;
    f.bots["eng-lead"].own = {
      allowed: [
        { agent: "agent-a", model: "custom-v1", effort: "medium" },
        { agent: "agent-b", model: "custom-v2", effort: "high" },
      ],
      current: { agent: "agent-a", model: "custom-v1", effort: "medium" },
    };
    f.ownerApproval.fingerprint = computeApprovalFingerprint(f);
    writeJson(framePath, f);

    // Outside own.allowed -> refused
    const rBad = runScript(SCRIPT_PATH, [
      "--frame",
      framePath,
      "--set-current",
      "own",
      "--bot",
      "eng-lead",
      "--agent",
      "agent-z",
      "--model",
      "rogue",
    ]);
    assert.equal(rBad.status, 1);
    assert.match(rBad.stderr, /outside the approved frame/);

    // Inside own.allowed -> succeeds and passes --check
    const rOk = runScript(SCRIPT_PATH, [
      "--frame",
      framePath,
      "--set-current",
      "own",
      "--bot",
      "eng-lead",
      "--agent",
      "agent-b",
      "--model",
      "custom-v2",
      "--effort",
      "high",
    ]);
    assert.equal(rOk.status, 0, rOk.stderr);
    const rendered = fs.readFileSync(path.join(homes.engLead, "config", "models.md"), "utf8");
    assert.match(rendered, /agent-b \/ custom-v2 \(effort: high\)/);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]).status, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C8: editing allowed lists or bot tiers without updating approval fingerprint fails and prints expected fingerprint", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame(homes);
    // Tamper with allowed list without updating ownerApproval.fingerprint
    f.tiers.deep.allowed.push({ agent: "agent-c", model: "deep-v2", effort: "high" });
    writeJson(framePath, f);

    const expectedFp = computeApprovalFingerprint(f);
    const rFail = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rFail.status, 1);
    assert.match(rFail.stderr, /ownerApproval\.fingerprint: mismatch/);
    assert.match(rFail.stderr, new RegExp(expectedFp));

    // --print-fingerprint prints the new fingerprint without writing anything
    const rPrint = runScript(SCRIPT_PATH, ["--frame", framePath, "--print-fingerprint"]);
    assert.equal(rPrint.status, 0, rPrint.stderr);
    assert.equal(rPrint.stdout.trim(), expectedFp);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("invalid frame leaves every existing file unchanged", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    const engTarget = path.join(homes.engLead, "config", "models.md");
    const watchTarget = path.join(homes.watchdog, "config", "models.md");

    fs.mkdirSync(path.dirname(engTarget), { recursive: true });
    fs.mkdirSync(path.dirname(watchTarget), { recursive: true });
    fs.writeFileSync(engTarget, "ORIGINAL ENG\n", "utf8");
    fs.writeFileSync(watchTarget, "ORIGINAL WATCHDOG\n", "utf8");

    const f = validFrame(homes);
    f.bots.watchdog.ownTier = "nonexistent";
    writeJson(framePath, f);

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(res.status, 1);
    assert.equal(fs.readFileSync(engTarget, "utf8"), "ORIGINAL ENG\n");
    assert.equal(fs.readFileSync(watchTarget, "utf8"), "ORIGINAL WATCHDOG\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("dry run prints diff and writes nothing", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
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
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    const r1 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r1.status, 0, r1.stderr);
    assert.match(r1.stdout, /created /);

    const engTarget = path.join(homes.engLead, "config", "models.md");
    const stat1 = fs.statSync(engTarget);
    assert.deepEqual(fs.readdirSync(path.dirname(engTarget)), ["models.md"]);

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
    const homes = makeBotHomes(tmp);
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
    const homes = makeBotHomes(tmp, {
      engLead: path.join("my bots", "eng lead"),
      watchdog: path.join("my bots", "watch dog"),
    });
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
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame(homes);
    f.harness = "unknown-harness";
    f.ownerApproval.fingerprint = computeApprovalFingerprint(f);
    writeJson(framePath, f);

    const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /unknown harness "unknown-harness"/);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);
    assert.equal(applyModels({ framePath }).ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
