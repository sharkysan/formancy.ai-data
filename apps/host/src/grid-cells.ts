import type { GridApi } from 'ag-grid-community'
import { parsePath } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormRecord, PublishedForm } from '@formancy/data-client'
import { CHOOSE_COLUMN } from './choose-column.js'
import { DELETE_COLUMN } from './delete-column.js'
import type { Copies } from './drawn-copies.js'
import type { OpenRecord } from './grid-answer.js'
import type { GridRow } from './grid-datasource.js'
import { cellEdit, drawnOf } from './grid-edit.js'
import type { CellEdit, DrawnField } from './grid-edit.js'

/*
 * What each cell of the Records grid is read from while a record is open
 * in its row (0179, 0180, 0181), asked by AG Grid of every cell it draws
 * and by the edit before a key or a press acts on one: how a cell is
 * edited -- in the cell, in the record's form or never -- as grid-edit.ts
 * decides it, on the open row from the engine of the session the detail
 * draws, its conditions evaluated, and on every other row from the copy it
 * would be drawn with (drawn-copies.ts); the open row drawn from that
 * engine, a lookup's label the page's or the one its cell picked; and the
 * open row's fields edited in their cells, in the order shown. Kept out of
 * use-grid-edit.ts, which decides what a key or a press does to the row,
 * as what changes when what a cell is read from does.
 */

/** What a cell reads of the open record's edit: use-grid-edit.ts's. */
export interface CellReading {
  live: () => GridApi<GridRow> | null
  opened: () => OpenRecord | null
  /** Whether `row` is the open record's, wherever it is drawn: on the page, or pinned under it (0180). */
  isOpenRow: (row: GridRow | undefined, open: OpenRecord | null) => boolean
  /** The label a lookup's cell picked for `token` of `field` (0181), if it picked one. */
  labelFor: (field: string, token: unknown) => string | undefined
  /** What the edit was given, as of now: the form as published, and whether the layout is Drill down. */
  options: () => { definition: PublishedForm; drilling: boolean }
}

/** The cells of the Records grid as the open record's edit reads them. */
export interface GridCells {
  /** How the cell of `colId` on `row` is edited (grid-edit.ts): on the open row read from the engine, on another from the copy it would be drawn with. */
  how: (row: GridRow | undefined, colId: string) => CellEdit
  /** The row as the grid draws it: the open record's from its engine, every other as listed. */
  drawnRow: (row: GridRow | undefined) => GridRow | undefined
  /** The row's fields edited in their cells, in the order their columns are shown. */
  cellsOf: (row: GridRow | undefined) => string[]
}

/** Whether two answers are the same value: answers are JSON, so their JSON is. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** The field as the engine draws it now: its conditions evaluated. */
function liveField(engine: FormEngine, field: string): DrawnField | undefined {
  if (!engine.fieldPaths().includes(field)) return undefined
  const snapshot = engine.getFieldSnapshot(parsePath(field))
  return { def: snapshot.def, disabled: snapshot.disabled, readOnly: snapshot.readOnly, visible: snapshot.visible }
}

export function createGridCells(reading: CellReading, copies: Copies): GridCells {
  const { live, opened, isOpenRow, labelFor: pickedLabel, options: now } = reading

  function how(gridRow: GridRow | undefined, colId: string): CellEdit {
    if (gridRow === undefined) return { kind: 'never', why: null }
    const field = colId === CHOOSE_COLUMN || colId === DELETE_COLUMN ? null : colId
    const open = opened()
    const isOpen = open !== null && isOpenRow(gridRow, open)
    const record: FormRecord = { record: gridRow.record, version: gridRow.version, answers: gridRow.answers as FormRecord['answers'] }
    const drawn = field === null ? undefined : isOpen ? liveField(open.engine, field) : drawnOf(copies.of(record, false), field)
    const decided = cellEdit({ definition: now().definition, row: drawnRow(gridRow) ?? gridRow, field, drawn, fresh: isOpen && open.token === null })
    // In Drill down a record opened goes down a level and the grid is hidden: its cells are the form's there.
    return now().drilling && decided.kind === 'cell' ? { kind: 'form' } : decided
  }

  function drawnRow(gridRow: GridRow | undefined): GridRow | undefined {
    const open = opened()
    if (gridRow === undefined || open === null || !isOpenRow(gridRow, open)) return gridRow
    const answers = (open.engine.value() ?? {}) as Record<string, unknown>
    // A lookup's label is the page's where its answer is the one listed, or one its cell picked (0181); else the cell shows its token until it is asked for.
    const labels: Record<string, string> = {}
    for (const key of new Set([...Object.keys(gridRow.labels), ...Object.keys(answers)])) {
      const label = same(answers[key], gridRow.answers[key]) ? gridRow.labels[key] : pickedLabel(key, answers[key])
      if (label !== undefined) labels[key] = label
    }
    return { ...gridRow, answers: { ...gridRow.answers, ...answers }, labels }
  }

  /** The open row's fields edited in their cells, in the order their columns are shown. */
  function cellsOf(gridRow: GridRow | undefined): string[] {
    const grid = live()
    if (grid === null) return []
    return grid
      .getAllDisplayedColumns()
      .map((column) => column.getColId())
      .filter((colId) => how(gridRow, colId).kind === 'cell')
  }

  return { how, drawnRow, cellsOf }
}
