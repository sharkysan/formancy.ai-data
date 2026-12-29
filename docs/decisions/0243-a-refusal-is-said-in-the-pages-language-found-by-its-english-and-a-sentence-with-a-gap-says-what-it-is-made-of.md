# 0243 — A refusal is said in the page's language, found by its English, and a sentence with a gap says what it is made of

- **Status:** accepted; narrows [0029](0029-a-host-renders-a-published-form-through-one-client.md): a host says a refusal in its language with one function it gives the client, and shows the server's sentence verbatim only where it gives none; amends [0131](0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md): a comma that can only be a decimal comma is taken as the point; amends [0241](0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md) and [0242](0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md): a refusal is no longer in English on a page in German
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/server-texts.test.mjs`: read out of the sources that say them, every
  sentence a person can read has German or is left with a reason, none is put together where it is
  said, none is handed on without what it is made of, and the German is of sentences still said, with
  their gaps; `packages/data-core/src/sentence.test.ts`: a sentence and what it is made of are one;
  `packages/data-client/src/words.test.ts`: every function of the client hands on what the server
  refused, and what it refuses itself, in the page's words, and a deployment's own reason never;
  `packages/data-server/src/routes/runtime-lists.test.ts` and `runtime-lines.test.ts` beside it: what
  is sent; `apps/host/src/say.test.ts`: what the page says of a sentence it knows and of one it does
  not; `apps/host/src/spoken.test.tsx`: the page walked in a language nobody speaks, a refused
  sign-in, a stale save and the typed filter among what it meets; and
  `packages/data-core/src/records/filter-line.test.ts`: which comma is taken. Whether the German is
  good German is held by review.

## Context

The host page has spoken German since 0241, and answered in English whoever it refused. "The record
changed since it was read" stood over buttons in German, and somebody who typed `1000,50` into a
filter read "Write numbers with a point and no separators: 1000.50.", which tells a German reader what
to do in a language the page had just promised not to need. Such sentences are said in three places: by
the server's planners and routes, by data-client, which words an answer that never came, and by
data-core where it reads a filter or a file in the browser.

A refusal carries a code and a sentence in English
([0029](0029-a-host-renders-a-published-form-through-one-client.md)), which was meant to be enough for
a host that translates. It is not: `not-filterable` is a dozen sentences, and "country offers no contains
condition." is a new one for every field.

## Decision

**The English sentence is the key, as the page's own texts are (0241).** A sentence with no gap is
found by itself, and nothing changes on the wire. One with a gap carries what it is made of beside it,
`said: { text: 'No form is called {id}.', values: { id: 'order' } }`: on a refusal, on a field error,
on why a file's column is not written, on what data-core refuses in the browser, and, for a file's
problems, which are a list of sentences, as `problemsSaid`. `message` is what it was, letter for
letter, for every client that reads it. `sentence()` in data-core makes both from one text, so the two
cannot differ. A sentence is one text, never put together from halves: what differs by a number or by
an operation is as many texts.

**A value stands beside the sentence only where the sentence shows it.** `said` says what `message`
says, so a refusal that names no value still names none
([0011](0011-every-operation-carries-a-trusted-policy-context.md)).

**The page translates in one place.** `createDataClient` takes `say`, a function from a sentence to the
page's words, and calls it once for every sentence of every refusal it hands on, the server's and its
own. An outcome is handed on with that sentence as its `message` and without `said`. What data-core
returns in the browser passes through the same function where the page shows it. The host page looks a
sentence up in `src/german/server.ts`, and says it in English where it finds none or a gap has no
value: a server of a later release still says something.

**A deployment's own reason is nobody's to translate.** What a trigger refuses with, `declined`
([0156](0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)), is worded in the database, and
the client never asks for words for it, though it be spelled as a sentence that has some.

**What only a program or an administrator causes stays in English**: a malformed request, a policy or a
context that cannot be applied, a record token that is none, and the administrator's plane, whose
studio is in English. Which sentences those are is read from the code each is refused with, and the few
no code tells are named in `scripts/server-texts.mjs`, each with why.

**A decimal comma is taken where it can be nothing else**, in the filter panel, in the typed filter and
in the studio's Browse step: `1000,50`, `1,5` and `0,125`, on a field of decimals. `1,234` is more than a
thousand to one reader and less than two to another, and is refused with what to write.

## Consequences

**What it buys.** A German reader is told in German what to do, at the moment they cannot go on. A new
refusal, or an old one reworded, fails a check until somebody has written its German. A host of a
deployment's own gets the same with one function, and a client that gives none reads what it always
read.

**What it costs.**

- Every sentence a person reads is written twice, in two files far apart, before a change passes, and an
  English sentence corrected by a comma is a new key.
- A server of an earlier release sends no `said`, so its sentences with a gap are English on a German
  page: a deployment upgrades its server before its host page.
- A refusal calls a field by its key, which is English, and a view by its published name, as before.
- Several fields refused at once as not the person's to write are one message put together from a
  sentence each, and are said in English; so is what a damaged link's record token is refused with.
- Technical words stand in the German as they are: the operator of a condition, the kind of a generated
  column, true and false in a file.
- What a sentence is made of is sent beside it, so a refusal with a gap is more than twice as long.
- The check reads sources, not answers: it sees a sentence where it is written, and cannot see one put
  together from parts that are none.
- The other suites read the page in English, and no gate walks it in German against a database.

## Alternatives considered

- **The server answers in the language asked for**, as it does a form's words (0242). The server, the
  client and data-core in the browser would each need the words, the audit trail and the log would have
  to be kept from them, and a language would be a release of the server rather than of the page. A
  form's words are an administrator's and are in its version; these are the product's.
- **A German sentence for each code.** Codes are for programs and are fewer than what is to be said:
  `not-filterable` would say that something is wrong with a filter, and no longer what, nor of which
  field.
- **`said` on every sentence, and no `message`.** Every client written before this would show nothing.
- **The message matched against patterns in the page**, with nothing on the wire. A label with a full
  stop or a quote in it would be read as the end of its gap.
- **Translated in each component that shows a refusal.** There are dozens, and the one forgotten would
  be found by a person.
