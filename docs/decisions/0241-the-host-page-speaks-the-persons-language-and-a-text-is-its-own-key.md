# 0241 — The host page speaks the person's language, and a text is its own key

- **Status:** accepted; amends [0144](0144-the-host-lists-its-forms-by-group.md): the list of forms and its groups are in the order of the language the page speaks, and no longer always as English words; amended by [0242](0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md): a form's title, labels and the other words its administrator gave it are in the page's language where the form has them in it, and as published only where it has not; amended by [0243](0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md): a refusal is said in the page's language too; amended by [0244](0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md): the live demo's forms and people have German, and it is offered in both languages; amended by [0245](0245-a-list-writes-days-times-and-amounts-as-the-persons-region-does-and-never-another-value.md): a list writes days, times and amounts by the browser's region, in English too; amended by [0249](0249-a-link-says-which-language-the-host-page-opens-in.md): a link may name the language, `?lang=en`, which goes before the browser's
- **Date:** 2026-12-28
- **Deciders:** Daniel Bacher
- **Verified by:** the type check: a text no language file has does not compile;
  `scripts/host-texts.test.mjs`: no source of the page holds words that go round `say.ts`, each
  text is translated once, with the gaps of its English, and is still said;
  `apps/host/src/spoken.test.tsx`: the page walked in a language nobody speaks, where whatever is
  drawn or heard outside it was drawn as it is written; and `apps/host/src/language.test.tsx`: the
  language a person arrives in, the choice kept, the keyboard after it, and that a form with work
  in it is asked about first. Whether the German is good German is held by review.

## Context

The host page had some eight hundred places that say something, all in English, many of them
sentences put together from parts: a verb, "is" or "are", a record's name. The live demo's first
visitors read German. formancy's own words around an answer -- required, the hints, what is wrong
with one -- come in English, German and French, by the locale a form's engine is given, and the
page gave it none.

## Decision

**A person reads the page in the language they chose, else in the first their browser asks for
that the page has, else in English.** The choice stands over Sign out, beside who is signed in,
and at the head of the sign-in card, each language named in itself; it is kept in the browser as the density
is. On a phone it is folded away with the forms, whose row has no room for it (0238). `<html lang>`, the page's title and the forms' engines follow it.

**A text is written in English where it is said, and is its own key.** `t('Created record
{record}.', { record })`; `src/german/` holds the German under those words. There is no list of
ids between the two: whoever reads the source reads what the page says, and a sentence reworded
has no German until somebody has read it again, since the type check then fails.

**One sentence is one text, with gaps for names and numbers alone.** No verb, ending or half
sentence is put into another, because no two languages order them alike. A form's title stands in
a sentence as the document has it, and in German never after an article: its gender is not known.

**A sentence is put into words as it is said, and another language draws the workspace anew.**
What was said before would otherwise stay in the language before. So the choice is a way to leave
the forms (0047): one with work in it is asked about first. The person stays signed in, on the
same form, and the open record is closed.

**What the page does not write, it does not translate**: a form's title and labels are the
document's, a value is the database's, and a refusal is the server's sentence
([0029](0029-a-host-renders-a-published-form-through-one-client.md)). The words of the typed
filter (0131) are a notation and stay English.

**The live demo is offered in English alone until its forms and its people have German names**:
half a page in each language is worse than one in either.

## Consequences

**What it buys.** A German reader has the whole of the page's own words, for the eye and for a
screen reader, and a third language is one more file per part of the page, which the type check
says is complete.

**What it costs.** Every sentence is written twice before a change compiles. An English text
corrected by a comma is a new key. Changing the language closes the open record. Until a form's
labels have words in a second language, a German page shows them as published; and it shows the
server's refusals in English. Numbers in a form and in the grid, and dates, are written as before.
German words are longer, and some rows of buttons wrap sooner. The gates and the suites with a
database read the page in English.

## Alternatives considered

- **Ids as keys, `save.created`.** A test and a reader see an id where the page says a sentence,
  and nothing fails when the English is reworded and the German is not.
- **A library for messages.** What the page needs of one is gaps and one plural, which the browser's
  `Intl` decides; a library is loaded by everybody, and its messages are ids again.
- **The language read by every component as it is drawn, with nothing drawn anew.** Sentences are
  composed in sessions, flows and the grid's callbacks and kept as they were said; each would have
  to be kept as what it is made of.
- **Two pages, one built per language.** The person would choose by address, and a form opened from
  a link would be in the language of whoever sent it.
