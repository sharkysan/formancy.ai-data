import { isUnknownWrite } from '@formancy/data-client'
import type { DataClient, PublishedForm, SaveOutcome, UnknownWrite } from '@formancy/data-client'
import type { PaneEntry } from './guard.js'
import { hearWrites } from './hear-writes.js'
import { gridOwner } from './leave.js'
import type { Said } from './leave.js'
import { reachOf } from './pane-reach.js'
import { t, tSaid } from './say.js'
import type { Session } from './session.js'
import { changedIn, checkedSaid, LOADING_DROPS, MAY_HAVE_GONE, refusedSaid, savedSaid, takenBackSaid, takesBack, TAKING_BACK } from './take-back.js'
import type { Named, TakesBack } from './take-back.js'
import type { Stored } from './with-rows.js'

/*
 * The last save on the page, and taking it back (0217): framework-neutral,
 * held by the open form for as long as it is open, in memory and nowhere
 * else, beside the line that shows it (last-save-line.tsx).
 *
 * - **Offered until the next thing is done.** A pane says what it saved
 *   (`saved`); the offer ends when anything else on the page is saved,
 *   created, deleted or run, which every part of the form tells by writing
 *   through `client` (hear-writes.ts), and with the form -- another one
 *   chosen, or sign out. Never on a timer, and by nothing that changes no
 *   record: a refusal, another record opened, a page, a sort, a layout; nor
 *   by the second of two presses on Save, which stores the same again.
 * - **An ordinary second save.** What goes back is sent by itself, at the
 *   version the save left, never through the form, whose newer typing would
 *   go with it. While it is out it is the save of every pane that holds the
 *   record there (`during`); its answer goes into each by the rule a save's
 *   does (`restored`), and the pane's owner hears it as a save. Where no
 *   form drawn holds it, every list of the form's records is read again.
 * - **Never beside another write**, and never twice: Undo waits while
 *   anything the page sent is unanswered, its own included.
 * - **A lost answer** is said and not sent again (0015, 0031). The line
 *   keeps it until it is checked, or the record is saved again, whatever is
 *   done to other records, and the guard asks about it as about a save.
 */

/** What the line's one button does: take the save back, check a lost Undo, or read the record again into its form. */
export type Offer = 'undo' | 'check' | 'load'

/** What the line shows. */
export interface LastSaveNow {
  said: Said
  /** The server did it, something is out, or it was refused or lost: the words' colour. */
  kind: 'stored' | 'pending' | 'refused'
  /** The how-manyth sentence: each is a new element, so one said again is heard again. */
  n: number
  /** The how-manyth save on the page it is about: another save's Undo is another button, so that a keyboard on the last one is never on it unasked. */
  save: number
  offer: Offer | null
  /** The button does nothing yet: something the page sent is unanswered. */
  waits: boolean
}

/** What was saved, and what puts it back: null where something of it cannot go, which `stays` says. */
interface Held extends Named {
  formId: string
  definition: PublishedForm
  version: string
  back: TakesBack | null
  stays: string | null
}

/** A list of `formId`'s records on the page, read again where an Undo changed one no form holds. */
interface Listing {
  formId: string
  reload: () => void
}

export interface LastSave {
  /** The client every part of the form writes through. */
  client: DataClient
  subscribe: (listener: () => void) => () => void
  now: () => LastSaveNow
  /** A save `session` sent was stored. */
  saved(session: Session): void
  /** The line's button pressed. */
  press(offer: Offer): void
  /** Whether something typed into a form of the page's is not saved: Ctrl+Z is that typing's then, not the save's (undo-key.ts). */
  typed(): boolean
  /** A list of the form's records while it is on the page; returns how to take it off. */
  lists(listing: Listing): () => void
  /** An Undo out or lost, as the guard asks about it: the records grid's, which stays when a record is opened or a layout changed. */
  entry: PaneEntry
}

const QUIET: Pick<LastSaveNow, 'said' | 'kind' | 'offer'> = { said: [], kind: 'stored', offer: null }

export function createLastSave({ client, sessions }: { client: DataClient; sessions: () => readonly Session[] }): LastSave {
  /** Where it stands: said and at rest; an Undo out; one lost and not checked. */
  let state: 'rest' | 'sending' | 'lost' = 'rest'
  let held: Held | null = null
  /** What was held until the last write was answered: that write's own save may have changed nothing of it. */
  let until: Held | null = null
  /** The Undo whose answer was lost, until a check has read what it addressed. */
  let lost: UnknownWrite | null = null
  let checking = false
  /** How many writes the page has out: Undo waits for each. */
  let out = 0
  /** How many Undos the page has let go of -- the form left: an answer for one is nobody's to show. */
  let left = 0
  let now: LastSaveNow = { ...QUIET, n: 0, save: 0, waits: false }
  const listeners = new Set<() => void>()
  const listings = new Set<Listing>()

  const waits = (offer: Offer | null): boolean => (offer === 'undo' && (out > 0 || state === 'sending')) || (offer === 'check' && checking)
  const tell = (next: LastSaveNow): void => {
    now = next
    for (const listener of listeners) listener()
  }
  const say = (said: Said, kind: LastSaveNow['kind'], offer: Offer | null = null): void =>
    tell({ ...now, said, kind, offer, n: now.n + 1, waits: waits(offer) })
  /** A record that has moved on, with the way to it as it is now where a form `loads` it. */
  const sayLoads = (sentence: string, loads: boolean): void => say([loads ? `${sentence} ${t(LOADING_DROPS)}` : sentence], 'refused', loads ? 'load' : null)
  /** The button as it may be pressed now; nothing said anew. */
  const refresh = (): void => {
    if (now.waits !== waits(now.offer)) tell({ ...now, waits: waits(now.offer) })
  }
  const forget = (): void => {
    until = held
    held = null
    lost = null
    if (now.said.length > 0) tell({ ...now, ...QUIET, n: now.n + 1, waits: false })
  }

  const through = hearWrites(client, {
    sent: () => {
      out += 1
      refresh()
    },
    answered: (done) => {
      out -= 1
      if (done && state === 'rest') forget()
      else refresh()
    },
  })

  /** Every form on the page that holds `at`'s record at the version it was saved at, drawn or not. */
  const holding = (at: Held): Session[] =>
    sessions().filter((session) => session.formId === at.formId && session.state().record === at.record && session.state().version === at.version)
  /** Whether a pane on the page draws one of them, whose own way to the record as it is now can be offered. */
  const isDrawn = (at: Held): boolean => holding(at).some((session) => reachOf(session) !== undefined)
  const reread = (formId: string): void => {
    for (const listing of listings) if (listing.formId === formId) listing.reload()
  }

  /** What an Undo stored, taken into every form that holds the record; true where something typed since the save stays in one. */
  function restored(at: Held, back: TakesBack, stored: Stored): boolean {
    const forms = holding(at)
    let typed = false
    for (const session of forms) typed = session.restored(stored.record) || typed
    // The rows are one set for every pane of the record (0155).
    if (back.rows.length > 0) forms[0]?.rowsRestored(back.rows, stored)
    const drawn = forms.flatMap((session) => reachOf(session) ?? [])
    drawn.forEach((reach, index) => reach.restored(index === 0))
    if (drawn.length === 0) reread(at.formId)
    return typed
  }

  async function takeBack(): Promise<void> {
    if (held === null || held.back === null || out > 0 || state === 'sending') return
    const at = held
    const { formId, record, version, back } = { ...held, back: held.back }
    const mine = left
    const answers = { ...back.answers }
    const sent: Promise<SaveOutcome> =
      back.rows.length > 0
        ? client.save(formId, { record: { update: { record, version, answers } }, rows: back.rows })
        : client
            .update(formId, { record, version, answers })
            .then((outcome) => (outcome.ok ? { ok: true, value: { record: outcome.value, rows: [] } } : outcome))
    state = 'sending'
    lost = null
    for (const session of holding(at)) session.during(sent)
    say(tSaid(TAKING_BACK), 'pending', 'undo')
    const outcome = await sent.catch(() => ({ ok: false as const, status: 0, code: 'not-sent', message: t('Nothing was sent.') }))
    if (left !== mine) return
    state = 'rest'
    if (outcome.ok) {
      held = null
      say(takenBackSaid(at, restored(at, back, outcome.value)), 'stored')
    } else if (isUnknownWrite(outcome)) {
      state = 'lost'
      lost = outcome
      say(tSaid(MAY_HAVE_GONE), 'refused', 'check')
    } else {
      // Changed since, the lists show it, and a form that holds what it held before is offered the record as it is now.
      const stale = outcome.status === 409 && outcome.code === 'stale'
      if (stale) reread(formId)
      const loads = stale && isDrawn(at)
      if (!loads) held = null
      sayLoads(refusedSaid(at.definition, outcome), loads)
    }
  }

  /** One read of what a lost Undo addressed, and what it shows (0031). Nothing is sent again: still at the version sent, Undo is offered again, for the person to press. */
  async function check(): Promise<void> {
    if (lost === null || held === null || checking) return
    const [at, unknown, mine] = [held, lost, left]
    checking = true
    refresh()
    const found = await client.reconcile(at.formId, unknown)
    checking = false
    // Left, or the record saved again meanwhile: this check is not what the line shows.
    if (left !== mine || lost !== unknown) return
    state = 'rest'
    if (!found.ok) return say([checkedSaid(found)], 'refused', 'check')
    lost = null
    if (found.state === 'unchanged') return say([checkedSaid(found)], 'refused', 'undo')
    reread(at.formId)
    sayLoads(checkedSaid(found), isDrawn(at))
  }

  /** The record read again into the forms that hold it as it was, as each one's own Load the saved record does. */
  function load(): void {
    const at = held
    forget()
    if (at !== null) for (const session of holding(at)) reachOf(session)?.load()
  }

  return {
    client: through,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    now: () => now,
    saved(session) {
      const change = session.change()
      // An Undo out, or lost and not checked, is said first -- but of the record saved now, whose save settled it.
      if (change === null || state === 'sending' || (state === 'lost' && held?.record !== change.record)) return
      const { formId, definition } = session
      const { record, version } = change
      const noun = definition.form.title ?? definition.form.id
      state = 'rest'
      lost = null
      const own = takesBack(definition, change)
      // Nothing changed, over the very version the last save left: what goes back is what that save changed.
      const same = until !== null && until.formId === formId && until.record === record && until.version === change.over ? until : null
      const { what, back, stays } =
        own === null
          ? (same ?? { what: [], back: null, stays: null })
          : { what: changedIn(definition, change), back: typeof own === 'string' ? null : own, stays: typeof own === 'string' ? own : null }
      held = { formId, definition, noun, record, version, what, back, stays }
      now = { ...now, save: now.save + 1 }
      say(savedSaid(held, stays), 'stored', back === null ? null : 'undo')
    },
    press(offer) {
      if (offer !== now.offer) return
      if (offer === 'undo') void takeBack()
      else if (offer === 'check') void check()
      else load()
    },
    typed: () => sessions().some((session) => session.carries()),
    lists(listing) {
      listings.add(listing)
      return () => {
        listings.delete(listing)
      }
    },
    entry: {
      owner: gridOwner('master'),
      renderer: null,
      name: () => (held === null ? [] : tSaid('{title} {record}', { title: held.noun, record: { record: held.record } })),
      // Out, it is the save of a form that holds the record, which the guard asks already.
      work: () => (state === 'lost' ? 'unknown' : state === 'sending' && held !== null && holding(held).length === 0 ? 'saving' : null),
      discard() {
        left += 1
        state = 'rest'
        checking = false
        forget()
      },
    },
  }
}
