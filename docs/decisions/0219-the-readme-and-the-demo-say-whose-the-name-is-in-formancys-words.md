# 0219 — The README and the demo say whose the name is, in formancy's words

- **Status:** accepted; applies formancy.ai 0295 here; amended by [0240](0240-the-demos-foot-says-formancy-is-a-trademark-and-its-owner-is-named-in-the-legal-notice.md): the demo's foot names no owner, whom the legal notice it links names
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/trademark.test.mjs` -- the README and the live
  demo's foot have the one sentence, and no file git holds puts ® beside the
  name; and `apps/host/src/persona-sign-in.test.tsx` -- the demo's page draws
  it, signed out and in, and the page a host application takes does not. Whether
  the registers say it too, nothing here can check: formancy.ai's
  `TRADEMARK.md` names them, read by hand on 2026-12-24.

## Context

"formancy" is a trademark, and formancy.ai says so in its README, on every page
of its site and in a `TRADEMARK.md` that says what may be done with the name
without asking. This module carries the name in its own and is sold; its
licence covers the code. It said nothing of the name.

## Decision

**The README's licence section and the live demo's foot say it, in the sentence
formancy.ai has**: a trademark of Daniel Bacher, registered in Switzerland and
applied for in the European Union. By country, and never by ®, which says
"registered" to a reader anywhere. The README links formancy.ai's page rather
than having rules of its own: one name, one page of rules.

**The page a host application takes says nothing of it.** `apps/host` is an
example a customer may start from, and its foot is theirs; the demo is the
owner's own, on formancy.ai.

## Consequences

**The sentence is changed by hand in two repositories** when the European mark
is registered, or refused. The guard keeps the two places here alike, and
nothing keeps them like formancy.ai's.

**The demo's foot is three lines longer** on the everyday page, and Forms ends
that much higher.

## Alternatives considered

- **In `NOTICE`**, which every package carries. formancy.ai's has none of it, and
  a notice that travels with every copy is changed in no copy already out.
- **In the examples page's foot and the studio's too.** The site around the
  examples page says it, and the studio is its operator's.
