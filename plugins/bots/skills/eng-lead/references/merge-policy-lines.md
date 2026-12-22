# Stock Lines in `merge-policy.md`

The setup skills write `docs/agents/merge-policy.md` from a template made for another tool, the factory. These exact stock lines do not bind here, because the merge gate covers the same ground its own way:

> - a verifier that did not write the change passed it on the pull request's head commit (the `factory/verify` commit status)
> - a reviewer found no blocking issue on the spec or standards axis on the same head commit (the `factory/review` commit status)
> - every required check named in the factory's settings (`docs/agents/factory.md`) passed on that head commit
> - the pull request's Merge Danger section says `Door: two-way`, and its blast radius is in the list below
> - trunk's CI is not red (nothing merges while trunk is red)
> - it is not a fix or revert pull request for a red trunk; those always wait for a human
> These always route to a human, on top of the defaults: database `migrations/`, `infra/`, `.github/`, dependency lockfiles, and `.env` files. A path ending in `/` matches that directory anywhere; anything else matches a file name (`*` allowed) or an exact path.

A changed or added line is the owner's and binds, as do `Auto-merge: off` and every path listed under **Protected paths**, matched as the last line above describes. `Unprotected defaults` never loosens anything.

**Allowed blast radius** binds only when the list lacks one of the five stock words. Then pick the word that fits the whole diff, whatever the PR says; if it is not listed, or none fits, the PR goes to the owner.

- `none`: no behavior change
- `docs`: documentation only
- `tests`: tests only
- `internal`: code no user or consumer notices
- `low`: a small, contained, easily reverted change users can see
