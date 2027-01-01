# 0228 — What a server is given is read strictly, and what it leaves unprotected is said at its start

- **Status:** accepted; extends [0014](0014-host-identity-is-verified-offline.md) and [0059](0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md): a PEM's key is held to what a set's is; [0023](0023-the-audit-trail-is-operational-not-evidence.md): the audit key has a least length; amended by [0250](0250-a-connection-without-tls-or-that-trusts-any-certificate-stops-the-server-unless-its-host-is-loopback-or-the-operator-allows-it.md): a warning at start is no longer enough for a host that is not loopback
- **Date:** 2026-12-26
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/server-start.test.mjs`, over the built server's start: an
  allowlist that is no JSON is named by line and column and quoted nowhere, an audit key
  under 32 bytes stops the process and one of 32 starts it, and each connection without
  TLS or with any certificate taken is said once. `packages/data-identity/src/identity-keys.test.ts`:
  a PEM of a short RSA key, of an exponent of 1 and of a point of small order is refused.
  `packages/data-postgres/src/connect.test.ts`: a client's options are the same with every
  `PG` variable of theirs set. `packages/data-server/src/config-store.test.ts`: an id that
  ends in a dot is refused. `apps/studio/src/api.test.ts`: that the studio says so of the same
  ids, a name of `..`, and a redirect.
  Each was watched failing without its rule.

## Context

What stands around the server decides as much as its code: a key file, a list of
connections, the environment. Most of it was already read strictly. A few places took what they were given.

## Decision

**A public key from a PEM file is held to what a set's key is**: 2048 bits and an odd
exponent of 65537 or more for RSA, no point of small order for Ed25519.

**The audit key is 32 bytes at least**, as the identity secret is. A record's token is
no secret, so the key alone keeps the trail from naming the record.

**A file of connections that is no JSON is named by where it stops being so**, and none of
its text is said.

**A form id does not end in a dot.** Windows finds `order.` at `order`, so one form would
answer under two names there and stand in the trail under either.

**A PostgreSQL connection is what its entry says.** The driver reads a `PG` variable for
every option left out; none is left out now but `target_session_attrs`, for which it has no
value that means none.

**A connection without TLS, or one that takes any certificate, is said at every start**, at
warn. Neither is refused: a stack on one machine needs the first.

**The studio's client sends no name that addresses another route and follows no redirect**,
as the runtime plane's client does not (0029).

## Consequences

**What it buys.** A mistake in what surrounds a server is met at its start, by whoever made
it, and not in an answer months later.

**What it costs.**
- A server with a short audit key, or with a PEM key a set would be refused for, does not
  start after the upgrade until it has another. A new audit key names every record anew, so
  a trail is followed across the change by time and form alone.
- A form published under an id that ends in a dot, which no other rule kept anybody from, is
  not served any more: it is published anew under another.
- `PGMAX` and its like no longer tune the driver, where somebody did so.
- The composed stack logs two warnings at each start, for its two connections on one
  machine.

## Alternatives considered

- **A warning for a short audit key.** The trail would go on being readable by whoever
  tries keys, and the line is one of many.
- **Refusing a policy that lets a role update and not read.** It is a form somebody sends in
  and may still correct: a create answers with the version an update names. A delete and an
  action need read, since whoever takes one has to have seen the record.
- **Serving a stored version only under its form's own id.** Publishing refuses any other
  already (0030), so what is left is a directory somebody copied by hand.
- **Refusing at start to run without TLS.** The composed stack, and a database on the same
  machine, would need a setting that says so, which would then be in every copy of it.
