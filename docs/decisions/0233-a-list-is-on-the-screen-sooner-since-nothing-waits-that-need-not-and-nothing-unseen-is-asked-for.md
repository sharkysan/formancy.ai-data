# 0233 — A list is on the screen sooner, since nothing waits that need not and nothing unseen is asked for

- **Status:** accepted; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): the workspace's chunk is asked for as the person signs in, and no form is drawn before there is a record; extends [0231](0231-what-the-host-page-waits-for-is-said-where-it-will-stand-and-nothing-moves-as-it-comes.md): the sign-in page stays until the workspace is there
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** each watched failing on 2026-12-27 with its rule taken out, but the third,
  whose first run was CI's.
  - `apps/host/src/host-enters.test.tsx`: the workspace is asked for while the server has not
    answered, takes the sign-in page's place with nothing in between, and is said not to have
    come where it did not.
  - `apps/host/src/grid-datasource.test.ts`: a page's lookups are named at once.
  - `apps/host/src/lookup-more.test.tsx`, over both engines: a form opened with no record
    searches none of its lookups.

  How long it takes is measured below and held by nothing: a clock in CI holds the runner.

## Context

On the live demo, on a quarter of a CPU, a visitor pressed Order and saw its first row two
seconds later. Three of the waits in it were the page's own.

- The workspace is a chunk of its own, asked for once the server had answered the sign-in, and
  drawn by React's `lazy` behind a fallback. Even with the chunk there already, the fallback was
  drawn, and React keeps one for a third of a second, so that it does not flash.
- A page of rows is drawn once its lookups are named, and each lookup was asked for after the
  one before it had answered.
- With no record open, each renderer's form was drawn all the same, empty and hidden, and each
  of its lookups asked for its first page: three statements in front of the list's own.

## Decision

**What the next page needs is asked for as the person presses**, not once the server has
answered: the sign-in page asks for the workspace then, stays as it is until both are there,
and says so where the workspace does not come. It used to be a white page.

**What can be asked at once is.** A page's lookups are named together.

**Nothing is drawn for nobody to see.** A record's forms are drawn from the first record on.
Closed again, they stay, since a save may still be out in one.

## Consequences

Measured on 2026-12-27 on the live demo, one start of its server each, from this machine:

|                                      | before | after  |
| ------------------------------------ | ------ | ------ |
| the menu answered, to the page drawn | 0.62 s | 0.30 s |
| Order pressed, to its first row      | 1.96 s | 1.40 s |
| pressed again later, to its rows     | 2.02 s | 1.56 s |
| requests until the list stands       | 11     | 8      |

**What it costs.**

- A page of a list with three lookups holds three of the lookups' connections at once and not
  one. Under many people at once they wait for each other there, up to the lookup deadline
  ([0061](0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)).
- Whoever presses Sign in and is refused has loaded the workspace for nothing.

What is left is the server's first look at the form's tables, 0.9 s of the 1.4 on that CPU
([0041](0041-the-runtime-refuses-what-drift-blocks.md)).

## Alternatives considered

- **The workspace in the page's first file.** The sign-in page would wait for a grid it does
  not draw, on a phone longest.
- **Rows drawn before their names.** The first thing in every row would be a key, and then not.
- **The list asked for with the form's definition, before it has answered.** Which view it
  opens on, and so what to ask for, is in the definition.
