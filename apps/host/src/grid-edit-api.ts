import type { RefObject } from 'react'
import type { GridApi } from 'ag-grid-community'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import type { CellEditing } from './cell-editors.js'
import type { MasterOpen } from './detail.js'
import type { GridColumn, GridRow } from './grid-datasource.js'
import type { CellEdit, RowPlace } from './grid-edit.js'
import type { RendererChoice } from './prefs.js'
import type { RecordGridHandle, RowAt } from './record-grid.js'
import type { Session } from './session.js'

/*
 * What a record grid and the open record's edit in its row ask of each
 * other (0179, 0180): the grid's every callback that edits -- beside what
 * its editors ask (cell-editors.tsx) -- and what the page gives the edit.
 * The edit itself is use-grid-edit.ts's, the rules it follows
 * grid-edit.ts's; this is the contract record-grid.tsx, grid-options.tsx
 * and form-view.tsx hold it to, kept apart as what changes when one of
 * them asks something new of it.
 */

/** What a record grid asks of the open record's edit, and tells it: every grid callback that edits, beside what its editors ask (cell-editors.tsx). */
export interface GridEdit extends CellEditing {
  /** How the cell of `colId` on `row` is edited (grid-edit.ts): on the open row read from the engine, on another from the copy it would be drawn with. */
  how(row: GridRow | undefined, colId: string): CellEdit
  /** AG Grid's `editable`: the open row's cell, edited in its cell, with no save of it out and nothing holding its Save. */
  editable(row: GridRow | undefined, colId: string): boolean
  /** The row as the grid draws it: the open record's from its engine, every other as listed. */
  drawn(row: GridRow | undefined): GridRow | undefined
  /** What the row's first cell says after its value: the open row's state, or what a pinned row is (0180). */
  mark(row: GridRow | undefined): string
  /** Whether `row` is the open record's, wherever it is drawn: a pinned row's bar, which no selection draws (0180). */
  isOpen(row: GridRow | undefined): boolean
  /** The index under the page of the open record's row, where it is pinned there -- the new record, or one created there -- else null. */
  openPinned(): number | null
  /** F2 or a double click on the cell of `colId` on `row`, at `at`. */
  start(row: GridRow | undefined, colId: string, at: RowPlace | null): void
  /** A row asked for by a press, Space or Enter: `go` opens it once the open row is left -- saved first, or its save answered. */
  leave(token: string, go: () => void): void
  /** The keyboard moved to the row at `at`. */
  moved(at: RowPlace | null): void
  /** A key of AG Grid's own that moves the keyboard, or a press on a cell: the next cell reached is the person's, not the page's. */
  moving(): void
  /** A page drawn: the page read again, so the records created under it leave the pinned rows (0180). */
  listed(): void
  /** The grid's api, once it is made, and how many rows its well can pin under its page (grid-sizing.ts); null once it is gone. */
  attach(api: GridApi<GridRow> | null, room?: () => number): void
}

export interface GridEditOptions {
  client: DataClient
  formId: string
  definition: PublishedForm
  /** The form's title, which names its records: "Order 9". */
  title: string
  columns: readonly GridColumn[]
  renderer: RendererChoice
  /** Drill down, where the grid is hidden once a record opens. */
  drilling: boolean
  sessions: readonly Session[]
  openRef: RefObject<MasterOpen>
  /** The record open now: its row is drawn from the engine from the render that shows it. */
  openToken: string | null
  /** The detail holds a new record now: its row is pinned under the page from the render that shows it (0180). */
  holdsNew: boolean
  grid: RefObject<RecordGridHandle | null>
  /** The form's way to act once the page has rendered (after-render.ts). */
  after: (action: () => void) => void
  /** `token` opened as Space opens a row, through the guard, and `then` once it is open. */
  open: (token: string, at: RowAt, then: () => void) => void
  /** How many requests the person has made of the guard: a row that waits for a save goes with a later one (0223). */
  asks: () => number
  /** The record shown, as Enter shows it: in Separate views its view, in Drill down its level. */
  toRecord: () => void
  /** The grid draws a new record the detail holds as a row under its page (0180, grid-edit.ts's `offersNewRow`). */
  offersNew: boolean
  /** A new record opened from the grid through the guard, the keyboard kept there: `then` once it is drawn, `back` on Keep editing; `created`, once that record is every pane's. */
  newRow: (then: () => void, back: () => void, created?: string) => void
}
