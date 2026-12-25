# 0221 — The live demo counts its places, says when none is free, and keeps an idle server five minutes

- **Status:** accepted; amends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md):; amended by [0225](0225-a-live-demo-server-ends-an-hour-after-it-started-in-use-or-not.md): a place is free again after an hour at the latest, however it is used; amended by [0227](0227-one-internet-connection-holds-three-of-the-live-demos-places-known-by-a-mark-and-not-by-its-address.md): one connection holds three places at most
  a visitor's server stops five minutes after its last use, where it was ten, and
  a visitor for whom there is no place reads so before a sign-in and at once,
  where a start was tried for a minute; extends [0087](0087-a-live-demo-start-cloudflare-has-no-instance-for-is-started-again-within-a-minute.md):
  a start is tried only where the count has a place for it
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** each watched failing with its rule taken out.
  - `apps/live-demo/src/worker/places.test.ts` -- a place is taken while one is
    free and refused once ten are held, is its holder's however full the demo is,
    is free once its time is up or its server says that it stopped, and is held
    for longer than a server can go unheard; and what a visitor reads.
  - `scripts/live-demo-gate/worker.test.mjs`, over the Worker's own module and a
    stand-in for Cloudflare's runtime -- the eleventh visitor starts nothing and
    reads so in the list and in the refusal; whoever has a server signs in to it
    still, counted or not; a server that ends, or is found stopped, and a start
    that failed free their place, and nothing is stored once none is held; a
    server in use is told of once a minute; the list says how many are free; and a
    count that cannot be asked turns nobody away, and says null there.
  - `apps/host/src/persona-full.test.tsx` -- the page says so before a press, a
    press sends nothing, the page looks again by itself and gives the buttons
    back, and a press that came too late waits, the keyboard where it was.
  - `scripts/live-demo.test.mjs` -- the Worker's config has the count's class and
    binding, and no other.

  That Cloudflare's runtime does with the count's object what its documentation
  says is read by hand after the deploy.

## Context

At most ten servers of the demo run at once
([0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)),
each its visitor's for ten minutes after their last request. On 2026-12-25
somebody checking the demo started eight in nine minutes, and the next visitor
pressed a name, waited, and read after about a minute that no server could be
started just now. The Worker cannot ask how many run: Cloudflare documents no way
to, and says a start past the cap only by giving it no instance, which the Worker
tries again until its deadline
([0087](0087-a-live-demo-start-cloudflare-has-no-instance-for-is-started-again-within-a-minute.md)).

## Decision

**The demo counts its places itself.** One Durable Object, `DemoPlaces`, keeps
who holds one and until when at the latest: a sign-in takes a place before
anything starts, a server in use says so at most once a minute, and one that
ends, is found stopped or never started gives its place back. A place nobody is
heard of from is free after the idle time, the 140 s Cloudflare may take to call a
Durable Object inactive, and the minute a use may go untold.

**Where none is free the page says so before a press**: "All 10 demo servers are
in use. The next is free in about 4 minutes." The buttons are there and
unavailable, described by it, as every control of the page that cannot be pressed
yet is ([0029](0029-a-host-renders-a-published-form-through-one-client.md)). The
page looks again every 20 s and gives them back once a place is free. A sign-in
that comes too late is refused at once, with a code of its own, `demo-full`, and
the page waits as if it had known.

**The list says how many are free**, `free` in `GET /data/demo/session`, and null
where the count did not answer. The page shows nothing of it: it is for whoever
runs the demo, who could otherwise not tell a count that works from one that lets
everybody in until ten are there.

**Whoever has a server is never turned away from it.** They hold a place, and
sign in to it again as somebody else too.

**An idle server is kept five minutes**, where it was ten. The owner chose a
place that comes free sooner over more of them.

**The count is a courtesy, and Cloudflare's cap the bound.** Where the count
cannot be asked, a sign-in starts a server as before; where it is behind, the
start fails as it did, and says so.

## Consequences

**What it buys.** Nobody waits a minute to be told no, and a page left open lets
its visitor in once there is room.

**What it costs.**
- What a visitor changed is gone five minutes after they turn to something else,
  where it was ten: a telephone call long.
- "About 4 minutes" is the latest, by the count: a visitor who works on keeps
  their place, and the next may be free later than it says, or sooner.
- After a deploy, which stops every server at once, places count as held for up
  to eight and a half minutes, until their time is up or their visitors come back.
- One more Durable Object, a request to it with every look at the sign-in page,
  every sign-in and every minute of use; a page that waits asks three times a
  minute.
- It holds, for as long as a place is held, the id of a visitor's Durable Object:
  not their cookie, and nothing that says who they are.
- One visitor can still take every place: each new browser window without the
  cookie is a visitor.

**What it forecloses.** Nothing: the count can go without a visitor noticing
until ten are there.

## Alternatives considered

- **More places.** Ten more cost up to $72.06 a month with idle CPUs, and up to
  $201.66 with every CPU busy the whole month (0070), and are full one day too.
- **A queue**, which would hold a visitor's turn. Whoever waits would have to be
  asked whether they still do; a page that looks again does as well for a few
  minutes.
- **Asking each server whether it runs.** A request to a visitor's object makes
  it active, and would keep every server from stopping.
- **The refusal alone, faster.** A visitor would still press to find out, and
  press again.
