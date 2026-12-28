import type {
  CellDoubleClickedEvent,
  CellFocusedEvent,
  CellKeyDownEvent,
  ColDef,
  GridApi,
  GridOptions,
  RowClickedEvent,
  RowSelectedEvent,
  SuppressKeyboardEventParams,
} from 'ag-grid-community'
import { CHOOSE_COLUMN } from './choose-column.js'
import { DELETE_COLUMN } from './delete-column.js'
import type { GridRow } from './grid-datasource.js'
import type { RowPlace } from './grid-edit.js'
import { focusAt, fromPinned, pageKey } from './grid-rows.js'
import { t } from './say.js'
import type { Text } from './say.js'

/*
 * What a key or a press does on a record grid (0047), and what is said of a
 * row as the keyboard reaches it (row-voice.tsx, 0201): decided once here,
 * for every grid, and put in its options by grid-options.tsx.
 *
 * - **The page decides which row is open, not AG Grid.** Space and Enter
 *   are held from AG Grid on every cell, so its own Space never toggles a
 *   selection -- which would deselect the open row -- and the page is told
 *   of both keys and of a click instead (`asked`).
 * - **One Tab stop.** Tab and Shift+Tab leave the grid; Tab into it lands on
 *   the open record's row when it is on this page. In an editor they move
 *   among the open row's editable cells instead (use-grid-edit.ts, 0179).
 * - **An edit starts on F2 or a double click alone** (0179): on a grid
 *   that edits the open record's cells, the page is told (`edit`) and
 *   decides; AG Grid never starts one, nor ends one, on a key of its own
 *   -- an editor takes every key typed in it (cell-editors.tsx). Typing a
 *   character starts nothing, since `=` is the filter's (0133) and a screen
 *   reader's quick keys would edit by accident; Delete and Backspace clear
 *   nothing; and no key sends anything but one that leaves a row the grid
 *   edited -- an arrow to another row, Space or Enter there -- which saves
 *   that row as the form's Save does first (use-grid-edit.ts).
 * - **A row's Delete and its box take their own keys.** Space and Enter on
 *   a row's Delete press it (delete-column.tsx, 0053), in every layout,
 *   never the row's. Space on a row's box ticks it (choose-column.tsx, 0166),
 *   never the row's, so it never opens the record or deselects the open
 *   row; its Enter opens the record as any cell's does. A row with no box
 *   -- no token, or none at a version -- leaves Space to the row, which
 *   says why it cannot be opened. A press of either is the button's or the
 *   box's, never the row's.
 * - **A row pinned under the page** (0180) -- the new record, or one
 *   created there -- is told to the page by its place, since its index is
 *   the page's row's too. It has no box and no Delete, so every key on it
 *   is the row's; Tab into the grid lands on it where it is the open
 *   record's. The arrows reach it as AG Grid moves them, from the page's
 *   last row and back, and Home and End on it go to the page's first and
 *   last rows; Page Up and Page Down on it are the page's, to the page's
 *   first row and its last (grid-rows.ts's `fromPinned`), since AG Grid
 *   works them out from page 1's row of the pinned row's index.
 * - **What is said of a row** as the keyboard reaches one of its cells, or
 *   as the row it is on is opened, is what the keys do there: on a field's
 *   cell, what Space and Enter open, and that F2 edits it, in its cell or
 *   in the record's form (0179); on the box and on Delete, which take their
 *   own keys, what those do; nothing of a row that cannot be opened, of one
 *   being edited, or of one pinned under the page, which the grid's line
 *   says (0180). The page says it, in a live region of its own
 *   (row-voice.tsx): AG Grid's speaks of Space only where Space is AG
 *   Grid's (0201). `=` keeps a field's value (0133); the box and Delete
 *   hold none, so it asks nothing there.
 */

export type OpenHow = 'click' | 'space' | 'enter'

const SPACE_OR_ENTER = (key: string): boolean => key === ' ' || key === 'Enter'

/**
 * Whether Space or Enter on the cell of `colId` is a control's in it: on a
 * row's Delete its button's, and Space on its box the box's -- the browser
 * presses or ticks it (0166). A row pinned under the page has neither
 * (0180), nor has a row whose record cannot be named a box: its keys are the
 * row's.
 */
const isItsControls = (key: string, colId: string, row: GridRow | undefined, pinned: string | null | undefined): boolean =>
  pinned == null && (colId === DELETE_COLUMN || (key === ' ' && colId === CHOOSE_COLUMN && row?.record != null && row.version != null))

/** The keys AG Grid moves the keyboard by between a grid's cells. */
const MOVES: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])

/** What is said of a row: `closed`, one whose record is not the open one, and `open`, the open record's. */
interface RowWords {
  closed: Text
  open: Text
}

/** On a field's cell: what the page does with the row. */
const ROW_WORDS = {
  closed: 'Space opens this record. Enter opens it and moves to it.',
  open: 'This record is open.',
} as const satisfies RowWords

/** The same in Drill down, where Space and Enter both go down to the record (0090). */
const DRILL_ROW_WORDS = {
  closed: 'Space or Enter opens this record and moves to it.',
  open: 'This record is open. Space or Enter moves to it.',
} as const satisfies RowWords

/** On a row's box (0166), whose Space ticks it and opens nothing; Enter opens the record as on any cell. */
const CHOOSE_WORDS = {
  closed: 'Space ticks or unticks this box. Enter opens the record and moves to it.',
  open: 'This record is open. Space ticks or unticks this box.',
} as const satisfies RowWords

/** The same in Drill down, where Enter on the open record moves to it. */
const DRILL_CHOOSE_WORDS = {
  closed: 'Space ticks or unticks this box. Enter opens the record and moves to it.',
  open: 'This record is open. Space ticks or unticks this box; Enter moves to it.',
} as const satisfies RowWords

/** On a row's Delete (0053), whose Space and Enter press it, in every layout: it asks, and confirms in place. */
const DELETE_WORDS = {
  closed: 'Space or Enter asks to delete this record.',
  open: 'This record is open. Space or Enter asks to delete it.',
} as const satisfies RowWords

/** What F2 does on a field's cell, said after what Space and Enter do there (0179). */
const EDIT_WORDS = { cell: 'F2 edits it.', form: "F2 edits it in the record's form." } as const satisfies Readonly<Record<'cell' | 'form', Text>>

/** What is said of a row, `open` or `closed`, with the keyboard on the column `colId`, in Drill down or not, and whether F2 edits the cell there. */
function rowWords(row: keyof RowWords, colId: string, drilling: boolean, edits: 'cell' | 'form' | null): string {
  if (colId === CHOOSE_COLUMN) return t((drilling ? DRILL_CHOOSE_WORDS : CHOOSE_WORDS)[row])
  if (colId === DELETE_COLUMN) return t(DELETE_WORDS[row])
  const words = t((drilling ? DRILL_ROW_WORDS : ROW_WORDS)[row])
  return edits === null ? words : `${words} ${t(EDIT_WORDS[edits])}`
}

/**
 * What is said of the row the grid's focused cell is on, or '' where
 * nothing is. The row as drawn, never asked of the row model: asked for a
 * row of a page no longer shown -- the keyboard was there before a page
 * turn -- the infinite row model makes a block for it, which with one block
 * in the cache left a page turned back to listed and the page left still
 * drawn (actions.test.tsx's paging, 0179).
 */
function said(grid: GridApi<GridRow>, on: Pick<KeyCallbacks, 'drilling' | 'edits'>): string {
  const at = grid.getFocusedCell()
  if (at === null || at.rowPinned != null) return ''
  const node = grid.getRenderedNodes().find((each) => each.rowIndex === at.rowIndex && each.rowPinned == null)
  if (node?.data?.record == null) return ''
  if (grid.getEditingCells().some((cell) => cell.rowIndex === at.rowIndex && cell.rowPinned == null)) return ''
  const colId = at.column.getColId()
  return rowWords(node.isSelected() === true ? 'open' : 'closed', colId, on.drilling(), on.edits?.(node.data, colId) ?? null)
}

/** Whether the keyboard is in the grid, by the id AG Grid writes on a grid's root (`gridId`): it keeps a focused cell after the keyboard has left. */
const holdsKeyboard = (grid: GridApi<GridRow>): boolean => document.activeElement?.closest('[grid-id]')?.getAttribute('grid-id') === grid.getGridId()

/** A key that types a character -- AltGr's, which is Ctrl and Alt together, among them -- and not a shortcut with Ctrl or Cmd. */
const types = (event: KeyboardEvent): boolean => event.key.length === 1 && (!(event.ctrlKey || event.metaKey) || (event.ctrlKey && event.altKey))

/**
 * Whether AG Grid is kept from a key on a cell: not editing, Space and
 * Enter, which are the page's, F2, the page's edit (0179), and every key
 * that would start or clear an edit of AG Grid's own -- a character,
 * Delete, Backspace; editing, Tab and Enter, which an editor takes first
 * and hands to the page (cell-editors.tsx), so AG Grid never moves an edit
 * on.
 */
function kept({ event, editing }: SuppressKeyboardEventParams<GridRow>): boolean {
  if (editing) return event.key === 'Tab' || event.key === 'Enter'
  return SPACE_OR_ENTER(event.key) || event.key === 'F2' || event.key === 'Delete' || event.key === 'Backspace' || types(event)
}

/** A column of the page's own -- a row's box, or its Delete -- which takes its own keys and holds no field's value. */
const ownColumn = (colId: string): boolean => colId === CHOOSE_COLUMN || colId === DELETE_COLUMN

/** Where the row of an AG Grid event is drawn: on the page, or pinned under it (0180) -- null where it is drawn nowhere. */
const placeOfEvent = (event: { rowIndex: number | null; rowPinned?: string | null | undefined }): RowPlace | null =>
  event.rowIndex === null ? null : { rowIndex: event.rowIndex, rowPinned: event.rowPinned === 'bottom' ? 'bottom' : null }

/** What a grid's keys and presses tell the page, and ask of it. Each row by its place, since a pinned row's index is the page's row's too (0180). */
export interface KeyCallbacks {
  /** The record open in the detail, if any: read every time, never kept. */
  openToken(): string | null
  /** Where the open record's row is pinned under the page -- the new record, or one created there (0180) -- or null: read every time the keyboard comes into the grid. */
  openPinned?(): number | null
  /** A row asked for -- by a click, Space or Enter -- whether or not it has a token. */
  asked(row: GridRow | undefined, how: OpenHow, at: RowPlace | null, colId: string): void
  /** Whether the grid is shown in Drill down, where Space and Enter both go down: read every time a row is said. */
  drilling(): boolean
  /** Whether a press on a row shows its record in the grid's place (0216): a double press then edits nothing, whichever of the two the record's answer comes before. */
  turning?(): boolean
  /** `=` on a cell: its value kept as its column's condition (0133), or said where the column offers none. */
  example(row: GridRow | undefined, colId: string, at: RowPlace | null): void
  /** Where the grid edits the open record's cells (0179): whether F2 edits `row`'s cell of `colId`, in its cell or in the record's form -- read every time a row is said. */
  edits?(row: GridRow | undefined, colId: string): 'cell' | 'form' | null
  /** F2 or a double click on a cell. */
  edit?(row: GridRow | undefined, colId: string, at: RowPlace | null): void
  /** The keyboard moved to the cell of the row at `at`: leaving the open row saves it where the grid edited it. */
  moved?(at: RowPlace | null): void
  /** A key of AG Grid's own that moves the keyboard, as it is pressed, or a press on a cell: the cell reached next is the person's, which the page may speak of (0180). */
  moving?(): void
  /** What is said of the row the keyboard came to, or whose record opened or closed under it, or '' for nothing: for the page's live region (row-voice.tsx, 0201). */
  rowSaid?(words: string): void
}

/** The keys' part of a grid's options: every column's, and the grid's own. */
export interface KeyOptions {
  /** What every column's cells hold from AG Grid, and that none edits but where a field's column says so (grid-options.tsx). */
  cell: Pick<ColDef<GridRow>, 'editable' | 'suppressKeyboardEvent'>
  /** Tab into the grid and out of it, what is said of a row, what a press or a key on a row asks of the page, and how an edit starts and ends. */
  grid: Pick<
    GridOptions<GridRow>,
    | 'tabToNextCell'
    | 'tabToNextHeader'
    | 'focusGridInnerElement'
    | 'onRowClicked'
    | 'onCellKeyDown'
    | 'onCellDoubleClicked'
    | 'onCellFocused'
    | 'onRowSelected'
    | 'suppressClickEdit'
    | 'readOnlyEdit'
    | 'stopEditingWhenCellsLoseFocus'
  >
}

/** The keys' options of a grid, for its whole life: `firstColumn` is read each time, since a person moves and hides columns under them (0106). */
export function keyOptions({ firstColumn, on }: { firstColumn: () => string; on: KeyCallbacks }): KeyOptions {
  return {
    cell: {
      editable: false,
      // Space and Enter belong to the page: AG Grid's own toggle never runs. Nor does an edit of its own (0179). A key AG Grid moves
      // the keyboard by is told as it is pressed, before AG Grid says where it went, which it says before the key itself (0180).
      // Page Up and Page Down on a row pinned under the page are the page's too (`onCellKeyDown`, 0180).
      suppressKeyboardEvent: (params) => {
        if (!params.editing && params.event.type === 'keydown' && MOVES.has(params.event.key)) on.moving?.()
        // Space on a row is the page's, and the browser's too: it scrolls the list by a page. Prevented here, while the key is
        // pressed: AG Grid tells the page of a cell's key a moment after, when the list has gone (0216).
        if (!params.editing && params.event.key === ' ' && !isItsControls(' ', params.column.getColId(), params.data, params.node.rowPinned))
          params.event.preventDefault()
        return kept(params) || (!params.editing && params.node.rowPinned === 'bottom' && pageKey(params.event))
      },
    },
    grid: {
      tabToNextCell: () => false,
      tabToNextHeader: () => false,
      // An edit is the page's (0179): started by F2 or a double click, which
      // the page is told of, never by a click; and AG Grid writes nothing to
      // a row, an editor writing into the open record's engine instead. A
      // press outside the grid ends an edit, the engine keeping what was
      // typed: the form beside it is the same draft.
      suppressClickEdit: true,
      readOnlyEdit: true,
      stopEditingWhenCellsLoseFocus: true,
      onCellDoubleClicked: (event: CellDoubleClickedEvent<GridRow>) => {
        if (on.turning?.() === true) return
        if (event.event?.target instanceof Element && event.event.target.closest('button, input, select') !== null) return
        on.edit?.(event.data, event.column.getColId(), placeOfEvent(event))
      },
      onCellFocused: (event: CellFocusedEvent<GridRow>) => {
        // A press is the person's: AG Grid names it as what moved the keyboard, as it names no key of its own (0180).
        if (event.sourceEvent instanceof MouseEvent) on.moving?.()
        on.moved?.(placeOfEvent(event))
        on.rowSaid?.(said(event.api, on))
      },
      // The record opened or closed under the keyboard: said again, as the row now is. The page alone selects a row (grid-options.tsx).
      onRowSelected: (event: RowSelectedEvent<GridRow>) => {
        const at = event.api.getFocusedCell()
        if (at !== null && at.rowPinned == null && at.rowIndex === event.rowIndex && holdsKeyboard(event.api)) on.rowSaid?.(said(event.api, on))
      },
      focusGridInnerElement: (params) => {
        const token = on.openToken()
        const node = token === null ? undefined : params.api.getRowNode(token)
        if (node !== undefined && node.rowIndex !== null) {
          params.api.ensureIndexVisible(node.rowIndex)
          params.api.setFocusedCell(node.rowIndex, firstColumn())
          return true
        }
        // The open record pinned under the page -- the new record, or one created there (0180) -- whose place carries its pinning.
        const pinned = on.openPinned?.() ?? null
        if (pinned === null) return false
        params.api.setFocusedCell(pinned, firstColumn(), 'bottom')
        return true
      },
      onRowClicked: (event: RowClickedEvent<GridRow>) => {
        // A press of the row's Delete is the button's, and of its box the box's, never the row's: neither opens the record (0053, 0166).
        if (event.event?.target instanceof Element && event.event.target.closest('button, input') !== null) return
        on.asked(event.data, 'click', placeOfEvent(event), firstColumn())
      },
      onCellKeyDown: (event: CellKeyDownEvent<GridRow>) => {
        const keyboard = event.event as KeyboardEvent | null | undefined
        const key = keyboard?.key ?? ''
        const colId = event.column.getColId()
        // `=` keeps the rows with the cell's value (0133) -- not with Ctrl or
        // Cmd, which zoom, nor a plain Alt; AltGr, which some layouts type `=`
        // with, is Ctrl and Alt together. A box or a Delete holds no value.
        if (key === '=' && keyboard !== null && keyboard !== undefined && !keyboard.metaKey && keyboard.ctrlKey === keyboard.altKey) {
          if (!ownColumn(colId)) on.example(event.data, colId, placeOfEvent(event))
          return
        }
        // F2 on a cell is the page's edit (0179): a box and a Delete hold none, and it says nothing there.
        if (key === 'F2') {
          if (!ownColumn(colId)) on.edit?.(event.data, colId, placeOfEvent(event))
          return
        }
        // Page Up or Page Down on a row pinned under the page: kept from AG Grid (`suppressKeyboardEvent`), moved here (0180).
        if (event.rowPinned === 'bottom' && keyboard !== null && keyboard !== undefined && pageKey(keyboard)) {
          keyboard.preventDefault()
          const to = fromPinned(event.api, key)
          if (to !== null) focusAt(event.api, to, colId)
          return
        }
        if (!SPACE_OR_ENTER(key) || isItsControls(key, colId, event.data, event.rowPinned)) return
        on.asked(event.data, key === 'Enter' ? 'enter' : 'space', placeOfEvent(event), colId)
      },
    },
  }
}
