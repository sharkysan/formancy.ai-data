# 0232 — A record opens with its lookups' names, from the list that said them or asked for before it is drawn

- **Status:** accepted; extends [0218](0218-the-host-page-calls-a-record-what-the-list-calls-it.md): a lookup in a form over a record with no name says its key too
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/names.test.ts`, with no database, each rule broken once on
  2026-12-27 and its case watched failing: a record is given once its lookups are named, waits
  for nothing the list has said and for no name longer than a second; a name is asked for once
  however many renderers draw it, and again where the one asking took its request back; a
  record with no name is its key; a save forgets them all.
  `apps/host/scripts/browser/everyday.mjs`, in each browser: with every request for a name
  held back, a record opened from the list has its customer's.

## Context

A lookup's stored answer is a token
([0012](0012-a-lookup-token-is-a-reference-not-a-permission.md)), and a renderer shows it until
its source has named it. So an order pressed in a list that said "Schmid Feinmechanik GmbH"
opened on `k1:1,10093`, and said the name a moment later: five frames later on the live demo
on 2026-12-27, longer where the server is further away. Three fields of the order did so, and
each asked for a name the list had just been given.

## Decision

**The page keeps what its lists have called a record**, for each form and lookup of this
sign-in, and a form opened over a row answers its renderer from that. Nothing is asked again.

**A name nobody has said yet is asked for before the form is drawn**, once for every
renderer, and waited for at most a second. A record that can be read is not kept from the
person who pressed it by a lookup that is slow. The second is chosen, not measured.

**A record with no name says its key**, "1, 10093", as it does everywhere else on the page:
one this person may not see, one that is gone, a lookup that did not answer.

**A save forgets every name**, since it may be the save that renamed one.

It is the host page's, in `apps/host/src/names.ts`, over the sources `@formancy/data-client`
makes. The client itself remembers nothing: how long a name is good for is a page's to say.

## Consequences

**What it costs.**

- The key is still there for one frame, a sixtieth of a second: the renderer asks its source
  only once it is drawn, and has no way to be told a name before. That is formancy's to give.
- A record opened by its token, or with a lookup its list does not show, comes one request
  later than it did, and up to a second later where names are slow.
- A customer somebody else renames keeps the name the list shows until the list is read again,
  in the form as in the list. The form used to be ahead of it.

## Alternatives considered

- **The names in the record's own answer.** One request fewer where the list has not said
  them, and every read of a record would wait for its lookups, for every host and every
  program that wants none of them.
- **The form's paper hidden until the names are in.** It trades a frame of a key for two of
  white, on every record pressed.
- **Remembering in `@formancy/data-client`.** Every host would have the names, and the
  question of when they are out of date, without having asked.
