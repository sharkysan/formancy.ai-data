import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { LIST_PAGE_SIZE, recordKey } from '@formancy/data-client'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { MOVED_UP } from './grid-datasource.js'
import { CHECK_IT, HELD_ROW, NEW_MARK, NEW_ROW_SAID } from './grid-edit.js'
import { HELD } from './session.js'
import { focusedName } from './test-accessible.js'
import { openColumns, showBox } from './test-columns.js'
import {
  chooseForm,
  chooseRenderer,
  control,
  dataRows,
  gridSection,
  gridStatus,
  mount,
  newRecord,
  pinnedRows,
  RENDERERS,
  searchFor,
  searchRecords,
  signIn,
  stamp,
  tokenOf,
  unknownNotice,
  unsavedNotice,
} from './test-host.js'
import type { RendererName, User } from './test-host.js'
import { losingWrites } from './test-network.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * The new record as a row pinned under the Records grid's page (0180),
 * against the real server on both engines: drawn wherever the detail holds
 * a new record -- New record, Duplicate record's copy (0107) -- its cells
 * the create copy's with their starting defaults (0122, 0149), or the
 * copy's answers -- a field written on create only edited there, and never
 * on a saved record's row; Tab past the page's last row opening one, and
 * Tab past its last editable cell creating it, the record pinned where it
 * was, Created, and the next new row opened with the keyboard in its first
 * cell, so entry goes on row after row, until the page is read again;
 * Enter creating it and ending the edit; both creating it whether or not
 * the grid typed in it; a record created there with no box, no Delete and
 * no value for `=`; a required field the grid does not show named on the
 * line as the record's form's; a create whose answer was lost holding the
 * row, as the session holds its Save, with no further row opened; the
 * arrows reaching the row, the line saying what it is; in Drill down a
 * click and Space on it going down to the record (0090); and no new row
 * where a together child requires rows of a new record (0155).
 *
 * Found by role and accessible name. The reads the accessibility tree
 * cannot answer, said where they are made: a row pinned under the page by
 * the `row-index` AG Grid writes on it (test-host.tsx's `pinnedRows`), and
 * which new row it is by the `row-id` it writes from the row's id, a cell
 * by its `col-id`, and a row of the page by its Id cell's text, since the
 * tree names a cell by its value alone and a row by its cells' text.
 * What jsdom cannot see is the browser gate's (scripts/browser/editing.mjs):
 * the row drawn below the page's last row inside the well, ArrowDown
 * keeping its column, Tab from the row leaving the grid in one stop and
 * Shift+Tab coming back onto it, and the contrast of its text.
 */

let plane: Plane

beforeAll(async () => {
  // `bulk` draws the removable records' boxes (0174), which a record created under the page goes without.
  plane = await startPlane({ deletes: true, bulk: ['removable'], versions: true, saves: true })
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  // The address holds the layout (0090): Drill down chosen in one case would open the next in it.
  window.history.replaceState(null, '', '/')
})

const ARRIVES = { timeout: 15_000 }
const records = (): HTMLElement => within(gridSection('Records')).getByRole('grid', { name: 'Records' })
const keyOf = (token: string): string => token.slice(token.indexOf(':') + 1)
/** What the Records grid's line says. */
const line = (): string => gridStatus('Records')?.textContent ?? ''

/** A cell of `row` by the `col-id` AG Grid writes on it: a DOM read, said above. */
function colOf(row: HTMLElement | undefined, colId: string): HTMLElement {
  const cell =
    row === undefined
      ? undefined
      : within(row)
          .queryAllByRole('gridcell')
          .find((each) => each.getAttribute('col-id') === colId)
  if (cell === undefined) throw new Error(`no ${colId} cell`)
  return cell
}

/** The cell of `colId` in the row pinned at `index` under the page; the last, the new row, where `index` is omitted. */
function pinnedCell(colId: string, index?: number): HTMLElement {
  const pinned = pinnedRows(records())
  return colOf(pinned[index ?? pinned.length - 1], colId)
}

/** The cell of `colId` in the page's row whose Id says `token`'s key. */
function pageCell(token: string, colId: string): HTMLElement {
  return colOf(
    dataRows(records()).find((row) => (colOf(row, 'id').textContent ?? '').startsWith(keyOf(token))),
    colId,
  )
}

/** The answers of every create the page sent for `formId` since the `from`-th request. */
const creates = (formId: string, from: number): number =>
  plane.sent.slice(from).filter((request) => request.method === 'POST' && request.path === `/v1/forms/${formId}/records/create`).length

/** `count` removable records of tenant 1's, noted `note`, made beside the page: their tokens, in key order. */
async function removables(engine: Engine, note: string, count = 1): Promise<string[]> {
  const made: string[] = []
  for (let n = 0; n < count; n += 1) {
    const created = await plane.clerk.create(engine.removable, { note })
    if (!created.ok || created.value.record === null) throw new Error('a removable record was not created')
    made.push(created.value.record)
  }
  return made
}

/** A fresh order of tenant 1's noted `notes`, made beside the page. */
async function freshOrder(engine: Engine, notes: string): Promise<string> {
  const definition = await plane.clerk.form(engine.formId)
  if (!definition.ok) throw new Error(definition.message)
  const source = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(engine.formId, source, { operation: 'create', search: 'Muster' })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error('no customer to order for')
  const created = await plane.clerk.create(engine.formId, {
    customer: found.value.rows[0].token,
    order_date: EDGES.orderDate,
    status: 'placed',
    amount: '1',
    notes,
  })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return created.value.record
}

/** The page through `fetch`, signed in as tenant 1's clerk, `formId` chosen in `renderer`, and -- given `words` -- its Records searched until they list `tokens`. */
async function onForm(formId: string, renderer: RendererName, words?: string, tokens: readonly string[] = [], fetch = plane.fetch): Promise<User> {
  const user = mount(fetch)
  await signIn(user, TOKENS.clerk)
  await chooseForm(user, formId)
  await chooseRenderer(user, renderer)
  if (words !== undefined) await searchRecords(user, words, tokens.map(keyOf))
  return user
}

/** New record pressed, and the detail holding it. */
async function startNew(user: User): Promise<void> {
  await newRecord(user)
  await screen.findByRole('heading', { level: 3, name: 'New record' }, ARRIVES)
}

/** F2 on `cell`, and the keyboard in the editor named `name`. */
async function edit(user: User, cell: HTMLElement, name: string): Promise<void> {
  cell.focus()
  await user.keyboard('{F2}')
  await waitFor(() => expect(focusedName()).toBe(name), ARRIVES)
}

/** What the line says once a create of `title` other than `before` is stored: its token, from the key it says (0218). */
async function createdOf(title: string, before?: string): Promise<string> {
  const pattern = new RegExp(`^Created ${title} (\\d+)\\.$`)
  return waitFor(() => {
    const key = pattern.exec(line())?.[1]
    if (key === undefined || tokenOf(key) === before) throw new Error(`the line says "${line()}"`)
    return tokenOf(key)
  }, ARRIVES)
}

/** What the database holds for `token`, read by the clerk beside the page. */
async function stored(formId: string, token: string): Promise<Record<string, unknown>> {
  const read = await plane.clerk.read(formId, token)
  if (!read.ok) throw new Error(read.message)
  return read.value.answers
}

/** The Note of the removable record's form in React, the detail's. */
const noteInForm = (): HTMLInputElement =>
  within(screen.getByRole('form', { name: 'Removable, React' })).getByLabelText<HTMLInputElement>('Note', { exact: true })

/**
 * AG Grid's animation frames run, React's work with them: AG Grid draws a
 * pinned row's cells in its frames (use-grid-edit.ts's `begin`), so a row
 * the grid draws a frame or two after the render that holds the new record
 * is drawn by the time this returns, and a read of no row after it is not
 * a read made before the grid drew anything.
 */
async function framesRun(): Promise<void> {
  for (let frame = 0; frame < 3; frame += 1) await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
}

describe.each(ENGINES)('the new record as a row under the page on $engine', (engine: Engine) => {
  // Wherever the detail holds a new record, the grid draws it pinned under
  // the page, its cells the create copy's with their starting defaults --
  // Status at draft (0149) -- and what a cell types is the form's too,
  // since the row is its draft. Without the row a new record had no place
  // in the grid; drawn with the update's copy, its defaults and the fields
  // a create alone takes would be missing.
  test.each(RENDERERS)('in %s, New record draws a row under the page, its defaults drawn and its cells the form’s draft', async (renderer) => {
    const notes = stamp('fresh')
    const token = await freshOrder(engine, notes)
    const user = await onForm(engine.formId, renderer, notes, [token])
    expect(pinnedRows(records())).toEqual([])
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    expect(pinnedCell('id').textContent).toBe(NEW_MARK)
    await waitFor(() => expect(pinnedCell('status').textContent).toBe('draft'), ARRIVES)
    expect(dataRows(records())).toHaveLength(1)
    await edit(user, pinnedCell('group'), 'Group, new record')
    await user.keyboard('Pinned')
    await waitFor(() => expect(control(renderer, 'Group').value).toBe('Pinned'), ARRIVES)
  })

  // Duplicate record opens the detail on a copy of the open record as a
  // new record (0107), so the grid draws the copy as the new row, its cells
  // the copy's answers -- its notes, and its status placed where a new
  // record starts at draft. Without the row the copy would have no place in
  // the grid; drawn empty, the row would be a second draft beside the
  // copy the form holds.
  test('Duplicate record draws its copy as the row under the page, its cells the copy’s answers', async () => {
    const notes = stamp('copy')
    const token = await freshOrder(engine, notes)
    const user = await onForm(engine.formId, 'React', notes, [token])
    await user.click(pageCell(token, 'id'))
    await screen.findByRole('heading', { level: 3, name: `Order ${recordKey(token)}` }, ARRIVES)
    expect(pinnedRows(records())).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Duplicate record' }))
    await screen.findByRole('heading', { level: 3, name: 'New record' }, ARRIVES)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    expect(pinnedCell('id').textContent).toBe(NEW_MARK)
    await waitFor(
      () => expect({ notes: pinnedCell('notes').textContent, status: pinnedCell('status').textContent }).toEqual({ notes, status: 'placed' }),
      ARRIVES,
    )
    expect(dataRows(records())).toHaveLength(1)
  })

  // A price's product and start are written on create only (0122): the new
  // row edits them in its cells, its typing the form's -- drawn with the
  // update's copy, as a saved price is, both would be refused there. That
  // a saved price's row refuses them is grid-edit.test.ts's, read from the
  // same copies.
  test('a field written on create only is edited in the new row', async () => {
    const user = await onForm(engine.price, 'React')
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    await edit(user, pinnedCell('product_no'), 'Product no, new record')
    await user.keyboard('4242')
    await user.keyboard('{Tab}')
    await waitFor(() => expect(focusedName()).toBe('Valid from, new record'), ARRIVES)
    const product = within(screen.getByRole('form', { name: 'Price, React' })).getByLabelText<HTMLInputElement>('Product no', { exact: true })
    await waitFor(() => expect(product.value).toBe('4242'), ARRIVES)
  })

  // A required field the grid does not show -- Order date hidden in
  // Columns -- is named on the line as the form's to fix, and nothing is
  // sent: a create the engine refuses would otherwise leave the person
  // looking for a cell that is not there. Customer, a lookup edited in its
  // cell (0181), is the cell to fix, its combobox taking the keyboard.
  test('a required field the grid does not show is named on the line as the record’s form’s, and nothing is sent', async () => {
    const user = await onForm(engine.formId, 'React')
    await openColumns(user, 'Records')
    await user.click(showBox('Records', 'Order date'))
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    await edit(user, pinnedCell('amount'), 'Amount, new record')
    await user.keyboard('3')
    const before = plane.sent.length
    await user.keyboard('{Enter}')
    await waitFor(() => expect(line()).toBe("Not saved: Customer is to fix, and Order date in the record's form."), ARRIVES)
    await waitFor(() => expect(focusedName()).toBe('Customer, new record'), ARRIVES)
    expect(pinnedCell('id').textContent).toBe('Not saved')
    expect(creates(engine.formId, before)).toBe(0)
  })

  // Entry row after row: Tab past the page's last row saves it and opens a
  // new record under the page, the keyboard in its first editable cell;
  // Tab past that row's last cell creates it, pins it where it was,
  // Created and its key, and opens the next; Enter creates the last and
  // ends the edit, the keyboard on its cell. The created rows stay until
  // the page is read again, which lists them. Without the next row the
  // entry would stop at each record; without the Created rows a person
  // could not see what they had made.
  test('Tab past the page’s last row opens a new record, Tab past its last cell creates it and opens the next, and Enter creates the last', async () => {
    const note = stamp('entry')
    const [listed] = (await removables(engine, note)) as [string]
    // Searched for all but the note's last letter: the search for the whole of it, at the end, is a new list, which a search for the same words would not be.
    const user = await onForm(engine.removable, 'React', note.slice(0, -1), [listed])
    await user.click(pageCell(listed, 'id'))
    await screen.findByRole('heading', { level: 3, name: `Removable ${recordKey(listed)}` }, ARRIVES)
    await edit(user, pageCell(listed, 'note'), `Note, Removable ${recordKey(listed)}`)
    await user.keyboard(`{Control>}a{/Control}{Backspace}${note} listed`)
    await user.keyboard('{Tab}')
    await waitFor(() => expect(focusedName()).toBe('Note, new record'), ARRIVES)
    expect((await stored(engine.removable, listed))['note']).toBe(`${note} listed`)

    await user.keyboard(`${note} first`)
    await user.keyboard('{Tab}')
    const first = await createdOf('Removable')
    await waitFor(() => expect(focusedName()).toBe('Note, new record'), ARRIVES)
    // The page put the keyboard in the next row, so the line still says what was created, not what the row is.
    expect(line()).toBe(`Created Removable ${recordKey(first)}.`)
    expect(pinnedRows(records())).toHaveLength(2)
    expect(pinnedCell('id', 0).textContent).toBe(`${keyOf(first)}Created ${recordKey(first)}`)

    await user.keyboard(`${note} second`)
    await user.keyboard('{Enter}')
    const second = await createdOf('Removable', first)
    await screen.findByRole('heading', { level: 3, name: `Removable ${recordKey(second)}` }, ARRIVES)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(2), ARRIVES)
    expect(pinnedCell('id', 1).textContent).toBe(`${keyOf(second)}Created ${recordKey(second)}`)
    await waitFor(() => expect(document.activeElement).toBe(pinnedCell('note', 1)), ARRIVES)
    expect([(await stored(engine.removable, first))['note'], (await stored(engine.removable, second))['note']]).toEqual([`${note} first`, `${note} second`])

    // The page read again: the records created under it are listed, and leave the pinned rows.
    await searchRecords(user, note, [listed, first, second].map(keyOf))
    expect(pinnedRows(records())).toEqual([])
  })

  // The new row is created when it is left by Tab past its last cell or by
  // Enter, whether or not the grid typed in it: the person asked for it,
  // and its answers may be the form's. Saved only where the grid edited it,
  // as a saved row is (0179), a note typed in the record's form would be
  // left: Tab would ask about it as New record does, and Enter would end
  // the edit and create nothing.
  test('Tab past the new row’s last cell and Enter create it, whether or not the grid typed in it', async () => {
    const note = stamp('untyped')
    const user = await onForm(engine.removable, 'React')
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    const before = plane.sent.length
    await user.type(noteInForm(), `${note} first`)
    await edit(user, pinnedCell('note'), 'Note, new record')
    await user.keyboard('{Tab}')
    const first = await createdOf('Removable')
    await waitFor(() => expect(focusedName()).toBe('Note, new record'), ARRIVES)

    await user.type(noteInForm(), `${note} second`)
    await edit(user, pinnedCell('note'), 'Note, new record')
    await user.keyboard('{Enter}')
    const second = await createdOf('Removable', first)
    expect(unsavedNotice()).toBeNull()
    expect(creates(engine.removable, before)).toBe(2)
    expect([(await stored(engine.removable, first))['note'], (await stored(engine.removable, second))['note']]).toEqual([`${note} first`, `${note} second`])
  })

  // A record created under the page is of no page: no box to choose it
  // with (0166, 0174) and no Delete (0053) -- its record is deleted from the
  // detail it is open in -- and `=` keeps none of its values, since a
  // condition of the list it is not in would hide the rows the person came
  // for. It has a token and a version, so without the rule both would be
  // drawn on it, as they are on the page's row above.
  test('a record created under the page has no box and no Delete, and `=` keeps none of its values', async () => {
    const note = stamp('own')
    const [listed] = (await removables(engine, note)) as [string]
    const user = await onForm(engine.removable, 'React', note, [listed])
    expect(within(records()).getByRole('button', { name: `Delete Removable ${recordKey(listed)}` })).toBeTruthy()
    expect(within(records()).getByRole('checkbox', { name: `Choose Removable ${recordKey(listed)}` })).toBeTruthy()
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    await edit(user, pinnedCell('note'), 'Note, new record')
    await user.keyboard(`${note} made`)
    await user.keyboard('{Enter}')
    const made = await createdOf('Removable')
    await screen.findByRole('heading', { level: 3, name: `Removable ${recordKey(made)}` }, ARRIVES)
    const lists = plane.sent.length
    pinnedCell('note').focus()
    await user.keyboard('=')
    await waitFor(() => expect(line()).toBe("= keeps a value of the page's rows; this row is under the page."), ARRIVES)
    // Read after the line's answer, a render the Created row's cells were drawn before.
    const row = pinnedRows(records())[0] as HTMLElement
    expect(pinnedCell('id').textContent).toBe(`${keyOf(made)}Created ${recordKey(made)}`)
    expect(within(row).queryByRole('button', { name: `Delete Removable ${recordKey(made)}` })).toBeNull()
    expect(within(row).queryByRole('checkbox', { name: `Choose Removable ${recordKey(made)}` })).toBeNull()
    expect(plane.sent.slice(lists).filter((request) => request.path.endsWith('/records/list'))).toEqual([])
    expect(dataRows(records())).toHaveLength(1)
  })

  // A create whose answer was lost may have made the record (0031): the
  // row says so and stays the new row, the line says to check it and that
  // no new row opens until then, and F2 on it says the session's HELD --
  // a second create from the row would be a second record. The Tab that
  // created it goes no further: gone on, it would open a new record, which
  // the page's question about the lost create would stand in front of.
  test('a create whose answer was lost holds its row, and opens no further one', async () => {
    const note = stamp('lost')
    const losing = losingWrites(plane.fetch, { when: 'after' })
    const user = await onForm(engine.removable, 'React', undefined, [], losing.fetch)
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    const drawn = pinnedRows(records())[0]?.getAttribute('row-id')
    await edit(user, pinnedCell('note'), 'Note, new record')
    await user.keyboard(note)
    await user.keyboard('{Tab}')
    await waitFor(() => expect(pinnedCell('id').textContent).toBe('May have been saved'), ARRIVES)
    expect(line().endsWith(`${CHECK_IT} ${HELD_ROW}`)).toBe(true)
    expect(pinnedRows(records())).toHaveLength(1)
    expect(unknownNotice('React')).not.toBeNull()
    expect(unsavedNotice()).toBeNull()
    const before = plane.sent.length
    pinnedCell('note').focus()
    await user.keyboard('{F2}')
    await waitFor(() => expect(line()).toBe(HELD), ARRIVES)
    expect(screen.queryByRole('textbox', { name: 'Note, new record' })).toBeNull()
    expect(creates(engine.removable, before)).toBe(0)
    // Read once F2 was answered, a render after any the Tab could have gone on to: still the row first drawn, and nothing asked.
    expect(unsavedNotice()).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'New record' })).toBeTruthy()
    expect(pinnedRows(records())[0]?.getAttribute('row-id')).toBe(drawn)
  })

  // The arrows reach the new row from the page's last row and go back, as
  // AG Grid moves them, and the line says what the row is and what the
  // keys do there: AG Grid's live region says nothing of a pinned row, so
  // without it the row would be heard as its cells alone.
  test('the arrows reach the new row from the page’s last row, and the line says what it is', async () => {
    const note = stamp('arrows')
    const [listed] = (await removables(engine, note)) as [string]
    const user = await onForm(engine.removable, 'React', note, [listed])
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    pageCell(listed, 'note').focus()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(document.activeElement).toBe(pinnedCell('note')), ARRIVES)
    await waitFor(() => expect(line()).toBe(NEW_ROW_SAID), ARRIVES)
    await user.keyboard('{ArrowUp}')
    await waitFor(() => expect(document.activeElement).toBe(pageCell(listed, 'note')), ARRIVES)
  })

  // On a page after the first, the keyboard reaching the new row -- by
  // ArrowDown from the page's last row, along it by the arrows and Ctrl and
  // an arrow, and by a press -- asks the server for nothing, and Page Up and
  // Page Down from it go to the page's first and last rows. AG Grid looks a
  // pinned row up by its index alone as a row of the page, on every focus
  // of one and in its moves: past page 1 that is a row of page 1, whose
  // block the page turn left out of the cache, and the server was asked for
  // page 1, which the grid took for its page read again -- the line and the
  // pager on rows 1-50 over page 2's rows. Page Down went to a row of page
  // 1 that is not drawn. And Previous page then draws page 1 from its
  // answer: AG Grid holds the block it made of page 1 meanwhile, and would
  // draw that, empty, without asking for it.
  test('on a later page, the keyboard on the new row asks for no list, and Previous page draws page 1', async () => {
    const notes = stamp('later')
    await plane.db.insertOrders(engine.connection, LIST_PAGE_SIZE + 3, notes)
    const user = await onForm(engine.formId, 'React')
    await searchFor(user, notes)
    const first = `Rows 1–${String(LIST_PAGE_SIZE)} of ${String(LIST_PAGE_SIZE + 3)}.`
    await waitFor(() => expect(line()).toBe(first), ARRIVES)
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(line()).toBe(`Rows ${String(LIST_PAGE_SIZE + 1)}–${String(LIST_PAGE_SIZE + 3)} of ${String(LIST_PAGE_SIZE + 3)}.`), ARRIVES)
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    const from = plane.sent.length
    /** The lists the page asked for since the new row was drawn, by the row each continues after. */
    const lists = (): unknown[] =>
      plane.sent
        .slice(from)
        .filter((request) => request.path === `/v1/forms/${engine.formId}/records/list`)
        .map((request) => (JSON.parse(request.body ?? '{}') as { after?: unknown }).after)
    /** `act` done, AG Grid's frames run and a moment for a request: none asked, and the keyboard on `cell`, or, given a test, on the new row's cell it passes. */
    const settles = async (what: string, act: () => Promise<void>, cell: HTMLElement | ((at: HTMLElement) => boolean)): Promise<void> => {
      await act()
      await framesRun()
      await new Promise((resolve) => setTimeout(resolve, 100))
      const at = document.activeElement as HTMLElement
      const on = typeof cell === 'function' ? at.closest('[role="row"]') === pinnedRows(records())[0] && cell(at) : at === cell
      expect({ what, lists: lists(), on }).toEqual({ what, lists: [], on: true })
    }
    const press = (keys: string, cell: HTMLElement | ((at: HTMLElement) => boolean)): Promise<void> => settles(keys, () => user.keyboard(keys), cell)
    const page = dataRows(records())
    expect(page).toHaveLength(3)
    colOf(page[2], 'status').focus()
    await press('{ArrowDown}', pinnedCell('status'))
    expect(line()).toBe(NEW_ROW_SAID)
    await press('{ArrowRight}', (at) => at.getAttribute('col-id') !== 'status')
    await press('{ArrowLeft}', pinnedCell('status'))
    await press('{Control>}{ArrowRight}{/Control}', (at) => at.getAttribute('col-id') !== 'status')
    await press('{Control>}{ArrowLeft}{/Control}', pinnedCell('id'))
    await press('{Control>}{ArrowDown}{/Control}', pinnedCell('id'))
    pinnedCell('status').focus()
    await press('{PageUp}', colOf(page[0], 'status'))
    pinnedCell('status').focus()
    await press('{PageDown}', colOf(page[2], 'status'))
    await press('{ArrowDown}', pinnedCell('status'))
    await press('{ArrowUp}', colOf(page[2], 'status'))
    await settles('a press', () => user.click(pinnedCell('notes')), pinnedCell('notes'))
    const pager = (name: string): string | null => within(gridSection('Records')).getByRole('button', { name }).getAttribute('aria-disabled')
    expect({ previous: pager('Previous page'), next: pager('Next page') }).toEqual({ previous: 'false', next: 'true' })

    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Previous page' }))
    await waitFor(() => expect(line()).toBe(first), ARRIVES)
    await waitFor(
      () =>
        expect(
          dataRows(records())
            .map((row) => colOf(row, 'notes').textContent)
            .slice(0, 2),
        ).toEqual([`${notes} 1`, `${notes} 2`]),
      ARRIVES,
    )
    expect({ lists: lists(), rows: dataRows(records()).length }).toEqual({ lists: [null], rows: LIST_PAGE_SIZE })
  })

  // First page (0237) from a page further in, with the keyboard on the new
  // row there, draws page 1 from its answer: AG Grid holds the block it
  // made of page 1 as the keyboard reached the row, and moved to page 1
  // would draw that block, empty, without asking for it. And on the way,
  // the row page 3 comes after deleted beside the page: page 3 is asked for
  // by its place, whose block AG Grid has not made either.
  test('on a later page, First page after the keyboard was on the new row draws page 1', async () => {
    const notes = stamp('again')
    await plane.db.insertOrders(engine.connection, 2 * LIST_PAGE_SIZE + 3, notes)
    const user = await onForm(engine.formId, 'React')
    await searchFor(user, notes)
    await waitFor(() => expect(line()).toBe(`Rows 1–${String(LIST_PAGE_SIZE)} of ${String(2 * LIST_PAGE_SIZE + 3)}.`), ARRIVES)
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(line()).toBe(`Rows ${String(LIST_PAGE_SIZE + 1)}–${String(2 * LIST_PAGE_SIZE)} of ${String(2 * LIST_PAGE_SIZE + 3)}.`), ARRIVES)
    await startNew(user)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    await user.click(pinnedCell('notes'))
    await framesRun()
    // The row page 3 comes after, deleted beside the page.
    const first = await plane.clerk.list(engine.formId, { search: notes })
    if (!first.ok) throw new Error(first.message)
    const second = await plane.clerk.list(engine.formId, { search: notes, after: first.value.next })
    if (!second.ok) throw new Error(second.message)
    await plane.db.deleteOrder(engine.connection, second.value.rows.at(-1)?.record as string)
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Next page' }))
    const all = 2 * LIST_PAGE_SIZE + 2
    await waitFor(() => expect(line()).toBe(`${MOVED_UP} Rows ${String(2 * LIST_PAGE_SIZE + 1)}–${String(all)} of ${String(all)}.`), ARRIVES)
    expect(dataRows(records()).map((row) => colOf(row, 'notes').textContent)).toEqual([`${notes} ${String(all)}`, `${notes} ${String(all + 1)}`])
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'First page' }))
    await waitFor(() => expect(line()).toBe(`Rows 1–${String(LIST_PAGE_SIZE)} of ${String(all)}.`), ARRIVES)
    await waitFor(
      () =>
        expect(
          dataRows(records())
            .map((row) => colOf(row, 'notes').textContent)
            .slice(0, 2),
        ).toEqual([`${notes} 1`, `${notes} 2`]),
      ARRIVES,
    )
  })

  // In Drill down every open goes down a level, a click and Space too
  // (0090), and the new row is the detail's record already: a click or
  // Space on it, back at the Records level, goes down to it, as on the open
  // record's own row of the page. Left on the grid, a mouse visitor would
  // have pressed the record and seen nothing of it.
  test('in Drill down, a click and Space on the new row go down to the record', async () => {
    const user = await onForm(engine.removable, 'React')
    await user.click(screen.getByRole('radio', { name: 'Drill down' }))
    await startNew(user)
    await waitFor(() => expect(focusedName()).toBe('New record'), ARRIVES)
    await user.click(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('button', { name: 'Records' }))
    await waitFor(() => expect(focusedName()).toBe('Records'), ARRIVES)
    await waitFor(() => expect(pinnedRows(records())).toHaveLength(1), ARRIVES)
    await user.click(pinnedCell('note'))
    await waitFor(() => expect(focusedName()).toBe('New record'), ARRIVES)
    expect(screen.queryByRole('region', { name: 'Records' })).toBeNull()

    // Space too, from the keyboard.
    await user.click(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('button', { name: 'Records' }))
    await waitFor(() => expect(focusedName()).toBe('Records'), ARRIVES)
    pinnedCell('note').focus()
    await user.keyboard(' ')
    await waitFor(() => expect(focusedName()).toBe('New record'), ARRIVES)
  })

  // A together child requires one to three lines of a new saved order
  // (0155): the grid cannot add them, so it draws no new row, and a create
  // from it would be refused at the bound every time. Read again once AG
  // Grid's frames have run, since the row it would draw is drawn in them,
  // after the render that shows the new record.
  test('draws no new row where a together child requires rows of a new record', async () => {
    const user = await onForm(engine.savedOrder, 'React')
    await startNew(user)
    expect(pinnedRows(records())).toEqual([])
    await framesRun()
    expect(pinnedRows(records())).toEqual([])
  })
})
