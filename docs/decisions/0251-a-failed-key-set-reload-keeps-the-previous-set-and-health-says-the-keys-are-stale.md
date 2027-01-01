# 0251 — A failed key set reload keeps the previous set, and `/health` says the keys are stale

- **Status:** accepted; amended by [0256](0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md): `/health` stays 200 and says `identityKeysStale`, where this record answered 503; amends [0059](0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md): a failed reload still leaves the previous set in force, and `/health` now says so
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-identity/src/identity-file.test.ts`: after a failed read again `stale` is true and the previous set still verifies, and a later valid file clears it; `packages/data-server/src/app.test.ts`: `/health` answers 503 with `identityKeysStale: true` while the getter is true. The `container` job checks the same 503 after a malformed file. Watched failing with `stale` left false.

## Context

0059 keeps the previous key set when SIGHUP cannot read the file, so a typo does not refuse every token. Only the log said so. A revoked key could stay in force after a failed reload, and an orchestrator polling `/health` would still see ok.

## Decision

**A failed reload still keeps the previous set.** Tokens continue to verify against it. `stale` stays true until a later read succeeds. `/health` then answers 503 `{ "status": "unhealthy", "identityKeysStale": true }`. A successful reload, including one that removes keys, applies at once and clears the mark. A typo does not fail closed.

## Consequences

**What it buys.** An orchestrator that polls `/health` notices a failed reload. The process stays up, and a valid file that removes a key still takes effect at once.

**What it costs.**

- After a failed reload the previous set, a revoked key included, still verifies tokens until the file is fixed and read again.
- `/health` is 503 while the set is stale, so a probe that treats any non-200 as dead will restart a server that is still serving. That is the notice this record wants.
- A one-key setting has no reload, so `/health` stays ok.

## Alternatives considered

- **Refuse every token after a failed reload.** That is the outage 0059 refused: a typo would lock every person out.
- **Refuse new authentications after N failed reloads.** The count is a setting nobody measured, and a single failed reload already leaves a revoked key in force.
- **Keep the log alone.** That is 0059, and it is what this record amends.
