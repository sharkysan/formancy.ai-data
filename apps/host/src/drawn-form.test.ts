import { describe, expect, test, vi } from 'vitest'
import type { FormEngine } from '@formancy/core'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { drawnCopies } from './drawn-copies.js'
import { createSession } from './session.js'
import type { Session } from './session.js'
import { stepsNow } from './step-region.js'
import { memory, orderForm } from './test-memory.js'
import type { WithRows } from './with-rows.js'

/*
 * A form that follows the state its record was saved in (0220), without a
 * page: what its state field offers after each kind of save, what stays the
 * same object under whoever draws it, and what keeps it as it is. Over
 * records from memory: a draft is placed, a placed order shipped or a draft
 * again. What the renderers do with it is step-region.test.tsx's.
 */

/** Order 1, a draft, open in a form over `data`. */
function opened(client: DataClient, { form = orderForm(), rows }: { form?: PublishedForm; rows?: WithRows } = {}): Session {
  const session = createSession({ client, formId: 'order', definition: form, renderer: 'react', ...(rows === undefined ? {} : { rows }) })
  session.open({ record: 'k1:1', version: '1', answers: { amount: '1.00', status: 'draft', notes: 'note 1', changed: 'at 1' } })
  return session
}

/** The states its state field offers, as it is drawn now; and the steps beside it. */
const offers = (session: Session): Array<string | undefined> | undefined =>
  session
    .opened()
    .engine.schema()
    .model.fields.find(({ key }) => key === 'status')
    ?.options?.map(({ value }) => value)
const steps = (session: Session): string[] => stepsNow(session, session.opened().engine)?.steps.map(({ to }) => to) ?? []

const save = async (session: Session, answers: Record<string, unknown> = {}): Promise<string | undefined> => {
  const { engine } = session.opened()
  for (const [key, value] of Object.entries(answers)) engine.setValue([key], value)
  return (await session.save({ ok: engine.submit().ok, data: engine.value() }))?.kind
}

/** `form` with each field published as text, its state among them: what the generator draws of a column no check lists the values of. */
const asText = (form: PublishedForm): PublishedForm => ({
  ...form,
  form: { ...form.form, model: { fields: form.form.model.fields.map(({ options: _options, ...field }) => ({ ...field, type: 'text' as const })) } },
})

describe('a form over a state', () => {
  // Opened on a draft, the form offered a draft's choice for as long as it
  // was open: a placed order could not be shipped from it, and a shipped one
  // was offered two states the server refuses.
  test('follows the state each save leaves its record in', async () => {
    const session = opened(memory().client)
    expect({ offers: offers(session), steps: steps(session) }).toEqual({ offers: ['draft', 'placed'], steps: ['placed'] })
    expect(await save(session, { status: 'placed' })).toBe('saved')
    expect({ offers: offers(session), steps: steps(session) }).toEqual({ offers: ['placed', 'draft', 'shipped'], steps: ['draft', 'shipped'] })
    expect(await save(session, { status: 'shipped' })).toBe('saved')
    expect({ offers: offers(session), steps: steps(session), disabled: session.opened().engine.getFieldSnapshot(['status']).disabled }).toEqual({
      offers: ['shipped'],
      steps: [],
      disabled: true,
    })
    expect({ work: session.work(), version: session.state().version }).toEqual({ work: null, version: '3' })
  })

  // Everything on the page that knows the form knows it by its generation or
  // its engine: the line that says Saved, the grid's row, what the guard
  // asks about. Another of either is another form, which starts clean.
  test('is the same form to whoever holds it, and tells them once', async () => {
    const session = opened(memory().client)
    const before = session.opened()
    const field = vi.fn()
    const whole = vi.fn()
    const gone = vi.fn()
    before.engine.subscribeField(['status'], field)
    before.engine.subscribe(whole)
    before.engine.subscribe(gone)()
    await save(session, { status: 'placed' })
    expect(session.opened()).toBe(before)
    expect(before.engine.getFieldSnapshot(['status'])).toMatchObject({ value: 'placed', disabled: false, touched: false })
    expect(gone).not.toHaveBeenCalled()
    expect(field).toHaveBeenCalled()
    // What is typed after it reaches the same listeners: left on the engine before, they would hear of nothing.
    field.mockClear()
    whole.mockClear()
    before.engine.setValue(['status'], 'shipped')
    expect({ field: field.mock.calls.length, value: (before.engine.value() as Record<string, unknown>)['status'], changed: session.changed() }).toEqual({
      field: 1,
      value: 'shipped',
      changed: true,
    })
    expect(whole).toHaveBeenCalled()
  })

  // Typed while the save was out, a note is newer than what was stored: a
  // form drawn over the record would lose it. It follows with the save of it.
  test('stays as it is with something typed since, and follows once that is saved', async () => {
    const data = memory()
    const session = opened(data.client)
    data.hold()
    const sent = save(session, { status: 'placed' })
    session.opened().engine.setValue(['notes'], 'typed since')
    data.answer()
    expect(await sent).toBe('saved')
    expect({ offers: offers(session), notes: (session.opened().engine.value() as Record<string, unknown>)['notes'] }).toEqual({
      offers: ['draft', 'placed'],
      notes: 'typed since',
    })
    expect(await save(session)).toBe('saved')
    expect(offers(session)).toEqual(['placed', 'draft', 'shipped'])
  })

  // Nor beside a row of the record typed into while the save was out: it is
  // saved with the record (0155), whose form waits for it as for its own.
  test('stays as it is while a row saved with the record holds a change', async () => {
    let carries = false
    const rows = { carries: () => carries, held: () => null, subscribe: () => () => undefined } as unknown as WithRows
    const data = memory()
    const session = opened(data.client, { rows })
    data.hold()
    const sent = save(session, { status: 'placed' })
    carries = true
    data.answer()
    await sent
    expect(offers(session)).toEqual(['draft', 'placed'])
  })

  // An Undo puts the state back (0217), and the form with it: left at the
  // choice of a placed order, it would offer to ship a draft.
  test('follows an Undo', async () => {
    const session = opened(memory().client)
    await save(session, { status: 'placed' })
    session.restored({ record: 'k1:1', version: '3', answers: { amount: '1.00', status: 'draft', notes: 'note 1', changed: 'at 3' } })
    expect({ offers: offers(session), steps: steps(session), work: session.work() }).toEqual({ offers: ['draft', 'placed'], steps: ['placed'], work: null })
  })

  // A create is the save that puts a record in its first state: a new order
  // stored as a draft may be placed, and no longer chooses where to start.
  test('follows a create', async () => {
    const session = createSession({ client: memory().client, formId: 'order', definition: orderForm(), renderer: 'react' })
    session.open()
    expect(offers(session)).toEqual(['draft'])
    expect(await save(session, { amount: '9.00', status: 'draft' })).toBe('created')
    expect({ offers: offers(session), steps: steps(session) }).toEqual({ offers: ['draft', 'placed'], steps: ['placed'] })
  })

  // A renderer chooses a field's control by its kind, Angular's once: a state
  // drawn as a text box where it goes nowhere would be a select with nothing
  // in it. Asked of a state published as text, and of a new record too, which
  // nobody here may start in a state.
  test('has fields of the same kinds in every state', () => {
    const { moves } = orderForm()
    if (moves === null) throw new Error('the orders hold no state')
    const text = asText({ ...orderForm(), moves: { ...moves, moves: moves.moves.filter(({ from }) => from !== null) } })
    const copies = drawnCopies(text)
    const kinds = (form: FormSchema | null): string[] | undefined => form?.model.fields.map(({ key, type }) => `${key} ${type}`)
    const first = kinds(copies.of(undefined, false))
    expect(first).toContain('status select')
    for (const status of ['draft', 'placed', 'shipped']) {
      expect({ status, kinds: kinds(copies.moved({ record: 'k1:1', version: '1', answers: { status } })) }).toEqual({ status, kinds: first })
    }
  })

  // Each has its state in another control than a followed form would give it,
  // which Angular's renderer cannot change to: a next version draws the state
  // as published, a text box, and so is a record drawn for who may not update
  // it. Both stay as they are until they are opened again.
  test('stays as it was created for who may not update it, and as a next version', async () => {
    const text = asText(orderForm())
    const created = createSession({
      client: memory().client,
      formId: 'order',
      definition: { ...text, operations: ['read', 'create'] },
      renderer: 'react',
    })
    created.open()
    expect(await save(created, { amount: '9.00', status: 'draft' })).toBe('created')
    expect(offers(created)).toEqual(['draft'])

    const data = memory()
    const supersede = async () => ({ ok: true as const, value: { ...data.stored('k1:2'), version: '1' } })
    const next = createSession({ client: { ...data.client, supersede }, formId: 'order', definition: text, renderer: 'react' })
    next.open({ record: null, version: null, answers: { amount: '1.00', status: 'draft' } }, { record: 'k1:1', version: '1' })
    const drawn = next.opened().engine.schema()
    expect(await save(next, { amount: '2.00' })).toBe('created')
    expect(next.opened().engine.schema()).toBe(drawn)
  })

  // Refused, the record is where it was: a form that followed what it sent
  // would offer what the server has just said no to.
  test('stays as it is after a save that was not stored', async () => {
    const data = memory()
    const session = opened(data.client)
    data.refuse({ status: 403, code: 'transition-denied', message: 'Refused.' })
    expect(await save(session, { status: 'placed' })).toBe('refused')
    expect(offers(session)).toEqual(['draft', 'placed'])
  })

  // A form no state is held in, or whose state its person may not read, is
  // the one it was opened as: there is nothing for it to follow.
  test('has nothing to follow without moves, or without the state', async () => {
    const without = opened(memory().client, { form: orderForm({ moves: null }) })
    const was = (session: Session): ReturnType<FormEngine['schema']> => session.opened().engine.schema()
    const plain = was(without)
    await save(without, { status: 'placed' })
    expect(was(without)).toBe(plain)

    const data = memory()
    const update = async (form: string, request: Parameters<DataClient['update']>[1]) => {
      const outcome = await data.client.update(form, request)
      if (!outcome.ok) return outcome
      const { status: _status, ...answers } = outcome.value.answers
      return { ok: true as const, value: { ...outcome.value, answers } }
    }
    const unread = createSession({ client: { ...data.client, update }, formId: 'order', definition: orderForm(), renderer: 'react' })
    unread.open({ record: 'k1:1', version: '1', answers: { amount: '1.00', notes: 'note 1' } })
    const drawn = was(unread)
    expect(await save(unread, { notes: 'typed' })).toBe('saved')
    expect(was(unread)).toBe(drawn)
  })
})
