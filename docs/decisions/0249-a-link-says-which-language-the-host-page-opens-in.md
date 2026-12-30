# 0249 — A link says which language the host page opens in

- **Status:** accepted; amends [0241](0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md): between the language a person chose and their browser's stands the one the link they came by names
- **Date:** 2026-12-30
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/language.test.tsx`: which language a person arrives in, by what the link
  names, what they chose and what their browser asks for, and that nothing of a link is kept.

## Context

The host page opens in the browser's language where it has it (0241), and the live demo is in German too
since [0244](0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md).
formancy.ai is in English alone. So somebody with a German browser read about the product in English,
pressed *Try the live demo*, and stood before a German sign-in.

The page they came from knows which language they were reading. The page they come to did not ask.

## Decision

**`?lang=en` in the address is the language the page opens in**, `?lang=en-GB` too: the region is the
browser's, as before. The order is: what the person chose here before, then the link, then the browser,
then English. A language the page has no words in is passed over.

**Nothing of it is kept.** A link is one arrival, not a choice: the next one may name another language, and
a choice made on the page still goes before both.

## Consequences

**What it buys.** A page in any language can lead to the demo in its own. Formancy Report and Formancy
Health are asked for the same word, so that one link is written like the others.

**What it costs.**

- Who once chose German on the page gets German from an English link, and has to change it by hand.
- The address keeps the parameter while the page is open, and so does a link copied from it: whoever is
  sent it opens the page in that language, not in their own.
- An address without the slash before the question mark, `/data/demo?lang=en`, is none of the live demo's:
  Cloudflare's route takes the bare address alone, and formancy.ai answers it with a 404.

## Alternatives considered

- **The language of the page before, from `Referer`.** It says an address, not a language, and
  formancy.ai's pages may stop sending it.
- **A path for each language**, `/data/demo/en/`. The Worker, its cookie's path and every address of the
  page would have to know it.
- **The link before the person's choice.** A bookmark with `?lang=en` would undo it at each visit.
