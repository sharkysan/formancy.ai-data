# 0225 — A live demo server ends an hour after it started, in use or not

- **Status:** accepted; amends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): a visit that goes on past its token's hour no longer reaches the same server, and the key of a start is deleted at its hour and no longer a day on; amends [0221](0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md): a place is free again after an hour at the latest, however it is used; amended by [0227](0227-one-internet-connection-holds-three-of-the-live-demos-places-known-by-a-mark-and-not-by-its-address.md): the cap per address it put aside is there, by a mark
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/live-demo-gate/worker.test.mjs`, over the Worker's own
  module and a stand-in for Cloudflare's runtime -- the alarm ends a server in use,
  frees its place and forgets its key, the next request reads that none runs, and
  the visitor may start another (watched failing with the alarm set again while the
  container runs: it ran on); and the alarm of a server that ended by itself leaves
  the one that is starting alone (watched failing with the start not looked at: it
  was destroyed). `apps/live-demo/src/token.test.ts` holds a token's life to the
  server's, and `answers.test.ts`, `session.test.ts` and
  `apps/host/src/persona-sign-in.test.tsx` the sentences and the list to the one
  number. The gate over the image, `pnpm test:live-demo`, reads the alarm's hour.
  Not held: that Cloudflare fires it then.

## Context

A demo server stopped five minutes after its visitor's last request
([0221](0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md)),
and that was the only end it had. Whoever asked it something every few minutes kept
it, and with it one of the ten places, for as long as they liked. Ten such copies
are the whole demo, and the bill of ten containers that never stop. Nothing about it
takes skill, and a rate limit on signing in, which 0070 left to the zone, does not
bound it: a server that runs is held without signing in.

The key of a start was kept for a day after no container ran, by an alarm that set
itself again while one did.

## Decision

**A server ends an hour after its start.** The alarm that used to look after the key
is set for the end of that hour (`SERVER_MINUTES`,
`apps/live-demo/src/worker/limits.ts`). It destroys the container, in use or not,
frees its place and deletes the key. The visitor's next request is answered as after
an idle stop: none runs, and a sign-in starts another.

**An hour, since a token is good for one.** A visitor has to sign in again then in any
case. The two are held to be the same number.

**The page says it before a sign-in**, beside the idle minutes, and so does the
sentence for a server that stopped. Both read the Worker's number.

**While a new start is under way the alarm does nothing.** It is then the alarm of the
server before it, which ended by itself.

## Consequences

**What it buys.** Every place comes free within the hour. A rate limiting rule on
`POST /data/demo/session` now bounds what one person can hold, since holding takes a
sign-in every hour. Nothing about a visitor outlives the hour.

**What it costs.**
- Who is still at it after an hour loses what they changed, in the middle of a form if
  need be, and is told so only before the sign-in. The page does not count down.
- A save that is out at that moment is answered as lost, though nothing of it is left.
- One person may still take every place, and take them again an hour later: the bound on
  that is the zone's rule, which is the operator's to set.
- The hour is chosen, not measured on visits.

## Alternatives considered

- **A cap per address.** It would hold one person to a few places and needs the address,
  or something made of it, kept for as long as a server runs, where the demo keeps
  nothing of a visitor but what they type. It would also stop the fourth colleague in
  an office.
- **A captcha at the sign-in.** Another company's script on a page whose policy allows
  no other, for a demo that opens with one press.
- **Two hours.** Twice the bill of a place somebody holds, for visits nobody has seen.
