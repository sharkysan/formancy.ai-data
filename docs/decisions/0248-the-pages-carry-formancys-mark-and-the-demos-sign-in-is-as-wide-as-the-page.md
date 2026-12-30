# 0248 — The pages carry formancy's mark, and the live demo's sign-in is as wide as the page

- **Status:** accepted; amends [0069](0069-the-examples-page-is-served-at-formancy-ai-data-examples.md) and [0083](0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md): a page's icon is formancy's mark, where it was `data:,`; the policies stay as they are; extends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): the sign-in leads on to the demo of Data and Report together
- **Date:** 2026-12-30
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/mark.test.mjs`: the mark is one drawing in the three apps, and each page's icon is
  that drawing, in the page itself; `apps/host/src/persona-sign-in.test.tsx` and
  `persona-language.test.tsx`: where the link leads in each language; and the live demo's gate,
  `apps/host/scripts/browser/demo.mjs`: everyone a visitor may be is in sight at 1,280 by 800 pixels, and
  the sign-in's contrast, its target sizes and its width at 320 pixels.

## Context

The live demo, the examples page and the studio named no icon, on purpose, so that no load asked for one
that is not there. In a row of tabs they were the blank ones, and nothing on them showed whose they are,
where every other page of formancy.ai has its mark in the tab and at its head.

The live demo's sign-in was a card of 36rem, as wide as a form with one box. It holds five people, each
with a sentence on what they may do, and on a screen of 1,920 pixels it stood narrow under a head
three times its width, with two of the five below the fold.

And who had seen an order entered had no way on to the invoice made of it, though a demo shows that, with
Formancy Report: only Report's own pages led there.

## Decision

**formancy's mark stands beside the page's name and in the tab**, on all three pages. Each app holds the
drawing, `src/mark.svg`; `index.html` has it once more, in a `data:` address, since the pages' policies allow
images as `data:` alone and stay so: no page asks for an image, its own origin included.

**The demo's people stand side by side, as many as fit**, each a tile with its button and what that person
may do. No width is named at which it changes. A sign-in that asks for a token keeps its card: it has one box.

**Under the people, one line leads to the demo of Data and Report**, in the page's language.

## Consequences

**What it buys.** A tab that can be found again, and a page that says whose it is. All five people are in
sight on a laptop, before anything is chosen.

**What it costs.**

- The mark is drawn seven times: here in three apps and three pages, and at formancy.ai, whose drawing
  nothing here compares with. A new mark there is a change here that somebody has to remember.
- An application built from `apps/host` carries formancy's mark until its own is put there.
- The line over the name, which called the page the host page, is gone; the sentence under it says so.
- A link to another demo takes visitors away from this one, and that demo takes a server of the same
  number of places.

## Alternatives considered

- **The icon as a file of the build**, which is one drawing fewer. `img-src` would have to allow the page's
  origin, and a policy is not widened for a picture.
- **Two columns of people at a fixed width.** Right on one screen, and three breakpoints for the others.
- **The link at the foot of the page.** It would be under the small print, where nobody is any more.
