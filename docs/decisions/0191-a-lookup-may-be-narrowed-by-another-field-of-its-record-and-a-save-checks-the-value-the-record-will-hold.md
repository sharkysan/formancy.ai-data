# 0191 — A lookup may be narrowed by another field of its record, and a save checks the value the record will hold

- **Status:** accepted; extended by [0193](0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md): the form is generated in spec 7, its narrowed lookup told the fields that narrow it, and the host page sends their answers with a search, in the form and in the grid's cell, so its "a host page offers a narrowed lookup nothing yet" no longer holds; amended by [0224](0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md): over a record read at another version than the write names nothing is decided and nothing is sent, and the answer is stale
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Verified by:** written on 2026-12-16 on a Windows machine without
  Docker. Each test that needs no database came before its code, and
  each case named here was watched failing, either before its code or
  with one rule taken out and the file then restored byte for byte.
  Ran without a database:
  - `packages/data-core/src/generate/narrowed-by.test.ts`: each pair
    bound typed from the snapshot, with the field that writes the
    record's column, on both engines; the note saying what the lookup
    offers; and every refusal in its own words, a loop of narrowings
    and a stamped column among them. Watched failing before
    `narrowed-by.ts`: no binding, no note, nothing refused; the stamped
    column watched bound before the generator read the stamps.
  - `packages/data-core/src/records/narrowing.test.ts`:
    - a create's town checked under the region it writes, a plain
      column's value among them, and refused with no statement where
      that value is empty or none the target could hold;
    - an unchanged pair kept under the tenant's filter alone;
    - a changed town checked under the region the record holds;
    - a changed region rechecking the town the record keeps, sent or
      not;
    - `record-not-read` where the record as read cannot say what the
      town is;
    - a pick narrowed after its lookup's condition;
    - a change from a date rechecking only where the field narrowing it
      changes.

    Watched failing before the planner read `narrowedBy`, with every
    narrowed selection narrowed (the unrelated save refused), and with a
    change from a date judged as a create's.

  - `packages/data-core/src/policy/narrowed-fit.test.ts`: a writer of the
    town who may not read the region, an updater of the region who may
    not read the town, and an updater of either who may not read with
    the form, refused; a narrowing by a column a row filter pins refused;
    neither field set by a change of chosen records; and a copy carrying
    the town only with its region. Watched failing before
    `validatePolicy`, `unsettable` and `copiedFields` read the
    narrowing, the updater who may not read with the form watched fitted
    while the fields' read alone was asked, and the narrowing by the
    pinned tenant watched fitted before the fit read the row filters.
  - `packages/data-core/src/drift/narrowing.test.ts`: the target's
    narrowing column gone or retyped blocks the lookup; its SELECT lost
    stops create and update; and a change affecting the field that
    narrows a lookup affects the lookup too. Watched failing before drift
    read the narrowing: no change, information, and the field alone.
  - `packages/data-fixtures/src/load.test.ts`: both parity files create
    the same tables, now compared file with file. Its typed list was
    watched failing once region, town and visit were added, and the
    derived check watched failing with one file's visit renamed.
  - `packages/data-server/src/generation.test.ts`: the request's
    `narrowedBy` read as given, and a narrowing of any other shape
    refused with the shape. Watched failing before the reader read it.
  - `packages/data-server/src/bundle-narrowed.test.ts`: a bundle as
    generated stored; a request and bindings disagreeing about a
    narrowing refused on read; a binding pair spelled as the request
    spells it refused; and a narrowing in format 1 refused. Watched
    failing before the comparison.
  - `packages/data-server/src/routes/runtime-narrowed.test.ts`, over
    fake ports:
    - a search for a create or an update narrowed by the region answer
      alone, after the tenant's filter;
    - a read's search and every resolve not narrowed;
    - an empty, missing or refused answer is an empty page asked of no
      database;
    - a create's town checked under the region it writes and never the
      one a search was told;
    - a region change rechecking the town the visit keeps;
    - an unrelated update of an inconsistent pair kept;
    - a file's town, found by its label, checked under the region its
      line writes, and refused on a line of another region.

    Watched failing before the query route read `answers`, with
    data-core built so that no narrowing reached a check, and with every
    narrowed selection narrowed. The file's case was watched failing with
    every lookup filled from labels vouched for by its label: the line of
    the north was checked 200 with a town of the south.

  - `packages/data-server/src/routes/admin-evolution.test.ts`: a
    regeneration that finds a narrowing's column gone keeps the lookup,
    leaves the narrowing out and says so in `narrowingsDropped`. Watched
    failing before the regeneration tried a lookup without its narrowing:
    the lookup was dropped whole.
  - `apps/studio/src/choose-narrowings.test.tsx`, against the real server
    behind a fake `fetch`: a version published with a narrowing,
    regenerated and taken up, asks for it again from Generate in Choose
    and from Generate again in Policy; a narrowing a regeneration left out
    is listed under *Narrowings left out*. Watched failing with
    `proposalFor` rebuilding a choice without `narrowedBy` (the proposal
    named none) and with the list not drawn.

  Written to typecheck but never run on the machine that wrote them;
  they run only in CI, where Docker runs:
  - `packages/data-postgres/src/lookups-narrowed.integration.test.ts` and
    `packages/data-sqlserver/src/lookups-narrowed.integration.test.ts`:
    the shared `NARROW_PARITY` cases, each declared with `covers()`. A
    search, `rejects`, `byLabel` -- which no caller narrows yet -- and
    `resolve` under a region with two towns, one and none, its one-letter
    code compared with a char(2) column; and `resolve` under the tenant's
    filter naming every town.
  - `packages/data-server/src/e2e-narrowed.integration.test.ts` on both
    engines:
    - a search offers a region's towns, and nothing while no region is
      held;
    - a create with a town of another region is refused, nothing
      written;
    - an update that moves the region and leaves the town is refused;
    - an update of the note keeps a pair that already disagrees;
    - a file's line naming a town of another region by its label is
      refused, nothing written for it.

## Context

Since 0189 a lookup can offer only the rows a condition admits, and that
condition is the same for every record. Many lookups depend on another
answer of the record instead:

- a town of the region chosen;
- an approver among the employees the order's creator manages;
- a contact of the customer picked.

A policy cannot say this: its rules compare a column with the verified
context, never with an answer (0011). And this is more than a convenience
in the browser. If only the page narrowed the list, any client could post
a town of another region. So the server has to hold every save to the
pair, with the same refusal any selection that is not an option gets
(0018).

Two facts shape where the value comes from:

- **A search's value is the page's.** A search runs while the person is
  still filling in the form. The value it is narrowed by is whatever the
  form holds at that moment, which only the browser knows.
- **A save's value is the record's.** A save writes a record, and the
  town must fit the region that record will hold, whatever any search
  was told.

There is also old data. A row written before the narrowing can hold a
pair that disagrees. As with 0189's inactive customer, an unrelated save
must not be refused because of it.

On 2026-12-16 the owner decided five things:

- the narrowing is declared in the generation request and kept in the
  bindings;
- a child row narrowed by its parent's field is not part of this record;
- while the narrowing field is empty, the lookup offers nothing and a save
  refuses a value there;
- conditions are equalities;
- the browser half is a later change: spec 7's `optionsReads`, and the
  host forwarding the answers.

## Decision

1. **Where it is declared.** A lookup choice's `narrowedBy` is a list of
   pairs, `{ column, by }`, all required. `column` is a column of the
   lookup's target. `by` is a column of the form's own table, and its
   value must equal `column`.
   - **What `generate/narrowed-by.ts` refuses:**
     - an empty list;
     - a lookup saved with its record (0155);
     - a target column the target lacks, the account may not read, or of
       a kind no filter compares;
     - a column named twice;
     - a root column that no field of the form writes;
     - the lookup's own column;
     - a column of a lookup saved with its record;
     - a column the server stamps (0153), whose value a form never
       holds, so a new record's list would be told nothing while its save
       was checked against the stamp;
     - two columns of different kinds, or decimals of different scales;
     - a loop of narrowings.
   - **What the binding keeps.** The binding keeps each pair with the
     target column's type and with the field that writes the root column.
     The note says what the lookup offers.
   - **How the bundle check holds it.** `generation.ts` reads it from the
     request. `bundle-format2.ts` compares the request with the bindings
     on every read. The bundle is regenerated at every write. A format 1
     bundle that names a narrowing is refused.
2. **A search reads only the answers it needs, and only narrows.** `POST
…/lookups/:source/query` reads `answers` only for a search for a
   create or an update. Of those answers it reads only the one for the
   field that writes each pair's root column (`answeredNarrowing`). That
   answer goes through the field's own decoder, as a save would decode
   it. A term is kept only where the target's column could hold the
   value.
   - The terms are appended after the policy's filter and the lookup's
     condition (`pickFilters`), so what the answers say can only remove
     rows.
   - A missing, empty or refused answer is answered `{ rows: [],
hasMore: false, omitted: 0 }`, asked of no database. It is never a
     400, because a person part-way through a form sends one.
   - A resolve never reads `answers`, and neither do a read's search,
     `lookupScope`, an export's labels or any read path.
3. **A save checks the value the record will hold.** The planner reads
   that value from the write, never from a search:
   - **A create** checks a create's planned value, a pinned one included.
   - **An update** checks its patch's value where it sets one. Otherwise
     it checks the record as read, at the version the write is guarded
     by, read through the field's own decoder.
   - **A change from a date** checks the next version's value.
   - **A save of a record with its rows** plans each row on its own.

   Which narrowed selections are checked:
   - A narrowed selection is checked under the narrowing where it is a
     create's, where it changed (0189), or where a field narrowing it
     changed.
   - In the last case, where the update does not send the selection, the
     token the record holds is checked.
   - Where only a read that the planner was not given could say what
     that token is, the update is refused `record-not-read`.
   - An unchanged pair is checked under the policy's filter alone, so a
     pair that already disagrees survives an unrelated save.

4. **The refusal.** A narrowing value that is empty, or that no row
   could hold, refuses the selection with no statement. The refusal is
   the one sentence a foreign token gets: 422 `invalid-values`, "A
   selection is not one of the options.", `not-an-option` on the field.
5. **The policy, the other writes and drift.**
   - **`validatePolicy` refuses three grants:** a role that may write the
     lookup without reading every field narrowing it, since its list is
     told nothing; a role that may update a narrowing field without
     reading the lookup, since every such update would be refused
     `record-not-read`; and a role that may update either field and may
     not read with the form, whose update is planned with no record as
     read, so one of either field without the other would be refused
     `record-not-read` too.
   - **A narrowing by a column a row filter pins** is refused by
     `validatePolicy` as well. A create writes that column from the
     context, which a new record's form never holds, so its list would be
     told nothing while its save was checked against the context's value.
     The lookup's own filter by that attribute (`lookups`, 0011) says the
     same, alike for a search and a save, and the refusal names it.
   - **A change of chosen records** sets neither a narrowed lookup nor a
     field that narrows one (`unsettable`), since each record holds its
     own pair.
   - **A copy** carries a narrowed lookup only together with every field
     narrowing it (`copiedFields`).
   - **A file's labels** are looked up unnarrowed, as before, and each
     line's town is then checked under its own line's narrowing: no label
     vouches for a narrowed lookup's token (`runtime-lines.ts`'
     `labelVouched`), so the page's checks ask one statement for each
     value of the narrowing field the page holds.
   - **Drift:**
     - a target narrowing column that is gone or retyped blocks the
       lookup, as a condition's column does (0189);
     - its SELECT lost stops create and update;
     - a change that affects a field also affects every lookup that
       field narrows.
6. **A regeneration** that finds a narrowing's column gone keeps the
   lookup without that pair. It lists the pair in `narrowingsDropped`
   with the sentence that refused it, and the studio lists it under
   *Narrowings left out*. Dropping the whole lookup would take the field
   off the form because of a column of its filter.

## Consequences

**What it buys:**

- A lookup that offers what fits the record being filled in.
- Every save held to the pair the record will hold.
- Old pairs that already disagree are kept, while any change that
  touches them is rechecked.
- One function appends the terms, so a search is never wider than the
  policy lets the person see, whatever the browser sends. The save never
  reads what the search was told.

**What it costs:**

- **A host page offers a narrowed lookup nothing yet.** The browser half
  is a later change: spec 7's `optionsReads`, and the host forwarding the
  answers it names. Until then a host page's search carries no
  `answers`, and the server answers it with an empty page. A form with
  a narrowed lookup is published for a client that sends them.
- **An empty narrowing field offers nothing.** It is never "every row":
  a person picks the region first.
- **Every update that changes a region rechecks the town the record
  keeps.** An update planned without the record as read, or by a role
  that may not read the town, is refused `record-not-read`. The policy
  check refuses the grant that would make this a misconfiguration.
- **A change of chosen records cannot set either field of a narrowed
  pair.** Each record must be opened.
- **A pair that already disagrees is shown as stored, and nothing flags
  it.** A save that changes either field of it is refused until both
  agree.
- **A regeneration can widen a lookup.** Where a narrowing's column is
  gone, the draft offers every row the policy admits, as the published
  version did before the narrowing. It says so, and the administrator
  decides before publishing.
- **Only equality of one value to one column.** There are no ranges, no
  "any of", and no narrowing of a child row by its parent's field.
- **Format 2 only.** A server older than this release refuses the stored
  request rather than offering every row.
- **Nothing in the studio declares one yet.** A request declares it. A
  version that has one keeps it through every proposal the studio asks
  for, and the studio says when a regeneration left one out.

## Alternatives considered

- **Narrow by the record as stored, read on the server at search time.**
  This would cost a read of the record for every search. It would offer
  the towns of the region the record held, not the region the person
  just chose, and a new record has none.
- **Trust the answers at save time too.** This would let any client save
  a town of any region by telling the save what it told the search. The
  save checks the value the record will hold, which only the write and
  the record as read give.
- **Refuse a search with no region answer, 400.** A person part-way
  through a form sends one. An empty page says the same thing without an
  error the page would have to explain.
- **Check every narrowed selection on every update.** Simpler, but it
  refuses the unrelated save of a pair that already disagrees, which the
  owner keeps, as 0189 kept a value outside the condition.
- **Drop the whole lookup at a regeneration.** This is what happens to a
  lookup the generator refuses. It would take a field off the form
  because a column of its filter went away. Keeping the lookup widens
  what it offers instead, which is why that widening is listed.
- **Read a pinned or stamped column's value from the context in a
  search.** The search and the save would then agree, but a pinned
  column's narrowing would be a second way to say what the policy's
  lookup filter by the same attribute already says, decided in two
  places; and a stamp is the server's, which a person never sees before
  the save.
- **A policy rule per role.** A policy's terms are equalities to the
  verified context (0011), and a role exempt from the pair is not what
  was asked.
