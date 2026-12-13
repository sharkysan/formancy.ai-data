import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { computeAccessibleDescription, computeAccessibleName } from 'dom-accessibility-api'
import { createFormText } from '@formancy/core/words'
import { DEFAULT_MAX_PAGE_SIZE } from '@formancy/data-core'
import { audit, focusedName, paragraphs, unnamed } from './test-accessible.js'
import {
  answer,
  answerable,
  chooseCustomer,
  chooseForm,
  chooseRenderer,
  dataCell,
  dataRows,
  exportButton,
  exportLine,
  gridSection,
  gridStatus,
  keeping,
  load,
  loaded,
  mount,
  newRecord,
  notice,
  openForm,
  openWith,
  pinnedRows,
  pane,
  paper,
  RENDERERS,
  said,
  save,
  searchRecords,
  stamp,
  showChild,
  shows,
  showTab,
  signIn,
  statuses,
  unknownNotice,
  unsavedNotice,
} from './test-host.js'
import { holdingRequests, holdingWrites, losingWrites } from './test-network.js'
import { actionForm, CLOSE_DECLINED, CLOSE_WORDS } from './test-actions.js'
import { askClose, closed, closeRegion, closing, dialogPaper, openActionOrder, openOrderIn, region, runIt, runsSent } from './test-acting.js'
import { checkedText } from './running.js'
import { done, openRows, rowAnswer, rowCell, rowControl, rowPaper, rowsSay, rowsTab, rowTexts, savedBeside } from './test-rows.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Plane } from './test-plane.js'
import type { User } from './test-host.js'
import { PREFERENCES } from './prefs.js'
import { CHANGED_SINCE_UNKNOWN } from './session.js'
import { DECLINING } from './test-values.js'
import { DECLINED_BY } from './words.js'
import { fieldHeading } from '@formancy/data-client'
import { chooseFile, linesButton, linesRegion, musterKey, spokenLine, STEPS } from './test-lines-page.js'

/*
 * The page around the forms: that it opens what the server publishes, says
 * what the server refuses in the server's words, keeps the token where it
 * says it does, and can be used -- every state a person reaches held to axe
 * at WCAG 2.2 AA and to a name on every control.
 *
 * Everything is found by role and accessible name (formancy.ai 0034). What
 * jsdom cannot see -- layout, colour, the keyboard in a real browser -- is
 * scripts/browser-test.mjs's.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ children: true, deletes: true, saves: true, actions: true, bulk: ['removable'], changes: ['removable'], lines: ['order'] })
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

/** The state's name, and what axe and the name check found in it: both empty, or the state says which failed. */
async function floor(state: string): Promise<{ state: string; axe: string[]; unnamed: string[] }> {
  return { state, axe: await audit(), unnamed: unnamed() }
}

const CLEAN = (state: string) => ({ state, axe: [], unnamed: [] })

/** A fresh order of tenant 1's, made beside the page: the case is what happens to it, not how it was made. `notes` finds it again. */
async function freshOrder(formId: string, notes?: string): Promise<string> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  const name = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(formId, name, { operation: 'create', search: 'Muster' })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error('no customer to order for')
  const created = await plane.clerk.create(formId, {
    customer: found.value.rows[0].token,
    order_date: EDGES.orderDate,
    status: 'placed',
    amount: '1',
    ...(notes === undefined ? {} : { notes }),
  })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return created.value.record
}

// Signed out is the same page whatever database is behind it: one field
// and a button -- the form is chosen from the menu once signed in -- and
// the first thing a keyboard meets after the skip link is the token.
test('signed out, the page asks for a token alone, and passes the floor', async () => {
  mount(plane.fetch)
  expect(screen.getByRole('heading', { level: 1, name: 'Published forms, in both renderers' })).toBeTruthy()
  screen.getByRole('link', { name: 'Skip to the workspace' })
  screen.getByLabelText('Host token')
  expect(screen.queryByRole('textbox', { name: 'Form id' })).toBeNull()
  screen.getByRole('button', { name: 'Sign in' })
  expect(await floor('signed out')).toEqual(CLEAN('signed out'))
})

describe.each(ENGINES)('the page on $engine', ({ connection, formId, lines, removable }) => {
  // The definition is the server's: every field it publishes, in both
  // renderers, by the label it carries -- a field one renderer dropped, or
  // a renderer that never started, is a name missing from one list.
  test('opens the form, and both panes draw every field by its label', async () => {
    await openForm(plane, formId)
    const definition = await plane.clerk.form(formId)
    if (!definition.ok) throw new Error(definition.message)
    const labels = definition.value.form.model.fields.map(fieldHeading).sort()
    for (const renderer of RENDERERS) {
      const names = answerable(paper(renderer), labels)
        .map((element) => computeAccessibleName(element))
        .sort()
      expect({ renderer, names }).toEqual({ renderer, names: labels })
    }
    // What the definition allows, said from the server's answer, as tags.
    expect(
      within(screen.getByRole('list', { name: 'Operations' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Read', 'Create', 'Update', 'Delete'])
    // New record took the keyboard to the record's heading.
    expect(focusedName()).toBe('New record')
  })

  // Every state a person reaches is held to the floor, not the first one
  // only: a notice, an error summary and a field error each add markup, and
  // each is where a missing name or a broken reference turns up.
  test('passes the floor open, loaded, saved, after a stale save and after a refused selection', async () => {
    const user = await openForm(plane, formId)
    expect(await floor('open')).toEqual(CLEAN('open'))

    await load(user, EDGES.seededOrder)
    for (const renderer of RENDERERS) await shows(renderer, 'Customer', 'Muster AG')
    expect(await floor('loaded')).toEqual(CLEAN('loaded'))

    await answer(user, 'React', 'Notes', 'from the page suite')
    await save(user, 'React')
    await said('React', /^Saved\.$/)
    expect(await floor('saved')).toEqual(CLEAN('saved'))

    await answer(user, 'Angular', 'Notes', 'a stale change')
    await save(user, 'Angular')
    await waitFor(() => expect(notice('Angular')).not.toBeNull(), { timeout: 15_000 })
    expect(await floor('stale notice')).toEqual(CLEAN('stale notice'))

    const no = connection === 'pg' ? 8301 : 8302
    await plane.db.insertCustomer(connection, no, `Seiten Kunde ${String(no)}`)
    await chooseCustomer(user, 'React', 'Seiten', `Seiten Kunde ${String(no)}`)
    await plane.db.deleteCustomer(connection, no)
    await save(user, 'React')
    await said('React', /^Not saved\./)
    expect(await floor('refused selection')).toEqual(CLEAN('refused selection'))
  })

  // The open record edited in its row (0179): a cell in edit -- an editor
  // of the page's own inside the grid, named for its field and record --
  // its row saving, and its row not saved, the row's first cell saying so
  // beside its Id, each held to the floor. An editor without a name, or a
  // mark that broke the row's cell, is what this finds.
  test('passes the floor with a cell in edit, its row saving and its row not saved', async () => {
    const notes = stamp('floor-cells')
    const record = await freshOrder(formId, notes)
    const holding = holdingWrites(plane.fetch)
    const user = mount(holding.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    await searchRecords(user, notes, [record.slice(record.indexOf(':') + 1)])
    const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
    await user.click(dataCell(grid))
    await screen.findByRole('heading', { level: 3, name: `Order ${record}` }, { timeout: 15_000 })
    // The row's Group cell, by the `col-id` AG Grid writes on it: the tree names a cell by its value alone.
    const group = (): HTMLElement =>
      within(dataRows(grid)[0] as HTMLElement)
        .getAllByRole('gridcell')
        .find((cell) => cell.getAttribute('col-id') === 'group') as HTMLElement
    const edit = async (text: string): Promise<void> => {
      group().focus()
      await user.keyboard('{F2}')
      await waitFor(() => expect(focusedName()).toBe(`Group, Order ${record}`), { timeout: 15_000 })
      await user.keyboard(`{Control>}a{/Control}{Backspace}${text}`)
    }
    await edit('Floor')
    expect(await floor('a cell in edit')).toEqual(CLEAN('a cell in edit'))
    await user.keyboard('{Enter}')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    expect(await floor('its row saving')).toEqual(CLEAN('its row saving'))
    holding.answer()
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe(`Saved Order ${record}.`), { timeout: 15_000 })

    // Changed beside the page, then edited again: the save is stale, and the row says so.
    const read = await plane.clerk.read(formId, record)
    if (!read.ok) throw new Error(read.message)
    await plane.clerk.update(formId, { record, version: read.value.version ?? '', answers: { notes: `${notes} beside` } })
    await edit('Floor again')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    holding.answer()
    await waitFor(() => expect(within(dataRows(grid)[0] as HTMLElement).getAllByRole('gridcell')[0]?.textContent).toMatch(/Not saved$/), {
      timeout: 15_000,
    })
    expect(await floor('its row not saved')).toEqual(CLEAN('its row not saved'))
  })

  // A lookup edited in its cell (0181): the combobox the page draws over
  // the open record's Customer cell, named for its field and record, held
  // to the floor with its list closed and open -- the list in the grid's
  // well, its options and the line that says the page goes on. A combobox
  // without a name, a list without one, or an option that is not one, is
  // what this finds.
  test('passes the floor with a lookup’s combobox in its cell, its list closed and open', async () => {
    const notes = stamp('floor-lookup')
    const record = await freshOrder(formId, notes)
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    await searchRecords(user, notes, [record.slice(record.indexOf(':') + 1)])
    const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
    await user.click(dataCell(grid))
    await screen.findByRole('heading', { level: 3, name: `Order ${record}` }, { timeout: 15_000 })
    // The row's Customer cell, by the `col-id` AG Grid writes on it: the tree names a cell by its value alone.
    const customer = within(dataRows(grid)[0] as HTMLElement)
      .getAllByRole('gridcell')
      .find((cell) => cell.getAttribute('col-id') === 'customer') as HTMLElement
    customer.focus()
    await user.keyboard('{F2}')
    await waitFor(() => expect(focusedName()).toBe(`Customer, Order ${record}`), { timeout: 15_000 })
    expect(await floor('a lookup’s combobox, its list closed')).toEqual(CLEAN('a lookup’s combobox, its list closed'))
    await user.keyboard('{ArrowDown}')
    const list = await within(gridSection('Records')).findByRole('listbox', { name: 'Customer suggestions' }, { timeout: 15_000 })
    await waitFor(() => expect(within(list).getAllByRole('option').length).toBeGreaterThan(0), { timeout: 15_000 })
    expect(await floor('a lookup’s combobox, its list open')).toEqual(CLEAN('a lookup’s combobox, its list open'))
  })

  // The new record as a row pinned under the page (0180), held to the
  // floor in each state a person reaches: drawn, a cell of it in edit, its
  // create out, created with the next new row opened under it, and a
  // create whose answer was lost, held. A row whose first cell names
  // nothing, an editor with no name, or a mark that broke its cell, is
  // what this finds. Its rows and cells are read by AG Grid's `row-index`
  // and `col-id` (test-host.tsx's `pinnedRows`): the tree names a row by
  // its cells' text alone, and a cell by its value.
  test('passes the floor with the new record’s row drawn, in edit, creating, created and held', async () => {
    const holding = holdingWrites(plane.fetch)
    const losing = losingWrites(plane.fetch, { when: 'after' })
    let lose = false
    const user = mount((input, init) => (lose ? losing.fetch : holding.fetch)(input, init))
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, removable)
    await newRecord(user)
    await screen.findByRole('heading', { level: 3, name: 'New record' }, { timeout: 15_000 })
    const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
    const note = (): HTMLElement =>
      within(pinnedRows(grid).at(-1) as HTMLElement)
        .getAllByRole('gridcell')
        .find((cell) => cell.getAttribute('col-id') === 'note') as HTMLElement
    const edit = async (text: string): Promise<void> => {
      note().focus()
      await user.keyboard('{F2}')
      await waitFor(() => expect(focusedName()).toBe('Note, new record'), { timeout: 15_000 })
      await user.keyboard(text)
    }
    await waitFor(() => expect(pinnedRows(grid)).toHaveLength(1), { timeout: 15_000 })
    expect(await floor('the new row drawn')).toEqual(CLEAN('the new row drawn'))
    await edit(stamp('floor-new'))
    expect(await floor('the new row in edit')).toEqual(CLEAN('the new row in edit'))
    await user.keyboard('{Tab}')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    expect(await floor('the new row creating')).toEqual(CLEAN('the new row creating'))
    holding.answer()
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/^Created Removable k\d+:\S+\.$/), { timeout: 15_000 })
    await waitFor(() => expect(pinnedRows(grid)).toHaveLength(2), { timeout: 15_000 })
    expect(await floor('a row created, the next under it')).toEqual(CLEAN('a row created, the next under it'))

    lose = true
    await edit(stamp('floor-lost'))
    await user.keyboard('{Enter}')
    await waitFor(() => expect(pinnedRows(grid).at(-1)?.textContent).toContain('May have been saved'), { timeout: 15_000 })
    expect(await floor('a lost create, held')).toEqual(CLEAN('a lost create, held'))
  })

  // A save and a delete the deployment's trigger refused in words for the
  // person (0156): the notice says the reason exactly as the trigger worded
  // it, then that the words are the database's own -- the one sentence in a
  // notice the server did not write -- and takes the keyboard, as a refused
  // save's does; a reason that names the column Notes is bound to goes on
  // that field, and the saved line says it with whose words they are; and
  // every state passes the floor. Without the source line a person could
  // take the deployment's words for the module's; answered as `refused`,
  // they would read the server's sentence instead of the reason.
  test('says a reason the deployment worded, as its own, for a save, on a field and for a delete, and passes the floor', async () => {
    const user = await openForm(plane, formId)
    await load(user, EDGES.seededOrder)
    await shows('React', 'Customer', 'Muster AG')
    await answer(user, 'React', 'Notes', DECLINING.saved.notes)
    await save(user, 'React')
    await waitFor(() => expect(notice('React')).not.toBeNull(), { timeout: 15_000 })
    expect(paragraphs(notice('React') as HTMLElement)).toEqual([DECLINING.saved.reason, DECLINED_BY])
    await waitFor(() => expect(focusedName()).toBe('React Not saved'))
    expect(await floor('declined save')).toEqual(CLEAN('declined save'))

    await answer(user, 'React', 'Notes', DECLINING.field.notes)
    await save(user, 'React')
    expect(await said('React', /^Not saved\./)).toBe(`Not saved. ${DECLINING.field.reason} ${DECLINED_BY}`)
    expect(notice('React')).toBeNull()
    expect(await floor('declined on a field')).toEqual(CLEAN('declined on a field'))

    // Nothing was saved and the typing is kept, so loading another record asks first.
    const kept = await freshOrder(formId, DECLINING.deleted.notes)
    await load(user, kept)
    await waitFor(() => expect(unsavedNotice()).not.toBeNull())
    await user.click(within(unsavedNotice() as HTMLElement).getByRole('button', { name: 'Discard and continue' }))
    await shows('Angular', 'Notes', DECLINING.deleted.notes)
    await user.click(screen.getByRole('button', { name: 'Delete record' }))
    await user.click(within(screen.getByRole('region', { name: `Delete Order ${kept}?` })).getByRole('button', { name: 'Delete it' }))
    const refused = await screen.findByRole('region', { name: 'Not deleted' }, { timeout: 15_000 })
    expect(paragraphs(refused)).toEqual([DECLINING.deleted.reason, DECLINED_BY])
    expect(await floor('declined delete')).toEqual(CLEAN('declined delete'))
  })

  // The workspace's own states, each held to the floor: signed in with no
  // form open, a form's records, a record open with its lines, a line open
  // under it, the unsaved-changes notice, the record view of Separate views,
  // and a refused list. Each adds markup -- a grid, a separator, a child's
  // panes, a notice -- where a missing name or a broken reference turns up.
  test("passes the floor in the workspace's states", async () => {
    // A list refused by the real server when the test says: its database unreachable for that one request.
    let refuse = false
    const fetch: typeof globalThis.fetch = async (input, init) => {
      const path = new URL(input instanceof Request ? input.url : String(input), 'http://host.test').pathname
      if (!refuse || !path.endsWith('/records/list')) return plane.fetch(input, init)
      refuse = false
      plane.unreachable.add(connection)
      try {
        return await plane.fetch(input, init)
      } finally {
        plane.unreachable.delete(connection)
      }
    }
    const user = mount(fetch)
    await signIn(user, TOKENS.clerk)
    await screen.findByRole('heading', { level: 2, name: 'No form open' }, { timeout: 15_000 })
    expect(await floor('signed in, no form')).toEqual(CLEAN('signed in, no form'))
    await chooseForm(user, formId)
    await chooseRenderer(user)
    expect(await floor('records')).toEqual(CLEAN('records'))

    await load(user, EDGES.seededOrder)
    await shows('Angular', 'Customer', 'Muster AG')
    // The order's lines, a tab beside it (0142): the row of tabs and the panel shown held to the floor.
    await showChild(user, 'Order line')
    await waitFor(() => expect(gridStatus('Order line')?.textContent).toMatch(/^Order line rows 1–/), { timeout: 15_000 })
    expect(await floor('a record and its lines')).toEqual(CLEAN('a record and its lines'))

    const lines = within(gridSection('Order line')).getByRole('grid', { name: 'Order line' })
    await user.click(dataCell(lines))
    await waitFor(() => expect(screen.getByRole('region', { name: `Order line ${EDGES.seededOrder},1 Angular` })).toBeTruthy(), { timeout: 15_000 })
    await within(screen.getByRole('region', { name: `Order line ${EDGES.seededOrder},1 Angular` })).findByRole(
      'spinbutton',
      { name: /^Quantity/ },
      { timeout: 15_000 },
    )
    expect(await floor('a line open')).toEqual(CLEAN('a line open'))

    await showTab(user, `Order ${EDGES.seededOrder}`)
    await answer(user, 'React', 'Notes', 'a draft on the floor')
    await newRecord(user)
    await waitFor(() => expect(unsavedNotice()).not.toBeNull())
    expect(await floor('unsaved notice')).toEqual(CLEAN('unsaved notice'))
    await user.click(within(unsavedNotice() as HTMLElement).getByRole('button', { name: 'Keep editing' }))

    await user.click(screen.getByRole('radio', { name: 'Separate views' }))
    expect(await floor('separate views, records')).toEqual(CLEAN('separate views, records'))
    refuse = true
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'placed')
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('The database cannot be reached. Nothing was saved.'), { timeout: 15_000 })
    expect(await floor('a refused list')).toEqual(CLEAN('a refused list'))
  })

  // A delete's states, each held to the floor (0053): the record's
  // confirmation, and with a save of it out, Delete it waiting and described
  // by why; a row's, and on SQL Server a child row's and its row's,
  // "Not deleted", "Cannot find" and the grid saying the record was closed,
  // "It may have been deleted" before and after its check, and the grid
  // saying what was deleted. Their headings' levels are delete.test.tsx's
  // and delete-rows.test.tsx's to hold: axe's heading-order flags a level
  // skipped downwards, never one too high (seen: every confirmation an h4
  // passed here).
  test("passes the floor in a delete's states", async () => {
    let lose = false
    let hold = false
    const losing = losingWrites(plane.fetch, { when: 'before', writes: /\/records\/delete$/ })
    const holding = holdingWrites(plane.fetch)
    const fetch: typeof globalThis.fetch = (input, init) => (lose ? losing.fetch(input, init) : hold ? holding.fetch(input, init) : plane.fetch(input, init))
    const notes = `floor of a delete ${connection} ${String(Date.now())}`
    const kept = await freshOrder(formId, notes)
    const other = await freshOrder(formId, notes)
    if (connection === 'ms') await plane.clerk.create(lines, { order: kept, line_no: '1', quantity: '1', unit_price: '1.00' })
    const user = mount(fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    await chooseRenderer(user)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), notes)
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('Rows 1–2.'), { timeout: 15_000 })
    const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
    await user.click(dataCell(grid))
    await screen.findByRole('heading', { level: 3, name: `Order ${kept}` }, { timeout: 15_000 })
    await shows('Angular', 'Customer', 'Muster AG')
    const keep = async (question: string): Promise<void> =>
      user.click(within(screen.getByRole('region', { name: question })).getByRole('button', { name: 'Keep it' }))

    await user.click(screen.getByRole('button', { name: 'Delete record' }))
    expect(await floor('the record, confirming')).toEqual(CLEAN('the record, confirming'))
    hold = true
    await answer(user, 'React', 'Notes', `${notes} saving`)
    await save(user, 'React')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: `Delete Order ${kept}?` }))
          .getByRole('button', { name: 'Delete it' })
          .getAttribute('aria-disabled'),
      ).toBe('true'),
    )
    expect(await floor('the record, confirming while a save is out')).toEqual(CLEAN('the record, confirming while a save is out'))
    holding.answer()
    hold = false
    await said('React', /^Saved\./)
    await keep(`Delete Order ${kept}?`)
    // The save's answer lists the page again: its rows are drawn anew.
    await user.click(await within(grid).findByRole('button', { name: `Delete Order ${other}` }, { timeout: 15_000 }))
    expect(await floor('a row, confirming')).toEqual(CLEAN('a row, confirming'))
    await keep(`Delete Order ${other}?`)

    if (connection === 'ms') {
      // The lines' grid is drawn as its tab is first shown (0142), its loading
      // rows empty cells a click opens nothing on: its rows are read once its
      // line says it answered.
      await showChild(user, 'Order line')
      await waitFor(() => expect(gridStatus('Order line')?.textContent).toBe('Order line rows 1–1.'), { timeout: 15_000 })
      const line = within(gridSection('Order line')).getByRole('grid', { name: 'Order line' })
      await waitFor(() => expect(dataRows(line).length).toBeGreaterThan(0), { timeout: 15_000 })
      await user.click(dataCell(line))
      await screen.findByRole('heading', { level: 5, name: `Order line ${kept},1` }, { timeout: 15_000 })
      await user.click(screen.getByRole('button', { name: 'Delete Order line' }))
      expect(await floor('a line, confirming')).toEqual(CLEAN('a line, confirming'))
      await keep(`Delete Order line ${kept},1?`)
      await user.click(within(line).getByRole('button', { name: `Delete Order line ${kept},1` }))
      expect(await floor("a line's row, confirming")).toEqual(CLEAN("a line's row, confirming"))
      await keep(`Delete Order line ${kept},1?`)
    }

    const theirs = await plane.clerk.read(formId, other)
    if (!theirs.ok || theirs.value.version === null) throw new Error('the other order did not read')
    await plane.clerk.delete(formId, { record: other, version: theirs.value.version })
    await user.click(within(grid).getByRole('button', { name: `Delete Order ${other}` }))
    await user.click(within(screen.getByRole('region', { name: `Delete Order ${other}?` })).getByRole('button', { name: 'Delete it' }))
    await screen.findByRole('region', { name: `Cannot find Order ${other}` }, { timeout: 15_000 })
    expect(await floor('cannot find it')).toEqual(CLEAN('cannot find it'))
    await user.click(screen.getByRole('button', { name: 'Close the record' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/^Closed Order /), { timeout: 15_000 })
    expect(await floor('closed')).toEqual(CLEAN('closed'))

    const read = await plane.clerk.read(formId, kept)
    if (!read.ok || read.value.version === null) throw new Error('the order did not read')
    await plane.clerk.update(formId, { record: kept, version: read.value.version, answers: { notes: `${notes} moved` } })
    await user.click(screen.getByRole('button', { name: 'Delete record' }))
    await user.click(within(screen.getByRole('region', { name: `Delete Order ${kept}?` })).getByRole('button', { name: 'Delete it' }))
    await screen.findByRole('region', { name: 'Not deleted' }, { timeout: 15_000 })
    expect(await floor('not deleted')).toEqual(CLEAN('not deleted'))
    await user.click(within(screen.getByRole('region', { name: 'Not deleted' })).getByRole('button', { name: 'Load the saved record' }))
    // On SQL Server the lines' tab was shown last: the record read again is another record, which opens on its own tab (0142).
    await waitFor(() => expect(screen.getByRole('tab', { name: `Order ${kept}` }).getAttribute('aria-selected')).toBe('true'), { timeout: 15_000 })
    await shows('Angular', 'Notes', `${notes} moved`)

    lose = true
    await user.click(screen.getByRole('button', { name: 'Delete record' }))
    await user.click(within(screen.getByRole('region', { name: `Delete Order ${kept}?` })).getByRole('button', { name: 'Delete it' }))
    await screen.findByRole('region', { name: 'It may have been deleted' }, { timeout: 15_000 })
    expect(await floor('may have been deleted')).toEqual(CLEAN('may have been deleted'))
    lose = false
    await user.click(screen.getByRole('button', { name: 'Check whether it was deleted' }))
    await screen.findByRole('button', { name: 'Delete it again' }, { timeout: 15_000 })
    expect(await floor('may have been deleted, checked')).toEqual(CLEAN('may have been deleted, checked'))
    await user.click(screen.getByRole('button', { name: 'Delete it again' }))
    await user.click(within(screen.getByRole('region', { name: `Delete Order ${kept}?` })).getByRole('button', { name: 'Delete it' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/^Deleted Order /), { timeout: 15_000 })
    expect(await floor('deleted')).toEqual(CLEAN('deleted'))
  })

  // An action's states, each held to the floor (0162): its dialog drawn by
  // React and by Angular, Escape there giving the keyboard back to the
  // action; its confirmation, focused and described by the sentence its
  // presentation wrote, the next Tab on Keep it -- never the button that
  // runs -- and Escape there Keep it, nothing sent; with a save of the
  // order out, Run it waiting and described by why; the run out; done,
  // described by what the server did; "Not run" in the deployment's words,
  // as its own, and stale, offering the saved record; and "It may have
  // run" before and after its check, with Close, then Run it again, the
  // keyboard on the region while it is out (watched failing on
  // postgres:17-alpine and mcr.microsoft.com/mssql/server:2022-latest with
  // Run it before Keep it: "expected 'Run it' to be 'Keep it'"; and with
  // the dialog's Keep it drawn without its words: axe's button-name, and
  // the button unnamed). The confirmation's list of forms, an action with
  // no dialog and no words of its own, and the states of a check that
  // found the record changed are held to axe in actions.test.tsx.
  test("passes the floor in an action's states, its confirmation's next Tab on Keep it", async () => {
    let hold = false
    const holding = holdingWrites(plane.fetch)
    const fetch: typeof globalThis.fetch = (input, init) => (hold ? holding.fetch(input, init) : plane.fetch(input, init))
    const record = await plane.db.insertActionOrder(connection)
    const user = await openActionOrder(fetch, { connection }, record, 'React')
    const close = (): HTMLElement => screen.getByRole('button', { name: CLOSE_WORDS.label })
    const note = (renderer: 'React' | 'Angular'): Promise<HTMLElement> =>
      waitFor(() => within(dialogPaper(record, renderer)).getByRole('textbox', { name: /^Note\b/ }), { timeout: 15_000 })

    await user.click(close())
    await note('React')
    await waitFor(() => expect(focusedName()).toBe(closing(record)))
    expect(await floor('an action, asking in React')).toEqual(CLEAN('an action, asking in React'))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(focusedName()).toBe(CLOSE_WORDS.label))
    expect(screen.queryByRole('region', { name: closing(record) })).toBeNull()

    await chooseRenderer(user, 'Angular')
    await user.click(close())
    await user.type(await note('Angular'), 'checked on the floor')
    expect(await floor('an action, asking in Angular')).toEqual(CLEAN('an action, asking in Angular'))
    await user.click(within(dialogPaper(record, 'Angular')).getByRole('button', { name: 'Continue' }))
    const confirming = await region(closing(record, true))
    await waitFor(() => expect(focusedName()).toBe(closing(record, true)))
    expect(computeAccessibleDescription(confirming)).toBe(CLOSE_WORDS.confirm)
    await user.tab()
    expect(focusedName()).toBe('Keep it')
    await user.tab()
    expect(focusedName()).toBe('Run it')
    expect(await floor('an action, confirming')).toEqual(CLEAN('an action, confirming'))
    const kept = plane.sent.length
    await user.keyboard('{Escape}')
    await waitFor(() => expect(focusedName()).toBe(CLOSE_WORDS.label))
    expect(screen.queryByRole('region', { name: closing(record, true) })).toBeNull()
    expect(runsSent(plane, kept)).toBe(0)
    await askClose(user, record, 'Angular', 'checked on the floor')

    hold = true
    await answer(user, 'Angular', 'Amount', '14')
    await save(user, 'Angular')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    await waitFor(() => expect(within(closeRegion(record, true)).getByRole('button', { name: 'Run it' }).getAttribute('aria-disabled')).toBe('true'))
    expect(await floor('an action, confirming while a save is out')).toEqual(CLEAN('an action, confirming while a save is out'))
    holding.answer()
    await said('Angular', /^Saved\./)
    await runIt(user, record)
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    expect(await floor('an action, running')).toEqual(CLEAN('an action, running'))
    holding.answer()
    hold = false
    expect(computeAccessibleDescription(await closed(record))).toBe(CLOSE_WORDS.done)
    expect(await floor('an action, done')).toEqual(CLEAN('an action, done'))
    await user.click(within(closeRegion(record)).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(focusedName()).toBe(CLOSE_WORDS.label))

    const refusing = await plane.db.insertActionOrder(connection)
    await openOrderIn(user, { connection }, refusing, 'Angular')
    await askClose(user, refusing, 'Angular', 'refuse')
    await runIt(user, refusing)
    const declined = await region('Not run')
    expect(paragraphs(declined)).toEqual([CLOSE_DECLINED, DECLINED_BY])
    expect(await floor('an action, declined')).toEqual(CLEAN('an action, declined'))
    await user.click(within(declined).getByRole('button', { name: 'Close' }))

    const read = await plane.clerk.read(actionForm({ connection }), refusing)
    if (!read.ok || read.value.version === null) throw new Error('the order did not read')
    await plane.clerk.update(actionForm({ connection }), { record: refusing, version: read.value.version, answers: { note: 'changed beside the page' } })
    await askClose(user, refusing, 'Angular', 'too late')
    await runIt(user, refusing)
    const stale = await region('Not run')
    expect(within(stale).getByRole('button', { name: 'Load the saved record' })).toBeTruthy()
    expect(await floor('an action, stale')).toEqual(CLEAN('an action, stale'))
    await user.click(within(stale).getByRole('button', { name: 'Load the saved record' }))
    await shows('Angular', 'Note', 'changed beside the page')

    plane.runs.lose.set(`${connection}-actions`, 'late')
    await askClose(user, refusing, 'Angular', 'closed in the end')
    await runIt(user, refusing)
    const unknown = await region('It may have run')
    expect(await floor('an action, may have run')).toEqual(CLEAN('an action, may have run'))
    await user.click(within(unknown).getByRole('button', { name: 'Check whether it ran' }))
    await within(unknown).findByText(checkedText({ kind: 'unchanged' }), {}, { timeout: 15_000 })
    expect(within(unknown).getByRole('button', { name: 'Close' })).toBeTruthy()
    expect(await floor('an action, may have run, checked')).toEqual(CLEAN('an action, may have run, checked'))
    // The run held never reaches the database: run again from the version it sent, it is done.
    plane.runs.late.length = 0
    hold = true
    await user.click(within(unknown).getByRole('button', { name: 'Run it again' }))
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    expect(focusedName()).toBe(closing(refusing, true))
    holding.answer()
    hold = false
    await closed(refusing)
  })

  // A deletion of chosen records' states, each held to the floor (0174):
  // the bar with records chosen; the confirmation, focused, described by
  // what deleting them does, its next Tab on Keep them -- never the button
  // that deletes; the deletion out, both answers aria-disabled and its
  // line saying so; what the server answered, one record deleted and one
  // other rows refer to named in the server's words, its box after it
  // described by why; and a lost answer before and after Check them. Its
  // heading's level is bulk-delete.test.tsx's to hold, as a delete's are
  // delete.test.tsx's (to be watched failing in CI with Delete them before
  // Keep them: "expected 'Delete them' to be 'Keep them'").
  test("passes the floor in a deletion of chosen records' states", async () => {
    let lose = false
    let hold = false
    const losing = losingWrites(plane.fetch, { when: 'before', writes: /\/records\/delete-chosen$/ })
    const holding = holdingRequests(plane.fetch, ({ path }) => hold && path.endsWith('/records/delete-chosen'))
    const fetch: typeof globalThis.fetch = (input, init) => (lose ? losing.fetch(input, init) : holding.fetch(input, init))
    const note = stamp(`floor of chosen ${connection}`)
    const made: string[] = []
    for (let n = 0; n < 3; n += 1) {
      const created = await plane.clerk.create(removable, { note })
      if (!created.ok || created.value.record === null) throw new Error('a removable record was not created')
      made.push(created.value.record)
    }
    const [deleted, referred, lost] = made as [string, string, string]
    await plane.db.referToRemovable(connection, referred)
    const user = mount(fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, removable)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), note)
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('Rows 1–3.'), { timeout: 15_000 })
    const records = within(gridSection('Records'))
    const boxOf = (record: string): HTMLInputElement => records.getByRole<HTMLInputElement>('checkbox', { name: `Choose Removable ${record}` })
    await user.click(await waitFor(() => boxOf(deleted), { timeout: 15_000 }))
    await user.click(boxOf(referred))
    expect(await floor('chosen records')).toEqual(CLEAN('chosen records'))

    await user.click(records.getByRole('button', { name: 'Delete the chosen…' }))
    const confirming = await region('Delete 2 chosen Removable records?')
    await waitFor(() => expect(focusedName()).toBe('Delete 2 chosen Removable records?'))
    await user.tab()
    expect(focusedName()).toBe('Keep them')
    await user.tab()
    expect(focusedName()).toBe('Delete them')
    expect(await floor('chosen records, confirming')).toEqual(CLEAN('chosen records, confirming'))
    hold = true
    await user.keyboard('{Enter}')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    expect(within(confirming).getByRole('button', { name: 'Keep them' }).getAttribute('aria-disabled')).toBe('true')
    expect(await floor('chosen records, deleting')).toEqual(CLEAN('chosen records, deleting'))
    hold = false
    await holding.pass()
    const answered = await region('Delete 2 chosen Removable records')
    await waitFor(() => expect(paragraphs(answered)[0]).toBe('Deleted 1 of 2 records.'), { timeout: 15_000 })
    expect(await floor('chosen records, answered')).toEqual(CLEAN('chosen records, answered'))
    await user.click(within(answered).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(computeAccessibleDescription(boxOf(referred))).toMatch(/^Not deleted\. /), { timeout: 15_000 })
    expect(await floor('chosen records, one kept')).toEqual(CLEAN('chosen records, one kept'))

    await user.click(boxOf(referred))
    await user.click(boxOf(lost))
    lose = true
    await user.click(records.getByRole('button', { name: 'Delete the chosen…' }))
    await user.click(within(await region('Delete 1 chosen Removable record?')).getByRole('button', { name: 'Delete them' }))
    const unknown = await region('Delete 1 chosen Removable record')
    await within(unknown).findByRole('button', { name: 'Check them' }, { timeout: 15_000 })
    expect(await floor('chosen records, may have been deleted')).toEqual(CLEAN('chosen records, may have been deleted'))
    lose = false
    await user.click(within(unknown).getByRole('button', { name: 'Check them' }))
    await within(unknown).findByRole('button', { name: 'Close' }, { timeout: 15_000 })
    expect(await floor('chosen records, checked')).toEqual(CLEAN('chosen records, checked'))
  })

  // A change of chosen records' states, each held to the floor (0176): its
  // fields, none ticked, and one ticked on paper, the paper's control named
  // and dressed by the theme; the confirmation, focused, described by each
  // field and its value, its next Tab on Keep them -- never the button
  // that sends; the change out, both answers aria-disabled and its line
  // saying so; what the server answered, one record changed and one
  // changed beside the page named in the server's words, its box after it
  // described by why; and a lost answer before and after Check them. Its
  // heading's level is bulk-update.test.tsx's to hold (to be watched
  // failing in CI with a field's box unnamed: a checkbox with no label).
  test("passes the floor in a change of chosen records' states", async () => {
    let lose = false
    let hold = false
    const losing = losingWrites(plane.fetch, { when: 'before', writes: /\/records\/update-chosen$/ })
    const holding = holdingRequests(plane.fetch, ({ path }) => hold && path.endsWith('/records/update-chosen'))
    const fetch: typeof globalThis.fetch = (input, init) => (lose ? losing.fetch(input, init) : holding.fetch(input, init))
    const note = stamp(`floor of changed ${connection}`)
    const made: string[] = []
    for (let n = 0; n < 3; n += 1) {
      const created = await plane.clerk.create(removable, { note })
      if (!created.ok || created.value.record === null) throw new Error('a removable record was not created')
      made.push(created.value.record)
    }
    const [changed, moved, lost] = made as [string, string, string]
    const user = mount(fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, removable)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), note)
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('Rows 1–3.'), { timeout: 15_000 })
    const records = within(gridSection('Records'))
    const boxOf = (record: string): HTMLInputElement => records.getByRole<HTMLInputElement>('checkbox', { name: `Choose Removable ${record}` })
    await user.click(await waitFor(() => boxOf(changed), { timeout: 15_000 }))
    await user.click(boxOf(moved))
    const read = await plane.clerk.read(removable, moved)
    if (!read.ok || read.value.version === null) throw new Error('the removable record did not read')
    if (!(await plane.clerk.update(removable, { record: moved, version: read.value.version, answers: { note: `${note} moved` } })).ok)
      throw new Error('it was not changed beside the page')

    await user.click(records.getByRole('button', { name: 'Change the chosen…' }))
    const asking = await region('Change 2 chosen Removable records')
    await waitFor(() => expect(focusedName()).toBe('Change 2 chosen Removable records'))
    expect(await floor('a change of chosen records, its fields')).toEqual(CLEAN('a change of chosen records, its fields'))
    await user.click(within(asking).getByRole('checkbox', { name: 'Note' }))
    const sheet = await within(asking).findByRole('form', { name: 'Values to set, React' }, { timeout: 15_000 })
    await user.type(within(sheet).getByLabelText('Note', { exact: true }), `${note} changed`)
    expect(await floor('a change of chosen records, on paper')).toEqual(CLEAN('a change of chosen records, on paper'))
    await user.click(within(sheet).getByRole('button', { name: 'Continue' }))
    const confirming = await region('Change 2 chosen Removable records?')
    await waitFor(() => expect(focusedName()).toBe('Change 2 chosen Removable records?'))
    expect(within(confirming).getAllByRole('listitem')[0]?.textContent).toBe(`Note: ${note} changed`)
    await user.tab()
    expect(focusedName()).toBe('Keep them')
    await user.tab()
    expect(focusedName()).toBe('Change them')
    expect(await floor('a change of chosen records, confirming')).toEqual(CLEAN('a change of chosen records, confirming'))
    hold = true
    await user.keyboard('{Enter}')
    await waitFor(() => expect(holding.held).toHaveLength(1), { timeout: 15_000 })
    expect(within(confirming).getByRole('button', { name: 'Keep them' }).getAttribute('aria-disabled')).toBe('true')
    expect(await floor('a change of chosen records, changing')).toEqual(CLEAN('a change of chosen records, changing'))
    hold = false
    await holding.pass()
    const answered = await region('Change 2 chosen Removable records')
    await waitFor(() => expect(paragraphs(answered)[0]).toBe('Changed 1 of 2 records.'), { timeout: 15_000 })
    expect(await floor('a change of chosen records, answered')).toEqual(CLEAN('a change of chosen records, answered'))
    await user.click(within(answered).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(computeAccessibleDescription(boxOf(moved))).toMatch(/^Not changed\. /), { timeout: 15_000 })
    expect(await floor('a change of chosen records, one kept')).toEqual(CLEAN('a change of chosen records, one kept'))

    await user.click(boxOf(moved))
    await user.click(boxOf(lost))
    lose = true
    await user.click(records.getByRole('button', { name: 'Change the chosen…' }))
    const again = await region('Change 1 chosen Removable record')
    await user.click(within(again).getByRole('checkbox', { name: 'Note' }))
    const lostSheet = await within(again).findByRole('form', { name: 'Values to set, React' }, { timeout: 15_000 })
    await user.type(within(lostSheet).getByLabelText('Note', { exact: true }), `${note} lost`)
    await user.click(within(lostSheet).getByRole('button', { name: 'Continue' }))
    await user.click(within(await region('Change 1 chosen Removable record?')).getByRole('button', { name: 'Change them' }))
    const unknown = await region('Change 1 chosen Removable record')
    await within(unknown).findByRole('button', { name: 'Check them' }, { timeout: 15_000 })
    expect(await floor('a change of chosen records, may have been changed')).toEqual(CLEAN('a change of chosen records, may have been changed'))
    lose = false
    await user.click(within(unknown).getByRole('button', { name: 'Check them' }))
    await within(unknown).findByRole('button', { name: 'Close' }, { timeout: 15_000 })
    expect(await floor('a change of chosen records, checked')).toEqual(CLEAN('a change of chosen records, checked'))
  })

  // Download CSV's states, each held to the floor (0080): a file in the
  // making, its button aria-disabled and described by its line; made;
  // refused in the server's words; and a line's file, under its order --
  // where a busy button that lost its words, or a line named by nothing,
  // turns up (watched failing with the words swapped for an ellipsis while
  // the file is made: button-name, and the button unnamed).
  test("passes the floor in a download's states", async () => {
    let hold = true
    const held = holdingRequests(plane.fetch, ({ path }) => hold && path.endsWith('/records/export'))
    const user = mount(held.fetch, { save: keeping().save })
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    await chooseRenderer(user)
    await user.click(exportButton('Records'))
    await waitFor(() => expect(held.held).toHaveLength(1), { timeout: 15_000 })
    expect(await floor('a file in the making')).toEqual(CLEAN('a file in the making'))
    hold = false
    await held.pass()
    await waitFor(() => expect(exportLine('Records').textContent).toBe(`Made ${formId}.csv; your browser saves it.`), { timeout: 15_000 })
    expect(await floor('a file made')).toEqual(CLEAN('a file made'))

    plane.unreachable.add(connection)
    try {
      await user.click(exportButton('Records'))
      await waitFor(() => expect(exportLine('Records').textContent).toBe('The database cannot be reached. Nothing was saved.'), { timeout: 15_000 })
    } finally {
      plane.unreachable.delete(connection)
    }
    expect(await floor('a file refused')).toEqual(CLEAN('a file refused'))

    await load(user, EDGES.seededOrder)
    await showChild(user, 'Order line')
    await waitFor(() => expect(gridStatus('Order line')?.textContent).toMatch(/^Order line rows 1–/), { timeout: 15_000 })
    await user.click(exportButton('Order line'))
    await waitFor(() => expect(exportLine('Order line').textContent).toBe(`Made ${lines}.csv; your browser saves it.`), { timeout: 15_000 })
    expect(await floor("a line's file made")).toEqual(CLEAN("a line's file made"))
  })

  // A customer list that goes on (0085): as tenant 3's clerk, whose
  // customers are a lookup page and more, each renderer's open list says so
  // in a status line under it, markup no other state draws. The floor is
  // held with the list open and the sentence said -- waited for, so axe
  // runs on that state (watched failing with the client's source answering
  // a search with a list, as it did before 0085: the sentence never came).
  // Where the sentence does not come, the failure names each lookup search
  // the page sent and what the server answered it: CI met an Angular list
  // that said its source failed, which no run here reproduced.
  test('passes the floor with a customer list open that says there are more', async () => {
    const more = createFormText({ locale: '' })('options.more', { count: DEFAULT_MAX_PAGE_SIZE })
    const from = plane.sent.length
    const searches = () =>
      plane.sent
        .slice(from)
        .filter((sent) => sent.path.includes('/lookups/') && sent.path.endsWith('/query'))
        .map((sent) => ({ body: sent.body, status: sent.status, code: sent.code }))
    const user = await openForm(plane, formId, TOKENS.thirdClerk)
    for (const renderer of RENDERERS) {
      await user.click(within(paper(renderer)).getByRole('combobox', { name: 'Customer' }))
      await waitFor(
        () =>
          expect({ renderer, statuses: statuses(renderer), searches: searches() }).toEqual({
            renderer,
            statuses: expect.arrayContaining([more]) as unknown,
            searches: expect.anything() as unknown,
          }),
        { timeout: 15_000 },
      )
      expect(await floor(`${renderer}'s customer list, saying there are more`)).toEqual(CLEAN(`${renderer}'s customer list, saying there are more`))
    }
  })

  // The server's refusal, in its words, where the person asked: a page that
  // said "something went wrong" would leave them unable to tell a bad token
  // from a missing form.
  test('a token the server does not accept is its sentence, at sign-in', async () => {
    const user = mount(plane.fetch)
    await signIn(user, 'not-a-host-token')
    expect((await screen.findByRole('alert')).textContent).toBe('A valid host token is required.')
    expect(screen.queryByRole('navigation', { name: 'Forms' })).toBeNull()
  })

  // A record the person may not see does not exist for them: tenant 1's
  // seeded order, loaded by tenant 2's clerk, is the server's 404 sentence,
  // said where Load was pressed, with the demo's controls open (0146), and
  // neither pane changes.
  test('a record that is not there is the server sentence, on load', async () => {
    const user = await openForm(plane, formId, TOKENS.otherClerk)
    await load(user, EDGES.seededOrder)
    expect((await screen.findByRole('alert')).textContent).toBe('No such record.')
    expect(screen.getByRole('button', { name: 'For the demo' }).getAttribute('aria-expanded')).toBe('true')
    for (const renderer of RENDERERS) expect(within(pane(renderer)).getByRole('combobox', { name: 'Customer' })).toHaveProperty('value', '')
  })

  // New empties both panes for a new record, and the next save creates one:
  // a pane that kept the loaded record's token would update it instead.
  test('New record empties both panes, and a save then creates', async () => {
    const user = await openForm(plane, formId)
    await load(user, EDGES.seededOrder)
    for (const renderer of RENDERERS) await shows(renderer, 'Customer', 'Muster AG')
    await newRecord(user)
    for (const renderer of RENDERERS) {
      await shows(renderer, 'Customer', '')
      await shows(renderer, 'Amount', '')
    }
    await chooseCustomer(user, 'Angular', 'Muster', 'Muster AG')
    await answer(user, 'Angular', 'Order date', EDGES.orderDate)
    await answer(user, 'Angular', 'Amount', '2')
    await save(user, 'Angular')
    await said('Angular', /^Created record k1:\S+\.$/)
  })

  // A save whose answer was lost is not "Not saved" (0031): it may have been,
  // and the page says so, in the client's words, in a region the keyboard is
  // taken to. The create holds the form: a press sends nothing and says why.
  // An order's key is numbered by the database, so checking says nobody here
  // can tell, and one more create goes through only after the person has
  // confirmed it -- and the notice holds the floor in each of those states.
  test('a save whose answer is lost says it may have been saved, holds the create, and passes the floor', async () => {
    const losing = losingWrites(plane.fetch, { when: 'after' })
    const user = await openWith(losing.fetch, formId)
    const notes = `lost on the page ${connection} ${String(Date.now())}`
    await chooseCustomer(user, 'React', 'Muster', 'Muster AG')
    await answer(user, 'React', 'Order date', EDGES.orderDate)
    await answer(user, 'React', 'Amount', '31')
    await answer(user, 'React', 'Notes', notes)
    await save(user, 'React')

    await waitFor(() => expect(unknownNotice('React')).not.toBeNull(), { timeout: 15_000 })
    const lost = unknownNotice('React') as HTMLElement
    expect(paragraphs(lost)[0]).toBe('The answer to this save was lost between this page and the data server. It may have been saved.')
    await waitFor(() => expect(focusedName()).toBe('React It may have been saved'))
    expect(notice('React')).toBeNull()
    expect(within(pane('React')).queryByRole('alert')).toBeNull()
    expect(await floor('unknown notice')).toEqual(CLEAN('unknown notice'))

    await save(user, 'React')
    await said('React', /^Nothing was sent: the last save may have been stored\. Check whether it was saved first\.$/)
    expect(await plane.db.countOrders(connection, notes)).toBe(1)

    await user.click(within(lost).getByRole('button', { name: 'Check whether it was saved' }))
    await said('React', /^This form cannot tell: the answer was lost before the server could say which record it made\./)
    // Asked once more, with the keyboard on the answer; Cancel takes it back.
    await user.click(within(lost).getByRole('button', { name: 'Enter it again anyway' }))
    await waitFor(() => expect(focusedName()).toBe('Allow saving it again'))
    await user.click(within(lost).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(focusedName()).toBe('Enter it again anyway'))
    expect(within(lost).queryByRole('group')).toBeNull()
    await user.click(within(lost).getByRole('button', { name: 'Enter it again anyway' }))
    const confirm = within(lost).getByRole('group', { name: /entering it again may store it twice\.$/ })
    await waitFor(() => expect(focusedName()).toBe('Allow saving it again'))
    expect(await floor('unknown notice, confirming')).toEqual(CLEAN('unknown notice, confirming'))

    await user.click(within(confirm).getByRole('button', { name: 'Allow saving it again' }))
    await said('React', /^Press Save to enter it again\.$/)
    await save(user, 'React')
    await said('React', /^Created record k1:\S+\.$/)
    expect(await plane.db.countOrders(connection, notes)).toBe(2)
  })

  // A second save into a notice that is already open is a new unknown save,
  // and the notice must start again for it: kept, it went on saying "Press
  // Save to enter it again." over a create that holds again, with the
  // confirmation gone for good -- the only way out was to throw the draft
  // away. And the keyboard follows "Enter it again anyway" every time it is
  // pressed, a check in between included, rather than falling to the page.
  test('a second unknown save starts the notice again, and the keyboard follows each "Enter it again anyway"', async () => {
    const losing = losingWrites(plane.fetch, { when: 'after', times: 2 })
    const user = await openWith(losing.fetch, formId)
    const notes = `lost twice on the page ${connection} ${String(Date.now())}`
    await chooseCustomer(user, 'React', 'Muster', 'Muster AG')
    await answer(user, 'React', 'Order date', EDGES.orderDate)
    await answer(user, 'React', 'Amount', '32')
    await answer(user, 'React', 'Notes', notes)
    await save(user, 'React')
    await waitFor(() => expect(unknownNotice('React')).not.toBeNull(), { timeout: 15_000 })
    let lost = unknownNotice('React') as HTMLElement

    await user.click(within(lost).getByRole('button', { name: 'Check whether it was saved' }))
    await user.click(await within(lost).findByRole('button', { name: 'Enter it again anyway' }))
    await waitFor(() => expect(focusedName()).toBe('Allow saving it again'))
    await user.keyboard('{Shift>}{Tab}{/Shift}')
    expect(focusedName()).toBe('Check whether it was saved')
    await user.keyboard('{Enter}')
    await user.click(await within(lost).findByRole('button', { name: 'Enter it again anyway' }))
    await waitFor(() => expect(focusedName()).toBe('Allow saving it again'))

    await user.click(within(lost).getByRole('button', { name: 'Allow saving it again' }))
    await said('React', /^Press Save to enter it again\.$/)
    await save(user, 'React')
    await waitFor(() => expect(losing.lost).toHaveLength(2))
    await waitFor(() => expect(focusedName()).toBe('React It may have been saved'))
    lost = unknownNotice('React') as HTMLElement
    expect(within(lost).getByRole('status').textContent).toBe('')
    await save(user, 'React')
    await said('React', /^Nothing was sent: the last save may have been stored\./)
    await user.click(within(lost).getByRole('button', { name: 'Check whether it was saved' }))
    await within(lost).findByRole('button', { name: 'Enter it again anyway' })
    expect(await plane.db.countOrders(connection, notes)).toBe(2)
  })

  // An update protects itself, so nothing is held. Lost after the server
  // stored it, a Save with the version it sent is stale by its own doing and
  // still unknown; the check finds the record moved on, and "Load the saved
  // record" replaces the draft with it, says so on the pane's line and
  // leaves the keyboard on the pane's heading, as after a stale save.
  test('an update whose answer is lost checks as changed, and loads the saved record', async () => {
    const record = await freshOrder(formId)
    const losing = losingWrites(plane.fetch, { when: 'after' })
    const user = await openWith(losing.fetch, formId)
    await load(user, record)
    await shows('React', 'Amount', '1.0000')
    const notes = `lost update on the page ${connection} ${String(Date.now())}`
    await answer(user, 'React', 'Notes', notes)
    await save(user, 'React')
    await waitFor(() => expect(unknownNotice('React')).not.toBeNull(), { timeout: 15_000 })
    // Saved again as the 502 invites, and stale by its own doing: still the
    // unknown notice, never a "Not saved" over a change that is stored.
    await save(user, 'React')
    await waitFor(() => expect(paragraphs(unknownNotice('React') as HTMLElement)[0]).toBe(CHANGED_SINCE_UNKNOWN))
    expect(notice('React')).toBeNull()
    const lost = unknownNotice('React') as HTMLElement

    await user.click(within(lost).getByRole('button', { name: 'Check whether it was saved' }))
    await said('React', /^The record has changed since it was read, by this save or by someone else\.$/)
    await user.click(within(lost).getByRole('button', { name: 'Load the saved record' }))
    await shows('React', 'Notes', notes)
    await said('React', /^Loaded the saved record\. Your changes were discarded\.$/)
    expect(unknownNotice('React')).toBeNull()
    await waitFor(() => expect(focusedName()).toBe('React'))
  })

  // Lost before it reached the server: a check that cannot read says so and
  // that the outcome is still unknown -- never "absent" or "not saved" --
  // and once the database answers, the record is still at the version sent,
  // so pressing Save sends it again with that version, and it is saved.
  test('an update lost before it was sent checks as unchanged, a failed check says it is still unknown, and Save then saves', async () => {
    const record = await freshOrder(formId)
    const losing = losingWrites(plane.fetch, { when: 'before' })
    const user = await openWith(losing.fetch, formId)
    await load(user, record)
    await shows('React', 'Amount', '1.0000')
    await answer(user, 'React', 'Amount', '7')
    await save(user, 'React')
    await waitFor(() => expect(unknownNotice('React')).not.toBeNull(), { timeout: 15_000 })
    const lost = unknownNotice('React') as HTMLElement

    plane.unreachable.add(connection)
    try {
      await user.click(within(lost).getByRole('button', { name: 'Check whether it was saved' }))
      await said('React', /^It could not be checked: The database cannot be reached\. Nothing was saved\. Whether the save was stored is still unknown\.$/)
    } finally {
      plane.unreachable.delete(connection)
    }
    await user.click(within(lost).getByRole('button', { name: 'Check whether it was saved' }))
    await said('React', /^Not in the record yet\. Saving again is safe: press Save; it is stored at most once\.$/)
    await save(user, 'React')
    await said('React', /^Saved\.$/)
    const stored = await plane.clerk.read(formId, record)
    expect(stored.ok && stored.value.answers['amount']).toBe('7.0000')
  })

  // Signing out forgets the client, and the token with it: the page is back
  // at the question, with nothing filled in, and the forms are gone. The
  // button the keyboard was on went with them, so the keyboard goes to the
  // question rather than to the top of the page, a whole page of Tabs from
  // anything.
  test('Sign out goes back to the question, with the token forgotten', async () => {
    const user = await openForm(plane, formId)
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Forms' })).toBeNull())
    expect(screen.queryByRole('region', { name: 'React' })).toBeNull()
    expect(screen.getByLabelText<HTMLInputElement>('Host token').value).toBe('')
    expect(focusedName()).toBe('Host token')
    expect(document.documentElement.outerHTML).not.toContain(TOKENS.clerk)
  })

  // The token is held in the client's closure and nowhere a script, an
  // extension or the next person at the machine could read it back. The
  // browser keeps the viewer's choices -- the renderer and the split (0047),
  // the layout and Stacked's line (0145) -- under the keys the page names,
  // and nothing else.
  test('the token is in no storage, no cookie, no address and nowhere in the document', async () => {
    await openForm(plane, formId)
    const kept = Object.keys(localStorage)
    expect(kept.filter((key) => !(Object.values(PREFERENCES) as string[]).includes(key))).toEqual([])
    expect(kept.map((key) => localStorage.getItem(key) ?? '').filter((value) => value.includes(TOKENS.clerk))).toEqual([])
    expect(sessionStorage.length).toBe(0)
    expect(document.cookie).toBe('')
    expect(window.location.href).not.toContain(TOKENS.clerk)
    expect(document.documentElement.outerHTML).not.toContain(TOKENS.clerk)
  })
})

describe.each(ENGINES)('an order’s lines saved with it on $engine (0155)', (engine) => {
  // These states of the lines' tab pass the floor and name every control:
  // the lines listed with Remove and Go to Save, a line open on the rail in
  // both renderers with Done, a line to be deleted with Undo remove, the
  // order's stale notice offering Keep my line changes, a line changed by
  // someone else open with Load this line, a new line open on the rail
  // after Add with its own Remove in the grid, that line refused by its
  // form with its summary of what to fix, a new order refused at its
  // bound, and an order holding more lines than the form allows, read
  // only (watched failing with Add drawn without a name).
  test('every state of an order’s lines passes the floor', async () => {
    const record = await plane.db.insertSavedOrder(engine.connection, stamp('floor'), 2)
    const user = await openRows(plane, engine, record, TOKENS.remover)
    const states = [await floor('lines listed')]
    const [first, second] = rowTexts().map((row) => String(row[0]))
    const line = `Order line k1:${String(first)}`
    await user.click(rowCell(String(first)))
    await waitFor(() => rowControl('Angular', line, 'Quantity'), { timeout: 15_000 })
    states.push(await floor('a line open on the rail'))
    await rowAnswer(user, 'React', line, 'Quantity', '4')
    await done(user, 'React', line)
    await user.click(within(rowsTab()).getByRole('button', { name: `Remove Order line k1:${String(second)}` }))
    await within(rowsTab()).findByRole('button', { name: `Undo remove Order line k1:${String(second)}` }, { timeout: 15_000 })
    states.push(await floor('a line to be deleted'))
    await user.click(within(rowsTab()).getByRole('button', { name: `Undo remove Order line k1:${String(second)}` }))
    await savedBeside(plane, engine, record, 1, 7)
    await user.click(within(rowsTab()).getByRole('button', { name: 'Go to Save' }))
    await save(user, 'React')
    const stale = await waitFor(() => {
      const found = notice('React')
      if (found === null) throw new Error('no stale notice')
      return found
    })
    states.push(await floor('the order stale, its line changes to keep'))
    await user.click(within(stale).getByRole('button', { name: 'Keep my line changes' }))
    await said('React', /^Read the record again at its new version\./)
    await showChild(user, 'Order line')
    await waitFor(() => expect(rowTexts()[0]?.[4]).toBe('Changed by someone else'), { timeout: 15_000 })
    await user.click(rowCell(String(first)))
    await within(rowsTab()).findByRole('button', { name: 'Load this line' }, { timeout: 15_000 })
    states.push(await floor('a line changed by someone else, open'))
    await user.click(within(rowsTab()).getByRole('button', { name: 'Add Order line' }))
    await waitFor(() => rowControl('Angular', 'New Order line 1', 'Quantity'), { timeout: 15_000 })
    await within(rowsTab()).findByRole('button', { name: 'Remove New Order line 1' }, { timeout: 15_000 })
    states.push(await floor('a new line open on the rail'))
    await user.click(within(rowsTab()).getByRole('button', { name: 'Go to Save' }))
    await save(user, 'React')
    await waitFor(() => within(rowPaper('React', 'New Order line 1')).getByRole('heading', { name: /problems? to fix$/ }), { timeout: 15_000 })
    states.push(await floor('a new line its form refused'))
    await newRecord(user)
    await user.click(within(await waitFor(() => unsavedNotice() as HTMLElement)).getByRole('button', { name: 'Discard and continue' }))
    await showChild(user, 'Order line')
    await user.click(within(rowsTab()).getByRole('button', { name: 'Go to Save' }))
    await save(user, 'Angular')
    await rowsSay(/this save would leave it 0\.$/)
    states.push(await floor('a new order refused at its bound'))
    const over = await plane.db.insertSavedOrder(engine.connection, stamp('floor-over'), 4)
    await load(user, over)
    await loaded(over)
    await showChild(user, 'Order line')
    await rowsSay(/so they are read only here\.$/)
    states.push(await floor('an order holding more lines than the form allows'))
    expect(states).toEqual(states.map(({ state }) => CLEAN(state)))
  })
})

describe.each(ENGINES)('a run of a CSV file’s lines on $engine (0185)', ({ connection, formId }) => {
  /** The order file of `count` lines headed as nothing the server matches, every `refusedEvery`th line's amount a word the server refuses. */
  const unknownFile = (count: number, notes: string, refusedEvery: number): string =>
    [
      'Kunde;Datum;Betrag;Notiz',
      ...Array.from(
        { length: count },
        (_, index) => `Muster AG;${EDGES.orderDate};${(index + 1) % refusedEvery === 0 ? 'twelve' : String(index + 1)};${notes}`,
      ),
    ].join('\n')

  // Every state of the region passes the floor and names every control,
  // and the polite live region beside Import CSV says only when a check or
  // the creates start, stop or end: an observer hears every text it takes,
  // and a page answered is none of them -- a region that spoke at every page
  // would talk over the person for a long file. One test a part of a run,
  // so each stays within the suite's measured timeout: as one test, the
  // seventeen states took 50 s on PostgreSQL and 56 s on SQL Server on a
  // Windows 11 workstation (2026-12-12) and passed 120 s in CI under
  // coverage (run 49040882013, 2026-12-13).

  /**
   * The page signed in as a clerk on the order form, its fetch holding a
   * lines request while `hold.on` -- `create-lines`, or a `check-lines` that
   * carries the person's map -- and losing the answer of the next
   * `create-lines` once `lose.next`, and an observer hearing every text the
   * polite live region takes, from before Import CSV is pressed.
   */
  async function opened() {
    const hold = { on: false }
    const lose = { next: false }
    const held = holdingRequests(
      async (input, init) => {
        const path = new URL(input instanceof Request ? input.url : String(input), 'http://host.test').pathname
        if (!lose.next || !path.endsWith('/records/create-lines')) return plane.fetch(input, init)
        lose.next = false
        await plane.fetch(input, init)
        throw new TypeError('Failed to fetch')
      },
      ({ path, body }) => hold.on && (path.endsWith('/records/create-lines') || (path.endsWith('/records/check-lines') && (body ?? '').includes('"map"'))),
    )
    const user = mount(held.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    const heard: string[] = []
    const live = spokenLine()
    const observer = new MutationObserver(() => {
      if (heard.at(-1) !== live.textContent) heard.push(live.textContent ?? '')
    })
    observer.observe(live, { characterData: true, childList: true, subtree: true })
    /** The next page held, once it is out. */
    const out = (): Promise<void> => waitFor(() => expect(held.held).toHaveLength(1), STEPS)
    return { user, held, hold, lose, heard, observer, out }
  }

  /** The 110-line file of unknown headers mapped by keyboard: Kunde to the customer's label, Datum, Betrag and Notiz to their fields. */
  async function mapped(user: User, notes: string): Promise<HTMLElement> {
    await chooseFile(user, unknownFile(110, notes, 22))
    const mapping = await linesRegion('Give each column of orders.csv its field')
    const select = (name: string): HTMLElement => within(mapping).getByRole('combobox', { name })
    await user.selectOptions(select('Kunde'), 'Customer (label)')
    await user.selectOptions(select('Datum'), 'Order date')
    await user.selectOptions(select('Betrag'), 'Amount')
    await user.selectOptions(select('Notiz'), 'Notes')
    return mapping
  }

  // The file asked for, a file the reader refused, the columns refused
  // whole, and the mapping step and a field chosen twice in it.
  test('the file asked for, a file refused, the columns refused whole and the mapping step pass the floor', async () => {
    const notes = stamp('lines-floor-file')
    const { user, observer } = await opened()
    await user.click(linesButton())
    await linesRegion('Create Order records from a CSV file')
    const states = [await floor('the file asked for')]
    await chooseFile(user, 'Kunde;Betrag\n')
    await waitFor(() => expect(computeAccessibleDescription(screen.getByLabelText('CSV file'))).toMatch(/nothing to create\.$/))
    states.push(await floor('a file the reader refused'))

    plane.unreachable.add(connection)
    try {
      await chooseFile(user, unknownFile(2, notes, 3))
      await within(await linesRegion('Create Order records from a CSV file')).findByRole('button', { name: 'Choose another file' }, STEPS)
    } finally {
      plane.unreachable.delete(connection)
    }
    states.push(await floor('the columns refused whole'))
    await user.click(screen.getByRole('button', { name: 'Choose another file' }))

    await chooseFile(user, unknownFile(110, notes, 22))
    const mapping = await linesRegion('Give each column of orders.csv its field')
    states.push(await floor('the mapping step'))
    const select = (name: string): HTMLElement => within(mapping).getByRole('combobox', { name })
    await user.selectOptions(select('Datum'), 'Order date')
    await user.selectOptions(select('Betrag'), 'Order date')
    states.push(await floor('a field chosen twice'))
    observer.disconnect()
    expect(states).toEqual(states.map(({ state }) => CLEAN(state)))
  })

  // The check out, stopping and stopped, then the preview and its refused
  // lines; the live region heard only at the check's start, stop and end
  // (watched failing with the progress bar unnamed, which axe passes for a
  // native <progress> and the name check, given progress bars for it, does
  // not; and with the check's sentence counting the lines answered, which
  // the observer heard change at each page).
  test('the check out, stopping and stopped, and the preview pass the floor, and the live region speaks only at its start, stop and end', async () => {
    const { user, held, hold, heard, observer, out } = await opened()
    await user.click(linesButton())
    const mapping = await mapped(user, stamp('lines-floor-check'))
    hold.on = true
    await user.click(within(mapping).getByRole('button', { name: 'Check the lines' }))
    const run = await linesRegion('Check the lines of orders.csv')
    await out()
    const states = [await floor('the check out')]
    await held.pass()
    await out()
    await user.click(within(run).getByRole('button', { name: 'Stop' }))
    states.push(await floor('the check stopping'))
    await held.pass()
    await within(run).findByRole('button', { name: 'Continue' }, STEPS)
    states.push(await floor('the check stopped'))
    await user.click(within(run).getByRole('button', { name: 'Continue' }))
    await out()
    await held.pass()
    const preview = await linesRegion('Create 105 Order records?')
    states.push(await floor('the preview'))
    await user.click(within(preview).getByRole('radio', { name: 'Refused lines' }))
    states.push(await floor('the preview’s refused lines'))
    hold.on = false
    observer.disconnect()
    expect(states).toEqual(states.map(({ state }) => CLEAN(state)))
    expect(heard).toEqual([
      'Checking 110 lines of orders.csv.',
      'Stopped checking after 100 of 110 lines.',
      'Checking 10 lines of orders.csv.',
      'Checked 110 lines: 105 can be created, 5 are refused.',
    ])
  })

  // The creates out, stopping, stopped and done; the live region heard only
  // at the check's start and end and the creates' start, stop and end.
  test('the creates out, stopping, stopped and done pass the floor, and the live region speaks only at their start, stop and end', async () => {
    const { user, held, hold, heard, observer, out } = await opened()
    await user.click(linesButton())
    const mapping = await mapped(user, stamp('lines-floor-creates'))
    await user.click(within(mapping).getByRole('button', { name: 'Check the lines' }))
    const preview = await linesRegion('Create 105 Order records?')
    hold.on = true
    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const creating = await linesRegion('Create 105 Order records')
    await out()
    const states = [await floor('the creates out')]
    await held.pass()
    await out()
    await user.click(within(creating).getByRole('button', { name: 'Stop' }))
    states.push(await floor('the creates stopping'))
    await held.pass()
    await within(creating).findByRole('button', { name: 'Continue' }, STEPS)
    states.push(await floor('the creates stopped'))
    await user.click(within(creating).getByRole('button', { name: 'Continue' }))
    await out()
    await held.pass()
    await within(creating).findByText('Created 105 of 105 lines.', {}, STEPS)
    states.push(await floor('the creates done'))
    hold.on = false
    observer.disconnect()
    expect(states).toEqual(states.map(({ state }) => CLEAN(state)))
    expect(heard).toEqual([
      'Checking 110 lines of orders.csv.',
      'Checked 110 lines: 105 can be created, 5 are refused.',
      'Creating 105 Order records.',
      'Stopped. Created 100 of 105 lines.',
      'Creating 5 Order records.',
      'Created 105 of 105 lines.',
    ])
  })

  // A page whose answer was lost, and that page checked; the live region
  // heard only at the check's and the creates' start and end, and at the
  // stop the lost answer makes.
  test('a page in doubt and that page checked pass the floor, and the live region speaks only at start, stop and end', async () => {
    const notes = stamp('lines-floor-doubt')
    const { user, lose, heard, observer } = await opened()
    await user.click(linesButton())
    await chooseFile(
      user,
      unknownFile(2, notes, 3)
        .replace('Kunde;Datum;Betrag;Notiz', 'Customer (key);Order date;Amount;Notes')
        .replaceAll('Muster AG', await musterKey(plane, formId)),
    )
    const small = await linesRegion('Create 2 Order records?')
    lose.next = true
    await user.click(within(small).getByRole('button', { name: 'Create them' }))
    await within(await linesRegion('Create 2 Order records')).findByRole('button', { name: 'Check them' }, STEPS)
    const states = [await floor('a page in doubt')]
    await user.click(screen.getByRole('button', { name: 'Check them' }))
    await within(await linesRegion('Create 2 Order records')).findByRole('button', { name: 'Close' }, STEPS)
    states.push(await floor('the page in doubt checked'))
    observer.disconnect()
    expect(states).toEqual(states.map(({ state }) => CLEAN(state)))
    expect(heard).toEqual([
      'Checking 2 lines of orders.csv.',
      'Checked 2 lines: 2 can be created, 0 are refused.',
      'Creating 2 Order records.',
      'Stopped: what became of lines 2 and 3 is not known.',
      'Created 2 of 2 lines.',
    ])
  })
})
