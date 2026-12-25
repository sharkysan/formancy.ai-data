import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { recordKey } from '@formancy/data-client'
import { audit, paragraphs, unnamed } from './test-accessible.js'
import {
  answer,
  answeredOnce,
  chooseRenderer,
  control,
  formLink,
  lastSave,
  load,
  loaded,
  mount,
  notice,
  openForm,
  pane,
  paper,
  RENDERERS,
  said,
  signIn,
} from './test-host.js'
import type { RendererName, User } from './test-host.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * A record's next step beside its state (0213), through the page and the
 * real server on both engines: the order form whose status the clerk moves
 * from draft to placed to shipped (test-plane.ts's ORDER_MOVES), as
 * moves.test.tsx opens it, and the one whose placed order may be a draft
 * again (RETURNING_MOVES). step-region.test.tsx holds what the button and
 * its question do, with no database; here it is that the server takes the
 * step as it takes a Save -- once, the typed work with it -- and refuses a
 * stale one, on either page (0210) and under both renderers, and that it
 * takes the way back of a step taken without asking (0220).
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ moves: true, returning: true })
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

/** What an update of a stale record answers, the server's sentence. */
const STALE = 'The record changed since it was read. Reload it, review the changes, and save again.'

/** A fresh order of tenant 1's in `status`, made beside the page. */
async function orderIn(status: 'draft' | 'placed', { formId }: Engine): Promise<string> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  const source = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(formId, source, { operation: 'create', search: 'Muster' })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error('no customer to order for')
  const created = await plane.clerk.create(formId, { customer: found.value.rows[0].token, order_date: EDGES.orderDate, status, amount: '1' })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return created.value.record
}

/** The order's status and notes as the server reads them, beside the page. */
async function stored({ formId }: Engine, record: string): Promise<{ status: unknown; notes: unknown }> {
  const read = await plane.clerk.read(formId, record)
  if (!read.ok) throw new Error(read.message)
  return { status: read.value.answers['status'], notes: read.value.answers['notes'] }
}

/** A step's button in a renderer's paper, once it is drawn. */
const step = (renderer: RendererName, name: string): Promise<HTMLElement> => within(paper(renderer)).findByRole('button', { name }, ARRIVES)

/** The states Status offers in a renderer's paper: every option but the empty one a choice starts with. */
const states = (renderer: RendererName): string[] =>
  within(control(renderer, 'Status'))
    .getAllByRole<HTMLOptionElement>('option')
    .map(({ value }) => value)
    .filter((value) => value !== '')

/** The writes of a record the page has sent since `from` requests were. */
const writes = (from: number): string[] =>
  plane.sent
    .slice(from)
    .map(({ path }) => path)
    .filter((path) => /\/records\/(create|update|save)$/.test(path))

/** The question asked by `button` and answered with `yes`. */
async function take(user: User, renderer: RendererName, button: string, yes: string): Promise<void> {
  await user.click(await step(renderer, button))
  const question = await within(pane(renderer)).findByRole('region', { name: `${renderer} ${button}?` }, ARRIVES)
  await waitFor(() => expect(document.activeElement).toBe(question))
  await user.click(within(question).getByRole('button', { name: yes }))
}

describe.each(ENGINES)('a record’s next step on $engine', (engine) => {
  // The typed note and the new state in one update, stored once; then a
  // shipped order goes nowhere and offers no step, in the form that shipped
  // it and opened again alike (0220): offered a placed order's choice still,
  // each of it would be refused. A step with a request of its own would leave
  // the note behind, or store the order in two versions. Not run where it was
  // written: CI's is its first run.
  test.each(RENDERERS)('in %s, ships an order with the note typed into it, in one save', async (renderer) => {
    const record = await orderIn('placed', engine)
    const user = await openForm(plane, engine.moves)
    await load(user, record)
    await loaded(record)
    await step(renderer, 'Mark as shipped')
    await answer(user, renderer, 'Notes', 'leave it at the gate')
    await step(renderer, 'Save and mark as shipped')
    expect(await audit()).toEqual([])
    const before = plane.sent.length
    await user.click(await step(renderer, 'Save and mark as shipped'))
    await within(pane(renderer)).findByRole('region', { name: `${renderer} Save and mark as shipped?` }, ARRIVES)
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    expect(writes(before)).toEqual([])
    await user.click(within(paper(renderer)).getByRole('button', { name: 'Save and mark it as shipped' }))
    await said(renderer, /^Saved\.$/)
    expect(writes(before).map((path) => path.slice(path.lastIndexOf('/') + 1))).toEqual(['update'])
    expect(await stored(engine, record)).toEqual({ status: 'shipped', notes: 'leave it at the gate' })
    await waitFor(
      () => expect({ disabled: control(renderer, 'Status').disabled, states: states(renderer) }).toEqual({ disabled: true, states: ['shipped'] }),
      ARRIVES,
    )
    expect(within(paper(renderer)).queryByRole('button', { name: /mark as/i })).toBeNull()

    await load(user, record)
    await loaded(record)
    await waitFor(() => expect(control(renderer, 'Status').disabled).toBe(true), ARRIVES)
    expect(within(paper(renderer)).queryByRole('button', { name: /mark as/i })).toBeNull()
  })

  // A clerk may make a placed order a draft again: one press places it,
  // asks nothing and stores it once, a double press too. And what stands for
  // the question is there: the server takes the move back as it takes any
  // other (0112), which nothing without a server shows. Not run where it was
  // written: CI's is its first run.
  test.each(RENDERERS)('in %s, places a draft with one press, and takes it back', async (renderer) => {
    const record = await orderIn('draft', engine)
    const user = await openForm(plane, engine.returning)
    await load(user, record)
    await loaded(record)
    const before = plane.sent.length
    await user.dblClick(await step(renderer, 'Mark as placed'))
    await said(renderer, /^Saved\.$/)
    await waitFor(() => expect(lastSave()).toBe(`Saved Order ${recordKey(record)} (Status). Undo`), ARRIVES)
    expect(within(paper(renderer)).queryByRole('region', { name: /\?$/ })).toBeNull()
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Marked as placed.'), ARRIVES)
    expect(writes(before)).toHaveLength(1)
    expect((await stored(engine, record)).status).toBe('placed')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])

    await user.keyboard('{Control>}z{/Control}')
    await waitFor(() => expect(lastSave()).toBe(`Taken back: Order ${recordKey(record)} (Status).`), ARRIVES)
    expect(writes(before)).toHaveLength(2)
    expect((await stored(engine, record)).status).toBe('draft')
    const again = await step(renderer, 'Mark as placed')
    await waitFor(() => expect(document.activeElement).toBe(again), ARRIVES)
  })

  // Opened as a draft, placed and shipped, the order not opened again
  // between (0220): each step at the version the one before it left, which
  // PostgreSQL counts and SQL Server's rowversion does not, and the record not
  // read again for the form to follow. Not run where it was written: CI's is
  // its first run.
  test.each(RENDERERS)('in %s, places an order and ships it, without opening it again', async (renderer) => {
    const record = await orderIn('draft', engine)
    const user = await openForm(plane, engine.returning)
    await load(user, record)
    await loaded(record)
    await user.click(await step(renderer, 'Mark as placed'))
    await step(renderer, 'Mark as shipped')
    await waitFor(() => expect(lastSave()).toBe(`Saved Order ${recordKey(record)} (Status). Undo`), ARRIVES)
    expect(states(renderer)).toEqual(['placed', 'shipped', 'draft'])
    // The form that did not save stays as it was opened, as after any save.
    const other = renderer === 'React' ? 'Angular' : 'React'
    expect(states(other)).toEqual(['draft', 'placed'])
    expect(await audit()).toEqual([])
    const before = plane.sent.length
    await take(user, renderer, 'Mark as shipped', 'Mark it as shipped')
    await waitFor(() => expect(states(renderer)).toEqual(['shipped']), ARRIVES)
    expect(plane.sent.slice(before).filter(({ path }) => /\/records\/(update|read)$/.test(path))).toHaveLength(1)
    expect((await stored(engine, record)).status).toBe('shipped')
  })

  // A new order is in no state yet: no step, in either renderer.
  test('offers none on a new order', async () => {
    await openForm(plane, engine.moves)
    for (const renderer of RENDERERS) expect(within(paper(renderer)).queryByRole('button', { name: /mark as/i }), renderer).toBeNull()
  })

  // The order changed by somebody else since it was read: the step is
  // refused as a Save is, in the same notice, and the order is not shipped.
  test('refused stale, ships nothing and says so as Save does', async () => {
    const record = await orderIn('placed', engine)
    const user = await openForm(plane, engine.moves)
    await load(user, record)
    await loaded(record)
    await step('React', 'Mark as shipped')
    const read = await plane.clerk.read(engine.formId, record)
    if (!read.ok || read.value.version === null) throw new Error('the order could not be read')
    const changed = await plane.clerk.update(engine.formId, { record, version: read.value.version, answers: { notes: 'by somebody else' } })
    expect(changed.ok).toBe(true)
    await take(user, 'React', 'Mark as shipped', 'Mark it as shipped')
    await waitFor(() => expect(notice('React')).not.toBeNull(), ARRIVES)
    expect(paragraphs(notice('React') as HTMLElement)[0]).toBe(STALE)
    expect(await stored(engine, record)).toEqual({ status: 'placed', notes: 'by somebody else' })
  })

  // The everyday page draws the same record in another frame (0210): the
  // step is there too, and does the same.
  test('is offered and taken on the everyday page', async () => {
    const record = await orderIn('placed', engine)
    const user = mount(plane.fetch, { page: 'everyday' })
    await signIn(user, TOKENS.clerk)
    await user.click(await formLink(engine.moves))
    await screen.findByRole('heading', { level: 2, name: 'Order' }, ARRIVES)
    await answeredOnce('Records')
    await chooseRenderer(user)
    await load(user, record)
    await loaded(record)
    await take(user, 'Angular', 'Mark as shipped', 'Mark it as shipped')
    await said('Angular', /^Saved\.$/)
    expect((await stored(engine, record)).status).toBe('shipped')
  })
})
