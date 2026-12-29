# 0246 — A published form runs in Vue, and what a write takes of it is the client's to say

- **Status:** accepted; extends [0021](0021-generated-forms-preview-in-both-frameworks.md): the examples page draws each form in Vue too, under the tests the other two are held to; amends [0193](0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md): what an update sends for an answer the form has taken out is decided in data-client, and no longer in the host page
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/vue-guide.test.ts`: the component in `docs/guide/vue.md`, taken out of
  the page and compiled, creates and changes an order, is refused a stale save and does not call a lost
  answer unsaved, against the real server on both engines; `apps/examples/src/previews.test.tsx` and
  `panes.test.tsx`: Vue draws and refuses what React and Angular do; the examples page's browser gate, in
  three browsers; and `packages/data-client/src/writing.test.ts`: which fields a write's form has disabled
  and which answers are sent.

## Context

`@formancy/vue` draws a formancy document since formancy 0.18.0, and data-client is of no framework, so a
published form should have run in a Vue application. Nobody had tried, and every page here said "React or
Angular". Tried on 2026-12-29 against the live demo's server, it did: a record opened and saved, a stale save
refused, a customer found by typing, a new order created.

It took three things that nothing but `apps/host` knew. A renderer hands back every answer of the form, a
disabled one too, and a create refuses a value for a column the database numbers. A field the write does
not take has to be drawn disabled, or a person changes it for nothing. And an answer the form has taken out
must be sent as null, or the old one stays. data-client's own README showed a save that got the first wrong.

## Decision

**Vue is a renderer of published forms here, held as the other two are.** The examples page draws every
form three times, and its tests name three renderers. No page of ours is built in Vue: the host page and
the studio stay React's, with Angular beside it in a record.

**What a write takes is data-client's to say.** `formToWrite(published, operation)` is the form with every
field the write does not take disabled, and `answersToWrite(published, submitted, held)` what to send of
what the form handed back. Both read `writable`, which the server gives with the form
([0117](0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md),
[0122](0122-a-host-page-draws-a-saved-record-for-the-update-and-a-new-one-for-the-create.md)). The two
decisions under them, `disableFields` and `clearedSince`, moved out of the host page, which calls them there.

**The guide's component is the one that is tested.** It stands in `docs/guide/vue.md` and nowhere else; the
host page's suite takes it out of the page as it loads it.

## Consequences

**What it buys.** A team with a Vue application can be told that its forms run there, and can copy a page
that has run against both databases. A team with any framework writes the save right without reading how
the host page does it.

**What it costs.**

- A third renderer is installed, drawn and measured for each change of the examples page, and pinned with
  formancy's other packages; a release of theirs that breaks it alone stops the upgrade of all.
- What the guide's component does not do is not proved in Vue: a list, a record saved with its lines, an
  action's button, a state drawn as its moves. The host page shows each in React.
- The guide's component is compiled and run, and its types were checked once, by hand: no gate here checks
  the types in a `.vue` file.
- Four names more in data-client's public surface.
- On a window under 80rem the examples page shows two and two, so the renderers are not all in one row.

## Alternatives considered

- **Vue in the host page's renderer switch.** Every one of its hundreds of cases a third time, for a page
  whose framework is not the point; the switch exists for one record edited under two renderers, and two
  show it.
- **An example application of its own.** Another app to build, serve and measure, to show thirty lines.
- **A component published from here**, `@formancy/data-vue`. A host's page around a form is its own: what it
  says when a save is refused, and where. Three frameworks would each want one.
- **The guide's code repeated in a test.** The copy that is tested would be the one nobody reads.
