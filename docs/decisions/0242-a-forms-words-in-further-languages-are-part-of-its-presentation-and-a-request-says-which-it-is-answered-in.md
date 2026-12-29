# 0242 — A form's words in further languages are part of its presentation, and a request says which it is answered in

- **Status:** accepted; extends [0030](0030-presentation-is-a-patch-over-the-generated-base.md): a presentation may hold the form's words in further languages, carried to the next base as what each is for is; amends [0241](0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md): what a form is called is in the page's language where the form has it there, and as published only where it has not; amended by [0243](0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md): a refusal is in the page's language, and still calls a field by its key; extended by [0244](0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md): the host page's list and its filter say a choice by the form's word for it
- **Date:** 2026-12-28
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-core/src/presentation/translations.test.ts`: the shape of the words
  on every read, their fit to the form at a write, and their lengths against formancy's own
  validator; `in-language.test.ts` beside it: each word from the nearest language that has it, and
  nothing else of the form changed; `rebase-translations.test.ts`: the carry, and one sentence for
  each language that lost words; `packages/data-core/src/records/lines.test.ts`: a file read by the
  language it is headed in; `packages/data-server/src/routes/runtime-languages.test.ts`: the three
  routes that take a language, and no header read; `packages/data-client/src/transport.test.ts`: the
  language asked for each time and sent with those three alone;
  `apps/host/src/language.test.tsx`: the forms asked for again before the page is drawn in another
  language; `apps/host/src/columns.test.ts`: a view kept in one language found in another; and
  `apps/studio/src/translations.test.tsx`: nothing lost by publishing again.

## Context

The host page has spoken German since 0241, around forms that did not: "Neuer Datensatz" over
"Order date". What a form is called -- its title and group, its labels, help text and options, its
sections, its states, its views and its actions' words -- is an administrator's to say, each of
them one text in one language.

## Decision

**A presentation may hold the form's words in further languages, one entry for each**, beside its
`states`, `views`, `group` and `actions`. Each word names what it is for by what no language
changes: a field's key, an option's value, a state as its column holds it, a view and an action by
the name they are published under, a section by the anchor its label has. What was published
stays the form's own: it says no language, and a form published in German has an `en` entry.

**They are words and nothing else.** No type, condition or order can be in one. A word for
something the form does not have is refused at a write. So is help text, the question an action
asks or what it says after it, where the form has none, and a group where the form is in none: a
German reader is asked and told what everybody else is. Two views never have one name in a
language, and each word is held to the length formancy's own documents are, so that a form in
German is one every renderer draws.

**A request says which language it is answered in**, `?language=de-CH` on `GET /v1/forms` and
`GET /v1/forms/:id`, `language` in the body of an export, and one that is no language tag is a
400. Each word is the whole tag's where the form has it, else the language's, else as published:
one word in Swiss German takes no other word from the German around it. A route applies it once, to
what it read from the store, and goes on as before; the bindings, the policy and every value are the
published ones, so nothing that is decided or written depends on a language.

**A view is the same view in every language.** Where its name is another than the published one,
the form says both, and the host page keeps the view a person picked by the published one.

**A file is headed in the language it was asked for in, and is read back by the language it is
headed in.** Every cell holds the stored value. `check-lines` and `create-lines` are told no
language: they read the header by whichever of the form's languages names the most of its columns,
since a file goes from one reader to another.

**The host page asks in the language it speaks**, with the region the person's browser has it in.
Another language asks for the forms again and then draws the workspace, since a form keeps the
name it was opened under; where the server does not answer, the forms keep the names they have.

**A regeneration carries each word with what it is for**, and what is lost is said once for each
language. The studio has no step to type the words in yet: it carries them, shows them to a
reviewer, and leaves out of a publish those for what was taken away.

## Consequences

**What it buys.** A form is published once, under one policy and one review, and read in as many
languages as an administrator gives it. A host page of a deployment's own gets the same with one
option of the client.

**What it costs.**

- Until the studio has its step, the words are given by an import or a program.
- A published word that changes leaves its translations as they were, and nothing says that they
  may be old. A view renamed in the studio is another view, and loses its names in other languages.
- What is not the form's stays as it is: a refusal is English and calls a field by its key and a
  view by its published name, a condition through a lookup names the referenced table's column in
  the generator's words (0139), and the typed filter's notation has the fields' keys (0131).
- A state or an option is shown in German and stored as it was: a file holds `placed`, and
  somebody who searches for "Aufgegeben" finds nothing, where `placed` finds it.
- A server of an earlier release refuses a version that has such words, and a file asked for with
  a language, so a deployment upgrades its server before its host page.
- Another language on the host page is one request more, and the page is empty until it is
  answered.

## Alternatives considered

- **formancy's own message catalogue**, a form's `i18n` with `{ $t: … }` for each label. A form's
  title cannot be a reference; every reader of a label -- the menu, a file's header, the filter, a
  sentence with a field in it -- would have to resolve one; and the group, the views, the states
  and the actions are outside the form document.
- **The browser's `Accept-Language`.** It is sent whichever language the page is in, so a host page
  in English would get German labels nobody asked it for.
- **The published word as the key**, as the page's own texts are (0241). There the type check
  fails when an English text goes; here a corrected label would lose its German without a word, and
  one word that labels two fields would have one German for both.
- **Every language in one answer**, for the page to choose from. Each reader would choose again, and
  a file cannot.
- **A form for each language.** Each would have a policy, a review and a drift of its own, and a
  person's views and links would be of one of them.
