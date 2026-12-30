# Marketing Dev-Server Protocol

Use this protocol when `brand-marketing` requests a live product surface to capture demo videos, screenshots, or accurate feature copy. Load exact Orca CLI commands on demand via `orca skills get orchestration` and `orca skills get orca-cli --reference bots|items|automations`.

## Safety Invariants

- **Strict `.env` & database isolation:** NEVER copy or symlink real `.env`, `.env.local`, or secret files from the main checkout. You MUST create the throwaway worktree with `--setup skip` **AND** generate an isolated synthetic `.env` strictly from `.env.example` / synthetic mock configuration using a worktree-local temporary SQLite file path or isolated temporary database name (never pointing at the owner's local default dev database), with outbound email, payments, analytics, and webhooks disabled. Before starting the server, verify zero production endpoints, live API keys, or real/owner database URLs exist in `.env` and unset/override inherited production shell env vars (`DATABASE_URL`, live API keys, etc.).
- **No Dev keys by default:** The demo terminal receives all of the project's Orca secrets, and they can override the synthetic `.env`. Before installing, seeding, or launching there, unset every key name listed in `docs/agents/verify.md` or `.env.example`, then load the synthetic values. Keep a real key only when a requested journey cannot work without it, and only for the launch. Outbound email, payments, analytics, and webhooks stay disabled either way.
- **Synthetic data only:** Seed the isolated temp database strictly with clean, realistic fake demo data (demo personas, sample records). Never copy, mount, or connect to real customer databases.
- **Loopback / local only:** Bind web servers to `127.0.0.1` / `localhost` (or run an isolated local iOS Simulator). Never bind publicly (`0.0.0.0`) or open public internet tunnels without the owner's own approval (**Asking the Owner** in `SKILL.md`).
- **iOS Simulator mock endpoints & isolation:** For `ios-simulator` builds, verify the build scheme/config points strictly to mock or loopback API endpoints with production analytics/telemetry disabled. Record pre-booted simulator UDIDs first and boot/target a dedicated Simulator UDID so an owner's active Simulator is never disturbed or killed.
- **Trusted internal `--base-branch` only:** Allow `--base-branch <ref>` ONLY for trusted internal branches (`isCrossRepository == false`, trusted author, and a Level 3 combined review passed on any dependency or build change, with no unapproved Red Zone change). NEVER install dependencies (`npm install`, etc.) or start a dev server from an external fork PR branch.
- **Enforced 2-hour hard TTL:** Every temporary demo server has a hard maximum lifetime of **2 hours**, enforced by an Orca one-shot teardown reminder linked to the tracking Item at provisioning time.

## Provisioning Flow

1. **Validate & track on an Orca Item:** Resolve the target repo and Orca `<selector>` live via Orca repo listing, confirm branch/commit (default: trunk), surface (`web` or `ios-simulator`), and user journeys to capture, and open a tracking Orca Item `#<n>`.
2. **Launch in an isolated worktree:**
   - Create a fresh throwaway worktree (`demo-<slug>`) with `--setup skip` and `--no-parent` (adding trusted internal `--base-branch <ref>` only if needed) so repo setup scripts never copy real `.env` files or touch the owner's default dev database.
   - Generate the isolated synthetic `.env` from `.env.example` / mock config, scrub inherited production env vars in the launch command, install dependencies if needed, and seed clean synthetic demo data.
   - Start the server bound to `127.0.0.1:<port>` in a dedicated managed terminal kept alive during capture (or boot a dedicated iOS Simulator UDID after recording pre-booted UDIDs), and verify the target screen/journey loads cleanly (HTTP 200 or simulator readiness). Any helper worker used to start the server must settle before closing Item `#<n>`.
3. **Record resources & enforce 2h TTL:**
   - Log exact resource handles on Item `#<n>`: explicit worktree selector/path, managed terminal handle and server PID, bound port, temp DB path/name, and Simulator UDID (plus whether it was pre-booted).
   - Create a linked Orca one-shot teardown reminder on Item `#<n>` set to 2 hours from now (`date`), and record its automation ID on Item `#<n>`.
4. **Deliver the access packet:** Reply to `brand-marketing` with Item `#<n>`, local loopback URL (`http://127.0.0.1:<port>`) or Simulator device/UDID/bundle ID, synthetic demo credentials and seeded scenario notes, exact teardown deadline (now + 2h), and an instruction to send an explicit teardown Orca handoff linked to Item `#<n>` as soon as capture finishes.

## Teardown Flow

Trigger teardown as soon as `brand-marketing` sends the teardown handoff **or** the 2-hour one-shot reminder fires (whichever comes first), in this exact order:

1. **Remove any remaining linked automation FIRST (early teardown only):** When tearing down early, delete the linked 2-hour reminder **before** closing Item `#<n>` (skip if the `--once` reminder itself triggered teardown).
2. **Stop runtime processes:** Close the managed terminal cleanly. For iOS Simulator, terminate only the app or shut down **only** the isolated Simulator UDID booted by this task (never kill a pre-booted Simulator).
3. **Remove throwaway worktree & branch:** Force-remove the throwaway worktree and delete its branch using the explicit selector recorded on Item `#<n>` (never `current` or `active`, so untracked synthetic `.env`/temp files and throwaway branches are cleaned up). Drop any external isolated temp DB if created outside the worktree.
4. **Verify port free & close Item:** Confirm no orphan listener remains (`lsof -nP -iTCP:<port> -sTCP:LISTEN` empty — avoids macOS `TIME_WAIT` false positives) and any helper worker has settled, then log teardown completion and close Item `#<n>`.
