import { afterEach, describe, expect, test, vi } from 'vitest'
import type { DataClient, FormRecord, PublishedForm, SaveBody } from '@formancy/data-client'
import { createLastSave } from './last-save.js'
import type { LastSave } from './last-save.js'
import { createSaveSet } from './save-set.js'
import type { TogetherForm } from './save-set.js'
import { BUSY, createSession } from './session.js'
import type { Session } from './session.js'
import { CHANGED_SINCE, MAY_HAVE_GONE, TAKING_BACK, TYPED_SINCE } from './take-back.js'
import { memory, orderForm } from './test-memory.js'
import type { Memory } from './test-memory.js'

/*
 * The last save and its Undo (0217) over real sessions and records from
 * memory, no page drawn: what an Undo sends, what its answer does to the
 * forms that hold the record, and when it is offered no longer. What a
 * person sees and where the keyboard goes is last-save-line.test.tsx's.
 */

afterEach(() => {
  vi.useRealTimers()
})

const words = (last: LastSave): string =>
  last
    .now()
    .said.map((part) => (typeof part === 'string' ? part : part.code))
    .join('')

/** What the line says once order 1's note is back. */
const BACK = 'Taken back: Order k1:1 (Notes).'

/** Order 1 open in a form of `last`'s, and the page's lists of orders counted. */
function page(data: Memory, definition: PublishedForm = orderForm()): { last: LastSave; session: Session; other: Session; read: () => number } {
  const sessions: Session[] = []
  const last = createLastSave({ client: data.client, sessions: () => sessions })
  for (const renderer of ['react', 'angular'] as const) sessions.push(createSession({ client: last.client, formId: 'order', definition, renderer }))
  const [session, other] = sessions as [Session, Session]
  session.open(data.stored('k1:1'))
  let read = 0
  last.lists({ formId: 'order', reload: () => (read += 1) })
  last.lists({ formId: 'another form', reload: () => (read += 100) })
  return { last, session, other, read: () => read }
}

/** The form's Save pressed over `answers`, and told as its pane tells it. */
async function save(last: LastSave, session: Session, answers: Record<string, unknown> = {}): Promise<void> {
  const { engine } = session.opened()
  for (const [key, value] of Object.entries(answers)) engine.setValue([key], value)
  const result = await session.save({ ok: engine.submit().ok, data: engine.value() })
  expect(result?.kind).toBe('saved')
  last.saved(session)
}

const valueOf = (session: Session): Record<string, unknown> => session.opened().engine.value() as Record<string, unknown>
const undone = async (last: LastSave): Promise<void> => {
  last.press('undo')
  await vi.waitFor(() => expect(last.now().kind).not.toBe('pending'))
}

describe('an Undo of the last save', () => {
  // The whole promise in one case: what the save changed goes back, as an
  // update like any other, at the version the save left -- nothing else with
  // it -- and the form that holds the record holds what it held.
  test('sends what the save changed, as it was, at the version it left, and the form follows', async () => {
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { notes: 'typed', status: 'placed' })
    expect({ said: words(last), offer: last.now().offer, waits: last.now().waits }).toEqual({
      said: 'Saved Order k1:1 (Status, Notes).',
      offer: 'undo',
      waits: false,
    })
    await undone(last)
    expect(data.sent[1]).toEqual({ form: 'order', record: 'k1:1', version: '2', answers: { status: 'draft', notes: 'note 1' } })
    expect(data.stored('k1:1')).toMatchObject({ version: '3', answers: { amount: '1.00', status: 'draft', notes: 'note 1' } })
    expect(valueOf(session)).toMatchObject({ status: 'draft', notes: 'note 1', changed: 'at 3' })
    expect({ version: session.state().version, work: session.work() }).toEqual({ version: '3', work: null })
    // Itself something done: nothing further is offered.
    expect({ said: words(last), kind: last.now().kind, offer: last.now().offer }).toEqual({
      said: 'Taken back: Order k1:1 (Status, Notes).',
      kind: 'stored',
      offer: null,
    })
  })

  // Typed after the save, a note is work nobody has saved: sent with the
  // Undo it would be stored unasked, and overwritten it would be lost.
  test('leaves what was typed since in the form, unsent, and says so', async () => {
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { amount: '2.00', notes: 'typed' })
    session.opened().engine.setValue(['notes'], 'typed since')
    await undone(last)
    expect(data.sent[1]?.answers).toEqual({ amount: '1.00', notes: 'note 1' })
    expect(valueOf(session)).toMatchObject({ amount: '1.00', notes: 'typed since' })
    expect(words(last)).toBe(`Taken back: Order k1:1 (Amount, Notes). ${TYPED_SINCE}`)
    expect(session.work()).toBe('changed')
    // And typed back to what it was, it is no change: the form is measured against what the record holds now.
    session.opened().engine.setValue(['notes'], 'note 1')
    expect(session.work()).toBeNull()
  })

  // Another record opened since: the same update, and the form open now is
  // left alone; the lists of these records are read again, and no other's.
  test('is the same update once the record is no longer open, and its lists are read again', async () => {
    const data = memory()
    const { last, session, read } = page(data)
    await save(last, session, { notes: 'typed' })
    session.open(data.stored('k1:2'))
    session.opened().engine.setValue(['notes'], 'half typed')
    await undone(last)
    expect(data.sent[1]).toEqual({ form: 'order', record: 'k1:1', version: '2', answers: { notes: 'note 1' } })
    expect(valueOf(session)['notes']).toBe('half typed')
    expect(session.state()).toMatchObject({ record: 'k1:2', version: '1' })
    expect({ said: words(last), read: read() }).toEqual({ said: BACK, read: 1 })
  })

  // The record opened again in both renderers since, or while the Undo was
  // out, is held at the version the Undo was sent at: left there, its next
  // save would be refused as stale, against the person's own Undo.
  test('reaches every form that holds the record by the time it is answered', async () => {
    const data = memory()
    const { last, session, other } = page(data)
    await save(last, session, { notes: 'typed' })
    session.open(data.stored('k1:2'))
    data.hold()
    last.press('undo')
    for (const each of [session, other]) each.open(data.stored('k1:1'))
    data.answer()
    await vi.waitFor(() => expect(words(last)).toBe(BACK))
    for (const each of [session, other]) {
      expect(valueOf(each)['notes']).toBe('note 1')
      expect(each.state().version).toBe('3')
    }
  })

  // While it is out it is a save of the record: Save pressed then would
  // name the version the Undo is moving past, and be refused as stale.
  test('is the save of the form that holds the record until it is answered', async () => {
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { notes: 'typed' })
    data.hold()
    last.press('undo')
    expect({ saving: session.isSaving(), work: session.work(), said: words(last) }).toEqual({ saving: true, work: 'saving', said: TAKING_BACK })
    expect(await session.save({ ok: true, data: valueOf(session) })).toEqual({ kind: 'busy', message: BUSY })
    data.answer()
    await vi.waitFor(() => expect(session.isSaving()).toBe(false))
    expect(data.sent).toHaveLength(2)
  })
})

describe('when nothing is offered', () => {
  // No button that would be refused, and the reason: every other save has
  // taught the person to look for one.
  test('a save that cannot go back whole is said, and why', async () => {
    const data = memory()
    const { last, session } = page(data)
    data.change('k1:1', { status: 'placed' })
    session.open(data.stored('k1:1'))
    await save(last, session, { status: 'shipped', notes: 'typed' })
    const shipped = { said: 'Saved Order k1:1 (Status, Notes). You cannot move it back from shipped.', offer: null }
    expect({ said: words(last), offer: last.now().offer }).toEqual(shipped)
    last.press('undo')
    expect(data.sent).toHaveLength(1)
    // Save pressed twice says the same of both.
    await save(last, session)
    expect({ said: words(last), offer: last.now().offer }).toEqual(shipped)
  })

  // A person called away comes back to it: an offer that goes by itself is
  // one a slow reader never gets (WCAG 2.2.1).
  test('it does not go by itself', async () => {
    vi.useFakeTimers()
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { notes: 'typed' })
    vi.advanceTimersByTime(24 * 60 * 60 * 1000)
    expect(last.now().offer).toBe('undo')
  })

  // Whatever is done next, by whichever part of the page: an Undo left
  // standing beside it would take back something other than the last thing
  // done. The next save offers its own.
  test('it goes when the next thing is saved, created or deleted, and stays through a refusal and a read', async () => {
    const data = memory()
    const { last, session } = page(data)
    const nexts: Array<() => Promise<unknown>> = [
      () => last.client.create('order', { amount: '9.00' }),
      () => last.client.delete('order', { record: 'k1:3', version: '1' }),
      () => last.client.update('another form', { record: 'k1:2', version: data.stored('k1:2').version ?? '', answers: { notes: 'elsewhere' } }),
    ]
    for (const next of nexts) {
      await save(last, session, { notes: `typed ${String(data.sent.length)}` })
      expect(last.now().offer).toBe('undo')
      await last.client.list('order')
      await last.client.read('order', 'k1:2')
      data.refuse({ status: 403, code: 'forbidden', message: 'No.' })
      await last.client.update('order', { record: 'k1:2', version: '1', answers: {} })
      expect(last.now().offer).toBe('undo')
      await next()
      expect(last.now()).toMatchObject({ said: [], offer: null })
    }
    await save(last, session, { notes: 'typed again' })
    expect(words(last)).toBe('Saved Order k1:1 (Notes).')
  })

  // Save pressed twice, the first answered before the second lands: the
  // second changes nothing, and taken for the next thing done it would take
  // the Undo of the first away from whoever presses everything twice. The
  // offer is of what the first changed, at the version the second left.
  test('it stays through a save of the same record that changes nothing, and through no other', async () => {
    const data = memory()
    const { last, session, other } = page(data)
    await save(last, session, { notes: 'typed' })
    await save(last, session)
    expect({ said: words(last), offer: last.now().offer, waits: last.now().waits }).toEqual({
      said: 'Saved Order k1:1 (Notes).',
      offer: 'undo',
      waits: false,
    })
    await undone(last)
    expect(data.sent[2]).toMatchObject({ version: '3', answers: { notes: 'note 1' } })
    expect(data.stored('k1:1').answers['notes']).toBe('note 1')

    // Over somebody else's change, read since: what the first save changed is no longer what the record holds.
    await save(last, session, { notes: 'typed again' })
    data.change('k1:1', { notes: 'by somebody else' })
    session.open(data.stored('k1:1'))
    await save(last, session)
    expect(last.now().offer).toBeNull()

    await save(last, session, { notes: 'and again' })
    other.open(data.stored('k1:2'))
    await save(last, other)
    expect({ said: words(last), offer: last.now().offer }).toEqual({ said: 'Saved Order k1:2.', offer: null })
    await save(last, session)
    expect({ said: words(last), offer: last.now().offer }).toEqual({ said: 'Saved Order k1:1.', offer: null })
  })

  // Beside a save still out an Undo could be answered first and then written
  // over, or offered for the wrong save: it waits, and a press sends nothing.
  test('it waits while anything the page sent is unanswered, and a second press sends nothing', async () => {
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { notes: 'typed' })
    data.hold()
    const elsewhere = last.client.update('order', { record: 'k1:2', version: '9', answers: {} })
    expect(last.now().waits).toBe(true)
    last.press('undo')
    expect(data.sent).toHaveLength(2)
    data.answer()
    await elsewhere
    expect(last.now()).toMatchObject({ offer: 'undo', waits: false })
    data.hold()
    last.press('undo')
    last.press('undo')
    expect(last.now()).toMatchObject({ offer: 'undo', waits: true })
    data.answer()
    await vi.waitFor(() => expect(words(last)).toBe(BACK))
    last.press('undo')
    expect(data.sent).toHaveLength(3)
  })
})

describe('an Undo that was not stored', () => {
  // Changed by somebody else since: their change stays, the form keeps what
  // it holds, and nothing is offered that would be refused again. The lists
  // are read: they would show the person's own value as if it still stood.
  test('stale, overwrites nothing and says that the record has changed', async () => {
    const data = memory()
    const { last, session, read } = page(data)
    await save(last, session, { notes: 'typed' })
    data.change('k1:1', { amount: '7.00' })
    await undone(last)
    expect(last.now()).toMatchObject({ said: [CHANGED_SINCE], kind: 'refused', offer: null })
    expect(read()).toBe(1)
    expect(data.stored('k1:1').answers).toMatchObject({ amount: '7.00', notes: 'typed' })
    expect({ notes: valueOf(session)['notes'], version: session.state().version, saving: session.isSaving() }).toEqual({
      notes: 'typed',
      version: '2',
      saving: false,
    })
  })

  // Refused for any other reason -- a customer no longer offered -- in the
  // server's words, with nothing changed on the page.
  test('refused, says why and leaves the form as it is', async () => {
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { notes: 'typed' })
    data.refuse({
      status: 422,
      code: 'invalid-values',
      message: 'Some values were not accepted.',
      fieldErrors: [{ field: 'notes', code: 'too-long', message: 'This is too long.' }],
    })
    await undone(last)
    expect(last.now()).toMatchObject({ said: ['Not taken back. Notes: This is too long.'], kind: 'refused', offer: null })
    expect(valueOf(session)['notes']).toBe('typed')
  })
})

describe('an Undo whose answer was lost (0031)', () => {
  // Not stored after all: the check reads and sends nothing, and only the
  // person's own press sends it again, at the same version, so that it is
  // stored at most once.
  test('is not sent again, and a check that finds nothing stored offers it again', async () => {
    const data = memory()
    const { last, session } = page(data)
    await save(last, session, { notes: 'typed' })
    data.lose(false)
    await undone(last)
    expect(last.now()).toMatchObject({ said: [MAY_HAVE_GONE], kind: 'refused', offer: 'check' })
    last.press('undo')
    expect(data.sent).toHaveLength(2)
    last.press('check')
    await vi.waitFor(() => expect(last.now().offer).toBe('undo'))
    expect(data.sent).toHaveLength(2)
    await undone(last)
    expect(data.sent[2]).toEqual(data.sent[1])
    expect(words(last)).toBe(BACK)
  })

  // Stored: the page cannot tell its own Undo from somebody else's change,
  // so it says the record has changed and never that it was taken back.
  test('and stored, is said as a change, with nothing more to send', async () => {
    const data = memory()
    const { last, session, read } = page(data)
    await save(last, session, { notes: 'typed' })
    data.lose(true)
    await undone(last)
    last.press('check')
    await vi.waitFor(() => expect(last.now().offer).not.toBe('check'))
    expect(words(last)).toBe('The record has changed since, by this Undo or by someone else.')
    expect({ sent: data.sent.length, read: read() }).toEqual({ sent: 2, read: 1 })
  })

  // A record saved next would take "It may have been taken back" away, and
  // nobody would ever learn: it stays until it is checked -- or until the
  // same record is saved again, which settles it.
  test('is said until it is checked, whatever is saved elsewhere', async () => {
    const data = memory()
    const { last, session, other } = page(data)
    await save(last, session, { notes: 'typed' })
    data.lose(false)
    await undone(last)
    other.open(data.stored('k1:2'))
    await save(last, other, { notes: 'elsewhere' })
    expect(words(last)).toBe(MAY_HAVE_GONE)
    await save(last, session, { notes: 'typed again' })
    expect(words(last)).toBe('Saved Order k1:1 (Notes).')
  })

  // Leaving with it unchecked, or out with no form that holds the record, is
  // asked about as a save is; the forms that hold one are asked themselves.
  test('is work the guard asks about, out and lost', async () => {
    const data = memory()
    const { last, session } = page(data)
    expect(last.entry.work()).toBeNull()
    await save(last, session, { notes: 'typed' })
    expect(last.entry.work()).toBeNull()
    data.hold()
    last.press('undo')
    expect({ line: last.entry.work(), form: session.work() }).toEqual({ line: null, form: 'saving' })
    session.open(data.stored('k1:2'))
    expect({ line: last.entry.work(), form: session.work() }).toEqual({ line: 'saving', form: null })
    expect(last.entry.name()).toEqual(['Order ', { code: 'k1:1' }])
    // Discarded, its answer is nobody's to show.
    last.entry.discard()
    data.answer()
    await vi.waitFor(() => expect(data.stored('k1:1').version).toBe('3'))
    expect(last.now()).toMatchObject({ said: [], offer: null })
    session.open(data.stored('k1:1'))
    await save(last, session, { notes: 'typed again' })
    data.lose(false)
    await undone(last)
    expect(last.entry.work()).toBe('unknown')
  })
})

describe('a save that carried the record’s rows (0155)', () => {
  const LINE: PublishedForm = {
    ...orderForm(),
    form: {
      specVersion: '5',
      id: 'line',
      title: 'Order line',
      model: {
        fields: [
          { key: 'order', type: 'text', label: 'Order' },
          { key: 'quantity', type: 'number', label: 'Quantity' },
        ],
      },
    },
    operations: ['read', 'update'],
    readable: ['order', 'quantity'],
    writable: { create: null, update: ['quantity'] },
    moves: null,
  } as unknown as PublishedForm
  const LINES: TogetherForm = {
    child: {
      form: 'line',
      field: 'order',
      one: false,
      when: null,
      together: { min: 0, max: 5, created: { create: true }, saved: { create: true, update: true, delete: true } },
    },
    menu: { id: 'line', title: 'Order line', group: null, operations: ['read', 'update'], children: [] },
    definition: LINE,
  }

  /** Order 1 with two lines, saved together, through a client that stores both and says so. */
  async function withLines(): Promise<{
    data: Memory
    last: LastSave
    session: Session
    set: ReturnType<typeof createSaveSet>
    child: ReturnType<ReturnType<typeof createSaveSet>['child']>
    bodies: SaveBody[]
    lines: FormRecord[]
  }> {
    const data = memory()
    const lines: FormRecord[] = [1, 2].map((id) => ({ record: `k1:1,${String(id)}`, version: '1', answers: { order: 'k1:1', quantity: id } }))
    const bodies: SaveBody[] = []
    const store = (at: string, answers: Record<string, unknown>): FormRecord => {
      const line = lines.find((each) => each.record === at) as FormRecord
      Object.assign(line, { version: String(Number(line.version) + 1), answers: { ...line.answers, ...answers } })
      return structuredClone(line)
    }
    const client = {
      ...data.client,
      list: async () => ({ ok: true, value: { rows: structuredClone(lines), hasMore: false, next: null } }),
      save: async (_form: string, body: SaveBody) => {
        bodies.push(structuredClone(body))
        if (!('update' in body.record)) throw new Error('only saved orders here')
        const { record, version, answers } = body.record.update
        const outcome = await data.client.update('order', { record, version, answers })
        if (!outcome.ok) return outcome
        const rows = body.rows.map(({ form, field, changes }) => ({
          form,
          field,
          changes: changes.map((change) =>
            'update' in change
              ? { row: store(change.update.record, change.update.answers) }
              : 'delete' in change
                ? { deleted: change.delete.record }
                : { ref: change.create.ref, row: { record: 'k1:1,3', version: '1', answers: { order: 'k1:1', ...change.create.answers } } },
          ),
        }))
        return { ok: true, value: { record: outcome.value, rows } }
      },
    } as unknown as DataClient
    const sessions: Session[] = []
    const last = createLastSave({ client, sessions: () => sessions })
    const set = createSaveSet({ client: last.client, formId: 'order', parentNoun: 'Order', forms: () => [LINES] })
    const session = createSession({ client: last.client, formId: 'order', definition: orderForm(), renderer: 'react', rows: set.rows })
    sessions.push(session)
    session.open(data.stored('k1:1'))
    const child = set.child(LINES, 'lines', 'k1:1')
    await set.list(child)
    return { data, last, session, set, child, bodies, lines }
  }

  /** A line's quantity typed into its forms, as the person types it into one and the other follows. */
  const type = (set: ReturnType<typeof createSaveSet>, child: Parameters<typeof set.open>[0], at: number, quantity: number): void => {
    const row = child.rows[at]
    if (row === undefined) throw new Error('no such line')
    set.drafts(child, row)[0]?.opened().engine.setValue(['quantity'], quantity)
  }

  // One save changed the order's note and a line's quantity; its Undo is one
  // save that puts both back, each at the version it has now. Two requests
  // could leave one half stored, and the total between them wrong.
  test('takes the record and its changed lines back in one save', async () => {
    const { last, session, set, child, bodies, lines } = await withLines()
    type(set, child, 1, 9)
    await save(last, session, { notes: 'typed' })
    expect(last.now().offer).toBe('undo')
    // Typed into since: the line's new quantity is work, and stays.
    type(set, child, 1, 12)
    await undone(last)
    expect(bodies[1]).toEqual({
      record: { update: { record: 'k1:1', version: '2', answers: { notes: 'note 1' } } },
      rows: [{ form: 'line', field: 'order', changes: [{ update: { record: 'k1:1,2', version: '2', answers: { quantity: 2 } } }] }],
    })
    expect(lines[1]).toMatchObject({ version: '3', answers: { quantity: 2 } })
    expect(words(last)).toBe('Taken back: Order k1:1 (Notes, its rows).')
    expect(child.rows[1]).toMatchObject({ version: '3', stored: { answers: { quantity: 2 } } })
    expect(set.pending(child)).toBe(true)
    // Saved next, it goes at the version the Undo left.
    await save(last, session)
    expect(bodies[2]?.rows[0]?.changes).toEqual([{ update: { record: 'k1:1,2', version: '3', answers: { quantity: 12 } } }])
  })

  // Lines alone, the order's own answers untouched: its version moved all
  // the same, and an Undo that forgot the lines would put nothing back.
  test('takes lines back where the record itself did not change, and leaves none of them a draft', async () => {
    const { last, session, set, child, bodies } = await withLines()
    type(set, child, 0, 5)
    await save(last, session)
    await undone(last)
    expect(bodies[1]).toEqual({
      record: { update: { record: 'k1:1', version: '2', answers: {} } },
      rows: [{ form: 'line', field: 'order', changes: [{ update: { record: 'k1:1,1', version: '2', answers: { quantity: 1 } } }] }],
    })
    expect({ pending: set.pending(child), version: session.state().version }).toEqual({ pending: false, version: '3' })
  })

  // A line deleted is another line when it is added again, and one added
  // would have to be deleted: neither is an update, so nothing of that save
  // is offered, the note among it.
  test('offers nothing where a line was added or deleted', async () => {
    const deleted = await withLines()
    deleted.set.remove(deleted.child, 'k1:1,1', true)
    await save(deleted.last, deleted.session, { notes: 'typed' })
    expect({ said: words(deleted.last), offer: deleted.last.now().offer }).toEqual({
      said: 'Saved Order k1:1 (Notes, its rows). The rows saved with it cannot be put back.',
      offer: null,
    })
    const added = await withLines()
    const row = added.set.add(added.child)
    added.set.drafts(added.child, row)[0]?.opened().engine.setValue(['quantity'], 4)
    await save(added.last, added.session, { notes: 'typed' })
    expect(added.last.now().offer).toBeNull()
  })

  // Typed into while its save was out, a line is a draft of what it held
  // before that save: an Undo could not tell the typing it must keep from
  // the quantity it must put back.
  test('offers nothing where a line was typed into while its save was out', async () => {
    const { data, last, session, set, child } = await withLines()
    type(set, child, 0, 5)
    data.hold()
    const saving = save(last, session)
    await vi.waitFor(() => expect(data.sent).toHaveLength(1))
    type(set, child, 0, 6)
    data.answer()
    await saving
    expect({ said: words(last), offer: last.now().offer }).toEqual({
      said: 'Saved Order k1:1 (its rows). The rows saved with it cannot be put back.',
      offer: null,
    })
    expect(set.pending(child)).toBe(true)
  })

  // Listed again while the Undo was out, a line may be further on than its
  // answer: taken in, the page would show what somebody has since changed.
  test('leaves a line listed since at another version as it was listed', async () => {
    const { set, child, lines } = await withLines()
    Object.assign(lines[0] as FormRecord, { version: '9', answers: { order: 'k1:1', quantity: 90 } })
    await set.list(child)
    const back = { record: 'k1:1,1', version: '2', answers: { quantity: 1 } }
    const stored = { ...back, version: '3', answers: { order: 'k1:1', quantity: 1 } }
    set.rows.restored([{ form: 'line', field: 'order', changes: [{ update: back }] }], {
      record: { record: 'k1:1', version: '3', answers: {} },
      rows: [{ form: 'line', field: 'order', changes: [{ row: stored }] }],
    })
    expect(child.rows[0]).toMatchObject({ version: '9', stored: { answers: { quantity: 90 } } })
  })
})
