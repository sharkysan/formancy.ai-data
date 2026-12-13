import { readLinesFile } from '@formancy/data-client'
import type { DataClient, LineReconciliation, LinesFile, LinesFileRefusal, PublishedForm } from '@formancy/data-client'
import type { Work } from './leave.js'
import {
  changeColumns,
  checkDoubt,
  checked,
  chooseAgain,
  chosen,
  close,
  CLOSED,
  created,
  createThem,
  fileRead,
  halt,
  linesWork,
  mapped,
  nextRequest,
  open,
  pickColumn,
  probed,
  reconciled,
  resume,
  stop,
} from './lines-flow.js'
import type { LinesRequest, LinesRun } from './lines-flow.js'

/*
 * The run of a CSV file's lines as the page drives it (0185): a store the
 * page subscribes to, whose every action moves the run (lines-flow.ts) and
 * whose one pump sends what the run names next, through the client's
 * calls -- injected, so its suite answers each when it chooses. No React
 * here: the page reads `now` through `useSyncExternalStore`.
 *
 * - **One request out at a time**, whatever the person presses: the pump
 *   sends only when nothing is out, and a request out when the run is left
 *   or its columns changed is waited for before the next is sent.
 * - **An answer to a run the person left is never read**: closing, a
 *   discard by the guard, a new file -- one chosen while another is read
 *   among them -- and Change the columns each begin a new run, and the
 *   answer of a request sent before is dropped.
 * - **The grid is read again** (`onCreated`) once each time the creates
 *   end -- done, stopped or in doubt -- having created a record, and once
 *   after a check that found a line created or a record with its key,
 *   which may be the line's; never once a page.
 */

/** The client calls a run makes: data-client's own, or a suite's. */
export type LinesClient = Pick<DataClient, 'checkLines' | 'createLines' | 'reconcileLines' | 'reconcile'>

export interface LinesRunOptions {
  client: LinesClient
  formId: string
  /** The form as served: the fields a column can be given, and their headings. */
  definition: Pick<PublishedForm, 'form' | 'writable'>
  /** How a chosen file is read: data-client's `readLinesFile` unless a suite gives another. */
  read?: (file: Blob) => Promise<LinesFile | LinesFileRefusal>
  /** The creates ended having created a record, or a check found one created: the records grid is read again. */
  onCreated?: () => void
}

/** What the page drives a run through, and reads it by. */
export interface LinesRunner {
  /** The run as it is now. */
  now: () => LinesRun
  /** Told of every new state; returns the unsubscribe. */
  subscribe: (listener: () => void) => () => void
  /** Import CSV: the region open, or focused again. */
  open: () => void
  /** A file chosen at the input, by the name the browser gives it: read, then its columns asked. */
  choose: (file: Blob, name: string) => void
  /** A column of the mapping step given a choice, by the choice's id. */
  pick: (column: number, choice: string) => void
  /** Check the lines, from the mapping step: sent unless a field is given two columns. */
  check: () => void
  /** Change the columns, from the check or the preview. */
  changeColumns: () => void
  /** Choose another file, after the columns were refused whole. */
  chooseAgain: () => void
  /** Stop: after the page out. */
  stop: () => void
  /** Continue: the lines not sent yet. */
  resume: () => void
  /** Create them, from the preview. */
  create: () => void
  /** Check them: the lines in doubt read, once. */
  checkDoubt: () => void
  /** Do not import, Escape, or Close: true when the region closed, false where what the guard counts holds it open. */
  close: () => boolean
  /** The guard's discard: the run dropped whatever it holds, a page out left to finish unread. */
  discard: () => void
  /** What the guard counts as the records grid's work (0166). */
  work: () => Work | null
}

/** How many lines the run has created, or a check found a record with their key for, which may be theirs: the rows the grid may not show yet. */
const createdCount = (run: LinesRun): number =>
  'fates' in run ? [...run.fates.values()].filter((fate) => fate.kind === 'created' || fate.kind === 'found').length : 0

export function createLinesRunner(options: LinesRunOptions): LinesRunner {
  const { client, formId, definition, onCreated } = options
  const read = options.read ?? readLinesFile
  const listeners = new Set<() => void>()
  let run: LinesRun = CLOSED
  // Which run an answer belongs to: bumped where the person leaves the run, so an answer of one sent before is not read.
  let epoch = 0
  let busy = false

  const set = (next: LinesRun): void => {
    if (next === run) return
    const before = run
    run = next
    const ended = before.state === 'creating' && (next.state === 'stopped' || next.state === 'done' || next.state === 'in-doubt')
    const found = before.state === 'in-doubt' && next.state !== 'in-doubt' && next.state !== 'closed'
    if ((ended || (found && createdCount(next) > createdCount(before))) && createdCount(next) > 0) onCreated?.()
    for (const listener of [...listeners]) listener()
  }

  /** What one request's answer does to the run it was sent for. */
  async function answered(request: LinesRequest): Promise<(now: LinesRun) => LinesRun> {
    switch (request.kind) {
      case 'probe': {
        const outcome = await client.checkLines(formId, request.page)
        return (now) => probed(now, outcome, definition)
      }
      case 'check': {
        const outcome = await client.checkLines(formId, request.page)
        return (now) => checked(now, request.page, outcome)
      }
      case 'create': {
        const outcome = await client.createLines(formId, request.page)
        return (now) => created(now, request.page, outcome)
      }
      case 'reconcile-page': {
        const found = await client.reconcileLines(formId, request.unknown, request.checks)
        return (now) => reconciled(now, found)
      }
      case 'reconcile-line': {
        const reconciliation: LineReconciliation = await client.reconcile(formId, request.unknown)
        return (now) => reconciled(now, [{ line: request.line, reconciliation }])
      }
    }
  }

  /** Sends what the run names next, where nothing is out; a Stop with nothing out stops at once. */
  function pump(): void {
    if (busy) return
    const request = nextRequest(run)
    if (request === null) {
      set(halt(run))
      return
    }
    busy = true
    const mine = epoch
    // The client's calls resolve with every outcome, a lost answer among them, and never reject.
    void answered(request).then((apply) => {
      busy = false
      if (mine === epoch) set(apply(run))
      pump()
    })
  }

  /** `next`, and whatever it names sent. */
  const move = (next: LinesRun): void => {
    set(next)
    pump()
  }
  /** `next` as a new run: no answer of a request sent before is read. */
  const leave = (next: LinesRun): void => {
    epoch += 1
    move(next)
  }

  return {
    now: () => run,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    open: () => (run.state === 'closed' ? leave(open(run)) : set(open(run))),
    choose(file, name) {
      // Chosen while another file is read or its columns asked, a run of its own: the first one's answers are never read.
      if (run.state !== 'choosing' && run.state !== 'reading') return
      leave(chosen(run, name))
      const mine = epoch
      void read(file).then((outcome) => {
        if (mine === epoch) move(fileRead(run, outcome))
      })
    },
    pick: (column, choice) => set(pickColumn(run, column, choice)),
    check: () => move(mapped(run)),
    changeColumns() {
      const next = changeColumns(run)
      if (next !== run) leave(next)
    },
    chooseAgain() {
      const next = chooseAgain(run)
      if (next !== run) leave(next)
    },
    stop: () => move(stop(run)),
    resume: () => move(resume(run)),
    create: () => move(createThem(run)),
    checkDoubt: () => move(checkDoubt(run)),
    close() {
      const next = close(run)
      if (next === run && run.state !== 'closed') return false
      leave(next)
      return true
    },
    discard: () => leave(CLOSED),
    work: () => linesWork(run),
  }
}
