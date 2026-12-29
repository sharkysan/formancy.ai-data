import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import type { ChildForm } from './children.js'
import { recordName } from './crumbs.js'
import type { Demo } from './demo-tools.js'
import type { MasterOpen } from './detail.js'
import { DISPLAY_BUTTON } from './display.js'
import { copiedLine, copyOf, leftOut } from './duplicate.js'
import { useGuardContext } from './guard.js'
import { seen } from './leave.js'
import type { Said } from './leave.js'
import { useMasterPanes } from './master-panes.js'
import type { SaveFrom } from './pane-reach.js'
import { isOpen, nextLine, nextOf } from './next-version.js'
import type { Opening } from './opening.js'
import type { OpenHow, RecordGridHandle, RowAt } from './record-grid.js'
import { useTabStart } from './record-tabs.js'
import type { SaveSet } from './save-set.js'
import { tSaid } from './say.js'
import { passOverSecondPress } from './second-press.js'
import type { SaveResult, Session } from './session.js'

/*
 * What the record's detail holds on an open form (0047) -- a record by its
 * token, the next version of one (0115), a new record, or nothing -- and
 * every way the page changes it: a row of the grid or of the tree (0110)
 * opened through the guard, New, Duplicate record (0107), Change from a
 * date (0115), Load, a save one of its panes answered, a new record the
 * grid opens under its page, the keyboard kept there (0180), and the record
 * gone from the page. With it, what the detail says of what it holds: its
 * line, a Load's refusal, what the crumb calls the record, and the
 * record's answers as stored, which its sections' conditions read (0109).
 *
 * A read answers late, as opening.ts decides for every detail, and the
 * record's own forms are made in master-panes.ts. Where the form shows
 * the detail, and which Drill down levels go when the detail holds
 * something else, are the form's (form-view.tsx): `toDetail` and
 * `dropLevels`. Kept out of form-view.tsx, which draws the form and its
 * lanes, as what changes when the way a record opens or is answered does.
 */

/** What a line says first of a request that dropped work, if it did. */
const droppedSaid = (discarded: boolean): Said => (discarded ? tSaid('Discarded the unsaved changes.') : [])

/** `sentences` one after the other. One alone stays the object it is, by which the page knows a sentence that is only to be heard (`seen`). */
function inTurn(...sentences: readonly Said[]): Said {
  const said = sentences.filter((sentence) => sentence.length > 0)
  const [only] = said
  return only !== undefined && said.length === 1 ? only : said.flatMap((sentence, at) => (at === 0 ? [...sentence] : [' ', ...sentence]))
}

export interface MasterRecordOptions {
  client: DataClient
  formId: string
  definition: PublishedForm
  /** The form's title, which names the record. */
  title: string
  childForms: readonly ChildForm[]
  /** Both renderers are shown: the line speaks of both forms. */
  both: boolean
  /** The form is in Drill down, where every open goes down a level: a click and Space too (0090). */
  drilling: boolean
  /** The form is in Separate views, where the record is drawn in the records' place: a press on a row shows it, and Space opens it behind them (0216). */
  turning: boolean
  grid: RefObject<RecordGridHandle | null>
  /** The form's way to act once the page has rendered (after-render.ts). */
  after: (action: () => void) => void
  /** The demo's controls, shown where a Load is refused (0146). */
  demo: Demo
  /** The detail shown, with the keyboard on its heading. */
  /** The demo's controls are in Display, over the page (0239): a record loaded from there takes the keyboard, and Display is put away. */
  over: boolean
  toDetail: () => void
  /** The detail holds something else now: every Drill down level below the record is dropped (use-drill.ts). */
  dropLevels: () => void
}

export interface MasterRecord {
  open: MasterOpen
  /** What the detail holds as of its last change, for a callback or an effect to read where a render's `open` may be stale. */
  openRef: RefObject<MasterOpen>
  /** The detail's line: what the page last did with what it holds, or refused. */
  line: { said: Said; kind: 'answer' | 'refused' }
  say: (said: Said, kind?: 'answer' | 'refused') => void
  /** What a Load was refused with, said in the demo's controls. */
  loadRefusal: string | null
  /** What the record's crumb calls it, from what is stored (crumbs.ts). */
  name: string | null
  /** The open record's answers as stored -- as read, or as its last save left them -- which a section's condition is read from (0109); null for a new record. */
  stored: Readonly<Record<string, unknown>> | null
  /** What the record's tabs start from (record-tabs.tsx's `useTabStart`). */
  tabStart: unknown
  saveSet: SaveSet
  sessions: Session[]
  opening: Opening
  /** The buttons that ask for another record -- New, Load, Duplicate record and Change from a date -- which the keyboard goes back to when the person keeps editing. */
  newRef: RefObject<HTMLButtonElement | null>
  loadRef: RefObject<HTMLButtonElement | null>
  duplicateRef: RefObject<HTMLButtonElement | null>
  changeRef: RefObject<HTMLButtonElement | null>
  /** The form offers this person a copy (0107): Duplicate record. */
  canDuplicate: boolean
  /** The open record is an open version this person may change from a date (0115). */
  canChange: boolean
  /** A row of the grid asked for, and the keyboard back on its cell where the person keeps editing; `then`, once it is open -- F2's edit of it (0179). */
  askRow: (token: string, how: OpenHow, at: RowAt, then?: () => void) => void
  /** A record opened from the grid or the tree (0110), through the guard; `toRow` gives the keyboard back to where it was opened from; `then`, once it is open. */
  openFrom: (token: string, how: OpenHow, toRow: () => void, then?: () => void) => void
  startNew: () => void
  /** A new record opened from the grid (0180), the keyboard kept there: `then` once it is drawn, `back` on Keep editing; `created`, once that record is every pane's. */
  startNewRow: (then: () => void, back: () => void, created?: string) => void
  /** Duplicate record (0107), or Change from a date (0115). */
  startCopy: (kind: 'duplicate' | 'change') => void
  load: (token: string) => void
  /** A save the server answered in one of the record's panes: from its Save, or from the grid leaving the record's row (0179). */
  answered: (result: SaveResult, session: Session, from?: SaveFrom) => void
  /** What the crumb calls the record, and what its sections' conditions read, from what `session` holds as stored. */
  storedIn: (session: Session) => void
  /** A pane's "Load the saved record". */
  loadedSaved: (session: Session) => void
  /** `token` closed where it is the open record: its forms emptied (0053, 0174). */
  close: (token: string) => void
  /** The detail emptied, whatever it holds: what Close does once the guard lets it (0235). */
  empty: () => void
}

export function useMasterRecord({
  client,
  formId,
  definition,
  title,
  childForms,
  both,
  drilling,
  turning,
  grid,
  after,
  demo,
  over,
  toDetail,
  dropLevels,
}: MasterRecordOptions): MasterRecord {
  const guard = useGuardContext()
  const { ask } = guard
  const newRef = useRef<HTMLButtonElement>(null)
  const loadRef = useRef<HTMLButtonElement>(null)
  const duplicateRef = useRef<HTMLButtonElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<MasterOpen>(null)
  const openRef = useRef<MasterOpen>(null)
  openRef.current = open
  const tabs = useTabStart(open)
  const [line, setLine] = useState<{ said: Said; kind: 'answer' | 'refused' }>({ said: [], kind: 'answer' })
  const [loadRefusal, setLoadRefusal] = useState<string | null>(null)
  const [name, setName] = useState<string | null>(null)
  const [stored, setStored] = useState<Readonly<Record<string, unknown>> | null>(null)
  /** What a copy carries (0107): `null` from the server where it offers no create, and then no Duplicate record. */
  const copied = definition.copied ?? []
  /** Where a version may be changed from a date (0113): the fields it starts and ends at, and the chain's key; else null. */
  const versions = definition.versions
  const { saveSet, sessions, opening } = useMasterPanes({ client, formId, definition, title, childForms, open: openRef })
  const nameOf = (session: Session): string | null => recordName(definition.form.model.fields, session.saved().answers, null)
  const say = (said: Said, kind: 'answer' | 'refused' = 'answer'): void => setLine({ said, kind })

  /**
   * What the line says first of a request made while a create was out, which
   * the guard held until it was answered (0223): the record created
   * meanwhile. The pane that said so is another form's by then, and its key
   * is all the person has of it.
   */
  function sinceNow(): () => Said {
    const record = (): string | undefined => sessions[0]?.state().record
    const before = record()
    return () => {
      const made = before === undefined ? record() : undefined
      return made === undefined ? [] : tSaid('Created record {record}.', { record: { record: made } })
    }
  }

  /** The record now open in every pane, and what the detail's line says of it, if anything. */
  function opened(token: string, said?: Said): void {
    dropLevels()
    setOpen({ kind: 'record', token })
    setName(sessions[0] === undefined ? null : nameOf(sessions[0]))
    setStored(sessions[0]?.saved().answers ?? null)
    setLoadRefusal(null)
    if (said !== undefined) say(said)
  }

  function askRow(token: string, how: OpenHow, at: RowAt, then?: () => void): void {
    openFrom(token, how, () => grid.current?.focusAt(at), then)
  }

  function openFrom(token: string, how: OpenHow, toRow: () => void, then?: () => void): void {
    // In Drill down every open goes down a level: a click and Space too (0090). In Separate views a press shows the record (0216).
    const moves = how === 'enter' || drilling || (turning && how === 'click')
    // The record comes in the row's place: the second press of a double press is on whatever is drawn there by then.
    if (moves && how === 'click') passOverSecondPress()
    if (openRef.current?.kind === 'record' && openRef.current.token === token) {
      if (moves) toDetail()
      then?.()
      return
    }
    const request = { kind: 'row', record: token } as const
    const since = sinceNow()
    ask(
      request,
      (discarded) => {
        const made = since()
        opening.read(request, token, discarded, {
          opened: (now) => {
            opened(now.token, inTurn(made, droppedSaid(now.discarded), seen(tSaid('Opened {record}.', { record: { record: token } }))))
            if (moves) toDetail()
            else if (now.discarded) after(toRow)
            if (then !== undefined) after(then)
          },
          refused: (message, dropped) => {
            say([message], 'refused')
            if (dropped) after(toRow)
          },
          back: toRow,
        })
      },
      toRow,
    )
  }

  /** Every pane opened on a new record, and the detail's line saying so. */
  function emptied(discarded: boolean, made: Said = []): void {
    opening.replaced()
    dropLevels()
    // Said before the panes open, as `close` says it: the grid draws the new record's row as they do, in the render that shows it (0180).
    openRef.current = { kind: 'new' }
    for (const session of sessions) session.open()
    setOpen({ kind: 'new' })
    setName(null)
    setStored(null)
    setLoadRefusal(null)
    const empty = seen(tSaid(both ? 'Both forms are empty, for a new record.' : 'The form is empty, for a new record.'))
    say(inTurn(made, droppedSaid(discarded), empty))
  }

  function startNew(): void {
    const since = sinceNow()
    ask(
      { kind: 'new' },
      (discarded) => {
        emptied(discarded, since())
        toDetail()
      },
      () => newRef.current?.focus(),
    )
  }

  /**
   * A new record opened from the grid (0180) -- by Tab past its page's last
   * row, or past a new row that created its record -- through the guard as
   * New record is, the keyboard kept in the grid: `then` once it is drawn,
   * `back` on Keep editing. After a create, once the record it made is every
   * pane's -- another pane's work asked about first, as a create asks -- and
   * only if it still is: a pane kept editing holds the detail where it is.
   */
  function startNewRow(then: () => void, back: () => void, created?: string): void {
    const go = (): void =>
      ask(
        { kind: 'new' },
        (discarded) => {
          emptied(discarded)
          after(then)
        },
        back,
      )
    if (created === undefined) go()
    else guard.afterWaiting(() => (sessions.every((session) => session.state().record === created) ? go() : undefined))
  }

  /**
   * Duplicate record (0107): the open record read again, and every pane
   * opened on a copy of it as a new record -- the answers the server names,
   * no token, no version -- after asking, as New does, about work the
   * detail holds. The line says what was copied and what was not. Change
   * from a date (0115) is the same read, every pane opened on the next
   * version of the open one, which its save ends.
   */
  function startCopy(kind: 'duplicate' | 'change'): void {
    const now = openRef.current
    if (now?.kind !== 'record' || (kind === 'change' && versions === null)) return
    const request = { kind, record: now.token } as const
    const back = (): void => (kind === 'duplicate' ? duplicateRef : changeRef).current?.focus()
    ask(
      request,
      (discarded) =>
        opening.read(
          request,
          now.token,
          discarded,
          {
            opened: (done, record) => {
              dropLevels()
              setOpen(kind === 'duplicate' ? { kind: 'new' } : { kind: 'next', of: done.token })
              setName(null)
              setStored(null)
              setLoadRefusal(null)
              const line =
                kind === 'duplicate' ? copiedLine(done.token, leftOut(definition.form.model.fields, record, copied), both) : nextLine(done.token, both)
              say(inTurn(droppedSaid(done.discarded), line))
              toDetail()
            },
            refused: (message) => say([message], 'refused'),
            back,
          },
          (record) => (kind === 'duplicate' || versions === null ? copyOf(record, copied) : nextOf(record, versions)),
          (record) => (kind === 'change' && record.record !== null && record.version !== null ? { record: record.record, version: record.version } : undefined),
        ),
      back,
    )
  }

  function load(token: string): void {
    setLoadRefusal(null)
    const request = { kind: 'load', record: token } as const
    // Display is put away as the question is asked (0239): its button is where the keyboard came from then.
    const toLoad = (): void => (loadRef.current ?? document.getElementById(DISPLAY_BUTTON))?.focus()
    const since = sinceNow()
    ask(
      request,
      (discarded) => {
        const made = since()
        opening.read(request, token, discarded, {
          opened: (now) => {
            const loaded = tSaid(both ? 'Loaded record {record} into both forms.' : 'Loaded record {record} into the form.', { record: { record: token } })
            opened(now.token, inTurn(made, droppedSaid(now.discarded), seen(loaded)))
            if (over) toDetail()
          },
          refused: (message) => {
            setLoadRefusal(message)
            demo.reveal()
            if (loadRef.current === null) say([message], 'refused')
          },
          back: toLoad,
        })
      },
      toLoad,
    )
  }

  /**
   * The grid shows what is stored, and a created record is the detail's
   * (opening.ts). A save from the grid leaving the record's row reads no
   * page: its row takes what is stored in place, so no row moves under the
   * keyboard (use-grid-edit.ts, 0179).
   */
  function answered(result: SaveResult, session: Session, from: SaveFrom = 'form'): void {
    if (from === 'form') grid.current?.reload()
    opening.answered(result, session, (now) => {
      tabs.created()
      opened(now.token, now.discarded ? inTurn(droppedSaid(true), tSaid('Opened {record}.', { record: { record: now.token } })) : undefined)
    })
    if (result.kind === 'saved') storedIn(session)
  }

  function storedIn(session: Session): void {
    setName(nameOf(session))
    setStored(session.saved().answers)
  }

  /** The grid and the crumb say what is stored, as after a save. */
  function loadedSaved(session: Session): void {
    grid.current?.reload()
    storedIn(session)
  }

  function close(token: string): void {
    const now = openRef.current
    if (now?.kind === 'record' && now.token === token) empty()
  }

  function empty(): void {
    opening.replaced()
    dropLevels()
    for (const session of sessions) session.open()
    openRef.current = null
    setOpen(null)
    setLoadRefusal(null)
    say([])
  }

  return {
    open,
    openRef,
    line,
    say,
    loadRefusal,
    name,
    stored,
    tabStart: tabs.start,
    saveSet,
    sessions,
    opening,
    newRef,
    loadRef,
    duplicateRef,
    changeRef,
    canDuplicate: copied.length > 0,
    canChange: open?.kind === 'record' && isOpen(stored, versions),
    askRow,
    openFrom,
    startNew,
    startNewRow,
    startCopy,
    load,
    answered,
    storedIn,
    loadedSaved,
    close,
    empty,
  }
}
