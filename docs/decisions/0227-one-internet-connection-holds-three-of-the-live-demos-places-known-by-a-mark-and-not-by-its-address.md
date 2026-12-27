# 0227 — One internet connection holds three of the live demo's places, known by a mark and not by its address

- **Status:** accepted; amends [0221](0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md): a place is refused to a connection that holds three, however many are free; amends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): the Worker keeps something made of a visitor's address while their server runs, where it kept nothing of it; extended by [0231](0231-what-the-host-page-waits-for-is-said-where-it-will-stand-and-nothing-moves-as-it-comes.md): a start is seen in the pressed person's row, a refusal alone above the people
- **Date:** 2026-12-26
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/live-demo-gate/worker.test.mjs`, over the Worker's own
  module and a stand-in for Cloudflare's runtime -- the fourth sign-in of one address
  starts nothing and says so, the browser that has a server signs in to it again, and
  another address is let in (watched failing with the address not handed to the count);
  the count holds a mark and never the address, and nothing once the last server ends
  (watched failing with the address for its mark); a request that finds the server
  before ended gives back no place taken since, and a place the count had given up comes
  back as its connection's (each watched failing without its rule).
  `apps/live-demo/src/worker/places.test.ts` holds the rule alone and
  `connection.test.ts` what a connection is and its mark, and
  `apps/host/src/persona-refusal.test.tsx` where the page says a refusal. Not held: that Cloudflare
  writes `cf-connecting-ip` over whatever a client sent, and that nothing else reaches
  the count while a mark is made, both its documentation's word.

## Context

Ten sign-ins, one request each, took every place of the demo
([0221](0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md)). A server ends an
hour after its start now ([0225](0225-a-live-demo-server-ends-an-hour-after-it-started-in-use-or-not.md)),
which gives the places back, and whoever took them may take them again. Record 0225 put a
cap per address aside, for what would have to be kept. The rate limit it left to the
zone counts over ten seconds on a free plan, as Cloudflare's documentation was read on
2026-12-26: ten sign-ins then take half a minute and not one.

## Decision

**A sign-in from a connection that holds three places starts nothing**
(`MAX_PER_CONNECTION`), and is told so with when the next of them is free: 429,
`demo-connection-full`. Whoever has a server signs in to it again, whatever their
connection holds, since their cookie names it.

**A connection is an IPv4 address, or the /48 of an IPv6 one**, the most a provider gives
one customer. A device chooses the last half of its address itself, and a home has
hundreds of /64s or more: counted by the /64, each would hold three places.

**What is kept is a mark and not the address**: an HMAC of the connection under a secret
of the count's own, made with the first place taken. The count forgets the mark with the
place, a few minutes after the server was last used and little more than an hour after it
started, and the secret with the last place. The visitor's own Durable Object holds the
mark too, to say it with each use, and forgets it when it hears that its server ended, or
at the hour every server ends at. The address
is in no log of the Worker's and reaches no container, as before.

**The page says so before a sign-in**: how many servers a connection may have, what is
kept for it, and that whoever runs the demo could work the address out while it is. What
becomes of a sign-in is said above the people and brought into view, since under them and
the small print it was off the screen.

**An address nobody wrote is held to nothing.** Without Cloudflare in front there is none.

## Consequences

**What it buys.** One machine takes three places and seven stay for others.

**What it costs.**
- The fourth person behind one address, in an office or on a train, is refused while three
  servers run there, though places are free.
- Two strangers whose provider puts both in one /48, as a mobile network may, count as
  one connection, as two behind one IPv4 address do.
- Whoever has several connections has several times three.
- Something made of a visitor's address is kept, for as long as their place is. Who could
  read the count's storage, secret and marks both, could try every IPv4 address and find
  whose a mark is. Only the account that runs the demo can.
- Three is chosen, not measured.

## Alternatives considered

- **The mark in memory alone.** Nobody could read it from storage, and Cloudflare puts an
  object that nothing asks to sleep within seconds: the count would forget who holds what
  between two sign-ins.
- **A captcha at the sign-in.** Another company's script on a page whose policy allows no
  other.
- **A name and an address of mail to try the demo.** More to keep, and fewer who try it.
