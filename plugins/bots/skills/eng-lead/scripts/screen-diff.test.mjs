import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { formatFindings, screenDiffText } from "./screen-diff.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "screen-diff.mjs");

test("flags plaintext secrets in neutral file names and never leaks the secret value in output", () => {
  const fakeSecret = ["ghp", "1234567890abcdefghijklmnopQRSTUV"].join("_");
  const diff = [
    "diff --git a/src/utils/helper.ts b/src/utils/helper.ts",
    "--- a/src/utils/helper.ts",
    "+++ b/src/utils/helper.ts",
    "@@ -10,0 +11,2 @@",
    `+const token = "${fakeSecret}";`,
    "+export const ok = true;",
  ].join("\n");

  const findings = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [{ file: "src/utils/helper.ts", line: 11, category: "plaintext-secrets", side: "+" }]);

  const formatted = formatFindings(findings);
  assert.equal(formatted, "src/utils/helper.ts:11 plaintext-secrets (+)");
  assert.ok(!formatted.includes(fakeSecret), "output must never include the secret value");
});

test("flags removed auth checks so weakening access control is caught", () => {
  const diff = [
    "diff --git a/src/handlers/misc.ts b/src/handlers/misc.ts",
    "--- a/src/handlers/misc.ts",
    "+++ b/src/handlers/misc.ts",
    "@@ -20,3 +20,2 @@",
    " export async function handle(req) {",
    "-  await requireAuth(req);",
    "   return { ok: true };",
  ].join("\n");

  const findings = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [
    { file: "src/handlers/misc.ts", line: 21, category: "auth-session-permissions-encryption", side: "-" },
  ]);
});

test("flags money, destructive data ops, and environment exposure in neutral files", () => {
  const diff = [
    "diff --git a/lib/worker.js b/lib/worker.js",
    "--- a/lib/worker.js",
    "+++ b/lib/worker.js",
    "@@ -1,0 +1,4 @@",
    "+await stripe.checkout.sessions.create({ mode: 'payment' });",
    "+db.exec('DROP TABLE legacy_items;');",
    "+console.log(JSON.stringify(process.env));",
    "+const safe = 42;",
  ].join("\n");

  const findings = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [
    { file: "lib/worker.js", line: 1, category: "money-payments-pricing", side: "+" },
    { file: "lib/worker.js", line: 2, category: "destructive-data-ops", side: "+" },
    { file: "lib/worker.js", line: 3, category: "env-exposure", side: "+" },
  ]);
});

test("ignores non-code docs/tests for behavioral categories but still catches plaintext secrets", () => {
  const fakeKey = ["AIza", "SyA1234567890abcdefghijklmnopqrstuv"].join("");
  const diff = [
    "diff --git a/docs/notes.md b/docs/notes.md",
    "--- a/docs/notes.md",
    "+++ b/docs/notes.md",
    "@@ -1,0 +1,3 @@",
    "+We call requireAuth and stripe checkout here.",
    "+Do not run DROP TABLE.",
    `+key=${fakeKey}`,
  ].join("\n");

  const findings = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [{ file: "docs/notes.md", line: 3, category: "plaintext-secrets", side: "+" }]);
  assert.ok(!formatFindings(findings).includes(fakeKey));
});

test("CLI exits 0 on clean diff, 1 on hit with redacted output, and 2 on bad args", () => {
  const clean = spawnSync(process.execPath, [SCRIPT, "--stdin", "--no-external-scanner"], {
    input: "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,0 +1,1 @@\n+export const x = 1;\n",
    encoding: "utf8",
  });
  assert.equal(clean.status, 0);
  assert.equal(clean.stdout.trim(), "");

  const fakeKey = ["sk", "live", "abcdefghijklmnop12345678"].join("_");
  const hit = spawnSync(process.execPath, [SCRIPT, "--stdin", "--no-external-scanner"], {
    input: `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,0 +1,1 @@\n+const k = "${fakeKey}";\n`,
    encoding: "utf8",
  });
  assert.equal(hit.status, 1);
  assert.equal(hit.stdout.trim(), "src/a.ts:1 plaintext-secrets (+)");
  assert.ok(!hit.stdout.includes(fakeKey));

  const err = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(err.status, 2);
});
