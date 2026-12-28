import type { GridApi, IRowNode } from 'ag-grid-community'
import { parsePath } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { DataClient } from '@formancy/data-client'
import type { GridColumn, GridRow } from './grid-datasource.js'
import { invalidSaid, outcomeSaid, settled } from './grid-edit.js'
import type { FormAt, RowState } from './grid-edit.js'
import { rowNode } from './grid-rows.js'
import type { PinnedRows } from './grid-rows.js'
import type { Said } from './leave.js'
import { reachOf } from './pane-reach.js'
import type { SaveFrom } from './pane-reach.js'
import { t } from './say.js'
import type { SaveResult, Session } from './session.js'
import { DECLINED_BY } from './words.js'

/*
 * What a save of the open record's row comes to on the Records grid (0179,
 * 0180), told by the pane that answered it -- from its Save or from the
 * grid leaving the row: the row's state; what is stored, drawn in the row
 * in place, no page read, so no row moves under the keyboard -- or, where
 * the new row created its record, that record pinned where the row was,
 * Created, the keyboard kept on its cell; each lookup the save changed
 * asked for its label; an invalid save's first invalid cell shown taking
 * the keyboard in its editor, the rest named on the line; and the line's
 * words for every other answer -- but for a row saved, which the line of
 * the last save says with its Undo (last-save-line.tsx, 0217). A row
 * asked for while the save was out goes on only where it stored, and only
 * from the form it was asked in. Kept out of use-grid-edit.ts, which
 * decides what a key or a press does to the row, as what changes when what
 * an answer does to it does.
 */

/** The open record -- null for the new record the detail holds (0180) -- the session of the form the detail draws, and that form's engine and generation. */
export interface OpenRecord extends FormAt<Session> {
  engine: FormEngine
}

/** What an answer reads of the open record's edit, and does through it: use-grid-edit.ts's. */
export interface Answering {
  live(): GridApi<GridRow> | null
  opened(): OpenRecord | null
  /** The open record's row: on the page, or pinned under it. */
  openNode(open: OpenRecord | null): IRowNode<GridRow> | undefined
  pinned: PinnedRows
  /** The rows pinned under the page drawn as they are now. */
  syncPinned(): void
  /** The row's state set before the answer, for the form open now; null where none was. */
  state(): (FormAt<Session> & { state: RowState }) | null
  setState(state: RowState): void
  /** What waits for the open row's save -- dropped where it was asked in a form replaced since -- and, `take`, taken from it. */
  waiting(open: OpenRecord | null, take: boolean): (() => void) | undefined
  tell(said: Said, kind?: 'stored' | 'refused' | 'pending'): void
  /** The open row's cell of `field` in its editor, the keyboard in it. */
  begin(field: string): void
  /** The row's fields edited in their cells, in the order shown. */
  cellsOf(row: GridRow | undefined): string[]
  labelOf(field: string): string
  /** The label a lookup's cell picked for `token` of `field` (0181), if it picked one. */
  labelFor(field: string, token: unknown): string | undefined
  /** What the edit was given, as of now: the form's title, how labels are asked for, and its way to act once the page has rendered. */
  options(): { title: string; client: Pick<DataClient, 'resolve'>; formId: string; columns: readonly GridColumn[]; after(action: () => void): void }
}

/** Whether two answers are the same value: answers are JSON, so their JSON is. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const told = (edit: Answering, result: SaveResult, open: OpenRecord, fresh = false): Said =>
  outcomeSaid(result, { noun: edit.options().title, token: open.token ?? '', declinedBy: t(DECLINED_BY), fresh }).said

/** `data` in the row `node` is: a row of the page's in place, a pinned one in what is pinned. */
function put(edit: Answering, node: IRowNode<GridRow>, data: GridRow): void {
  if (node.rowPinned !== 'bottom') {
    node.setData(data)
    return
  }
  edit.pinned.replace(data)
  edit.syncPinned()
}

/** Each lookup the row `id` shows by its key asked for its label, drawn once it answers where the row still holds that version. */
function labelled(edit: Answering, id: string): void {
  const grid = edit.live()
  const data = grid === null ? undefined : rowNode(grid, id)?.data
  if (data === undefined) return
  const { client, formId, columns } = edit.options()
  for (const column of columns) {
    const token = data.answers[column.key]
    if (column.source === null || typeof token !== 'string' || token === '' || data.labels[column.key] !== undefined) continue
    void client.resolve(formId, column.source, { operation: 'read', tokens: [token] }).then((named) => {
      const label = named.ok ? named.value.find((each) => each.token === token)?.label : undefined
      const now = edit.live()
      const node = now === null ? undefined : rowNode(now, id)
      if (label === undefined || node?.data === undefined || node.data.version !== data.version) return
      put(edit, node, { ...node.data, labels: { ...node.data.labels, [column.key]: label } })
    })
  }
}

/** The labels of `answers`: `listed`'s where an answer is the one listed, else the one a lookup's cell picked for it (0181). */
function labelsOf(edit: Answering, answers: Readonly<Record<string, unknown>>, listed: GridRow | null): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const [key, token] of Object.entries(answers)) {
    const label = listed !== null && same(token, listed.answers[key]) ? listed.labels[key] : edit.labelFor(key, token)
    if (label !== undefined) labels[key] = label
  }
  return labels
}

/** What is stored, in the open row in place, its version among it; a lookup it changed asked for its label where its cell did not pick it. */
function stored(edit: Answering, open: OpenRecord): void {
  const node = edit.openNode(open)
  if (node?.data === undefined) return
  const saved = open.session.saved()
  const answers = { ...node.data.answers, ...saved.answers }
  put(edit, node, { ...node.data, version: saved.version, answers, labels: labelsOf(edit, answers, node.data) })
  labelled(edit, node.data.id)
}

/** A record the new row created (0180): pinned where the new row was, Created, as the create stored it, until the page is read again -- the keyboard kept on its cell. */
function created(edit: Answering, open: OpenRecord): void {
  const grid = edit.live()
  const id = edit.pinned.newId()
  if (grid === null || open.token === null || id === null) return
  const saved = open.session.saved()
  // By the new row's own id: AG Grid draws the row as created in place, an editor gone and the keyboard where it was, as it does a
  // row whose id stays; a row of another id would be drawn anew in a later frame, the keyboard lost with the row it was in.
  edit.pinned.add({ id, record: open.token, version: saved.version, answers: saved.answers, labels: labelsOf(edit, saved.answers, null) })
  edit.syncPinned()
  labelled(edit, id)
}

/** An invalid save, by the engine or the server: the first invalid cell shown in its editor, the rest named on the line -- a required field the grid does not show among them, as the record's form's. */
function invalid(edit: Answering, open: OpenRecord, result: SaveResult | null): void {
  const node = edit.openNode(open)
  const { engine } = open
  // What the form shows as wrong; failing that, every field the engine holds a problem on -- a server's verdict among them.
  const shown = engine.visibleErrors().map((each) => each.path)
  const wrong = shown.length > 0 ? shown : engine.fieldPaths().filter((path) => engine.getFieldSnapshot(parsePath(path)).errors.length > 0)
  if (wrong.length === 0) {
    edit.tell(result === null ? [t('Not saved.')] : told(edit, result, open))
    return
  }
  const first = edit.cellsOf(node?.data).find((field) => wrong.includes(field)) ?? null
  const rest = wrong.filter((field) => field !== first).map((field) => edit.labelOf(field))
  const declined = result?.kind === 'invalid' && result.declined === true ? ` ${t(DECLINED_BY)}` : ''
  edit.tell([`${invalidSaid(first === null ? null : edit.labelOf(first), rest)}${declined}`])
  // After the render that draws the problems, whose summary in the form takes the keyboard as it does on a Save there.
  if (first !== null) edit.options().after(() => edit.begin(first))
}

/** A save of the open record a pane answered, from its Save or from the grid: the row's state, what it holds, and where the keyboard goes. */
export function answered(edit: Answering, result: SaveResult | null, from: SaveFrom): void {
  // A press of the form's that sent nothing -- its engine refused it, a save was out, a create's loss held it, a row's form refused -- is
  // about that press, which the form says, not the draft's save; and a form replaced since is not the row's.
  if (from === 'form' && (result === null || result.kind === 'busy' || result.kind === 'held' || result.kind === 'rows')) return
  const open = edit.opened()
  // A replaced form's save: not the open form's, whose row and wait are its own save's to settle. A row asked for in a form replaced
  // since -- discarded, New, Load, the other renderer shown -- went with that form's draft.
  const go = edit.waiting(open, result?.kind !== 'replaced')
  if (result?.kind === 'replaced' || open === null) return
  // The new row's own save: set while its form had no token (0180).
  const fresh = edit.state()?.token === null
  // A create from the new row is drawn as created in the row's place before the row's state moves on, which would draw the new row
  // away first and the keyboard with it.
  const made = result?.kind === 'created' && fresh && from === 'grid'
  if (made) created(edit, open)
  edit.setState(settled(result))
  if (result?.kind === 'saved' || result?.kind === 'created') {
    // Stored by the form's Save, for which the page is read again: a row asked for while it was out goes on now.
    if (from === 'form') {
      go?.()
      return
    }
    if (!made) stored(edit, open)
    // A row its pane saved is said on the line of the last save, with its Undo (0217): said here too, it would be heard twice, a line from itself.
    edit.tell(result.kind === 'saved' && reachOf(open.session) !== undefined ? [] : told(edit, result, open), 'stored')
    go?.()
    return
  }
  if (from === 'form') return
  if (result === null || result.kind === 'invalid') {
    invalid(edit, open, result)
    return
  }
  edit.tell(told(edit, result, open, open.token === null))
}
