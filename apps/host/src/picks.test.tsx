import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, waitFor, within } from '@testing-library/react'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { answer, chooseCustomer, load, openForm, paper, said, save, shows } from './test-host.js'
import { EDGES, ENGINES, startPlane } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * A lookup that offers only the rows its condition admits (0189), through
 * the page, against the real server on both engines: the order form whose
 * customer lookup offers active customers alone. An order made for a
 * customer who has since become inactive still shows the customer's name,
 * and a save that changes something else is stored with it; a customer
 * chosen while active and made inactive before the save is refused on
 * Customer, in the words any selection that is not an option gets. The
 * page changes nothing for it: what it shows is what the server answers.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ picks: true })
})

afterAll(async () => {
  await plane?.close()
})

afterEach(cleanup)

const NOT_AN_OPTION = 'This is not one of the options this form offers.'

/** A customer number of its own per case, so cases on one database never meet. */
const NUMBERS: Readonly<Record<string, number>> = { 'pg kept': 8311, 'pg refused': 8312, 'ms kept': 8321, 'ms refused': 8322 }

/** An order of tenant 1's for a fresh active customer, made beside the page: its token, and the customer's. */
async function orderFor({ active }: Engine, no: number, name: string): Promise<{ record: string; customer: string }> {
  const definition = await plane.clerk.form(active)
  if (!definition.ok) throw new Error(definition.message)
  const source = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(active, source, { operation: 'create', search: name })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error(`customer ${String(no)} was not offered`)
  const customer = found.value.rows[0].token
  const created = await plane.clerk.create(active, { customer, order_date: EDGES.orderDate, status: 'placed', amount: '1' })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return { record: created.value.record, customer }
}

describe.each(ENGINES)('a lookup offering active customers on $engine', (engine) => {
  const { connection, active } = engine

  // The customer an order holds keeps its name after it is made inactive,
  // and a save of the Amount alone is stored with that customer: the
  // server checks a selection sent back as it was read under the tenant's
  // filter alone. Watched only in CI, where Docker runs.
  test('shows the name of an inactive customer an order holds, and stores a save that does not change it', async () => {
    const no = NUMBERS[`${connection} kept`] ?? 0
    const name = `Ruhend Kunde ${String(no)}`
    await plane.db.insertCustomer(connection, no, name)
    const { record, customer } = await orderFor(engine, no, name)
    await plane.db.deactivateCustomer(connection, no)

    const user = await openForm(plane, active)
    await load(user, record)
    await shows('React', 'Customer', name)
    await answer(user, 'React', 'Amount', '3')
    await save(user, 'React')
    await said('React', /^Saved\.$/)

    const stored = await plane.clerk.read(active, record)
    expect(stored.ok && { amount: stored.value.answers['amount'], customer: stored.value.answers['customer'] }).toEqual({ amount: '3.0000', customer })
  })

  // A customer offered and chosen while active, made inactive before the
  // save, is no pick: the save is refused on Customer, as a customer
  // deleted meanwhile is (problems.test.tsx). Watched only in CI.
  test('refuses a customer chosen while active and made inactive before the save, on Customer', async () => {
    const no = NUMBERS[`${connection} refused`] ?? 0
    const name = `Wechsel Kunde ${String(no)}`
    await plane.db.insertCustomer(connection, no, name)
    const user = await openForm(plane, active)

    await chooseCustomer(user, 'React', 'Wechsel', name)
    await answer(user, 'React', 'Order date', EDGES.orderDate)
    await answer(user, 'React', 'Status', 'placed')
    await answer(user, 'React', 'Amount', '42.5')
    await plane.db.deactivateCustomer(connection, no)
    await save(user, 'React')

    const customer = within(paper('React')).getByRole('combobox', { name: 'Customer' })
    await waitFor(() => expect(computeAccessibleDescription(customer)).toBe(NOT_AN_OPTION), { timeout: 15_000 })
    await said('React', /^Not saved\. A selection is not one of the options\.$/)
  })
})
