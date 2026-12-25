import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { computeAccessibleName } from 'dom-accessibility-api'
import { createFormText } from '@formancy/core/words'
import { DEFAULT_MAX_PAGE_SIZE } from '@formancy/data-core'
import { recordKey } from '@formancy/data-client'
import { NEW_MARK } from './grid-edit.js'
import { failedSaid, refusedSaid } from './lookup-cell.js'
import { focusedName } from './test-accessible.js'
import {
  chooseForm,
  chooseRenderer,
  control,
  gridSection,
  gridStatus,
  lastSave,
  mount,
  newRecord,
  paper,
  pinnedRows,
  searchRecords,
  shows,
  signIn,
  stamp,
} from './test-host.js'
import type { RendererName, User } from './test-host.js'
import { holdingRequests } from './test-network.js'
import { EDGES, ENGINES, PAGED, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'
import { SECOND_CUSTOMER } from './test-values.js'

/*
 * A lookup edited in its cell of the Records grid (0181), against the real
 * server on both engines: F2 on the open record's Customer opening a
 * combobox of the page's own on the stored customer's name; a search sent
 * once the typing stops, its page saying that it goes on as the form's
 * typeahead says it; Enter picking a customer into the record's form --
 * the form's own Customer showing the pick, one draft -- and Enter again
 * saving the row, the database holding the customer's key; Tab taking the
 * customer moved to and going on; Escape twice giving the cell up; text
 * that names no customer kept out, and a search the network lost said,
 * each on the grid's line; a search out aborted when the cell is left; the
 * new record's row asking under the create's filter, and a customer
 * picked there before its name has come drawn by its name once created;
 * and under Both, the React pane's form alone taking the pick (0029).
 *
 * Found by role and accessible name. The reads the accessibility tree
 * cannot answer, said where they are made: a cell by the `col-id` AG Grid
 * writes on it and a row by its Id cell's text (`cellOf`), since the tree
 * names a cell by its value alone and a row by nothing; the active option,
 * the element the combobox's `aria-activedescendant` names; the requests
 * the page sent, and the signal one was sent with. What jsdom cannot see
 * -- where the list hangs, and what it covers -- is the browser gate's
 * (scripts/browser/editing.mjs); the combobox without a server,
 * lookup-editor.test.tsx's.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane()
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

const ARRIVES = { timeout: 15_000 }
/** Both renderers ask a search 250 ms after it is wanted, so a field that searched once drawn has sent it within this (lookup-more.test.tsx). */
const PAST_THE_DEBOUNCE_MS = 1_000
const text = createFormText({ locale: '' })
const records = (): HTMLElement => within(gridSection('Records')).getByRole('grid', { name: 'Records' })
const keyOf = (token: string): string => token.slice(token.indexOf(':') + 1)
const line = (): string => gridStatus('Records')?.textContent ?? ''
/** The marks a row's first cell says after its Id (0179). */
const MARKS = /(Saving…|Not saved|May have been saved)?$/

/** The cell of `colId` in `token`'s row: by the `col-id` and the Id cell's text, said above. */
function cellOf(token: string, colId: string): HTMLElement {
  const row = within(records())
    .getAllByRole('row')
    .find((each) =>
      within(each)
        .queryAllByRole('gridcell')
        .some((cell) => cell.getAttribute('col-id') === 'id' && (cell.textContent ?? '').replace(MARKS, '') === keyOf(token)),
    )
  const cell =
    row === undefined
      ? undefined
      : within(row)
          .queryAllByRole('gridcell')
          .find((each) => each.getAttribute('col-id') === colId)
  if (cell === undefined) throw new Error(`no ${colId} cell in the row of ${token}`)
  return cell
}

/** The Customer cell of the row pinned under the page whose first cell says `first` -- the new row's mark, or a Created row's: by the `col-id`s, said above. */
function pinnedCustomer(first: string): HTMLElement | undefined {
  const row = pinnedRows(records()).find((each) =>
    within(each)
      .queryAllByRole('gridcell')
      .some((cell) => cell.getAttribute('col-id') === 'id' && cell.textContent === first),
  )
  return row === undefined
    ? undefined
    : within(row)
        .queryAllByRole('gridcell')
        .find((each) => each.getAttribute('col-id') === 'customer')
}

/** The combobox in a cell, by its name: field, then record. */
const combobox = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('combobox', { name })

/** What the cell's open list offers, by name: nothing where it is closed, a closed listbox being hidden. */
function offered(): string[] {
  const list = within(gridSection('Records')).queryByRole('listbox', { name: 'Customer suggestions' })
  return list === null
    ? []
    : within(list)
        .getAllByRole('option')
        .map((option) => computeAccessibleName(option))
}

/** The option the combobox named `name` makes active, by name: a DOM read, said above. */
function active(name: string): string | null {
  const id = combobox(name).getAttribute('aria-activedescendant')
  const option = id === null ? null : document.getElementById(id)
  return option === null ? null : computeAccessibleName(option)
}

/** The source the order form's Customer is searched in, and the token of the customer `search` finds first, as the clerk beside the page. */
async function customer(formId: string, search: string, clerk = plane.clerk): Promise<{ source: string; token: string }> {
  const definition = await clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  const source = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await clerk.query(formId, source, { operation: 'update', search })
  const token = found.ok ? found.value.rows[0]?.token : undefined
  if (token === undefined) throw new Error(`no customer ${search}`)
  return { source, token }
}

/** A fresh order of Muster AG's, made beside the page and noted `notes`: its token. */
async function freshOrder(formId: string, notes: string): Promise<string> {
  const { token: muster } = await customer(formId, 'Muster')
  const created = await plane.clerk.create(formId, { customer: muster, order_date: EDGES.orderDate, status: 'placed', amount: '1', notes })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return created.value.record
}

/** What the database holds for `token`, read by the clerk beside the page. */
async function stored(formId: string, token: string): Promise<Record<string, unknown>> {
  const read = await plane.clerk.read(formId, token)
  if (!read.ok) throw new Error(read.message)
  return read.value.answers
}

/** Every lookup search the page sent for `formId` since request `from`: its operation and query. */
function searches(formId: string, from: number): { operation: unknown; search: unknown }[] {
  return plane.sent
    .slice(from)
    .filter((sent) => sent.path.startsWith(`/v1/forms/${formId}/lookups/`) && sent.path.endsWith('/query'))
    .map((sent) => {
      const body = JSON.parse(sent.body ?? '{}') as { operation?: unknown; search?: unknown }
      return { operation: body.operation, search: body.search }
    })
}

/** The page through `fetch`, signed in as `token`'s clerk, `formId` in `renderer`, the Records searched for `notes` until they list `record`, and it opened by a press. */
async function opened(
  renderer: RendererName | 'Both',
  formId: string,
  notes: string,
  record: string,
  fetch = plane.fetch,
  token: string = TOKENS.clerk,
): Promise<User> {
  const user = mount(fetch)
  await signIn(user, token)
  await chooseForm(user, formId)
  await chooseRenderer(user, renderer)
  await searchRecords(user, notes, [keyOf(record)])
  await user.click(cellOf(record, 'id'))
  await screen.findByRole('heading', { level: 3, name: `Order ${recordKey(record)}` }, ARRIVES)
  for (const each of renderer === 'Both' ? (['React', 'Angular'] as const) : [renderer])
    await within(paper(each)).findByRole('combobox', { name: 'Customer' }, ARRIVES)
  return user
}

/** F2 on `record`'s Customer cell, and the keyboard in its combobox. */
async function editCustomer(user: User, record: string): Promise<string> {
  const name = `Customer, Order ${recordKey(record)}`
  cellOf(record, 'customer').focus()
  await user.keyboard('{F2}')
  await waitFor(() => expect(focusedName()).toBe(name), ARRIVES)
  return name
}

/** What is typed in the combobox with the keyboard replaced by `typed`. */
async function retype(user: User, typed: string): Promise<void> {
  await user.keyboard(`{Control>}a{/Control}{Backspace}${typed}`)
}

describe.each(ENGINES)('a lookup edited in its cell on $engine', (engine: Engine) => {
  const { formId } = engine

  // F2 opens the combobox on the stored customer's name; typing searches,
  // the list is that search's, and Enter on the customer moved to puts it
  // in the record's form -- whose own Customer shows it, one draft -- and
  // keeps the edit; Enter again saves the row, as 0179's Enter does, and
  // the database holds the customer's key. A cell that wrote the name, or
  // a draft of its own, would store what no form shows.
  test.each(['React', 'Angular'] as const)('in %s, a customer picked in the cell is the form’s, and Enter saves it', async (renderer) => {
    const notes = stamp('picked')
    const record = await freshOrder(formId, notes)
    const { token: second } = await customer(formId, 'Zweite')
    const user = await opened(renderer, formId, notes, record)
    const name = await editCustomer(user, record)
    expect(combobox(name).value).toBe('Muster AG')
    await retype(user, 'Zweite')
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered()).toContain(SECOND_CUSTOMER.name), ARRIVES)
    while (active(name) !== SECOND_CUSTOMER.name) await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(combobox(name))
    await shows(renderer, 'Customer', SECOND_CUSTOMER.name)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(lastSave()).toBe(`Saved Order ${recordKey(record)} (Customer). Undo`), ARRIVES)
    expect(document.activeElement).toBe(cellOf(record, 'customer'))
    expect(cellOf(record, 'customer').textContent).toBe(SECOND_CUSTOMER.name)
    expect((await stored(formId, record))['customer']).toBe(second)
  })

  // A list that goes on is said as the form's typeahead says it, with the
  // page the source states and never a total (0085): tenant 3's clerk, whose
  // customers are a lookup page and ten more.
  test('a page of customers that goes on is said in the form’s words', async () => {
    const record = engine.connection === 'pg' ? PAGED.orders.pg : PAGED.orders.ms
    const read = await plane.thirdClerk.read(formId, record)
    if (!read.ok) throw new Error(read.message)
    const user = await opened('React', formId, String(read.value.answers['notes']), record, plane.fetch, TOKENS.thirdClerk)
    const name = await editCustomer(user, record)
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered().length).toBeGreaterThanOrEqual(DEFAULT_MAX_PAGE_SIZE), ARRIVES)
    expect(within(gridSection('Records')).getByText(text('options.more', { count: DEFAULT_MAX_PAGE_SIZE }))).toBeTruthy()
    expect(document.activeElement).toBe(combobox(name))
  })

  // Tab takes the customer moved to and goes on to the row's next editable
  // cell, as 0179's Tab does; Escape with the list open closes it, and
  // Escape again puts back the customer the cell began with and ends the
  // edit on its cell.
  test('Tab takes the customer moved to and goes on, and Escape twice gives the cell up', async () => {
    const notes = stamp('tabbed')
    const record = await freshOrder(formId, notes)
    const user = await opened('React', formId, notes, record)
    const name = await editCustomer(user, record)
    await retype(user, 'Zweite')
    await waitFor(() => expect(offered()).toContain(SECOND_CUSTOMER.name), ARRIVES)
    while (active(name) !== SECOND_CUSTOMER.name) await user.keyboard('{ArrowDown}')
    await user.keyboard('{Tab}')
    await waitFor(() => expect(focusedName()).toMatch(new RegExp(`^(?!Customer).*, Order ${recordKey(record)}$`)), ARRIVES)
    await shows('React', 'Customer', SECOND_CUSTOMER.name)

    await user.keyboard('{Shift>}{Tab}{/Shift}')
    await waitFor(() => expect(focusedName()).toBe(name), ARRIVES)
    await retype(user, 'Muster')
    await waitFor(() => expect(offered()).toContain('Muster AG'), ARRIVES)
    while (active(name) !== 'Muster AG') await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    await shows('React', 'Customer', 'Muster AG')
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered().length).toBeGreaterThan(0), ARRIVES)
    await user.keyboard('{Escape}')
    expect(offered()).toEqual([])
    expect(document.activeElement).toBe(combobox(name))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(cellOf(record, 'customer')), ARRIVES)
    // The cell's pick given up: the customer it began with, the one Tab took.
    await shows('React', 'Customer', SECOND_CUSTOMER.name)
  })

  // Text that names no customer is never written: the cell keeps its
  // customer and the line says why, in the form's words; and a search the
  // network lost changes nothing and says so (0022). Either written would
  // be a label sent as a key, which the server refuses as no customer.
  test('text that names no customer, and a search that is lost, each keep the customer and say why', async () => {
    const notes = stamp('kept')
    const record = await freshOrder(formId, notes)
    const losing = { on: false }
    const held = holdingRequests(plane.fetch, ({ path }) => losing.on && path.startsWith(`/v1/forms/${formId}/lookups/`) && path.endsWith('/query'))
    const user = await opened('React', formId, notes, record, held.fetch)
    await editCustomer(user, record)
    await retype(user, 'Nobody at all')
    await user.keyboard('{Tab}')
    await waitFor(() => expect(line()).toBe(refusedSaid('Customer', text)), ARRIVES)
    await shows('React', 'Customer', 'Muster AG')

    await new Promise((resolve) => setTimeout(resolve, PAST_THE_DEBOUNCE_MS))
    losing.on = true
    await editCustomer(user, record)
    await waitFor(() => expect(held.held).toHaveLength(1), ARRIVES)
    await held.fail()
    await waitFor(() => expect(line()).toBe(failedSaid('Customer', text)), ARRIVES)
    await shows('React', 'Customer', 'Muster AG')
  })

  // A search out when the cell is left is aborted, so the database stops
  // on the person's leaving (0061): the signal it was sent with says so.
  test('a search out when the cell is left is aborted', async () => {
    const notes = stamp('aborted')
    const record = await freshOrder(formId, notes)
    const signals: AbortSignal[] = []
    const holding = { on: false }
    const held = holdingRequests(plane.fetch, ({ path }) => holding.on && path.startsWith(`/v1/forms/${formId}/lookups/`) && path.endsWith('/query'))
    const watching: typeof fetch = async (input, init) => {
      const path = new URL(input instanceof Request ? input.url : String(input), 'http://host.test').pathname
      if (holding.on && path.endsWith('/query') && init?.signal !== undefined && init.signal !== null) signals.push(init.signal)
      return held.fetch(input, init)
    }
    const user = await opened('React', formId, notes, record, watching)
    // The form's own typeahead searches once it is drawn, past its debounce; it is answered before the cell's is held.
    await new Promise((resolve) => setTimeout(resolve, PAST_THE_DEBOUNCE_MS))
    holding.on = true
    await editCustomer(user, record)
    await waitFor(() => expect(held.held).toHaveLength(1), ARRIVES)
    expect(signals.map((signal) => signal.aborted)).toEqual([false])
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(cellOf(record, 'customer')), ARRIVES)
    expect(signals.map((signal) => signal.aborted)).toEqual([true])
    await held.fail().catch(() => {})
  })

  // The new record's row searches as the new record's form does, under the
  // create's filter, and a pick there is that form's; a saved record's cell
  // under the update's. A cell that asked under another operation would
  // offer a customer the save then refuses.
  test('the new record’s row picks under the create’s filter, into the new record’s form', async () => {
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    await chooseRenderer(user, 'React')
    await newRecord(user)
    await screen.findByRole('heading', { level: 3, name: 'New record' }, ARRIVES)
    await waitFor(() => expect(pinnedRows(records())).not.toHaveLength(0), ARRIVES)
    const pinned = pinnedRows(records()).at(-1)
    const cell =
      pinned === undefined
        ? undefined
        : within(pinned)
            .queryAllByRole('gridcell')
            .find((each) => each.getAttribute('col-id') === 'customer')
    if (cell === undefined) throw new Error('no Customer cell in the new row')
    const from = plane.sent.length
    cell.focus()
    await user.keyboard('{F2}')
    const name = 'Customer, new record'
    await waitFor(() => expect(focusedName()).toBe(name), ARRIVES)
    await retype(user, 'Zweite')
    await waitFor(() => expect(offered()).toContain(SECOND_CUSTOMER.name), ARRIVES)
    while (active(name) !== SECOND_CUSTOMER.name) await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    await shows('React', 'Customer', SECOND_CUSTOMER.name)
    expect(searches(formId, from).every((each) => each.operation === 'create')).toBe(true)
    expect(searches(formId, from).length).toBeGreaterThan(0)
  })

  // The customer a cell lists before its name has come -- Duplicate
  // record's copy, whose row under the page draws it by its key -- picked
  // there is drawn by its name once the record is created, the create
  // asking for it. A cell that took the key it listed for the customer's
  // name would leave the Created row drawing the key, and asking nothing.
  test('a customer picked before its name has come is drawn by its name once its record is created', async () => {
    const notes = stamp('unnamed')
    const record = await freshOrder(formId, notes)
    const holding = { on: false }
    const held = holdingRequests(plane.fetch, ({ path }) => holding.on && path.startsWith(`/v1/forms/${formId}/lookups/`))
    const user = await opened('React', formId, notes, record, held.fetch)
    await user.click(screen.getByRole('button', { name: 'Duplicate record' }))
    await screen.findByRole('heading', { level: 3, name: 'New record' }, ARRIVES)
    await shows('React', 'Customer', 'Muster AG')
    const cell = await waitFor(() => {
      const found = pinnedCustomer(NEW_MARK)
      if (found === undefined) throw new Error('no Customer cell in the new row')
      return found
    }, ARRIVES)
    // The form's typeahead asks nothing more once past its debounce; the cell's requests -- the customer's name, a page -- are held.
    await new Promise((resolve) => setTimeout(resolve, PAST_THE_DEBOUNCE_MS))
    holding.on = true
    cell.focus()
    await user.keyboard('{F2}')
    const name = 'Customer, new record'
    await waitFor(() => expect(focusedName()).toBe(name), ARRIVES)
    await waitFor(() => expect(held.held.length).toBeGreaterThan(0), ARRIVES)
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(active(name)).not.toBeNull(), ARRIVES)
    await user.keyboard('{Enter}')
    holding.on = false
    await user.keyboard('{Enter}')
    await waitFor(() => expect(line()).toMatch(/^Created Order \d+\.$/), ARRIVES)
    const made = /^Created Order (\d+)\.$/.exec(line())?.[1] ?? ''
    await waitFor(() => expect(pinnedCustomer(`${made}Created ${made}`)?.textContent).toBe('Muster AG'), ARRIVES)
    while (held.held.length > 0) await held.fail()
  })

  // Under Both the grid edits the React pane's form (0179): the pick is
  // that form's, and the Angular pane's stays a draft of its own (0029).
  test('under Both, the React pane’s form takes the pick and the Angular pane’s keeps its own', async () => {
    const notes = stamp('both')
    const record = await freshOrder(formId, notes)
    const user = await opened('Both', formId, notes, record)
    const name = await editCustomer(user, record)
    await retype(user, 'Zweite')
    await waitFor(() => expect(offered()).toContain(SECOND_CUSTOMER.name), ARRIVES)
    while (active(name) !== SECOND_CUSTOMER.name) await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    await shows('React', 'Customer', SECOND_CUSTOMER.name)
    expect(control('Angular', 'Customer').value).toBe('Muster AG')
  })
})
