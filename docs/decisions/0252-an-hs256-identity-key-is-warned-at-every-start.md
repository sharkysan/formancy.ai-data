# 0252 — An HS256 identity key is warned at every start

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-server/src/identity-settings.test.ts`: a secret and an HS256 key set name the warning, and a public key does not; `scripts/server-start.test.mjs`: a start with `FORMANCY_DATA_IDENTITY_SECRET` logs the shared-secret warning at warn. Watched failing with the sentence left out.

## Context

The composed stack, the live demo and `mint-token` sign HS256 with a shared secret. A copy of the server's configuration can mint tokens. Removing HS256 would break those stacks. A production deployment should verify with RS256, ES256 or EdDSA, or a JWKS of those.

## Decision

**At every start, if the identity key is a shared secret** — `FORMANCY_DATA_IDENTITY_SECRET`, or a key set whose algorithm is HS256 — the server logs a warning that production should use RS256, ES256 or EdDSA, or a key set of those. Start is not refused. HS256 stays.

## Consequences

**What it buys.** An operator who left the evaluation secret in place sees it at every start, in the same place as the unprotected-TLS warnings.

**What it costs.** Every composed stack, live demo and test start that uses HS256 logs the warning. Nothing is refused.

## Alternatives considered

- **Refuse HS256.** Compose, the live demo and the minter would stop.
- **Warn only when connections are configured.** A server that only verifies tokens would stay silent.
