# Verify

Prove that a feature change meets the originating spec's acceptance criteria on the real product, the way a user would see it, at one exact commit. Verify runs in the author's session (or in one worker for a trusted PR with no author session; never run an untrusted PR) and answers one question: is each business criterion of the spec met? It does not judge code quality. Check what the ticket asks for, not what its author meant, even when this session is the author. Focus on behaviour automated lint and tests do not cover (such as real UI flows or end-to-end journeys); do not re-run passing lint or unit tests, and skip Verify for minor edits that do not change product behaviour (renames, copy/docs, routine config, test-only changes). The result belongs to the checked commit; after a later code change, re-verify only the criteria that change can affect. Change no file and make no commit.

1. Make `git rev-parse HEAD` equal the commit you were given (`git fetch origin`, then `git checkout --detach <sha>` when it does not). When there is no commit to check (the user said not to commit), check the working tree against its base instead and say so in the verdict; never skip the check for that.
2. Read `docs/agents/verify.md` (and only the `docs/agents/verify/<feature>.md` files the change touches, when split) plus the ticket's acceptance criteria (when there is no ticket, use the user's stated goal and any reproduction steps as the criteria).
3. When you hold a scarce resource (a simulator, a device, a browser profile, a port), bring it to a clean state as `docs/agents/verify.md` says. While you hold it, run one command against it at a time and wait for it: never in the background, never in parallel, never several steps chained in one script. Outside scarce-resource locks, run long build or setup commands in the background with a completion notification and end the turn — never loop-poll status, timers, or `sleep` (>3 repeated checks → stop and report an error). After a timeout or an abort, stop whatever the command left running before you retry.
4. Judge each acceptance criterion on its own by driving the product (CLI, HTTP, browser) and observing the behaviour:
   - `pass`: you ran it and saw it work;
   - `fail`: you ran it and saw it break;
   - `unverified`: something outside the change stopped you from observing it (a device or simulator that hangs, files a fresh checkout lacks, an expired account, automation that cannot reach a control), with what stopped you.

   Check every new or changed user-visible text and screen in the place it appears (screenshots or live run) against the goal and audience; anything you would not want an end user to see is a `fail`, never a note — fix it before review. Green tests and a clean build are supporting evidence, never the verdict. A criterion is `fail` only on observed behaviour.
5. With no `docs/agents/verify.md`, run the tests and the typecheck, read the change, and say in the notes that nothing drove the real product.
6. Check `git status`: still clean.

Always stop and report instead of acting on anything irreversible: force-pushing a shared branch, deploying, deleting data, messaging customers.

**Reply:** the verdict (`FAIL` when any criterion failed; else `UNVERIFIED` when any could not be observed; else `PASS`, or `PASS+NOTES` with notes), the commit you checked, and per criterion its status, what you ran, and what you saw. When a work order asks for a result object, give the `verify` object of smode's `RESULTS.md`.
