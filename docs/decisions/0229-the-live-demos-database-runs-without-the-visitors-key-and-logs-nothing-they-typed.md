# 0229 — The live demo's database runs without the visitor's key, and logs nothing they typed

- **Status:** accepted; extends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)
- **Date:** 2026-12-26
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/live-demo-gate.mjs`, over the running image in the `live-demo`
  job: the environment PostgreSQL's first process was started with holds no identity key,
  and a line of an order sent twice, whose second is refused by its key, leaves its number
  in no line of the container's output. Both were seen failing in that job, in the first
  commit of the pull request, before the image was changed.

## Context

A container of the demo holds three things of its visitor's: the key that signs them in,
known to their Durable Object and to the server; the password of the demo's account, made at
each start; and what they typed. PostgreSQL ran with the first in its environment, since
`start.sh` started it with everything it had itself. And it logged, as it does by default, a
statement it refused and the value it refused it for, to the container's output, which is
Cloudflare's to keep where logs are turned on.

## Decision

**PostgreSQL is started without the identity key.** The server alone has it.

**PostgreSQL logs what stops it or a session, and nothing less**: `log_min_messages` at
`fatal` and `log_min_error_statement` at `panic`, written to its configuration at the end of
the build. What stops a start is still said, as
[0088](0088-the-demo-image-makes-postgresqls-socket-directory-at-every-start-and-the-gate-runs-it-with-run-empty.md) needs it.

## Consequences

**What it costs.** Why the database refused a statement is in no line of the demo's but
the server's own. Whoever looks for more runs the image on their own machine and turns the
setting back.

## Alternatives considered

- **`log_error_verbosity` at `terse`.** It leaves out the detail and keeps the message,
  which quotes a value too where a text is no number.
- **No log at all.** A database that does not start would then say nothing, which 0088 was
  found by.
