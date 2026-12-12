import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import { useGuardContext, useRegistered } from './guard.js'
import type { PaneEntry } from './guard.js'
import { gridOwner } from './leave.js'
import type { LinesRun } from './lines-flow.js'
import { createLinesRunner } from './lines-run.js'
import type { LinesRunner } from './lines-run.js'
import { headingOf, headingsOf } from './lines-said.js'

/*
 * A run of a CSV file's lines as the Records panel holds it (0185): the
 * runner (lines-run.ts) made once for the form, read through
 * `useSyncExternalStore`, and what the page adds to it -- the keyboard,
 * the guard and the grid.
 *
 * - **The keyboard** is taken to the region's heading at every step that
 *   moves the run's `n` -- the region opened, the columns asked, the check
 *   begun, stopped or ended, the creates begun, stopped or ended -- unless
 *   a question of the guard's is waiting for the person; and back to
 *   Import CSV once the region closes from inside it -- or, where the
 *   panel draws no Import CSV once the run is closed (its tree), to where
 *   `away` says.
 * - **The guard** counts a page of creates out, and lines that may have
 *   been created, as the Records grid's work (0166): another form, Back or
 *   Forward, or Sign out asks first, and leaving anyway leaves a page out to
 *   finish unread. Any other request of the person's closes the region as it
 *   closes a question over the records chosen, nothing more sent, but never
 *   over that work; and Import CSV closes any other owner's question.
 * - **The grid** is read again once each time the creates end having
 *   created a record, and once after Check them finds one (lines-run.ts).
 */

/** What the Records panel draws a run of a file's lines by. */
export interface Lines {
  /** Whether the form serves this person a create from a file's lines (`bulk.create`, 0183): Import CSV only then. */
  offered: boolean
  run: LinesRun
  runner: LinesRunner
  /** The form's title, as each step's heading says it, no plural guessed (0174). */
  noun: string
  /** Each field's heading, by its key: what a refusal and a column's fate name it by. */
  headings: ReadonlyMap<string, string>
  buttonRef: RefObject<HTMLButtonElement | null>
  regionRef: RefObject<HTMLElement | null>
  headingRef: RefObject<HTMLHeadingElement | null>
  /** Import CSV: the region open, or its heading focused again; every other owner's question closed. */
  open: () => void
  /** Do not import, Escape or Close: the region closed and the keyboard back on Import CSV, unless creates are out or in doubt. */
  close: () => void
}

export function useLines({
  client,
  formId,
  definition,
  noun,
  onCreated,
  away,
}: {
  client: DataClient
  formId: string
  definition: PublishedForm
  noun: string
  /** The records grid read again. */
  onCreated: () => void
  /** Where the keyboard goes when the region closes from inside it and Import CSV is not drawn after it; null, to Import CSV. */
  away: () => HTMLElement | null
}): Lines {
  const guard = useGuardContext()
  const latest = useRef(onCreated)
  latest.current = onCreated
  const awayNow = useRef(away)
  awayNow.current = away
  const runner = useMemo(() => createLinesRunner({ client, formId, definition, onCreated: () => latest.current() }), [client, formId, definition])
  const run = useSyncExternalStore(runner.subscribe, runner.now)
  const headings = useMemo(() => headingsOf(definition), [definition])
  const buttonRef = useRef<HTMLButtonElement>(null)
  const regionRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // The form left, or the panel gone: whatever is out is answered to nobody.
  useEffect(() => () => runner.discard(), [runner])

  const n = run.state === 'closed' ? 0 : run.n
  useEffect(() => {
    if (n === 0 || guard.waiting()) return
    const heading = headingRef.current
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    // Only on a new step: a page answered keeps the keyboard where the person put it.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it runs once for each new step, from the render that drew it
  }, [n])

  /** Closed from inside the region: the keyboard back on Import CSV, or `away`; from a request of the person's elsewhere, left where it went. */
  const closeHeld = (): boolean => {
    const held = regionRef.current?.contains(document.activeElement) === true
    const closed = runner.close()
    if (closed && held) (awayNow.current() ?? buttonRef.current)?.focus()
    return closed
  }

  const entry = useMemo<PaneEntry>(
    () => ({
      owner: gridOwner('master'),
      renderer: null,
      name: () => {
        const now = runner.now()
        return now.state === 'closed' ? [] : [headingOf(now, noun)]
      },
      work: () => runner.work(),
      discard: () => runner.discard(),
      close: () => {
        if (runner.now().state !== 'closed') closeHeld()
      },
    }),
    // closeHeld reads only refs and the runner.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the entry is the runner's for its life; what it reads is through refs
    [runner, noun],
  )
  useRegistered(useMemo(() => [entry], [entry]))

  return {
    offered: definition.bulk.create,
    run,
    runner,
    noun,
    headings,
    buttonRef,
    regionRef,
    headingRef,
    open: () => {
      for (const other of guard.registry.entries()) if (other !== entry) other.close?.()
      runner.open()
    },
    close: () => void closeHeld(),
  }
}
