#!/usr/bin/env node
// Deterministic zero-token content screen and code-line counter for PR diffs.
// Prints only "<file>:<line> <category> (<+|->)" on hits, or "screen-diff: clean (<n> files, <m> changed lines, <c> code lines)" on clean.
// Never prints matched secret values or line text.
// Exit codes: 0 = clean (or --code-lines success), 1 = hits found (escalate to Level 3), 2 = error (treat as stricter level).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

// Shared exact non-code path matcher (used by both content screen and --code-lines).
// Matches directories at repo root OR inside monorepo packages, without false-matching words like latest/inspector/block/clock.
const NON_CODE_DIR_RE = /(?:^|\/)(?:docs|__tests__|tests|test|__snapshots__|e2e|cypress|playwright|generated|dist|build|\.next|out|coverage|locales|i18n|content)\//i;
const NON_CODE_EXT_RE =
  /\.(?:md|mdx|txt|rst|lock|snap|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot|mp4|webm|mov|mp3|wav|ogg|pdf|glb|gltf|usdz|obj|fbx|strings|xcstrings|po|pot|mo)$/i;
const NON_CODE_FILE_RE =
  /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Podfile\.lock|Cargo\.lock|Gemfile\.lock|poetry\.lock|composer\.lock|Package\.resolved|uv\.lock)$|\.(?:test|spec|e2e|generated|gen)\.[A-Za-z0-9]+$/i;

export function isNonCodePath(file) {
  return NON_CODE_DIR_RE.test(file) || NON_CODE_EXT_RE.test(file) || NON_CODE_FILE_RE.test(file);
}

// Locale/content/HTML files scanned ONLY for displayed currency amounts (still excluded from codeLines when non-code).
const MONEY_DISPLAY_EXCLUDE_RE = /(?:^|\/)(?:docs|__tests__|tests|test|__snapshots__|e2e|cypress|playwright)\/|\.(?:md|mdx|test\.[A-Za-z0-9]+|spec\.[A-Za-z0-9]+|e2e\.[A-Za-z0-9]+)$/i;
const MONEY_DISPLAY_INCLUDE_RE = /(?:^|\/)(?:i18n|locales|content)\/|\.(?:strings|xcstrings|po|html?)$/i;

function isMoneyDisplayPath(file) {
  return !MONEY_DISPLAY_EXCLUDE_RE.test(file) && MONEY_DISPLAY_INCLUDE_RE.test(file);
}

const CURRENCY_AMOUNT_PATTERNS = [
  /(?:\$|€)\s*\d[\d.,_]*/,
  /\b(?:USD|VND|VNĐ)\s*\d[\d.,_]*/i,
  /\b\d[\d.,_]*\s*(?:[kKmM]\s*)?(?:₫|đ(?![A-Za-zÀ-ỹ])|VNĐ(?![A-Za-zÀ-ỹ])|VND\b|USD\b|\$|€)/i,
];

// Placeholder check is applied ONLY to the extracted secret value, never the full line.
const PLACEHOLDER_VALUE_RE =
  /^(?:<[^>]+>|(?:\$\{[^}]+\})|(?:.*(?:example|placeholder|dummy|changeme|your[_-]|fake[_-]|sample[_-]|xxxx+|0000+).*))$/i;

// Each entry returns candidate secret values from a line (group 1 if present, else full match).
const SECRET_PATTERNS = [
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, group: 0 },
  { re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, group: 0 },
  { re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g, group: 0 },
  { re: /\bsk-[A-Za-z0-9_-]{24,}\b/g, group: 0 },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, group: 0 },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/g, group: 0 },
  { re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g, group: 0 },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g, group: 0 },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, group: 0 },
  {
    re: /\b(?:api[_-]?key|secret[_-]?key|private[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token|db[_-]?password|password)\s*[:=]\s*["']([^"'\s]{12,})["']/gi,
    group: 1,
  },
];

// Whole-line comments skipped for behavioral categories (never skipped for plaintext-secrets).
const COMMENT_LINE_RE = /^\s*(?:\/\/|\/\*|\*(?:\s|$)|#(?!!))/;
// CI actions/checkout step must never trigger money/payments.
const ACTIONS_CHECKOUT_RE = /\bactions\/checkout\b/i;

const CATEGORY_PATTERNS = [
  {
    category: "money-payments-pricing",
    patterns: [
      /\b(?:stripe|checkout\.sessions|paymentIntents|payment_intent|StoreKit|SKPayment|BillingClient|RevenueCat|inAppPurchase|verifyReceipt|refunds?\.create|createCheckoutSession|unit_amount|price_id|subscription_id|billing_portal|chargeCustomer|processPayment|createRefund|in_app_purchase|pricing_tier)\b/i,
      /\biap_[a-z0-9_]+\b/i,
      /\b(?:plan[_-]?price|planPrice|unit[_-]?price|unitPrice|total[_-]?amount|totalAmount|payment[_-]?amount|paymentAmount|price[_-]?cents|priceCents|priceVnd|amountVnd|currency)\s*[:=]/i,
      /(?:^|[^A-Za-z0-9_])["']?(?:[A-Za-z0-9_-]*?(?:[_-][Pp]rice|[a-z0-9]Price)|[Pp]rice)["']?\s*[:=]\s*["']?\d[\d_.,]*["']?(?=[\s,;)}\]]|$)/,
      /(?:^|[^A-Za-z0-9_])["']?(?:[A-Za-z0-9_-]*?(?:[_-](?:[Aa]mount|[Ff]ee|[Cc]ost)|[a-z0-9](?:Amount|Fee|Cost))|[Aa]mount|[Ff]ee|[Cc]ost)["']?\s*[:=]\s*["']?(?:\d{3,}|\d{1,3}(?:[_.,]\d{3})+)["']?(?=[\s,;)}\]]|$)/,
      /\b(?:vietqr|buildVietQr|napas|sepay|payos|momo|vnpay|zalopay|bank[_-]?transfer|wire[_-]?transfer|qr[_-]?pay(?:ment)?|transfer[_-]?content)\b/i,
      /\b(?:payment[_-]?status|paymentStatus|order[_-]?payment|orderPayment|checkout[_-]?url|checkoutUrl|checkout[_-]?session|checkoutSession|is[_-]?paid|isPaid|mark(?:As)?Paid|paid[_-]?at|paidAt|webhook[_-]?signature)\b/i,
    ],
  },
  {
    category: "auth-session-permissions-encryption",
    patterns: [
      /\b(?:requireAuth|checkAuth|verifyAuth|isAuthenticated|ensureAuthenticated|getSession|verifySession|createSession|destroySession|jwt\.verify|jwt\.sign|verifyToken|verifyIdToken|checkPermission|hasPermission|requireRole|isAdmin|requireAdmin|checkAdmin|canAccess|authMiddleware|auth_middleware|verifyCsrf|csrfToken)\b/i,
      /\b(?:setCookie|deleteCookie|signIn\w*|signOut\w*|auth\.[a-z_]\w*|session\??\.user)\b/i,
      /\b(?:verifyOtp|sendOtp|otp[_-]?code|otpCode|totp|one[_-]?time[_-]?code|passwordHash|hashPassword|verifyPassword|resetPassword|changePassword)\b/i,
      /\b(?:bcrypt|argon2|scrypt|pbkdf2|timingSafeEqual|createCipheriv|createDecipheriv|crypto\.subtle|SecKey|Keychain|entitlements)\b/i,
      /\b(?:CREATE|DROP|ALTER)\s+POLICY\b|\bROW\s+LEVEL\s+SECURITY\b/i,
    ],
  },
  {
    category: "destructive-data-ops",
    patterns: [
      /\b(?:DROP\s+(?:TABLE|DATABASE|SCHEMA|COLUMN|INDEX|VIEW)|TRUNCATE\s+TABLE|ALTER\s+TABLE\s+\S+\s+(?:DROP|RENAME|ALTER\s+COLUMN)|DELETE\s+FROM\s+\S+)/i,
      /\b(?:db|prisma|knex|tx|trx|supabase|drizzle|client|pool|conn|repo|repository|model|table|collection)\s*\.\s*(?:delete|deleteMany|deleteOne|destroy|truncate|removeAll)\s*\(/i,
      /\b(?:deleteFrom|deleteMany|dropDatabase|dropCollection|deleteBucket|deleteObject|prisma\s+migrate\s+reset)\b/i,
      /\brm\s+-rf\b|\bfs\.rmSync\s*\(|\bfs\.promises\.rm\s*\(|\bshutil\.rmtree\s*\(/i,
      /\b(?:localStorage|sessionStorage|indexedDB|asyncStorage|userDefaults|keychain)\s*\.\s*(?:clear|removeAll|deleteDatabase)\s*\(/i,
    ],
  },
  {
    category: "env-exposure",
    patterns: [
      /\b(?:console\.(?:log|info|warn|error|debug)|JSON\.stringify|Object\.(?:keys|entries|values)|fetch)\s*\([^)]*process\.env\b/i,
      /\b(?:print|dict|json\.dumps)\s*\([^)]*os\.environ\b/i,
      /\bprintenv\b|\benv\s*\|\s*(?:curl|nc|wget)\b/i,
    ],
  },
];

function matchesSecret(line) {
  for (const { re, group } of SECRET_PATTERNS) {
    re.lastIndex = 0;
    for (const m of line.matchAll(re)) {
      const val = m[group] ?? m[0];
      if (val && !PLACEHOLDER_VALUE_RE.test(val)) return true;
    }
  }
  return false;
}

function runExternalSecretScanner(diffText) {
  const probe = spawnSync("gitleaks", ["version"], { stdio: "ignore" });
  if (probe.error?.code === "ENOENT") return [];
  if (probe.error || probe.status !== 0) {
    throw new Error(`installed gitleaks probe failed (status=${probe.status ?? "error"})`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "screen-diff-"));
  const patchFile = path.join(tmpDir, "diff.patch");
  const reportFile = path.join(tmpDir, "report.json");
  try {
    fs.writeFileSync(patchFile, diffText, "utf8");
    const res = spawnSync(
      "gitleaks",
      ["detect", "--no-git", "--source", patchFile, "--report-format", "json", "--report-path", reportFile, "--exit-code", "1"],
      { stdio: "ignore" },
    );
    if (res.error) throw new Error(`gitleaks execution failed: ${res.error.message}`);
    if (res.status === 0) return [];
    if (res.status !== 1) throw new Error(`gitleaks exited with unexpected status ${res.status}`);
    if (!fs.existsSync(reportFile)) throw new Error("gitleaks exited 1 without writing a report");
    const parsed = JSON.parse(fs.readFileSync(reportFile, "utf8"));
    if (!Array.isArray(parsed)) throw new Error("gitleaks report is not a JSON array");
    return parsed
      .filter((f) => Number.isInteger(f?.StartLine))
      .map((f) => ({ patchLine: f.StartLine, category: "plaintext-secrets" }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export function screenDiffText(diffText, { useExternalScanner = true } = {}) {
  const findings = [];
  const seen = new Set();
  const patchLineToLocation = new Map();
  const filesSeen = new Set();

  let currentFile = null;
  let oldLine = 0;
  let newLine = 0;
  let oldRemaining = 0;
  let newRemaining = 0;
  let changedLines = 0;
  let codeLines = 0;

  const lines = diffText.split(/\r?\n/);

  const addFinding = (file, line, category, side) => {
    const key = `${file}:${line}:${category}:${side}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ file, line, category, side });
  };

  const scanContentLine = (file, lineNum, content, side, patchLineNum) => {
    changedLines++;
    const nonCode = isNonCodePath(file);
    if (!nonCode) codeLines++;
    patchLineToLocation.set(patchLineNum, { file, line: lineNum, side });

    // Secrets are ALWAYS scanned, including in comments, docs, and tests.
    if (matchesSecret(content)) addFinding(file, lineNum, "plaintext-secrets", side);

    // Displayed currency amounts in locale/content/HTML files (money category only; does not affect codeLines).
    if (isMoneyDisplayPath(file) && CURRENCY_AMOUNT_PATTERNS.some((re) => re.test(content))) {
      addFinding(file, lineNum, "money-payments-pricing", side);
    }

    if (nonCode) return;
    if (COMMENT_LINE_RE.test(content)) return;
    if (ACTIONS_CHECKOUT_RE.test(content)) return;

    for (const { category, patterns } of CATEGORY_PATTERNS) {
      if (patterns.some((re) => re.test(content))) addFinding(file, lineNum, category, side);
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const patchLineNum = i + 1;

    // Strictly inside a hunk while either oldRemaining or newRemaining > 0:
    // NEVER parse "diff --git", "--- ", or "+++ " as headers inside a hunk.
    if (oldRemaining > 0 || newRemaining > 0) {
      if (raw.startsWith("+") && newRemaining > 0) {
        const lineNum = newLine++;
        newRemaining--;
        if (currentFile) scanContentLine(currentFile, lineNum, raw.slice(1), "+", patchLineNum);
        continue;
      }
      if (raw.startsWith("-") && oldRemaining > 0) {
        const lineNum = oldLine++;
        oldRemaining--;
        if (currentFile) scanContentLine(currentFile, lineNum, raw.slice(1), "-", patchLineNum);
        continue;
      }
      if (raw.startsWith(" ") && oldRemaining > 0 && newRemaining > 0) {
        oldLine++;
        newLine++;
        oldRemaining--;
        newRemaining--;
        continue;
      }
      if (raw.startsWith("\\ No newline")) {
        continue;
      }
      // Malformed / truncated hunk: fall through to header parsing safely.
      oldRemaining = 0;
      newRemaining = 0;
    }

    // Outside hunks: parse git diff headers and @@ hunk headers.
    if (raw.startsWith("diff --git ")) {
      const m = raw.match(/^diff --git a\/(.+?) b\/(.+)$/);
      currentFile = m ? m[2] : null;
      if (currentFile) filesSeen.add(currentFile);
      continue;
    }
    if (raw.startsWith("+++ ")) {
      const p = raw.slice(4).trim();
      if (p !== "/dev/null") {
        currentFile = p.startsWith("b/") ? p.slice(2) : p;
        filesSeen.add(currentFile);
      }
      continue;
    }
    if (raw.startsWith("--- ")) {
      const p = raw.slice(4).trim();
      if (!currentFile && p !== "/dev/null") {
        currentFile = p.startsWith("a/") ? p.slice(2) : p;
        filesSeen.add(currentFile);
      }
      continue;
    }
    if (raw.startsWith("@@ ")) {
      const m = raw.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (m) {
        oldLine = Number(m[1]);
        oldRemaining = m[2] !== undefined ? Number(m[2]) : 1;
        newLine = Number(m[3]);
        newRemaining = m[4] !== undefined ? Number(m[4]) : 1;
      }
      continue;
    }
  }

  if (useExternalScanner) {
    for (const hit of runExternalSecretScanner(diffText)) {
      const loc = patchLineToLocation.get(hit.patchLine);
      if (loc) addFinding(loc.file, loc.line, hit.category, loc.side);
    }
  }

  return {
    findings,
    stats: {
      files: filesSeen.size,
      changedLines,
      codeLines,
    },
  };
}

export function countCodeLines(diffText) {
  return screenDiffText(diffText, { useExternalScanner: false }).stats.codeLines;
}

export function formatFindings(findings) {
  return findings.map((f) => `${f.file}:${f.line} ${f.category} (${f.side})`).join("\n");
}

function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      repo: { type: "string" },
      base: { type: "string" },
      head: { type: "string" },
      stdin: { type: "boolean" },
      "code-lines": { type: "boolean" },
      "no-external-scanner": { type: "boolean" },
    },
  });

  let diffText = "";
  if (values.stdin) {
    diffText = fs.readFileSync(0, "utf8");
  } else {
    if (!values.repo || !values.base || !values.head) {
      console.error("usage: screen-diff.mjs --repo <path> --base <ref> --head <sha> [--code-lines] | --stdin");
      process.exit(2);
    }
    diffText = execFileSync("git", ["-C", values.repo, "diff", "--unified=0", `${values.base}...${values.head}`], {
      encoding: "utf8",
      maxBuffer: 1 << 27,
    });
  }

  if (!diffText.trim()) {
    console.error("screen-diff error: empty diff");
    process.exit(2);
  }

  const { findings, stats } = screenDiffText(diffText, {
    useExternalScanner: !values["no-external-scanner"] && !values["code-lines"],
  });

  if (stats.files === 0 || (stats.changedLines === 0 && !/^Binary files /m.test(diffText))) {
    console.error("screen-diff error: no changed lines parsed from diff");
    process.exit(2);
  }

  if (values["code-lines"]) {
    console.log(String(stats.codeLines));
    return;
  }

  if (findings.length) {
    console.log(formatFindings(findings));
    process.exit(1);
  }

  console.log(`screen-diff: clean (${stats.files} files, ${stats.changedLines} changed lines, ${stats.codeLines} code lines)`);
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`screen-diff error: ${err.message}`);
    process.exit(2);
  }
}
