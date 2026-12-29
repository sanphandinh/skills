import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { applyModels, computeApprovalFingerprint, validateFrame } from "./apply-models.mjs";
import { executeWritesAtomically, writeOneAtomic } from "./lib.mjs";

const SCRIPT_PATH = fileURLToPath(new URL("./apply-models.mjs", import.meta.url));

function makeTmpDir(prefix = "setup-bots-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeBotHomes(tmp, names = { engLead: "eng-lead", opsChief: "ops-chief", watchdog: "watchdog" }) {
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
      ref: "Item 12 event evt_99",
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
      "ops-chief": {
        home: botHomes.opsChief,
        ownTier: "standard",
        workerTiers: ["lightweight", "standard", "deep"],
        contactMode: "single-contact",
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
    // Finding 11: missing-file fallback follows Asking the Owner instead of "report to the owner"
    assert.match(engModels, /report the missing file \(following Asking the Owner in your skill\)/);

    const r4 = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(r4.status, 0, r4.stderr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("rejects missing, empty, placeholder, or unsafe ownerApproval.ref (Finding 3)", () => {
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
      { ref: "Item 12\n## Forged Table", date: "2026-02-01", fingerprint: fp },
      { ref: "Item #12", date: "2026-02-01", fingerprint: fp },
      { ref: "Item | pipe", date: "2026-02-01", fingerprint: fp },
      { ref: "Item `tick`", date: "2026-02-01", fingerprint: fp },
      { ref: "Item [link]", date: "2026-02-01", fingerprint: fp },
      { ref: "a".repeat(201), date: "2026-02-01", fingerprint: fp },
      { ref: "Item 12", date: "not-a-date", fingerprint: fp },
    ]) {
      const f = validFrame(homes);
      if (approval === undefined) delete f.ownerApproval;
      else f.ownerApproval = approval;
      writeJson(framePath, f);

      const res = runScript(SCRIPT_PATH, ["--frame", framePath]);
      assert.equal(res.status, 1, `expected failure for ref=${JSON.stringify(approval?.ref)}`);
      assert.match(res.stderr, /ownerApproval/);
    }

    // Trims surrounding whitespace on valid ref
    const trimmedFrame = validFrame(homes);
    trimmedFrame.ownerApproval.ref = "  Item 12 event evt_99  ";
    writeJson(framePath, trimmedFrame);
    const rOk = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rOk.status, 0, rOk.stderr);
    const rendered = fs.readFileSync(path.join(homes.engLead, "config", "models.md"), "utf8");
    assert.match(rendered, /- \*\*Owner approval:\*\* Item 12 event evt_99 \(2026-02-01\)/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C1: refuses a bot home directory that does not exist instead of creating it", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp, { engLead: "eng-lead", opsChief: "ops-chief" });
    const missingHome = path.join(tmp, "typo-watchdog");
    const framePath = path.join(tmp, "model-frame.json");
    const f = validFrame({ engLead: homes.engLead, opsChief: homes.opsChief, watchdog: missingHome });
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

test("C2 & Finding 2: refuses home in skills/, symlink at <home>/config or target, while allowing symlinked bot home", () => {
  const tmp = makeTmpDir();
  try {
    // 1. Home inside skills/
    const skillsHomes = makeBotHomes(tmp, {
      engLead: "eng-lead-1",
      opsChief: "ops-chief-1",
      watchdog: path.join("bot", "skills", "watchdog"),
    });
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(skillsHomes));
    const rSkills = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rSkills.status, 1);
    assert.match(rSkills.stderr, /inside a skills\/ folder/);

    // 2. Symlink at <home>/config escaping outside
    const escHomes = makeBotHomes(tmp, { engLead: "eng-lead-2", opsChief: "ops-chief-2", watchdog: "watchdog-2" });
    const outsideDir = path.join(tmp, "outside");
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.symlinkSync(outsideDir, path.join(escHomes.engLead, "config"));
    writeJson(framePath, validFrame(escHomes));
    const rEsc = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rEsc.status, 1);
    assert.match(rEsc.stderr, /config path must not be a symlink/);
    assert.equal(fs.existsSync(path.join(outsideDir, "models.md")), false);

    // 3. Symlink at <home>/config/models.md
    const fileHomes = makeBotHomes(tmp, { engLead: "eng-lead-3", opsChief: "ops-chief-3", watchdog: "watchdog-3" });
    const secretFile = path.join(tmp, "secret.txt");
    fs.writeFileSync(secretFile, "SECRET\n", "utf8");
    fs.mkdirSync(path.join(fileHomes.engLead, "config"), { recursive: true });
    fs.symlinkSync(secretFile, path.join(fileHomes.engLead, "config", "models.md"));
    writeJson(framePath, validFrame(fileHomes));
    const rFileSym = runScript(SCRIPT_PATH, ["--frame", framePath, "--dry-run"]);
    assert.equal(rFileSym.status, 1);
    assert.match(rFileSym.stderr, /target file must not be a symlink/);
    assert.doesNotMatch(rFileSym.stdout, /SECRET/);

    // 4. Bot home itself is a symlink to a real directory -> allowed
    const realHomes = makeBotHomes(tmp, { engLead: "real-eng", opsChief: "real-ops", watchdog: "real-watch" });
    const symEngHome = path.join(tmp, "sym-eng");
    fs.symlinkSync(realHomes.engLead, symEngHome);
    writeJson(framePath, validFrame({ engLead: symEngHome, opsChief: realHomes.opsChief, watchdog: realHomes.watchdog }));
    const rSymHome = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rSymHome.status, 0, rSymHome.stderr);
    assert.equal(fs.existsSync(path.join(realHomes.engLead, "config", "models.md")), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C3 & Finding 4: resolves relative bot homes from frameDir and deduplicates on real paths", () => {
  const tmp = makeTmpDir();
  try {
    const frameSubdir = path.join(tmp, "frames");
    const otherCwd = path.join(tmp, "elsewhere");
    fs.mkdirSync(frameSubdir, { recursive: true });
    fs.mkdirSync(otherCwd, { recursive: true });
    const sharedBotDir = path.join(frameSubdir, "shared-bot");
    const opsDir = path.join(frameSubdir, "ops-chief");
    fs.mkdirSync(sharedBotDir, { recursive: true });
    fs.mkdirSync(opsDir, { recursive: true });

    // Relative vs absolute duplicate from different cwd
    const framePath = path.join(frameSubdir, "model-frame.json");
    writeJson(framePath, validFrame({ engLead: "./shared-bot", opsChief: opsDir, watchdog: sharedBotDir }));
    const rRel = runScript(SCRIPT_PATH, ["--frame", framePath], { cwd: otherCwd });
    assert.equal(rRel.status, 1);
    assert.match(rRel.stderr, /duplicate output target/);

    // Symlinked bot home pointing to same real directory as another bot (Finding 4)
    const symToShared = path.join(frameSubdir, "sym-watchdog");
    fs.symlinkSync(sharedBotDir, symToShared);
    writeJson(framePath, validFrame({ engLead: sharedBotDir, opsChief: opsDir, watchdog: symToShared }));
    const rSymDup = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rSymDup.status, 1);
    assert.match(rSymDup.stderr, /duplicate output target/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Finding 6: enforces contactMode and p0Fallback invariants", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");

    // 1. direct + p0Fallback: true -> refused
    const f1 = validFrame(homes);
    f1.bots.watchdog.contactMode = "direct";
    f1.bots.watchdog.p0Fallback = true;
    f1.ownerApproval.fingerprint = computeApprovalFingerprint(f1);
    writeJson(framePath, f1);
    const r1 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r1.status, 1);
    assert.match(r1.stderr, /p0Fallback: true is only allowed with contactMode "sibling"/);

    // 2. sibling without any single-contact bot -> refused
    const f2 = validFrame(homes);
    f2.bots["ops-chief"].contactMode = "direct";
    f2.ownerApproval.fingerprint = computeApprovalFingerprint(f2);
    writeJson(framePath, f2);
    const r2 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r2.status, 1);
    assert.match(r2.stderr, /requires a bot with contactMode "single-contact"/);

    // 3. more than one single-contact bot -> refused
    const f3 = validFrame(homes);
    f3.bots["eng-lead"].contactMode = "single-contact";
    f3.ownerApproval.fingerprint = computeApprovalFingerprint(f3);
    writeJson(framePath, f3);
    const r3 = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(r3.status, 1);
    assert.match(r3.stderr, /at most one bot may have contactMode "single-contact"/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C4 & Finding 8: unwritable pre-check, real mid-write rollback, and incomplete rollback reporting", () => {
  const tmp = makeTmpDir();
  const homes = makeBotHomes(tmp);
  const watchConfigDir = path.join(homes.watchdog, "config");
  try {
    // 1. Pre-write writability check (non-root)
    if (!process.getuid || process.getuid() !== 0) {
      const framePath = path.join(tmp, "model-frame.json");
      writeJson(framePath, validFrame(homes));
      const originalFrame = fs.readFileSync(framePath, "utf8");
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
      assert.doesNotMatch(res.stderr, /^\s+at\s+/m);
      assert.equal(fs.readFileSync(engTarget, "utf8"), "BEFORE\n");
      assert.equal(fs.readFileSync(framePath, "utf8"), originalFrame);
      fs.chmodSync(watchConfigDir, 0o755);
    }

    // 2. Real mid-write rollback: restores existing file AND removes newly created file + dir
    const rbExisting = path.join(homes.engLead, "config", "models.md");
    fs.mkdirSync(path.dirname(rbExisting), { recursive: true });
    fs.writeFileSync(rbExisting, "ORIGINAL\n", "utf8");
    const rbNew = path.join(homes.opsChief, "config", "models.md");
    const rbFail = path.join(homes.watchdog, "config", "models.md");

    let call = 0;
    const rbRes = executeWritesAtomically(
      [
        { targetPath: rbExisting, existing: "ORIGINAL\n", content: "UPDATED\n" },
        { targetPath: rbNew, existing: null, content: "CREATED\n" },
        { targetPath: rbFail, existing: null, content: "WILL_FAIL\n" },
      ],
      {
        writeFn: (target, content) => {
          call++;
          if (call === 3) throw new Error("simulated disk full");
          return writeOneAtomic(target, content);
        },
      },
    );
    assert.equal(rbRes.ok, false);
    assert.match(rbRes.errors.join("\n"), /rolled back/);
    assert.equal(fs.readFileSync(rbExisting, "utf8"), "ORIGINAL\n");
    assert.equal(fs.existsSync(rbNew), false);
    assert.equal(fs.existsSync(path.dirname(rbNew)), false);

    // 3. Incomplete rollback: names the unrestored file and does NOT claim full rollback
    call = 0;
    const partialRes = executeWritesAtomically(
      [
        { targetPath: rbExisting, existing: "ORIGINAL\n", content: "UPDATED\n" },
        { targetPath: rbFail, existing: null, content: "WILL_FAIL\n" },
      ],
      {
        writeFn: (target, content) => {
          call++;
          if (call === 2) throw new Error("simulated disk full");
          return writeOneAtomic(target, content);
        },
        rollbackWriteFn: () => {
          throw new Error("simulated rollback EIO");
        },
      },
    );
    assert.equal(partialRes.ok, false);
    const errText = partialRes.errors.join("\n");
    assert.match(errText, /rollback was incomplete/);
    assert.match(errText, new RegExp(rbExisting.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.doesNotMatch(errText, /earlier changes were rolled back/);
  } finally {
    if (fs.existsSync(watchConfigDir)) fs.chmodSync(watchConfigDir, 0o755);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("C5: --check writes nothing and exits 2 on missing or drifted file (distinct from exit 1 on invalid frame)", () => {
  const tmp = makeTmpDir();
  try {
    const homes = makeBotHomes(tmp);
    const framePath = path.join(tmp, "model-frame.json");
    writeJson(framePath, validFrame(homes));

    const rMissing = runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]);
    assert.equal(rMissing.status, 2);
    assert.match(rMissing.stderr, /missing /);
    assert.equal(fs.existsSync(path.join(homes.engLead, "config", "models.md")), false);

    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath]).status, 0);
    assert.equal(runScript(SCRIPT_PATH, ["--frame", framePath, "--check"]).status, 0);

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

test("C6 & Finding 10: refuses switch flags without --set-current and rejects --print-fingerprint with incompatible flags", () => {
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

    for (const combo of [
      ["--print-fingerprint", "--set-current", "standard", "--agent", "agent-a", "--model", "std-v1"],
      ["--print-fingerprint", "--check"],
      ["--print-fingerprint", "--dry-run"],
    ]) {
      const res = runScript(SCRIPT_PATH, ["--frame", framePath, ...combo]);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /--print-fingerprint cannot be combined/);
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
    f.tiers.deep.allowed.push({ agent: "agent-c", model: "deep-v2", effort: "high" });
    writeJson(framePath, f);

    const expectedFp = computeApprovalFingerprint(f);
    const rFail = runScript(SCRIPT_PATH, ["--frame", framePath]);
    assert.equal(rFail.status, 1);
    assert.match(rFail.stderr, /ownerApproval\.fingerprint: mismatch/);
    assert.match(rFail.stderr, new RegExp(expectedFp));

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
      opsChief: path.join("my bots", "ops chief"),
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
