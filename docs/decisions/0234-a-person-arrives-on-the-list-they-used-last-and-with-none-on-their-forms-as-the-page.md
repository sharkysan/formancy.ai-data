# 0234 — A person arrives on the list they used last, and with none on their forms as the page

- **Status:** accepted; extends [0145](0145-the-layout-is-the-persons.md): the form is remembered as the layout is; amends [0144](0144-the-host-lists-its-forms-by-group.md): a group's forms are listed by their titles, and with no form open the list is the page; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): the keyboard arrives on the open form's title; extends [0212](0212-the-live-demos-orders-open-on-those-to-ship.md): each of the demo's people arrives on their own list
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** with no database:
  - `apps/host/src/layout.test.ts`: which form opens, from the address, the menu, the one kept
    and the deployment's, and that none stands in for an address's form the person may not
    read; `prefs.test.ts`: what is kept.
  - `apps/host/src/form-list.test.ts`: a group by its titles, two of one title by their ids,
    and which forms share a title. `forms-nav-alone.test.tsx`: the forms as the page, their
    box from nine on, and what is said where there are none.
  - `apps/host/src/demo.test.ts`: everybody the demo offers has a form of their own to arrive
    on (watched failing with one firm's left out).

  Over both engines, whose first run was CI's: `apps/host/src/address.test.tsx`: the form
  opened last is opened again; `races.test.tsx`: one that answers after signing out is not
  kept. In the browsers: `apps/host/scripts/browser/workspace.mjs`
  measures the page of forms at every width, and `demo.mjs` arrives on the orders.

## Context

A person who signed in saw "No form open. Choose a form under Forms.", in an empty page
beside the list it spoke of, every morning anew. Somebody who works with one list all day chose
it again each time. The live demo opened so too, and it is what a buyer sees first.

## Decision

**The page opens the list to work with.** In this order: the form the address names; the only
form of a menu of one; the form opened last in this browser; the first of the deployment's
`start` the person may read. Each only where the menu names it, so nothing is asked for that
the server has not offered.

**An address's form that the menu does not name has no other in its place.** Somebody who
followed a link to it would take another list for the one they were sent.

**Where there is none of these, the forms are the page**, and not a list beside a page that
says it is empty: each group a sheet, its forms down its columns, with a box to find one in
from nine on. It is the list that stands beside a form, in main.

**A group's forms are in the order of their titles.** They were in the order of their ids,
which the page of forms does not draw: "What the firm holds", whose id begins with a c, stood
between Article and Customer. An id is drawn there beside another form of the same title only.

**The keyboard arrives on the open form's title**, as when the form is chosen, and stays where
the person has moved it while the form was on its way.

**The live demo's people each have a start**: a clerk the orders, a bookkeeper their firm's.

## Consequences

**What it costs.**

- A list is read, and the read audited, that the person did not press for.
- What is kept is the browser's and not the person's. On a computer two people share, the
  second arrives on the first one's list, where they may read it, and on none of its records
  that they may not.
- The browser keeps a form's id, as it did for its columns
  ([0106](0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md)). It
  keeps nothing of a record.
- An administrator who puts forms in an order by their ids no longer does. A title in
  another language is sorted as English words are.

## Alternatives considered

- **The first form of the list, where nothing else says one.** A list of employees would be
  read and audited because its title begins with an E.
- **The start kept on the server, for the person.** It would follow them to another computer,
  and be one more thing to store and to forget for a place that is one press away.
- **A page of figures and charts.** What a person comes to do is in the list.
