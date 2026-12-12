import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import type { GridApi, IRowNode } from 'ag-grid-community'
import { parsePath } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import { fieldHeading } from '@formancy/data-client'
import type { FormRecord } from '@formancy/data-client'
import type { EditKey } from './cell-editors.js'
import { CHOOSE_COLUMN } from './choose-column.js'
import { DELETE_COLUMN } from './delete-column.js'
import { drawnCopies } from './drawn-copies.js'
import { answered } from './grid-answer.js'
import type { Answering, OpenRecord } from './grid-answer.js'
import type { GridRow } from './grid-datasource.js'
import type { GridEdit, GridEditOptions } from './grid-edit-api.js'
import { cellEdit, createdSaid, drawnOf, formAt, isHere, leaving, NEW_ROW_SAID, onwardFrom, rowMark, samePlace, SAVE_WAITED, stepFrom } from './grid-edit.js'
import type { CellEdit, DrawnField, FormAt, Onward, RowPlace, RowState } from './grid-edit.js'
import { createPinnedRows, focusAt, lastOnPage, nodeAt, placeOf, rowNode } from './grid-rows.js'
import type { Said } from './leave.js'
import { focusField, hearSaves, reachOf } from './pane-reach.js'
import type { SaveFrom } from './pane-reach.js'
import { renderersOf } from './panes.js'
import type { SaveResult, Session } from './session.js'

/*
 * The Records grid's edit of the open record in its row (0179): the open
 * row is the record's draft -- the engine of the session the detail draws,
 * the React pane's under Both (0029) -- so its cells draw that engine's
 * answers, an editor writes into it (cell-editors.tsx), and a save of the
 * row is the pane's own Save (pane-reach.ts): the same create and update
 * plan, route and outcomes. What is edited where, the row's states and
 * when it is left are grid-edit.ts's; this does them on AG Grid and the
 * page. Where the detail holds a new record, its row is pinned under the
 * page (0180, grid-rows.ts), the records created there above it.
 *
 * - **F2 or a double click** on a cell of another row leaves the open one
 *   -- saving it first where the grid edited it -- opens the record as
 *   Space does, through the guard, and edits the cell once it is read; on
 *   a cell the record's form edits, the keyboard goes to that field there,
 *   the record shown as Enter shows it. In Drill down, where the grid is
 *   hidden once a record opens, every cell is the form's. Typing a
 *   character starts nothing (grid-keys.ts).
 * - **In an editor** Tab and Shift+Tab go to the row's next and previous
 *   editable cell shown; past the last, the row is saved and, once it is,
 *   the next row drawn is edited in its first -- past the page's last, each
 *   record created under it, then the new row (0180); before the first,
 *   and on Enter, the row is saved and the edit ends, the keyboard on the
 *   cell. Escape puts the cell back and ends the edit, the row's other
 *   changes kept and its state as the editor began: a row the grid had not
 *   edited is not edited, so leaving it saves nothing the form alone typed,
 *   and a row not saved still says so.
 * - **The new row** (0180) is created by Tab past its last editable cell
 *   and by Enter, whether or not the grid typed in it, the person having
 *   asked; created, it is pinned where it was, Created, until the page is
 *   read again, and on Tab a new record is opened under it with the
 *   keyboard in its first cell, once the created one is every pane's. A
 *   create whose answer was lost holds the row, as the session holds its
 *   Save (HELD), and opens no further row.
 * - **A row is saved when it is left**, where the grid edited it since it
 *   was opened or saved and its answers still differ: the keyboard or a
 *   press moving to another row, Tab past its last cell, Enter. Focus
 *   leaving the grid saves nothing: the form beside it is the same draft.
 * - **While its save is out** the row says Saving…, its cells take no
 *   edit, F2 says the save is waited for, and the next row -- a press, F2
 *   or Space on another -- waits for the answer, and goes on only where the
 *   row saved. The form's Save of a row the grid edited is the row's save:
 *   while it is out the next row waits for it the same way, and nothing is
 *   sent beside it. The rest of the grid moves and pages. A row's state and
 *   a wait are the form's they were set in -- its session, its record and
 *   the generation of its form: a form opened again (discarded, New, Load)
 *   or the other renderer's shown starts clean, and what waited on the
 *   form before goes with it, never opened by a later save.
 * - **Saved, or not stored**, the row says what its save came to, as
 *   grid-answer.ts decides: what is stored drawn in place, no page read.
 * - **What is heard on a pinned row** is the line's: AG Grid's live region
 *   says nothing of one, so the line says what the row is and what the keys
 *   do there when the person's keyboard comes to it.
 * - **A lookup's cell** (0181) searches the source of the session the
 *   detail draws -- the open record's, never another row's -- and draws the
 *   label of an option picked there, which the page did not list, for as
 *   long as the grid is the form's.
 */

/** Whether two answers are the same value: answers are JSON, so their JSON is. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

type FormHere = FormAt<Session>

/** The open record's edit in its row of the Records grid. */
export function useGridEdit(options: GridEditOptions): GridEdit {
  const latest = useRef(options)
  latest.current = options
  const { definition, sessions, renderer, openToken, holdsNew } = options
  const edit = useMemo(() => createGridEdit(latest, drawnCopies(definition)), [definition])

  // The open row drawn from its engine as it changes: each answer typed in the form, each form opened, each save.
  useEffect(() => {
    const shown = renderersOf(renderer)[0]
    const session = sessions.find((each) => each.renderer === shown)
    if (session === undefined) return undefined
    let stop = (): void => {}
    const watch = (): void => {
      stop()
      stop = session.opened().engine.subscribe(() => edit.refresh())
      edit.refresh()
    }
    watch()
    const unwatch = session.subscribe(watch)
    const unhear = hearSaves(session, (result, from) => edit.heard(result, from))
    return () => {
      stop()
      unwatch()
      unhear()
    }
  }, [edit, sessions, renderer])
  useEffect(() => edit.refresh(), [edit, openToken, holdsNew])
  return edit
}

type Latest = RefObject<GridEditOptions>

function createGridEdit(
  latest: Latest,
  copies: ReturnType<typeof drawnCopies>,
): GridEdit & { refresh(): void; heard(result: SaveResult | null, from: SaveFrom): void } {
  let api: GridApi<GridRow> | null = null
  /** How many rows the well can pin under its page: as many as it likes until the grid says (0180). */
  let room = (): number => Number.POSITIVE_INFINITY
  const pinned = createPinnedRows()
  /** The open row's state, for the form it was set in: a form opened again -- discarded, loaded, the other renderer's shown -- starts clean. */
  let row: (FormHere & { state: RowState }) | null = null
  /** The field whose editor is open. */
  let editing: string | null = null
  /** The open row's state as the editor open now began: what Escape, which gives that cell's typing up, gives back. */
  let began: (FormHere & { state: RowState }) | null = null
  /** What waits for the open row's save to store: another row, opened -- from the form it was asked in, and only while that form is open. */
  let pending: (FormHere & { go: () => void }) | null = null
  /** The row last drawn from its engine, by its id: drawn as listed again once another is open. */
  let drawnId: string | null = null
  /** Each label a lookup's cell picked, by its field and token (0181): drawn where the row holds a token the page did not list. */
  const picked = new Map<string, string>()
  const pickedLabel = (field: string, token: unknown): string | undefined => (typeof token === 'string' ? picked.get(`${field}\n${token}`) : undefined)
  /** Whether the person moved the keyboard last -- a key of AG Grid's own, or a press -- and the pinned row whose words the line last said: said once each time the person comes to it. */
  let moving = false
  let reached: string | null = null

  const now = (): GridEditOptions => latest.current
  const live = (): GridApi<GridRow> | null => (api === null || api.isDestroyed() ? null : api)
  /** The session the detail draws: the first renderer shown, React under Both. */
  const sessionShown = (): Session | undefined => now().sessions.find((each) => each.renderer === renderersOf(now().renderer)[0])
  /** The open record, its session and its engine, while that session holds it -- or the new record, where the grid draws one (0180), and the record it created until the detail shows it. */
  function opened(): OpenRecord | null {
    const open = now().openRef.current
    const session = sessionShown()
    if (open === null || session === undefined) return null
    const held = session.state().record ?? null
    const form = session.opened()
    const at = { session, engine: form.engine, generation: form.generation }
    if (open.kind === 'record') return held === open.token ? { token: open.token, ...at } : null
    return open.kind === 'new' && now().offersNew ? { token: held, ...at } : null
  }
  /** The open record's row: on the page, or pinned under it -- the new row, or one created there. */
  function openNode(open: OpenRecord | null): IRowNode<GridRow> | undefined {
    const grid = live()
    if (grid === null || open === null) return undefined
    const id = open.token ?? pinned.newId()
    return id === null ? undefined : rowNode(grid, id)
  }
  const isOpenRow = (gridRow: GridRow | undefined, open: OpenRecord | null): boolean =>
    gridRow !== undefined && open !== null && (open.token === null ? gridRow.record === null && gridRow.id === pinned.newId() : gridRow.record === open.token)
  const stateNow = (): RowState => (isHere(row, opened()) ? row.state : { kind: 'clean' })
  const labelOf = (field: string): string => {
    const def = now().definition.form.model.fields.find((each) => each.key === field)
    return def === undefined ? field : fieldHeading(def)
  }
  const tell = (said: Said, kind: 'stored' | 'refused' | 'pending' = 'refused'): void => now().grid.current?.tell(said, kind)

  /** The keyboard put on a cell by the page, not by the person: the line says nothing of a row reached so. */
  function reachCell(grid: GridApi<GridRow>, at: RowPlace, colId: string): void {
    focusAt(grid, at, colId)
  }

  /** The rows pinned under the page drawn as they are now (0180): the records created there, and the new record's row where the detail holds one. */
  function syncPinned(): void {
    const grid = live()
    if (grid === null) return
    const open = opened()
    // The new row's create stored, and not drawn as created yet (grid-answer.ts): the row stays, and the keyboard in it, until it is.
    const creating =
      open?.token != null &&
      isHere(row, open) &&
      row.token === null &&
      row.state.kind === 'saving' &&
      !pinned.created().some((each) => each.record === open.token)
    pinned.draw(grid, open !== null && (open.token === null || creating) ? pinned.newRow(open) : null, room())
  }

  /** The open row's cells, and the row drawn from its engine before, drawn again: all but the cell in edit, whose editor holds it. */
  function refresh(): void {
    const grid = live()
    if (grid === null) return
    syncPinned()
    const id = openNode(opened())?.data?.id ?? null
    const ids = [...new Set([drawnId, id])].filter((each): each is string => each !== null)
    drawnId = id
    const rowNodes = ids.map((each) => rowNode(grid, each)).filter((node): node is IRowNode<GridRow> => node !== undefined)
    if (rowNodes.length === 0) return
    // Never a cell AG Grid has an editor open in: drawn again, its editor would go, and the keyboard with it.
    const inEdit = new Set([editing, ...grid.getEditingCells().map((cell) => cell.column?.getColId())])
    const columns = (grid.getColumns() ?? []).map((column) => column.getColId()).filter((colId) => !inEdit.has(colId))
    grid.refreshCells({ rowNodes, columns, force: true })
  }

  function setState(state: RowState): void {
    const open = opened()
    if (open === null) return
    row = { ...formAt(open), state }
    refresh()
  }

  /** The field as the engine draws it now: its conditions evaluated. */
  function liveField(engine: FormEngine, field: string): DrawnField | undefined {
    if (!engine.fieldPaths().includes(field)) return undefined
    const snapshot = engine.getFieldSnapshot(parsePath(field))
    return { def: snapshot.def, disabled: snapshot.disabled, readOnly: snapshot.readOnly, visible: snapshot.visible }
  }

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

  function editable(gridRow: GridRow | undefined, colId: string): boolean {
    const open = opened()
    if (open === null || !isOpenRow(gridRow, open)) return false
    if (stateNow().kind === 'saving' || open.session.isSaving() || open.session.held() !== undefined) return false
    return how(gridRow, colId).kind === 'cell'
  }

  /** The editor opened on the open row's cell of `field`, the keyboard in it. */
  function begin(field: string): void {
    const grid = live()
    const open = opened()
    const node = openNode(open)
    const at = placeOf(node)
    if (open === null || grid === null || node === undefined || at === null || !editable(node.data, field)) return
    // A row pinned under the page just drawn has its cells made in AG Grid's next animation frame, which then puts the keyboard on the
    // focused cell, out of an editor open in it (0180): made now, the editor keeps it.
    if (at.rowPinned !== null) grid.flushAllAnimationFrames()
    reachCell(grid, at, field)
    editing = field
    began = { ...formAt(open), state: stateNow() }
    grid.startEditingCell({ rowIndex: at.rowIndex, colKey: field, ...(at.rowPinned === null ? {} : { rowPinned: at.rowPinned }) })
  }

  /** The new record's row edited in its first editable cell, or, with none, the keyboard on its first cell (0180). */
  function beginFirst(): void {
    // Drawn first: the render that opened the record may run this before the effect that draws its row. A row drawn only now is
    // edited a render later, once AG Grid has drawn its cells: begun before, AG Grid puts the keyboard on the cell when it draws it,
    // and the editor, open, has none (measured in jsdom on 2026-11-29).
    const before = pinned.newId()
    refresh()
    if (pinned.newId() !== before) {
      now().after(beginFirst)
      return
    }
    const grid = live()
    const open = opened()
    const node = openNode(open)
    const at = placeOf(node)
    if (grid === null || open?.token !== null || node === undefined || at === null) return
    const first = cellsOf(node.data)[0]
    if (first !== undefined) begin(first)
    else reachCell(grid, at, grid.getAllDisplayedColumns()[0]?.getColId() ?? '')
  }

  /** The edit ended and the keyboard on its cell. */
  function end(at: RowPlace, field: string, cancel: boolean): void {
    const grid = live()
    if (grid === null) return
    grid.stopEditing(cancel)
    reachCell(grid, at, field)
  }

  /** The keyboard on `field` in the record's form, the record shown as Enter shows it. */
  function toField(field: string): void {
    const open = opened()
    if (open === null) return
    now().toRecord()
    const reach = reachOf(open.session)
    now().after(() => (reach === undefined ? focusField(open.engine, field) : reach.goTo(field)))
  }

  /** The open row saved, as its pane's Save saves it; `then` once it stored. */
  async function save(then?: () => void): Promise<void> {
    const open = opened()
    if (open === null) return
    pending = then === undefined ? null : { ...formAt(open), go: then }
    setState({ kind: 'saving' })
    tell(open.token === null ? ['Creating the new record…'] : [`Saving ${now().title} `, { code: open.token }, '…'], 'pending')
    const reach = reachOf(open.session)
    if (reach !== undefined) {
      // The pane tells `heard` its answer, as it tells every save it answers.
      await reach.save()
      return
    }
    // No pane draws the session -- its renderer is not shown -- so the grid alone says what the save came to.
    const submitted = open.engine.submit()
    heard(await open.session.save(submitted.ok ? { ok: true, data: open.engine.value() } : { ok: false }), 'grid')
  }

  /** What an answer reads of this edit, and does through it (grid-answer.ts). */
  const answering: Answering = {
    live,
    opened,
    openNode,
    pinned,
    syncPinned,
    state: () => (isHere(row, opened()) ? row : null),
    setState,
    waiting(open, take) {
      if (!isHere(pending, open)) pending = null
      if (!take) return undefined
      const go = pending?.go
      pending = null
      return go
    },
    tell,
    begin,
    cellsOf,
    labelOf,
    labelFor: pickedLabel,
    options: now,
  }

  /** A save of the open record a pane answered, from its Save or from the grid (grid-answer.ts). */
  function heard(result: SaveResult | null, from: SaveFrom): void {
    answered(answering, result, from)
  }

  /** An answer of an editor's, into the engine: the row edited where it changed one. */
  function put(field: string, value: unknown): void {
    const open = opened()
    if (open === null) return
    const before = (open.engine.value() as Record<string, unknown> | undefined)?.[field]
    open.engine.setValue(parsePath(field), value)
    if (!same(before, value) && stateNow().kind !== 'saving') setState({ kind: 'edited' })
  }

  /** Where Tab past the last cell of the row at `at` goes on to (grid-edit.ts's `onwardFrom`), on this grid. */
  function onward(at: RowPlace): Onward {
    const grid = live()
    if (grid === null) return { kind: 'end' }
    const created = grid.getPinnedBottomRowCount() - (pinned.newId() === null ? 0 : 1)
    return onwardFrom(at, { last: lastOnPage(grid), created, offersNew: now().offersNew })
  }

  /** The row at `at` edited in its first editable cell -- as the copy it would be drawn with says, its engine deciding once it is read -- or, with none, the keyboard on its cell of `field`. */
  function toRow(at: RowPlace, field: string): void {
    const grid = live()
    const target = grid === null ? undefined : nodeAt(grid, at)
    if (grid === null || target?.data === undefined) return
    const first = cellsOf(target.data)[0]
    if (first === undefined) reachCell(grid, at, field)
    else start(target.data, first, at)
  }

  /** A new record opened under the page (0180), its row edited in its first cell; `fresh`, after the one this row created, once that is every pane's. */
  function toNewRow(at: RowPlace, field: string, fresh: boolean): void {
    const made = fresh ? (opened()?.token ?? undefined) : undefined
    now().newRow(
      beginFirst,
      () => {
        const grid = live()
        if (grid !== null) reachCell(grid, at, field)
      },
      made ?? undefined,
    )
  }

  function leave(token: string, go: () => void): void {
    const open = opened()
    if (open === null || token === open.token) {
      go()
      return
    }
    const decision = leaving(stateNow(), open.session.changed(), open.session.isSaving())
    if (decision === 'go') go()
    else if (decision === 'wait') pending = { ...formAt(open), go }
    else void save(go)
  }

  function start(gridRow: GridRow | undefined, colId: string, at: RowPlace | null): void {
    if (gridRow === undefined || at === null) return
    const decided = how(gridRow, colId)
    if (decided.kind === 'never') {
      if (decided.why !== null) tell([decided.why])
      return
    }
    const open = opened()
    if (open === null || !isOpenRow(gridRow, open)) {
      const token = gridRow.record
      if (token === null) return
      // Another row: the open one left, this record opened as Space opens it, and then edited -- or said why not, as its engine draws it.
      const listed = gridRow.version
      leave(token, () =>
        now().open(token, { ...at, colId }, () => {
          const grid = live()
          const node = grid === null ? undefined : rowNode(grid, token)
          if (node?.data === undefined) return
          const read = opened()
          if (read !== null && read.session.state().version !== listed)
            tell([`Opened ${now().title} `, { code: token }, ' as it is stored now: it changed since this page listed it.'], 'pending')
          start(node.data, colId, placeOf(node))
        }),
      )
      return
    }
    if (stateNow().kind === 'saving' || open.session.isSaving()) {
      tell([SAVE_WAITED])
      return
    }
    const held = open.session.held()
    if (held !== undefined) {
      tell([held])
      return
    }
    if (decided.kind === 'form') {
      if (decided.why !== undefined) tell([decided.why], 'pending')
      toField(colId)
    } else begin(colId)
  }

  function key(field: string, pressed: EditKey): void {
    const open = opened()
    const node = openNode(open)
    const at = placeOf(node)
    if (open === null || node === undefined || at === null) return
    const fresh = open.token === null
    const leaves = (): boolean => leaving(stateNow(), open.session.changed(), open.session.isSaving()) === 'save'
    if (pressed === 'cancel') {
      // The cell's typing given up, and the row's state with it: a row the grid had not edited is not, and one not saved still says so.
      if (isHere(began, open) && stateNow().kind !== 'saving') setState(began.state)
      return end(at, field, true)
    }
    if (pressed === 'end') {
      end(at, field, false)
      // Enter on the new row creates it, whether or not the grid typed in it: the person asked for it (0180).
      if (fresh || leaves()) void save()
      return
    }
    const step = stepFrom(cellsOf(node.data), field, pressed === 'back')
    if (step.kind === 'cell') {
      live()?.stopEditing()
      begin(step.field)
      return
    }
    end(at, field, false)
    // Past the last cell, the next row drawn in its first editable cell, or a new record's row (0180); before the first, nowhere.
    const next: Onward = pressed === 'next' ? onward(at) : { kind: 'end' }
    const go = next.kind === 'row' ? (): void => toRow(next.place, field) : next.kind === 'new' ? (): void => toNewRow(at, field, fresh) : undefined
    // Tab past the new row's last cell creates it, as Enter does.
    if ((fresh && pressed === 'next') || leaves()) void save(go)
    else go?.()
  }

  /** The keyboard come to the row at `at`: on a pinned row the person came to, the line says what it is, since AG Grid's live region does not (0180). */
  function words(at: RowPlace): void {
    const grid = live()
    const data = grid === null || at.rowPinned !== 'bottom' ? undefined : nodeAt(grid, at)?.data
    // The person's, where a key of AG Grid's own or a press came before it, as AG Grid says them, in order; else the page put it there.
    const person = moving
    moving = false
    const id = data?.id ?? null
    if (id === reached) return
    reached = id
    if (data === undefined || !person) return
    tell(data.record === null ? [NEW_ROW_SAID] : createdSaid(now().title, data.record), 'pending')
  }

  return {
    refresh,
    heard,
    how,
    editable,
    drawn: drawnRow,
    mark(gridRow) {
      if (gridRow === undefined) return ''
      const state = isOpenRow(gridRow, opened()) ? stateNow() : null
      const pinnedAs =
        gridRow.record === null ? (gridRow.id === pinned.newId() ? 'new' : null) : pinned.created().some((each) => each.id === gridRow.id) ? 'created' : null
      return rowMark(pinnedAs ?? 'listed', gridRow.record, state)
    },
    isOpen: (gridRow) => isOpenRow(gridRow, opened()),
    openPinned() {
      const node = openNode(opened())
      return node?.rowPinned === 'bottom' ? (node.rowIndex ?? null) : null
    },
    start,
    leave,
    key,
    moved(at) {
      if (at === null) return
      words(at)
      const open = opened()
      const here = placeOf(openNode(open))
      if (open === null || here === null || samePlace(here, at)) return
      // The form's Save out is the row's save: its answer is the row's, and nothing is sent beside it.
      if (leaving(stateNow(), open.session.changed(), open.session.isSaving()) === 'save') void save()
    },
    moving() {
      moving = true
    },
    listed() {
      pinned.listed()
      syncPinned()
    },
    attach(made, fits) {
      api = made
      if (fits !== undefined) room = fits
      refresh()
    },
    engine: () => opened()?.engine ?? null,
    editorFor(field) {
      const open = opened()
      const decided = open === null ? undefined : how(openNode(open)?.data, field)
      return decided?.kind === 'cell' ? decided.editor : null
    },
    nameOf(field) {
      const token = opened()?.token ?? null
      return `${labelOf(field)}, ${token === null ? 'new record' : `${now().title} ${token}`}`
    },
    put,
    closed(field) {
      // An editor gone after the next was opened in the same cell -- Tab back, an invalid save's -- leaves that one be.
      if (
        live()
          ?.getEditingCells()
          .some((cell) => cell.column?.getColId() === field) === true
      )
        return
      if (editing === field) editing = null
      refresh()
    },
    sourceOf(field) {
      const name = now().definition.form.model.fields.find((each) => each.key === field)?.optionsSource
      return name === undefined ? undefined : opened()?.session.sources[name]
    },
    shown: (field) => drawnRow(openNode(opened())?.data)?.labels[field] ?? null,
    pick(field, value, label) {
      // A label the cell does not know is none: the row asks for it on its save, as for a lookup changed in the form.
      if (label !== undefined) picked.set(`${field}\n${value}`, label)
      put(field, value)
    },
    say: (said) => tell([said]),
  }
}
