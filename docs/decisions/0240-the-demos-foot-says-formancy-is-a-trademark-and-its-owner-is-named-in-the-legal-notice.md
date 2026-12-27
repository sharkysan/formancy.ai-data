# 0240 — The demo's foot says "formancy" is a trademark, and its owner is named in the legal notice

- **Status:** accepted; amends [0219](0219-the-readme-and-the-demo-say-whose-the-name-is-in-formancys-words.md): the live demo's foot names no owner, and no longer has the README's sentence word for word
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/trademark.test.mjs`: the README's sentence and the demo's say the
  same of the same countries, and no page of the four apps has the owner's name in its source;
  and `apps/host/src/persona-sign-in.test.tsx`: the demo's page draws the sentence, signed out
  and in, beside a link to the legal notice. What the legal notice says is formancy.ai's.

## Context

The live demo's foot said "“formancy” is a trademark of Daniel Bacher, registered in Switzerland
and applied for in the European Union.", so a private person's name stood on every page of the
demo. Daniel Bacher asked that it be on the websites in the legal notice alone, which the foot
links and which has to name who answers for the site.

## Decision

**The demo's foot says: “formancy” is a trademark registered in Switzerland and applied for in
the European Union.** Still by country, and never by ®. Beside it stands the link to the legal
notice, which names the owner.

**The README, the licence, `NOTICE` and the records keep the name.** They are read by whoever
takes the code, who has to know whose it is.

## Consequences

**What it buys.** Nobody who tries the demo has the owner's name in front of them.

**What it costs.** Who the owner of the mark is takes a press more. And the sentence is written
in two ways here, which the guard holds to the same countries and not to the same words.

## Alternatives considered

- **No sentence in the foot.** The demo is where most people meet the name, and 0219's reason to
  say what it is there stands.
- **"of its maintainer" in place of the name.** It says that somebody is not being named.
