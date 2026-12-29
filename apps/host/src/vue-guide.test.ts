import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { UserEvent } from '@testing-library/user-event'
import { createDataClient } from '@formancy/data-client'
import type { DataClient, FormRecord, PublishedForm } from '@formancy/data-client'
import { createApp, h } from 'vue'
import PublishedFormVue from 'guide:PublishedForm.vue'
import { audit, unnamed } from './test-accessible.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Plane } from './test-plane.js'

/*
 * docs/guide/vue.md's component, as a reader copies it (0246): taken out of
 * the page (vitest.config.ts), compiled, and filled in against the real
 * server over both databases. What it draws is found by role and accessible
 * name (formancy.ai 0034), and what it stored is asked of the server by a
 * client of its own.
 *
 * That Vue draws a generated form as React and Angular do is the examples
 * page's previews.test.tsx's; here it is the page around the form, whose
 * mistakes are the ones a host makes.
 */
let plane: Plane
let app: ReturnType<typeof createApp> | undefined

beforeAll(async () => {
  plane = await startPlane()
})
afterAll(async () => {
  await plane?.close()
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.replaceChildren()
})

const ARRIVES = { timeout: 15_000 }
let made = 0
const stamp = (): string => `vue ${String(Date.now())} ${String((made += 1))}`

/** The component over `record`, or empty for a new one, with the client it is given. */
async function open(formId: string, record?: FormRecord): Promise<{ user: UserEvent; client: DataClient; published: PublishedForm }> {
  const client = createDataClient({ token: () => TOKENS.clerk, fetch: plane.fetch })
  const published = await client.form(formId)
  if (!published.ok) throw new Error(published.message)
  document.documentElement.lang = 'en'
  document.title = 'An order'
  const host = document.body.appendChild(document.createElement('main'))
  app = createApp({ render: () => h(PublishedFormVue, { client, id: formId, published: published.value, ...(record === undefined ? {} : { record }) }) })
  app.mount(host)
  await screen.findByRole('button', { name: 'Save' }, ARRIVES)
  return { user: userEvent.setup(), client, published: published.value }
}

const box = (name: string): HTMLInputElement => screen.getByLabelText<HTMLInputElement>(name)
const save = (user: UserEvent): Promise<void> => user.click(screen.getByRole('button', { name: 'Save' }))
/** The component's own line, the first status on the page: the typeahead has one too. */
const line = (): string => screen.getAllByRole('status')[0]?.textContent ?? ''
const says = (words: RegExp): Promise<void> => waitFor(() => expect(line()).toMatch(words), ARRIVES)
const writes = (): string[] => plane.sent.filter(({ url }) => /\/records\/(?:create|update)$/.test(url)).map(({ url }) => url)

/** The one order noted `notes`, as the server holds it. */
async function stored(formId: string, notes: string): Promise<FormRecord> {
  const found = await plane.clerk.list(formId, { search: notes })
  if (!found.ok || found.value.rows.length !== 1) throw new Error(`${found.ok ? String(found.value.rows.length) : found.message} orders noted ${notes}`)
  return found.value.rows[0] as FormRecord
}

describe.each(ENGINES)("the guide's Vue component on $engine", ({ connection, formId }) => {
  // A new order sent as it was typed is refused for the number the database
  // gives it, and one without its customer for a sentence nobody can find.
  test('creates an order: says what is missing, finds the customer, and shows the record as stored', async () => {
    const notes = stamp()
    const { user } = await open(formId)
    expect([box('Id').disabled, box('Customer').disabled]).toEqual([true, false])
    plane.sent.length = 0
    await save(user)
    const summary = await screen.findByRole('link', { name: /^Customer/ }, ARRIVES)
    expect(summary).toBeTruthy()
    expect(writes()).toEqual([])
    expect([await audit(), unnamed()]).toEqual([[], []])

    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Muster')
    await user.click(await screen.findByRole('option', { name: 'Muster AG' }, ARRIVES))
    await user.type(box('Order date'), EDGES.orderDate)
    await user.type(box('Amount'), '12.5')
    await user.type(box('Notes'), notes)
    // Twice, as a person who saw nothing happen does: one order is made of it.
    await Promise.all([save(user), save(user)])
    await says(/^Saved\.$/)
    const record = await stored(formId, notes)
    expect(record.answers).toMatchObject({ amount: '12.5000', notes })
    await waitFor(
      () => expect([box('Id').value, box('Amount').value, box('Customer').value]).toEqual([String(record.answers['id']), '12.5000', 'Muster AG']),
      ARRIVES,
    )
  })

  // A page that said "Saved" over somebody else's change would have written
  // over it (0015), and one that opened the record anew would have thrown
  // away what was typed. The version it saves over is the last save's own: a
  // component that kept the first would be refused its second change.
  test('changes an order twice, and is refused once somebody else has changed it', async () => {
    const notes = stamp()
    const made = await plane.clerk.create(formId, { ...(await anOrder(formId)), notes, group: 'Shop' })
    if (!made.ok) throw new Error('no order to change')
    const { user } = await open(formId, made.value)
    await user.clear(box('Amount'))
    await user.type(box('Amount'), '7')
    await save(user)
    await says(/^Saved\.$/)
    await waitFor(() => expect(box('Amount').value).toBe('7.0000'), ARRIVES)
    await user.clear(box('Group'))
    await save(user)
    await waitFor(async () => expect((await stored(formId, notes)).answers).toMatchObject({ amount: '7.0000', group: '' }), ARRIVES)
    const changed = await stored(formId, notes)

    const theirs = await plane.clerk.update(formId, { record: changed.record ?? '', version: changed.version ?? '', answers: { group: 'Theirs' } })
    expect(theirs.ok).toBe(true)
    await user.type(box('Group'), 'Mine')
    await save(user)
    await says(/changed since it was read/)
    expect(box('Group').value).toBe('Mine')
    expect((await stored(formId, notes)).answers).toMatchObject({ group: 'Theirs' })
  })

  // "Not saved" would have somebody make the order again, and there would be two.
  test('does not call an order unsaved whose answer was lost', async () => {
    const notes = stamp()
    const { user } = await open(formId)
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Muster')
    await user.click(await screen.findByRole('option', { name: 'Muster AG' }, ARRIVES))
    await user.type(box('Order date'), EDGES.orderDate)
    await user.type(box('Amount'), '3')
    await user.type(box('Notes'), notes)
    plane.lose.set(connection, 'after')
    await save(user)
    await says(/^No answer came/)
    expect((await stored(formId, notes)).answers).toMatchObject({ amount: '3.0000' })
  })
})

/** What an order of tenant 1's needs, its customer looked up as a page does. */
async function anOrder(formId: string): Promise<Record<string, unknown>> {
  const published = await plane.clerk.form(formId)
  if (!published.ok) throw new Error(published.message)
  const source = published.value.form.model.fields.find((field) => field.key === 'customer') as { optionsSource?: string } | undefined
  const found = await plane.clerk.query(formId, source?.optionsSource ?? '', { operation: 'create', search: 'Muster' })
  if (!found.ok) throw new Error(found.message)
  return { customer: found.value.rows[0]?.token, order_date: EDGES.orderDate, status: 'draft', amount: '5' }
}
