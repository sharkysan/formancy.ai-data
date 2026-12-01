import type { GridApi, IRowNode } from 'ag-grid-community'
import type { GridRow } from './grid-datasource.js'
import { pinnedRows } from './grid-edit.js'
import type { RowPlace } from './grid-edit.js'

/*
 * Where a record grid's rows are -- on its page, or pinned under it (0180)
 * -- and how the keyboard reaches one, on AG Grid as the page configures it
 * (grid-options.tsx); and the rows the Records grid pins under its page:
 * each record created there since the page was read, and the new record
 * the detail holds. Which rows those are is grid-edit.ts's; drawing them,
 * and finding a row wherever it is, is this.
 *
 * - **A row's index alone is the page's.** AG Grid's focus and edit calls
 *   given an index without `rowPinned` go to the page's row of that index,
 *   so a pinned row's place carries it everywhere. The page's rows are
 *   found among those drawn, never asked of the infinite row model, which
 *   makes a block for any index it is asked for (0179's CI); a pinned row
 *   by AG Grid's own pinned calls, since `getRowNode` and the page's walks
 *   never see one. AG Grid's own code is not as careful: on every focus of
 *   a pinned cell, and in its moves, it looks the row up by its index alone,
 *   as a row of the page -- past page 1, of page 1, whose block the page
 *   turn purged, so the infinite row model makes it again and asks for it,
 *   which the datasource answers asking the server nothing
 *   (grid-datasource.ts's `shows`).
 * - **A pinned row is not scrolled to.** `ensureIndexVisible` takes no
 *   `rowPinned` and would scroll the page to its row of the same index; a
 *   pinned row is drawn in view at every scroll of the page.
 * - **Page Up and Page Down on a pinned row are the page's** (`fromPinned`):
 *   AG Grid works their target out from the page's row of the pinned
 *   row's index -- page 1's, past page 1 -- and moved the keyboard to a
 *   row of page 1 that is not drawn. Page Up goes to the page's first row
 *   and Page Down to its last, in the same column. Every other key moves
 *   the keyboard as AG Grid does.
 * - **The new row's id is new for each new record's form**, so an editor
 *   open in the last one ends with it and the row is drawn anew; a record
 *   created there keeps the new row's id, so AG Grid draws it in place, an
 *   editor gone and the keyboard where it was, and is found by its token
 *   too, which no row of the page has until the page is read again, when it
 *   leaves the pinned rows.
 */

/** Where `node` is drawn, or null where it is not. */
export function placeOf(node: IRowNode<GridRow> | undefined): RowPlace | null {
  if (node?.rowIndex === null || node?.rowIndex === undefined) return null
  return { rowIndex: node.rowIndex, rowPinned: node.rowPinned === 'bottom' ? 'bottom' : null }
}

/** The page's row at `rowIndex`, among those drawn. */
const drawnAt = (grid: GridApi<GridRow>, rowIndex: number): IRowNode<GridRow> | undefined =>
  grid.getRenderedNodes().find((node) => node.rowIndex === rowIndex && node.rowPinned == null && node.data !== undefined)

/** The row drawn at `place`. */
export function nodeAt(grid: GridApi<GridRow>, place: RowPlace): IRowNode<GridRow> | undefined {
  return place.rowPinned === 'bottom' ? grid.getPinnedBottomRow<GridRow>(place.rowIndex) : drawnAt(grid, place.rowIndex)
}

/** The row pinned under the page whose id is `id` -- or, `id` a token, the record created there (0180), which keeps the new row's id. */
export function pinnedNode(grid: GridApi<GridRow>, id: string): IRowNode<GridRow> | undefined {
  let found: IRowNode<GridRow> | undefined
  grid.forEachPinnedRow<GridRow>('bottom', (node) => {
    if (node.data?.id === id || node.data?.record === id) found = node
  })
  return found
}

/** The row whose id is `id`, on the page or pinned under it. */
export function rowNode(grid: GridApi<GridRow>, id: string): IRowNode<GridRow> | undefined {
  return grid.getRowNode(id) ?? pinnedNode(grid, id)
}

/** The indexes of the page's rows drawn. */
function onPage(grid: GridApi<GridRow>): number[] {
  const first = grid.paginationGetCurrentPage() * grid.paginationGetPageSize()
  const last = first + grid.paginationGetPageSize() - 1
  return grid
    .getRenderedNodes()
    .flatMap((node) =>
      node.rowPinned == null && node.data !== undefined && node.rowIndex !== null && node.rowIndex >= first && node.rowIndex <= last ? [node.rowIndex] : [],
    )
}

/** The index of the page's first row drawn, or -1 where it draws none. */
export function firstOnPage(grid: GridApi<GridRow>): number {
  const drawn = onPage(grid)
  return drawn.length === 0 ? -1 : Math.min(...drawn)
}

/** The index of the page's last row drawn, or -1 where it draws none. */
export function lastOnPage(grid: GridApi<GridRow>): number {
  return onPage(grid).reduce((most, index) => Math.max(most, index), -1)
}

/** The keyboard on the cell of `colId` at `place`: a row of the page scrolled into view first, a pinned row in view already. */
export function focusAt(grid: GridApi<GridRow>, place: RowPlace, colId: string): void {
  if (place.rowPinned === null) grid.ensureIndexVisible(place.rowIndex)
  grid.setFocusedCell(place.rowIndex, colId, place.rowPinned ?? undefined)
}

/** Page Up or Page Down, with no Ctrl, Cmd or Alt, as AG Grid takes them. */
export function pageKey(event: KeyboardEvent): boolean {
  return (event.key === 'PageUp' || event.key === 'PageDown') && !event.ctrlKey && !event.metaKey && !event.altKey
}

/** Where Page Up or Page Down moves the keyboard from a row pinned under the page (0180): the page's first row or its last -- or nowhere, where the page draws none. The column stays. */
export function fromPinned(grid: GridApi<GridRow>, key: string): RowPlace | null {
  const to = key === 'PageUp' ? firstOnPage(grid) : lastOnPage(grid)
  return to < 0 ? null : { rowIndex: to, rowPinned: null }
}

/** The rows the Records grid pins under its page (0180), drawn on AG Grid where they change. */
export interface PinnedRows {
  /** The new record's row for the form `form` -- a session's form, by its session and generation -- minted the first time it is asked for that form. */
  newRow(form: { session: object; generation: number }): GridRow
  /** The new row's id now, or null where none is drawn. */
  newId(): string | null
  /** The records created under the page since it was read, in the order made. */
  created(): readonly GridRow[]
  /** A record created in the new row: pinned, as created, above the next. */
  add(row: GridRow): void
  /** A created record as it is stored now -- saved again, or a label asked for -- in its place. */
  replace(row: GridRow): void
  /** The page read again: the records created under it go, its sort placing them. */
  listed(): void
  /** What is pinned drawn on `grid`: the records created, then `fresh`, the new row, at most `room` rows; set only where it changed. */
  draw(grid: GridApi<GridRow>, fresh: GridRow | null, room: number): void
}

export function createPinnedRows(): PinnedRows {
  let made: GridRow[] = []
  /** The new row last minted, and the form it was minted for. */
  let minted: { session: object; generation: number; row: GridRow } | null = null
  let count = 0
  /** The ids drawn, in order, and the rows: what was set on the grid last. */
  let drawn: GridRow[] = []

  return {
    newRow(form) {
      if (minted === null || minted.session !== form.session || minted.generation !== form.generation) {
        count += 1
        minted = { ...form, row: { id: `new-${String(count)}`, record: null, version: null, answers: {}, labels: {} } }
      }
      return minted.row
    },
    newId: () => drawn.find((row) => row.record === null)?.id ?? null,
    created: () => made,
    add(row) {
      made = [...made.filter((each) => each.id !== row.id), row]
    },
    replace(row) {
      made = made.map((each) => (each.id === row.id ? row : each))
    },
    listed() {
      made = []
    },
    draw(grid, fresh, room) {
      const rows = pinnedRows(made, fresh, room)
      // Every row by its id and its data: a row whose data is the same object is drawn as it is, so an editor open in it stays.
      if (rows.length === drawn.length && rows.every((row, index) => row === drawn[index])) return
      drawn = rows
      grid.setGridOption('pinnedBottomRowData', rows)
    },
  }
}
