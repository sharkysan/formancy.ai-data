# 0193 — A form that narrows a lookup is generated in spec 7, and the host page forwards its answers

- **Status:** accepted; extends [0191](0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md): the browser's half, so the host page offers a narrowed lookup the rows of the value its record holds; extends [0118](0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md): a form that narrows a lookup by its record is spec 7, every other generated document stays spec 5, and the server serves spec 7 beside them; extends [0181](0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md): the grid's lookup cell tells its search the answers its list reads; extends [0163](0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md): a stored dialog in spec 7 is refused; amended by [0246](0246-a-published-form-runs-in-vue-and-what-a-write-takes-is-the-clients-to-say.md): what an update sends for an answer the form has taken out is data-client's to decide
- **Date:** 2026-12-20
- **Deciders:** Daniel Bacher
- **Verified by:** written on 2026-12-20 on a Windows machine without
  Docker. Each test that needs no database came before its code, and
  each case named here was watched failing, either before its code or
  with one rule taken out and the file then restored byte for byte.
  Ran without a database:
  - `packages/data-core/src/generate/reads.test.ts`:
    - the visit form, its town narrowed by its region, is spec 7, the
      town's select told `["region"]` -- or the plain field writing the
      column, where no region lookup is chosen -- and formancy 0.15.0's
      validator accepts it, on both engines;
    - the form that narrows nothing is the same but for its version and
      the town's reads, and stays spec 5;
    - a field narrowing a lookup through two pairs is named once;
    - an action's dialog stays spec 5 on a form that narrows a lookup;
    - the server serves `["3", "5", "7"]`;
    - the reads survive every presentation, and a field presentation
      naming `optionsReads` is refused for its shape;
    - `readsProblems` refuses a narrowing form at spec 5, a plain one at
      7, a lookup told nothing or the wrong fields, and a dialog at 7.

    Watched failing against a stub that changed neither the generator nor
    the check: the narrowing form said `'5'` where `'7'` was expected, the
    town read `undefined`, the served versions were `[ '3', '5' ]`, the
    town matched no reads, and every refusal was `[]`. Watched failing
    with every form generated in spec 7 (the plain visit said `'7'`), with
    the reads listed pair by pair (formancy's validator: "Must NOT have
    duplicate items"), with every dialog generated in spec 7, and with
    `optionsReads` let through the presentation's shape check.
  - `packages/data-core/src/generate/narrowed-by.test.ts`: the narrowed
    form's bindings are the plain form's but for the town's narrowing;
    what the form itself differs in is `reads.test.ts`'s.
  - `packages/data-server/src/bundle-narrowed.test.ts`:
    - a narrowing bundle as generated, spec 7, served and stored;
    - a form and a base whose town lost its reads, moved to 5, or a plain
      form moved to 7, each refused on read in its own sentence;
    - reads in a spec 5 form refused as a later version's construct.

    Watched failing before the bundle check asked `readsProblems`: the
    town with no reads was served, `[]`. Watched failing with data-core's
    served versions left at 3 and 5, data-core built: the spec 7 form was
    refused, and every narrowing case of 0191 with it.
  - `packages/data-server/src/routes/runtime-actions.test.ts`: a dialog
    edited on the volume to `"7"` is refused. Watched failing with
    dialogs held to the served versions alone: it was `{ ok: true }`.
  - `apps/host/src/narrowed-writes.test.ts`, over real sessions and their
    engines and a fake `fetch`, run alone without the host suite's
    databases, which it never asks:
    - an update after the region's change sends `town: null`;
    - a copy of a visit, created after the same change, sends no town;
    - a save answered with the region in another spelling, the town
      listed first, keeps the town;
    - a together row's region changed in either renderer's form leaves
      neither form a town, and the row's update sends `town: null`.

    Watched failing before the fixes: the update sent no town, and the
    row's other form kept Northport, in both directions. Watched failing
    with each rule taken out alone: with a create sending the cleared town
    too, the copy's create carried `town: null`; with the stored answers
    set back answer by answer, the town was gone; and with a row's update
    leaving the cleared town out, both row cases sent none.

  Written to typecheck but never run on the machine that wrote them;
  they run only in CI, where Docker runs:
  - `packages/data-client/src/lookups.integration.test.ts` on both
    engines: every search's body carries `answers`, `{}` for a field that
    reads nothing; the visit's town, told the north, offers Northfield and
    Northport, told the south Southby, told nothing nothing; and a label
    request sends no answers and names Northport while the form says
    south.
  - `packages/data-server/src/e2e-narrowed.integration.test.ts`: the
    visit form published and served in spec 7, its town told the region.
  - `apps/host/src/narrowed.test.tsx`, through the page on both engines:
    a visit opened keeps its region and town in both renderers, and keeps
    them after a save of its note; a region chosen in either renderer's
    form makes its town offer the region's towns, and another region
    clears that form's town and makes it offer the new region's alone; a
    visit moved to another region and saved with its town cleared holds
    no town; a town moved to another region between the pick and the save
    is refused on Town; and the Records grid's Town cell offers the towns
    of its row's region and sends that region with every search.
  - `apps/host/src/lookup-editor.test.tsx`, without a server: the grid's
    cell tells its search the answer its list reads, asks again when the
    answer changes, and tells a list that reads nothing `{}`.

## Context

0191 narrows a lookup by another field of its record: a town among the
towns of the region the visit holds. The server reads that region from a
search's `answers`, and answers a search told none with an empty page. Its
browser half was left for later, because a renderer told its source no
answers: formancy's `OptionsRequest` had nowhere to carry them. So the
host page offered a narrowed lookup nothing at all.

formancy 0.15.0 freezes spec 7, whose one new construct is a sourced
select's `optionsReads`: the data paths of the answers its source is told
([formancy.ai 0252](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
Both renderers then hand every request the `answers` the document names,
`{}` for a field that reads nothing; a search is asked again, its old
rows taken off at once, when one of them changes. And a person's change
of an answer a list reads clears the choice made from that list in the
same write, unless the write holds the choice too
([formancy.ai 0253](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).

A renderer at 0.14.0 refuses every spec 7 document outright. The owner
decided two things:

- only a form that narrows a lookup moves to spec 7, and every other
  form stays on spec 5, so an integrator whose renderer is at 0.14.0
  still opens them;
- while the field narrowing a lookup is empty, the lookup offers nothing
  and a save refuses a value there, as 0191 decided on 2026-12-16.

## Decision

1. **The generator writes the version the form needs.** A form with a
   lookup narrowed by its record is spec 7 (`NARROWING_SPEC_VERSION`),
   and each such lookup's select carries `optionsReads`: the field
   writing each root column its pairs compare, once each, in the order
   its pairs name them (`generate/reads.ts`). Every other form, and every
   action's dialog, is spec 5 (`PLAIN_SPEC_VERSION`), byte for byte as
   before. `GENERATED_SPEC_VERSION` goes, since no one version is the
   generator's any more; `generatedSpecVersion(fields)` says which.
2. **The server serves spec 7 and holds a stored version to its
   bindings.** `SERVED_SPEC_VERSIONS` is `["3", "5", "7"]`. On every read
   `readsProblems` holds the form and, in format 2, the base: spec 7
   exactly where the bindings narrow a lookup, and each select told
   exactly the fields its bindings narrow it by, every other field none.
   A dialog narrows nothing, so one at spec 7 is refused. A
   presentation's four edits cannot name `optionsReads`, so a layout edit
   never changes what a list is told.
3. **The client sends a search's answers, and nothing else does.**
   data-client's `LookupRequest` carries `answers`, required as the
   renderers' request has it, and `lookupSources` sends them as the query
   body's `answers` with a search and never with a label request: a
   stored value is named whatever the form holds now.
4. **The host page forwards them, in the form and in the grid.** Both
   renderers ask their sources themselves. The Records grid's lookup cell
   is the page's own combobox (0181), so it works the answers out as
   formancy's React select does, from the open record's engine with
   `optionsAnswers`, the same object until a read field changes; it asks
   again when one does and takes the old rows off its list at once.
5. **The host page writes a pair in one write, and an update says a
   choice was cleared.** A save's stored answers are set back into the
   engine in one write at the root: answer by answer, the region in its
   stored spelling would clear the town the same answer carries (0253).
   A together row's two forms, one per renderer, copy each other whole in
   one write at the root, so a choice one form's change cleared leaves
   the other too. A record opened is the engine's initial value, which
   clears nothing; a record's two panes under Both are drafts of their
   own (0029) and copy nothing. A choice the engine clears leaves the
   form, and an update leaves a column it is sent no answer for as it is
   (0117), so an update, a record's or a row's, sends null for each
   answer the record held that the form no longer holds (`cleared.ts`);
   a create and a next version send nothing for it, which a column's
   default fills.

## Consequences

**What it buys:**

- 0191's lookups work on the host page: a town of the region the visit
  holds, in the form and in the grid's cell, the choice cleared when the
  region changes and the save still checked by the server alone.
- Every form that narrows nothing keeps working with a renderer at
  0.14.0, as does every action's dialog.
- What a list is told is derived from the bindings at both ends, by the
  same function, so a stored form cannot tell a list other answers than
  its save is checked against.

**What it costs:**

- **A renderer older than 0.15.0 refuses a form that narrows a lookup.**
  An integrator who draws such a form moves the renderer first; every
  other form still opens.
- **A deployment rolled back below this release refuses every version
  published since with a narrowed lookup**, as spec `"7"`, until an
  earlier version is restored; every other form is served as it was.
- **A TypeScript host whose renderer is older than 0.15.0 casts the
  published form**, since data-client's types are `@formancy/spec`
  0.15.0's, whose `specVersion` admits `"7"`.
- **An empty narrowing field offers nothing and says no more than that
  nothing matches.** No words beside the lookup ask for the field
  narrowing it first: formancy gives a host a place under a field and
  beside its box, which its themes dress, but that place is drawn again
  on its own field's changes, so a sentence about another field's answer
  would stay after that field was answered unless each renderer watched
  it, which the Angular half's template cannot without plumbing of its
  own.
- **data-client's `LookupRequest` requires `answers`**, as 0.15.0's
  `OptionsRequest` does: an integrator who calls a source's `resolve` by
  hand passes `{}` for a list that reads nothing.
- **`GENERATED_SPEC_VERSION` is gone from data-core.** An integrator who
  compared a form's version with it compares with
  `generatedSpecVersion` of its bindings, or with both
  `PLAIN_SPEC_VERSION` and `NARROWING_SPEC_VERSION`.
- **A source of a deployment's own** that drops a request's `answers`
  gets an empty page for a narrowed lookup, as 0191 says.
- **The browser's half has been proved only in CI.** Every test of the
  client and the host page that goes through the server needs Docker,
  and none ran where it was written; only what the host page writes,
  `narrowed-writes.test.ts`, needs no server and ran there.

## Alternatives considered

- **Move every generated form to spec 7.** One version for every form,
  and the bundle check a constant again. But a renderer at 0.14.0 would
  refuse every form published from this release on, for a construct only
  a narrowing form uses; the owner kept that renderer working.
- **Let the host page read the engine itself, and send the answers
  without spec 7.** The host could have looked up each narrowed lookup's
  narrowing fields and wrapped the sources it hands each renderer. But a
  renderer asks a source again only when the answers it was told change,
  so a source reading the engine behind its back would keep an old
  region's rows after the region changed; nothing would clear the town
  when the region changed (0253 needs the document to say what the list
  reads); and a host of the deployment's own would have to do the same
  by hand. The document saying what the list reads is the one place the
  renderers, the engine and every host agree on.
- **Write the stored answers back field by field, region first.** It
  would keep the pair where the region comes before the town in the
  answer, and lose it where it does not; one write at the root holds it
  whatever the order.
- **Leave a cleared choice out of an update, as the form holds it.** The
  body would be what the renderer submitted, but the update would keep
  the old town, which the server checks under the new region and refuses
  on a Town the person sees empty, and the person could clear it only by
  picking a town and clearing it again.
- **Refuse to edit a narrowed lookup in its grid cell.** The cell is the
  page's own combobox, so it can be told the answers as the form's select
  is, and a person entering rows in the grid would otherwise have to
  leave it for every town.
