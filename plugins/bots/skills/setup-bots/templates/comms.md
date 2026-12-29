# Bot Communication Config (`<bot-name>`)

This file shows the structure that `scripts/apply-comms.mjs` renders deterministically into `<bot-home>/config/comms.md` from the marked sections (`<!-- comms:<section>:start -->` ... `<!-- comms:<section>:end -->`) of `harness/<harness>.md` plus each bot's `contactMode` and `p0Fallback` settings in the frame file. Never retype or paraphrase `config/comms.md` by hand; always generate and audit it with `scripts/apply-comms.mjs`.

- **Bot:** `<bot-name>`
- **Harness:** `<harness>`
- **Owner contact mode:** `<sibling | single-contact | direct>`
- **P0 fallback:** `<none | enabled (10-minute urgent fallback)>`

## Fail-Closed Rule

If this file is missing or unreadable, stop any work that requires an approval and report that `setup-bots` is required using the harness's own default way of asking the owner. Never assume approval. (For bots with P0 fallback enabled: for a P0 emergency in your skill's P0 fallback scope, still raise the P0 to the owner at once using that same default way; this never grants an approval.)

## On-Demand Harness Guides

`<extracted from <!-- comms:guides:start/end -->>`

## Messaging & Items

`<extracted from <!-- comms:messaging:start/end -->>`

## Asking the Owner

`<extracted from asking-sibling | asking-single-contact | asking-direct>`

## P0 Emergency Fallback (only when `p0Fallback: true`)

`<extracted from <!-- comms:p0-fallback:start/end -->>`

## Verifying an Owner Approval

`<extracted from approval-verify-sibling | approval-verify-single-contact | approval-verify-direct>`

## Memory Line Removal

`<extracted from <!-- comms:memory-removal:start/end -->>`
