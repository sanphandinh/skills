// `gh api` for the factory's scripts. FACTORY_GH_FIXTURES=<dir> answers from
// `<dir>/<endpoint with / as _>.json` instead (a missing file is a 404); the tests use it.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const GH = { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 };

export class NotFound extends Error {}

function fixture(endpoint) {
  const file = path.join(process.env.FACTORY_GH_FIXTURES, endpoint.replace(/\//g, "_") + ".json");
  if (!fs.existsSync(file)) throw new NotFound(endpoint);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// Every item of a paginated list endpoint.
export function ghList(endpoint) {
  if (process.env.FACTORY_GH_FIXTURES) return fixture(endpoint);
  const r = spawnSync("gh", ["api", "--paginate", endpoint, "--jq", ".[]"], GH);
  if (r.error || r.status !== 0) throw new Error(`gh api ${endpoint}: ${r.error?.message ?? r.stderr?.trim()}`);
  return r.stdout.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

// One object; any failure is NotFound.
export function ghObject(endpoint) {
  if (process.env.FACTORY_GH_FIXTURES) return fixture(endpoint);
  const r = spawnSync("gh", ["api", endpoint], GH);
  if (r.error || r.status !== 0) throw new NotFound(`${endpoint}: ${r.error?.message ?? r.stderr?.trim()}`);
  return JSON.parse(r.stdout);
}
