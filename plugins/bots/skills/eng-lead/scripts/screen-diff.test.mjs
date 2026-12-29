import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { countCodeLines, formatFindings, isNonCodePath, screenDiffText } from "./screen-diff.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "screen-diff.mjs");

test("1. CLI invoked through a symlink still runs main, rejects empty diff, and prints explicit clean line", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "screen-diff-symlink-"));
  const linkPath = path.join(tmpDir, "screen-diff-link.mjs");
  fs.symlinkSync(SCRIPT, linkPath);
  try {
    // Missing args through symlink must exit 2, never fail open with 0
    const noArgs = spawnSync(process.execPath, [linkPath], { encoding: "utf8" });
    assert.equal(noArgs.status, 2);

    // Empty diff through symlink must exit 2 (error), never clean
    const empty = spawnSync(process.execPath, [linkPath, "--stdin", "--no-external-scanner"], {
      input: "",
      encoding: "utf8",
    });
    assert.equal(empty.status, 2);

    // Clean diff through symlink exits 0 with explicit clean summary line
    const clean = spawnSync(process.execPath, [linkPath, "--stdin", "--no-external-scanner"], {
      input: "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,0 +1,1 @@\n+export const x = 1;\n",
      encoding: "utf8",
    });
    assert.equal(clean.status, 0);
    assert.match(clean.stdout.trim(), /^screen-diff: clean \(1 files?, 1 changed lines?, 1 code lines?\)$/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("2. Diff parser treats --- and +++ lines inside hunks as content, not headers", () => {
  const fakeSecret = ["ghp", "9876543210abcdefghijklmnopQRSTUV"].join("_");
  const diff = [
    "diff --git a/src/app.ts b/src/app.ts",
    "--- a/src/app.ts",
    "+++ b/src/app.ts",
    "@@ -10,2 +10,4 @@",
    "--- removed line with DELETE FROM accounts WHERE id = 1;",
    "+const headerTrick = true;",
    "+++ docs/x.md",
    "+db.delete(users);",
    `+const leaked = "${fakeSecret}";`,
  ].join("\n");

  const { findings } = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [
    { file: "src/app.ts", line: 10, category: "destructive-data-ops", side: "-" },
    { file: "src/app.ts", line: 12, category: "destructive-data-ops", side: "+" },
    { file: "src/app.ts", line: 13, category: "plaintext-secrets", side: "+" },
  ]);
  assert.ok(!formatFindings(findings).includes(fakeSecret));
});

test("3. Secrets placeholder filter applies only to matched value, never skips real secret in JSX or on example line", () => {
  const realKey1 = ["sk", "live", "AbCdEfGhIjKlMnOpQrStUvWx"].join("_");
  const realKey2 = ["ghp", "1234567890abcdefghijklmnopQRSTUV"].join("_");
  const diff = [
    "diff --git a/src/ui/widget.tsx b/src/ui/widget.tsx",
    "--- a/src/ui/widget.tsx",
    "+++ b/src/ui/widget.tsx",
    "@@ -1,0 +1,3 @@",
    `+export const el = <Pay apiKey="${realKey1}" />;`,
    `+const exampleToken = "${realKey2}";`,
    '+const placeholderKey = "your_placeholder_key_here";',
  ].join("\n");

  const { findings } = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [
    { file: "src/ui/widget.tsx", line: 1, category: "plaintext-secrets", side: "+" },
    { file: "src/ui/widget.tsx", line: 2, category: "plaintext-secrets", side: "+" },
  ]);
  const out = formatFindings(findings);
  assert.ok(!out.includes(realKey1));
  assert.ok(!out.includes(realKey2));
});

test("4. Installed external scanner failure exits 2 instead of swallowing errors", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "screen-diff-gitleaks-"));
  const fakeBin = path.join(tmpDir, "gitleaks");
  fs.writeFileSync(
    fakeBin,
    "#!/bin/sh\nif [ \"$1\" = \"version\" ]; then echo '8.0.0'; exit 0; fi\nexit 99\n",
    { mode: 0o755 },
  );
  try {
    const res = spawnSync(process.execPath, [SCRIPT, "--stdin"], {
      input: "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,0 +1,1 @@\n+export const x = 1;\n",
      encoding: "utf8",
      env: { ...process.env, PATH: `${tmpDir}:${process.env.PATH}` },
    });
    assert.equal(res.status, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("5. Patterns catch iap_, fs.rmSync, money/QR/bank, auth/session/cookie, SQL/ORM deletes, and skip Map.delete and actions/checkout", () => {
  const diff = [
    "diff --git a/src/service.ts b/src/service.ts",
    "--- a/src/service.ts",
    "+++ b/src/service.ts",
    "@@ -1,2 +1,11 @@",
    "-if (!session.user) return 401;",
    "+const sku = iap_product_id;",
    "+const planPrice = 99000;",
    "+const qr = buildVietQr(order);",
    "+setCookie(res, 'sid', sid);",
    "+db.exec('DELETE FROM sessions WHERE expired = 1');",
    "+await db.delete(orders);",
    "+fs.rmSync('/tmp/cache', { recursive: true });",
    "+localStorage.clear();",
    "+cacheMap.delete(key);",
    "+params.delete('q');",
    "// comment mentioning stripe and DROP TABLE should be skipped",
    "diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml",
    "--- a/.github/workflows/ci.yml",
    "+++ b/.github/workflows/ci.yml",
    "@@ -1,0 +1,1 @@",
    "+      - uses: actions/checkout@v4",
  ].join("\n");

  const { findings } = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [
    { file: "src/service.ts", line: 1, category: "auth-session-permissions-encryption", side: "-" },
    { file: "src/service.ts", line: 1, category: "money-payments-pricing", side: "+" },
    { file: "src/service.ts", line: 2, category: "money-payments-pricing", side: "+" },
    { file: "src/service.ts", line: 3, category: "money-payments-pricing", side: "+" },
    { file: "src/service.ts", line: 4, category: "auth-session-permissions-encryption", side: "+" },
    { file: "src/service.ts", line: 5, category: "destructive-data-ops", side: "+" },
    { file: "src/service.ts", line: 6, category: "destructive-data-ops", side: "+" },
    { file: "src/service.ts", line: 7, category: "destructive-data-ops", side: "+" },
    { file: "src/service.ts", line: 8, category: "destructive-data-ops", side: "+" },
  ]);
});

test("6. Exact non-code path list keeps latest/inspector/block/clock as code and excludes monorepo tests/e2e/docs/dist/locales", () => {
  // Must be counted as CODE
  assert.equal(isNonCodePath("src/latest.ts"), false);
  assert.equal(isNonCodePath("src/inspector.ts"), false);
  assert.equal(isNonCodePath("src/block.ts"), false);
  assert.equal(isNonCodePath("src/clock.ts"), false);
  assert.equal(isNonCodePath("packages/web/src/checkout.ts"), false);

  // Must be excluded as NON-CODE (including inside monorepo packages)
  assert.equal(isNonCodePath("packages/web/tests/foo.ts"), true);
  assert.equal(isNonCodePath("packages/web/e2e/login.ts"), true);
  assert.equal(isNonCodePath("src/flow.e2e.ts"), true);
  assert.equal(isNonCodePath("packages/app/docs/guide.md"), true);
  assert.equal(isNonCodePath("packages/app/dist/bundle.js"), true);
  assert.equal(isNonCodePath("packages/app/build/index.js"), true);
  assert.equal(isNonCodePath("packages/app/locales/en.json"), true);
  assert.equal(isNonCodePath("packages/app/i18n/vi.json"), true);
  assert.equal(isNonCodePath("packages/app/content/post.json"), true);
  assert.equal(isNonCodePath("package-lock.json"), true);

  const diff = [
    "diff --git a/src/latest.ts b/src/latest.ts",
    "--- a/src/latest.ts",
    "+++ b/src/latest.ts",
    "@@ -1,0 +1,2 @@",
    "+export const a = 1;",
    "+export const b = 2;",
    "diff --git a/packages/web/e2e/app.e2e.ts b/packages/web/e2e/app.e2e.ts",
    "--- a/packages/web/e2e/app.e2e.ts",
    "+++ b/packages/web/e2e/app.e2e.ts",
    "@@ -1,0 +1,3 @@",
    "+test('x', () => {});",
    "+test('y', () => {});",
    "+test('z', () => {});",
  ].join("\n");

  assert.equal(countCodeLines(diff), 2);

  const cli = spawnSync(process.execPath, [SCRIPT, "--stdin", "--code-lines"], {
    input: diff,
    encoding: "utf8",
  });
  assert.equal(cli.status, 0);
  assert.equal(cli.stdout.trim(), "2");
});

test("flags plaintext secrets in docs/tests while ignoring behavioral categories there", () => {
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

  const { findings } = screenDiffText(diff, { useExternalScanner: false });
  assert.deepEqual(findings, [{ file: "docs/notes.md", line: 3, category: "plaintext-secrets", side: "+" }]);
  assert.ok(!formatFindings(findings).includes(fakeKey));
});
