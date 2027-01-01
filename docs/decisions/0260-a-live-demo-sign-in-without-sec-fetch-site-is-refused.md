# 0260 — A live demo sign-in without `Sec-Fetch-Site` is refused

- **Status:** accepted; amends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): a sign-in is from the page only when the browser marks it `same-origin`
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/live-demo/src/worker/session.test.ts`: a sign-in with no `Sec-Fetch-Site` is refused 403 `cross-origin-refused`, as a cross-site one is; `scripts/live-demo-gate/journey.mjs`: the same refusal starts no Durable Object. Watched failing with a missing header accepted.

## Context

0070 started a demo server when `Origin` was the page's, the body was JSON, and `Sec-Fetch-Site` was absent or `same-origin`. A client that is not a browser can send the page's `Origin` and a JSON body. The browsers the live demo is for send `Sec-Fetch-Site`: Chrome from 76, Firefox from 90, Safari from 16.4 (0060).

## Decision

**`fromThePage` requires `Sec-Fetch-Site: same-origin`.** `Origin` and `Content-Type` stay as they were. A missing header is refused as a cross-site one is, before the body is read and before any Durable Object is reached.

## Consequences

**What it buys.** A sign-in that does not carry the browser's own mark of same-origin starts nothing.

**What it costs.**

- A browser too old to send `Sec-Fetch-Site` cannot start a live demo server. Those browsers are older than 0060 already named for the runtime plane.

## Alternatives considered

- **Keep allowing a missing header.** Origin can be set by a client that is not the page.
- **Require the header only when it is present.** That is what 0070 did.
