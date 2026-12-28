# 0244 — The live demo is in German too: its forms by their presentation, and its people from the grants the policies are made of

- **Status:** accepted; amends [0241](0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md): the live demo, offered in English alone until its forms and its people had German, is offered in both; extends [0242](0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md): the host page's list and its filter say a choice by the form's word for it, as the record's form does; extends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): its Worker answers in the language its address is asked in
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/live-demo/src/image/german.test.ts`: German for every word a person reads
  of each form the image publishes, walked over the forms the product's generator makes of the
  demo's tables, and none for what a form has not; `src/image/german.ts` beside it, which stops the
  image's build at a word without German; `src/personas.test.ts`: what each person's sentence
  promises, form by form, in both languages, is what the policies grant; `src/language.test.ts` and
  `src/worker/`'s tests: which language a request asks in, and each refusal in it;
  `src/image/publish.integration.test.ts`: the menu, an order's fields, views and states in German
  from the real server over the real tables; `apps/host/src/demo.test.ts` and
  `persona-language.test.tsx`: the page asks in its own language, and again when it is changed;
  `grid-datasource.test.ts` and `filter-terms.test.ts` beside them: a cell and a filter's chip say
  a choice by the form's word; and the gate's German pass, `apps/host/scripts/browser/demo.mjs`.
  Whether the German is what an office says is held by review.

## Context

The demo's first visitors read German, and since 0241 the host page speaks it. The demo did not
offer it: around German buttons stood "Order date" and "Bookkeeper of a building services firm in
Switzerland". Since 0242 a published form may hold its words in further languages, and nothing
gave the demo's any. What its people may do, that no place is free and why a sign-in was refused
are the Worker's sentences, in English.

## Decision

**Every form the image publishes has its German in its presentation**, as any administrator would
give it (0242): the title and group, each field, each option, the sections, the states and the
views. `german-words.ts` names each word's place by what a regeneration leaves alone, a field by
its column and a lookup by its foreign key, as the demo's filters and labels are (0070).

**A word without German stops the build.** `german.ts` walks the form the generator made and asks
for each word; one that is missing, and one for something the form has not, is an error that names
it. So a column added to a demo table is not published half in English.

**The words are an office's.** A state is a participle, "geliefert", since it is read in a list and
in "Als geliefert markieren"; a view is what the clerk looks for, "Zu liefern". The two firms say
their own country's, Offerte and Angebot, as their lists of what they hold already do
([0222](0222-a-german-firm-stands-beside-the-swiss-one-in-the-live-demo-of-the-same-tables-and-rules.md)).
None has an ß: a form's words are served as they stand, and Switzerland writes none.

**A list says a choice as the form beside it does.** The host page drew what the column stores, so
the first thing a German visitor met was a column of `placed` beside a form that said "bestellt".
A cell and a filter's chip now say an option by the form's word for it, on every host page. A form
as published names each option by its value (0152), so nothing changes there; the typed filter, a
file and the search stay with what is stored.

**A person's sentence is made for each language from the same grants.** `ROLE_GRANTS` makes the
policies, and from it the sentence is built once for English and once for German, whole in each and
not word by word. The German names the department, "Buchhaltung", and not the person, since the
demo says of nobody whether they are a Buchhalter or a Buchhalterin.

**The page says in the address which language it speaks**, `/data/demo/session?language=de`, as it
does to the server, and the Worker answers in it: the people, that no place is free, and every
refusal a visitor reads. One it has no words in, or that is no language at all, is English and no
error, since a sign-in is worth more than the language it is answered in. A header is not read.
Another language chosen on the sign-in asks for the people again; they stay as they are until the
answer is there, and where none comes.

## Consequences

**What it buys.** A German visitor reads the product in German from the first sentence, and sees
what 0242 does on every form of a running demo. English is, to the letter, what it was, and is
what a client that asks for no language is answered in.

**What it costs.**

- The sample data stays as it is: names, addresses, an order's notes, which are English at the
  tenants', and a firm's, which are German. So is what the database itself says when it refuses to
  change a billed order's lines.
- What is searched for is what is stored: `shipped` finds an order the list calls "geliefert", and
  "geliefert" finds none (0242).
- The Worker knows a request's language only where the request says it. That the server has stopped
  is said in German to a sign-in, the menu and a form opened, and in English to a request that
  carries none.
- A column, a view or a person added to the demo is worded twice before an image builds.
- One request to the Worker more for each language a visitor turns to.
- Nothing but a reader finds a German word that is wrong.

## Alternatives considered

- **The people's sentences translated by the page**, as its own texts are (0241). The page bundles
  nothing of the Worker, so they would be five sentences typed beside a policy that could stop
  granting what they say.
- **Both languages in one answer of the Worker's.** The page would choose, but a refusal would
  still have to be told one, and every other client would be sent what it does not read.
- **The language kept in the cookie or by the visitor's Durable Object**, for the requests that say
  none. The cookie holds a random name and nothing else, which the page promises; and a server that
  stopped has forgotten its visitor, which is when the sentence is needed.
- **A `de-CH` beside the `de`**, for Offerte and Angebot. Which of the two it is depends on whose
  firm it is and not on who reads.
- **German forms beside the English ones.** Each person would have two of every form, and a link to
  an order would be to one of them.
