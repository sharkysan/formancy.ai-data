# 0250 — A connection without TLS, or that trusts any certificate, stops the server unless its host is loopback or the operator allows it

- **Status:** accepted; amends [0228](0228-what-a-server-is-given-is-read-strictly-and-what-it-leaves-unprotected-is-said-at-its-start.md): a warning at start is no longer enough for a host that is not loopback
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-server/src/connections.test.ts`: a non-loopback host without TLS or taking any certificate is refused unless the flag is true, and loopback is not; `scripts/server-start.test.mjs`: the built server exits 1 for such a connection, starts with the flag and still warns, and starts for loopback without the flag. Each was watched failing without its rule.

## Context

0228 said at every start which connection goes without TLS or takes any certificate, and left the process running. A warning is easy to miss. A database on the same machine, and the composed stack, still need TLS off: the stack's hosts are the Docker service names `postgres` and `sqlserver`, not loopback.

## Decision

**The process does not start** when a connection has `tls.enabled: false` or `tls.trustServerCertificate: true` and its host is not `localhost`, `127.0.0.1` or `::1`, unless `FORMANCY_DATA_ALLOW_UNPROTECTED_TLS` is `true`. Loopback starts without the flag and still warns. The flag, when true, starts and still warns. Anything but `true` or `false` stops the process naming the setting.

The composed stack sets the flag, because its hosts are service names. The live demo's host is `127.0.0.1` and needs none. The performance harness sets the flag: its writer hosts come from testcontainers. The container job sets it too, because it mounts that same allowlist.

## Consequences

**What it buys.** A production allowlist that turns TLS off, or takes any certificate, against a host that is not this machine, does not come up unnoticed.

**What it costs.**

- An operator whose database is reached by a name other than loopback, on a network they trust, must set the flag. The warning remains.
- The composed stack and the performance harness set the flag. A copy of either file that is pointed at a remote database keeps the flag until someone removes it.
- A start that used to warn and listen now exits 1. Getting-started still works because compose sets the flag.

## Alternatives considered

- **Treat Docker service names as loopback.** The names are not loopback, and a later compose file could reuse them for a remote host.
- **Refuse loopback too.** A database on the same machine, and the live demo, would need the flag for no gain: the traffic never leaves the machine.
- **Keep warn-only.** That is 0228, and it is what this record amends.
