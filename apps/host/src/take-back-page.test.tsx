import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { recordKey } from '@formancy/data-client'
import { CHANGED_SINCE, LOADING_DROPS, MAY_HAVE_GONE } from './take-back.js'
import { audit, unnamed } from './test-accessible.js'
import {
  answer,
  answeredOnce,
  chooseCustomer,
  chooseRenderer,
  dataRows,
  formLink,
  gridSection,
  lastSave,
  load,
  loaded,
  mount,
  openForm,
  openWith,
  RENDERERS,
  said,
  save,
  searchRecords,
  shows,
  signIn,
  stamp,
} from './test-host.js'
import type { User } from './test-host.js'
import { losingWrites } from './test-network.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'
import { done, openRows, recordSave, rowAnswer, rowCell, rowsTab, rowTexts } from './test-rows.js'
import { SECOND_CUSTOMER } from './test-values.js'

/*
 * Undo of a saved record (0217) through the page and the real server, on both
 * engines: that what a database stored is put back as it was read -- a
 * lookup's choice, an exact amount, a note, and the lines saved with an
 * order -- at the version the save left, which PostgreSQL counts and SQL
 * Server's rowversion does not; and that the server refuses one it must.
 * What the page does with each answer is last-save.test.ts's and
 * last-save-line.test.tsx's, with no database.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ moves: true, picks: true, saves: true })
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

/** Undo pressed on the line under the list. */
async function takeBack(user: User): Promise<void> {
  await user.click(within(screen.getByRole('status', { name: 'Last save' })).getByRole('button', { name: 'Undo' }))
}

/** Everything the page says at this moment: a save that was not stored says why in its pane. */
const saying = (): string =>
  [...screen.queryAllByRole('status'), ...screen.queryAllByRole('alert')]
    .map((each) => each.textContent ?? '')
    .filter((text) => text !== '')
    .join(' | ')

const line = (words: string): Promise<void> => waitFor(() => expect(lastSave(), saying()).toBe(words), ARRIVES)

/** The token of the customer called `name`, as `formId` offers it. */
async function customer(formId: string, name: string): Promise<string> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  const source = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(formId, source, { operation: 'create', search: name })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error(`${name} was not offered`)
  return found.value.rows[0].token
}

/** An order of tenant 1's, made beside the page, for the customer called `name`. */
async function orderOf(formId: string, name: string, answers: Record<string, unknown> = {}): Promise<string> {
  const created = await plane.clerk.create(formId, {
    customer: await customer(formId, name),
    order_date: EDGES.orderDate,
    status: 'placed',
    amount: '1234.5678',
    notes: 'as it was',
    ...answers,
  })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return created.value.record
}

/** The record as the server reads it, beside the page. */
async function read(formId: string, record: string): Promise<{ version: string | null; answers: Record<string, unknown> }> {
  const found = await plane.clerk.read(formId, record)
  if (!found.ok) throw new Error(found.message)
  return { version: found.value.version, answers: found.value.answers }
}

/** How many updates the page has sent since `from` requests were. */
const updates = (from: number): number => plane.sent.slice(from).filter(({ path }) => path.endsWith('/records/update')).length

describe.each(ENGINES)('taking a save back on $engine', (engine: Engine) => {
  const { formId, connection } = engine

  // The order as read before the save and as read after its Undo, compared
  // whole: an amount cut to a number, a customer sent by name or a note left
  // out would each show. Its version is a new one, since the Undo is a save
  // like any other. Not run where it was written: CI's is its first run.
  test.each(RENDERERS)('in %s, puts a customer, an amount and a note back as they were', async (renderer) => {
    const record = await orderOf(formId, 'Muster')
    const before = await read(formId, record)
    const user = await openForm(plane, formId)
    await load(user, record)
    await loaded(record)
    await shows(renderer, 'Customer', 'Muster AG')
    const from = plane.sent.length
    await chooseCustomer(user, renderer, 'Zweite', SECOND_CUSTOMER.name)
    await answer(user, renderer, 'Amount', '7')
    await answer(user, renderer, 'Notes', 'typed over it')
    await save(user, renderer)
    await said(renderer, /^Saved\.$/)
    await line(`Saved Order ${recordKey(record)} (Customer, Amount and 1 more). Undo`)
    const saved = await read(formId, record)
    expect(saved.answers).toMatchObject({ amount: '7.0000', notes: 'typed over it' })
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])

    await takeBack(user)
    await line(`Taken back: Order ${recordKey(record)} (Customer, Amount and 1 more).`)
    const after = await read(formId, record)
    expect(after.answers).toEqual(before.answers)
    expect(new Set([before.version, saved.version, after.version]).size).toBe(3)
    expect(updates(from)).toBe(2)
    await shows(renderer, 'Customer', 'Muster AG')
    await shows(renderer, 'Amount', '1234.5678')
    await shows(renderer, 'Notes', 'as it was')
    // And the form is at the version the Undo left: its next save is no stale one.
    await answer(user, renderer, 'Notes', 'once more')
    await save(user, renderer)
    await line(`Saved Order ${recordKey(record)} (Notes). Undo`)
    expect((await read(formId, record)).answers['notes']).toBe('once more')
  })

  // Somebody else's change since is theirs to keep: the version sent is the
  // one the save left, which the database no longer holds.
  test('stale, leaves somebody else’s change as it is, and says so', async () => {
    const record = await orderOf(formId, 'Muster')
    const user = await openForm(plane, formId)
    await load(user, record)
    await loaded(record)
    await answer(user, 'React', 'Notes', 'typed over it')
    await save(user, 'React')
    await line(`Saved Order ${recordKey(record)} (Notes). Undo`)
    const saved = await read(formId, record)
    const changed = await plane.clerk.update(formId, { record, version: saved.version ?? '', answers: { amount: '99' } })
    expect(changed.ok).toBe(true)
    await takeBack(user)
    await line(`${CHANGED_SINCE} ${LOADING_DROPS} Load the saved record`)
    expect((await read(formId, record)).answers).toMatchObject({ amount: '99.0000', notes: 'typed over it' })
    // The form still holds what it was saved with: the way to the record as it is now is beside the refusal.
    await user.click(within(screen.getByRole('status', { name: 'Last save' })).getByRole('button', { name: 'Load the saved record' }))
    await shows('React', 'Amount', '99.0000')
  })

  // On the everyday page, another order open since: the row in the list goes
  // back with nothing opened for it, and the order open stays.
  test('reaches an order no longer open, on the everyday page, and its row says so', async () => {
    const notes = stamp('back')
    const [first, second] = [await orderOf(formId, 'Muster', { notes: `${notes} a` }), await orderOf(formId, 'Muster', { notes: `${notes} b` })]
    const user = mount(plane.fetch, { page: 'everyday' })
    await signIn(user, TOKENS.clerk)
    await user.click(await formLink(formId))
    await screen.findByRole('heading', { level: 2, name: 'Order' }, ARRIVES)
    await answeredOnce('Records')
    await searchRecords(
      user,
      notes,
      [first, second].map((token) => token.slice(token.indexOf(':') + 1)),
    )
    const row = (at: number): HTMLElement => dataRows(within(gridSection('Records')).getByRole('grid', { name: 'Records' }))[at] as HTMLElement
    const press = async (at: number): Promise<void> => user.click(within(row(at)).getAllByRole('gridcell')[0] as HTMLElement)
    await press(0)
    await shows('React', 'Notes', `${notes} a`)
    await answer(user, 'React', 'Notes', `${notes} typed`)
    await save(user, 'React')
    await line(`Saved Order ${recordKey(first)} (Notes). Undo`)
    await waitFor(() => expect(within(row(0)).queryByRole('gridcell', { name: `${notes} typed` })).not.toBeNull(), ARRIVES)
    await press(1)
    await shows('React', 'Notes', `${notes} b`)
    await takeBack(user)
    await line(`Taken back: Order ${recordKey(first)} (Notes).`)
    await waitFor(() => expect(within(row(0)).queryByRole('gridcell', { name: `${notes} a` })).not.toBeNull(), ARRIVES)
    expect((await read(formId, first)).answers['notes']).toBe(`${notes} a`)
    await shows('React', 'Notes', `${notes} b`)
  })

  // A customer made inactive is kept by an order that holds it, and picked
  // by none (0189): only the server knows, so the Undo is offered and
  // refused, on the field it is about, with nothing changed.
  test('is refused for a customer no longer offered, and says which field', async () => {
    const no = connection === 'pg' ? 8331 : 8332
    const name = `Frühere Kundin ${String(no)}`
    await plane.db.insertCustomer(connection, no, name)
    const record = await orderOf(engine.active, name)
    await plane.db.deactivateCustomer(connection, no)
    const user = await openForm(plane, engine.active)
    await load(user, record)
    await shows('React', 'Customer', name)
    await chooseCustomer(user, 'React', 'Muster', 'Muster AG')
    await save(user, 'React')
    await line(`Saved Order ${recordKey(record)} (Customer). Undo`)
    const saved = await read(engine.active, record)
    await takeBack(user)
    await line('Not taken back. Customer: This is not one of the options this form offers.')
    expect(await read(engine.active, record)).toEqual(saved)
    await shows('React', 'Customer', 'Muster AG')
  })

  // Shipped has no move back for a clerk, so no Undo is offered with it: the
  // server would refuse the move (0112).
  test('is not offered for an order shipped', async () => {
    const record = await orderOf(formId, 'Muster')
    const user = await openForm(plane, engine.moves)
    await load(user, record)
    await loaded(record)
    await answer(user, 'React', 'Status', 'shipped')
    await save(user, 'React')
    await said('React', /^Saved\.$/)
    await line(`Saved Order ${recordKey(record)} (Status). You cannot move it back from shipped.`)
    expect((await read(formId, record)).answers['status']).toBe('shipped')
  })

  // The order's note and a line's quantity were one save (0155), and go back
  // as one: on SQL Server each row's rowversion is its own, and the order's
  // moves with its lines'.
  test('puts an order and a line saved with it back in one save', async () => {
    const note = stamp('lines')
    const record = await plane.db.insertSavedOrder(connection, note, 2)
    const user = await openRows(plane, engine, record)
    const key = String(rowTexts()[0]?.[0])
    const name = `Order line ${key}`
    await user.click(rowCell(key))
    await rowAnswer(user, 'React', name, 'Quantity', '7')
    await done(user, 'React', name)
    await user.click(within(rowsTab()).getByRole('button', { name: 'Go to Save' }))
    await waitFor(() => expect(document.activeElement).toBe(recordSave('React')), ARRIVES)
    const own = within(screen.getByRole('form', { name: 'Order, React' })).getByLabelText<HTMLInputElement>(/^Note\b/)
    await user.clear(own)
    await user.type(own, 'typed over it')
    await user.click(recordSave('React'))
    await line(`Saved Order ${recordKey(record)} (Note, its rows). Undo`)
    expect((await plane.db.savedLines(connection, record))[0]).toEqual({ no: 1, quantity: 7 })
    const from = plane.sent.length
    await takeBack(user)
    await line(`Taken back: Order ${recordKey(record)} (Note, its rows).`)
    expect(plane.sent.slice(from).filter(({ path }) => /\/records\/(save|update)$/.test(path))).toHaveLength(1)
    expect(await plane.db.savedLines(connection, record)).toEqual([
      { no: 1, quantity: 1 },
      { no: 2, quantity: 2 },
    ])
    expect((await read(engine.savedOrder, record)).answers['note']).toBe(note)
  })

  // The answer lost after the database stored it: one read says that the
  // record has changed, and nothing is sent a second time.
  test('whose answer was lost, is checked and sent once', async () => {
    const record = await orderOf(formId, 'Muster')
    let losing = false
    const lost = losingWrites(plane.fetch, { when: 'after' })
    const user = await openWith((input, init) => (losing ? lost.fetch : plane.fetch)(input, init), formId)
    await chooseRenderer(user, 'React')
    await load(user, record)
    await loaded(record)
    await answer(user, 'React', 'Notes', 'typed over it')
    await save(user, 'React')
    await line(`Saved Order ${recordKey(record)} (Notes). Undo`)
    losing = true
    const from = plane.sent.length
    await takeBack(user)
    await line(`${MAY_HAVE_GONE} Check whether it was taken back`)
    await user.click(screen.getByRole('button', { name: 'Check whether it was taken back' }))
    await line(`The record has changed since, by this Undo or by someone else. ${LOADING_DROPS} Load the saved record`)
    expect(updates(from)).toBe(1)
    await user.click(within(screen.getByRole('status', { name: 'Last save' })).getByRole('button', { name: 'Load the saved record' }))
    await shows('React', 'Notes', 'as it was')
  })
})
