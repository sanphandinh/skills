#!/usr/bin/env node
// Deterministic zero-token content screen for PR diffs.
// Prints only "<file>:<line> <category> (<+|->)" — never the matched secret or line text.
// Exit codes: 0 = clean, 1 = hits found (escalate to Tier 3), 2 = error (treat as stricter tier).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const NON_CODE_PATH_RE =
  /(?:^|\/)(?:__tests__|tests|__snapshots__|docs|locales|i18n)\/|\.(?:md|mdx|txt|rst|lock|snap|png|jpe?g|webp|svg|ico|woff2?|ttf|mp4|wav|strings|xcstrings|po)$|(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Podfile\.lock|Cargo\.lock|Gemfile\.lock|poetry\.lock|composer\.lock)$|\.(?:test|spec)\.[A-Za-z0-9]+$/i;

const PLACEHOLDER_RE = /\b(?:example|placeholder|dummy|changeme|your[_-]|fake[_-]|sample[_-]|xxxx+|0000+)\b|<[^>]+>/i;

const SECRET_PATTERNS = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /\bsk-[A-Za-z0-9_-]{24,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\b(?:api[_-]?key|secret[_-]?key|private[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token|db[_-]?password|password)\s*[:=]\s*["'][A-Za-z0-9+/=_-]{12,}["']/i,
];

const CATEGORY_PATTERNS = [
  {
    category: "money-payments-pricing",
    patterns: [
      /\b(?:stripe|checkout\.sessions|paymentIntents|payment_intent|StoreKit|SKPayment|BillingClient|RevenueCat|inAppPurchase|verifyReceipt|refunds?\.create|createCheckoutSession|unit_amount|price_id|subscription_id|billing_portal|iap_)\b/i,
      /\b(?:chargeCustomer|processPayment|createRefund|in_app_purchase|pricing_tier)\b/i,
    ],
  },
  {
    category: "auth-session-permissions-encryption",
    patterns: [
      /\b(?:requireAuth|checkAuth|verifyAuth|isAuthenticated|ensureAuthenticated|getSession|verifySession|createSession|jwt\.verify|jwt\.sign|verifyToken|verifyIdToken|checkPermission|hasPermission|requireRole|canAccess|authMiddleware|auth_middleware|verifyCsrf|csrfToken)\b/i,
      /\b(?:bcrypt|argon2|scrypt|pbkdf2|timingSafeEqual|createCipheriv|createDecipheriv|crypto\.subtle|SecKey|Keychain|entitlements)\b/i,
      /\b(?:CREATE|DROP|ALTER)\s+POLICY\b|\bROW\s+LEVEL\s+SECURITY\b/i,
    ],
  },
  {
    category: "destructive-data-ops",
    patterns: [
      /\b(?:DROP\s+(?:TABLE|DATABASE|SCHEMA|COLUMN|INDEX|VIEW)|TRUNCATE\s+TABLE|ALTER\s+TABLE\s+\S+\s+(?:DROP|RENAME|ALTER\s+COLUMN)|DELETE\s+FROM\s+\S+\s*(?:;|$))/i,
      /\b(?:rm\s+-rf|fs\.rmSync\s*\(|shutil\.rmtree|deleteBucket|deleteObject|dropDatabase|dropCollection|prisma\s+migrate\s+reset)\b/i,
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

function isNonCodePath(file) {
  return NON_CODE_PATH_RE.test(file);
}

function matchesSecret(line) {
  if (PLACEHOLDER_RE.test(line)) return false;
  return SECRET_PATTERNS.some((re) => re.test(line));
}

function runExternalSecretScanner(diffText) {
  const probe = spawnSync("gitleaks", ["version"], { stdio: "ignore" });
  if (probe.error || probe.status !== 0) return [];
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
    if (res.status !== 1 || !fs.existsSync(reportFile)) return [];
    const parsed = JSON.parse(fs.readFileSync(reportFile, "utf8"));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((f) => Number.isInteger(f?.StartLine))
      .map((f) => ({ patchLine: f.StartLine, category: "plaintext-secrets" }));
  } catch {
    return [];
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export function screenDiffText(diffText, { useExternalScanner = true } = {}) {
  const findings = [];
  const seen = new Set();
  const patchLineToLocation = new Map();

  let currentFile = null;
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;

  const lines = diffText.split(/\r?\n/);

  const addFinding = (file, line, category, side) => {
    const key = `${file}:${line}:${category}:${side}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ file, line, category, side });
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const patchLineNum = i + 1;

    if (raw.startsWith("diff --git ")) {
      inHunk = false;
      const m = raw.match(/^diff --git a\/(.+?) b\/(.+)$/);
      currentFile = m ? m[2] : null;
      continue;
    }
    if (raw.startsWith("+++ ")) {
      const p = raw.slice(4).trim();
      if (p !== "/dev/null") currentFile = p.startsWith("b/") ? p.slice(2) : p;
      continue;
    }
    if (raw.startsWith("--- ")) {
      const p = raw.slice(4).trim();
      if (!currentFile && p !== "/dev/null") currentFile = p.startsWith("a/") ? p.slice(2) : p;
      continue;
    }
    if (raw.startsWith("@@ ")) {
      const m = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (m) {
        oldLine = Number(m[1]);
        newLine = Number(m[2]);
        inHunk = true;
      }
      continue;
    }
    if (!inHunk || !currentFile) continue;

    if (raw.startsWith("+") && !raw.startsWith("+++")) {
      const content = raw.slice(1);
      const lineNum = newLine++;
      patchLineToLocation.set(patchLineNum, { file: currentFile, line: lineNum, side: "+" });
      if (matchesSecret(content)) addFinding(currentFile, lineNum, "plaintext-secrets", "+");
      if (!isNonCodePath(currentFile)) {
        for (const { category, patterns } of CATEGORY_PATTERNS) {
          if (patterns.some((re) => re.test(content))) addFinding(currentFile, lineNum, category, "+");
        }
      }
    } else if (raw.startsWith("-") && !raw.startsWith("---")) {
      const content = raw.slice(1);
      const lineNum = oldLine++;
      patchLineToLocation.set(patchLineNum, { file: currentFile, line: lineNum, side: "-" });
      if (matchesSecret(content)) addFinding(currentFile, lineNum, "plaintext-secrets", "-");
      if (!isNonCodePath(currentFile)) {
        for (const { category, patterns } of CATEGORY_PATTERNS) {
          if (patterns.some((re) => re.test(content))) addFinding(currentFile, lineNum, category, "-");
        }
      }
    } else if (raw.startsWith(" ")) {
      oldLine++;
      newLine++;
    }
  }

  if (useExternalScanner) {
    for (const hit of runExternalSecretScanner(diffText)) {
      const loc = patchLineToLocation.get(hit.patchLine);
      if (loc) addFinding(loc.file, loc.line, hit.category, loc.side);
    }
  }

  return findings;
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
      "no-external-scanner": { type: "boolean" },
    },
  });

  let diffText = "";
  if (values.stdin) {
    diffText = fs.readFileSync(0, "utf8");
  } else {
    if (!values.repo || !values.base || !values.head) {
      console.error("usage: screen-diff.mjs --repo <path> --base <ref> --head <sha> | --stdin");
      process.exit(2);
    }
    diffText = execFileSync("git", ["-C", values.repo, "diff", "--unified=0", `${values.base}...${values.head}`], {
      encoding: "utf8",
      maxBuffer: 1 << 27,
    });
  }

  const findings = screenDiffText(diffText, { useExternalScanner: !values["no-external-scanner"] });
  if (findings.length) {
    console.log(formatFindings(findings));
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`screen-diff error: ${err.message}`);
    process.exit(2);
  }
}
