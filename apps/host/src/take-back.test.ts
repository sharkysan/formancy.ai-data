import { describe, expect, test } from 'vitest'
import type { PublishedForm } from '@formancy/data-client'
import { answersBack, changedIn, checkedSaid, refusedSaid, savedSaid, takenBackSaid, takesBack } from './take-back.js'

/*
 * What a save can take back, and every sentence the line says of it (0217):
 * decided from what the form held before and after the save and what the
 * server says this person may read, write and move, with no page and no
 * server. last-save.test.ts holds what is sent, last-save-line.test.tsx what
 * a person sees.
 */

type Takes = Parameters<typeof answersBack>[0]

const MOVES: NonNullable<PublishedForm['moves']> = {
  field: 'status',
  moves: [
    { from: null, to: 'draft' },
    { from: 'draft', to: 'placed' },
    { from: 'placed', to: 'draft' },
    { from: 'placed', to: 'shipped' },
  ],
  labels: [],
}

const FIELDS = ['customer', 'status', 'notes', 'secret', 'total', 'changed_at', 'valid_to']

/** An order: its notes and customer read and written, a secret written and not read, a total and a stamp the database keeps. */
const order = (over: Partial<Takes> = {}): Takes => ({
  form: { specVersion: '5', id: 'order', title: 'Order', model: { fields: FIELDS.map((key) => ({ key, type: 'text', label: key })) } },
  readable: FIELDS.filter((key) => key !== 'secret'),
  writable: { create: null, update: ['customer', 'status', 'notes', 'secret', 'valid_to'] },
  moves: MOVES,
  versions: null,
  ...over,
})

const BEFORE = { customer: 'k1:1', status: 'draft', notes: 'as it was', total: '10.00', changed_at: '2026-12-01T10:00:00Z', valid_to: null }

/** A line of the order's, put back with it. */
const LINES = [{ form: 'line', field: 'order', changes: [{ update: { record: 'k1:7,1', version: '2', answers: { qty: 1 } } }] }]

describe('what goes back', () => {
  // Every changed field and no other: one left out would be half an undo
  // that says it was whole, and one sent unchanged would write over what a
  // trigger or a default has put there since.
  test('is each answer the save changed, as it was, and none it did not', () => {
    const after = { ...BEFORE, customer: 'k1:2', notes: 'typed' }
    expect(answersBack(order(), BEFORE, after)).toEqual({ customer: 'k1:1', notes: 'as it was' })
  })

  // An answer the record had none of is sent as null: left out, the update
  // leaves the column as the save put it.
  test('is null for a field the record held nothing in, listed or not', () => {
    const { notes: _, ...without } = BEFORE
    expect(answersBack(order(), { ...BEFORE, notes: null }, { ...BEFORE, notes: 'typed' })).toEqual({ notes: null })
    expect(answersBack(order(), without, { ...without, notes: 'typed' })).toEqual({ notes: null })
  })

  // Null, and a field the form holds nothing for, are the same nothing: told
  // apart, a save that changed no note would offer to take one back.
  test('is nothing where nothing was and nothing is', () => {
    const { notes: _, ...without } = BEFORE
    expect(answersBack(order(), without, { ...without, notes: null })).toEqual({})
  })

  // Who changed it and when, and a total the database adds up, move with
  // every save: counted as changes a person cannot take back, no order with
  // a stamp on its form would ever offer Undo. The Undo stamps them anew.
  test('leaves out what nobody writes here: a stamp, a total', () => {
    const after = { ...BEFORE, notes: 'typed', total: '20.00', changed_at: '2026-12-25T10:00:00Z' }
    expect(answersBack(order(), BEFORE, after)).toEqual({ notes: 'as it was' })
  })
})

describe('what cannot go back', () => {
  // The page never saw what a field held that this person may not read:
  // sent back as nothing, an Undo would wipe it out unseen.
  // Why is said, since a button that every other save has and this one lacks reads as a fault.
  test('is a field this person writes and may not read', () => {
    expect(answersBack(order(), BEFORE, { ...BEFORE, notes: 'typed', secret: 'typed' })).toBe('You may not read secret, so it cannot be put back.')
  })

  // Shipped goes nowhere: the server would refuse the move, on a button that
  // said it would work. Placed goes back to draft, and is offered.
  test('is a state with no move back for this person', () => {
    expect(answersBack(order(), BEFORE, { ...BEFORE, status: 'placed' })).toEqual({ status: 'draft' })
    const labels = { ...MOVES, labels: [{ state: 'shipped', label: 'Sent out' }] }
    const shipped = [
      { ...BEFORE, status: 'placed' },
      { ...BEFORE, status: 'shipped', notes: 'typed' },
    ] as const
    expect(answersBack(order(), ...shipped)).toBe('You cannot move it back from shipped.')
    expect(answersBack(order({ moves: labels }), ...shipped)).toBe('You cannot move it back from sent out.')
  })

  // No move leads to no state at all, whatever the record held.
  test('is a state the record had none of', () => {
    expect(answersBack(order(), { ...BEFORE, status: null }, { ...BEFORE, status: 'draft' })).toBe('You cannot move it back from draft.')
  })

  // Without moves the state is a field like any other.
  test('is not a state the policy holds to no moves', () => {
    expect(answersBack(order({ moves: null }), BEFORE, { ...BEFORE, status: 'shipped' })).toEqual({ status: 'draft' })
  })

  // A version that has ended takes no update at all (0113): the one that
  // would open it again is refused with the rest.
  test('is a version the save ended', () => {
    const versions = { from: 'changed_at', to: 'valid_to', key: ['customer'] }
    expect(answersBack(order({ versions }), BEFORE, { ...BEFORE, valid_to: '2026-12-31' })).toBe('A version that has ended cannot be put back.')
    expect(answersBack(order(), BEFORE, { ...BEFORE, valid_to: '2026-12-31' })).toEqual({ valid_to: null })
  })
})

describe('whether there is anything to offer', () => {
  const saved = (after: Record<string, unknown>, rows: Parameters<typeof takesBack>[1]['rows'] = []): Parameters<typeof takesBack>[1] => ({
    record: 'k1:7',
    over: '3',
    version: '4',
    before: BEFORE,
    sent: after,
    after,
    rows,
  })

  // Save pressed on a form nobody changed stores it again: an Undo there
  // would send nothing and be refused.
  test('is nothing after a save that changed nothing', () => {
    expect(takesBack(order(), saved({ ...BEFORE, total: '11.00' }))).toBeNull()
  })

  // All or nothing: the note could go back and the deleted row could not,
  // and nobody would be told which half they got.
  test('is nothing where a row saved with it cannot go back, and all of it where every row can', () => {
    expect(takesBack(order(), saved({ ...BEFORE, notes: 'typed' }, null))).toBe('The rows saved with it cannot be put back.')
    expect(takesBack(order(), saved({ ...BEFORE, secret: 'typed' }, LINES))).toBe('You may not read secret, so it cannot be put back.')
    expect(takesBack(order(), saved({ ...BEFORE, notes: 'typed' }, LINES))).toEqual({ answers: { notes: 'as it was' }, rows: LINES })
    // Rows alone, the record's own answers as they were.
    expect(takesBack(order(), saved(BEFORE, LINES))).toEqual({ answers: {}, rows: LINES })
  })
})

describe('what the line says', () => {
  // The record is named as everywhere else on the page: the form's title
  // and the token, set as code. And what of it changed: two saves of one
  // order in a row read the same without it, and nobody knows which of them
  // Undo is about.
  test('names what was saved, and what of it changed', () => {
    const saved = (...what: string[]): string =>
      savedSaid({ noun: 'Order', record: 'k1:63', what }, null)
        .map((part) => (typeof part === 'string' ? part : part.code))
        .join('')
    expect(savedSaid({ noun: 'Order', record: 'k1:63', what: ['Notes'] }, null)).toEqual(['Saved ', 'Order ', { code: 'k1:63' }, ' (Notes)', '.'])
    expect(saved()).toBe('Saved Order k1:63.')
    expect(saved('Order date', 'Notes')).toBe('Saved Order k1:63 (Order date, Notes).')
    // A line, however much was changed.
    expect(saved('Order date', 'Notes', 'Amount', 'Group')).toBe('Saved Order k1:63 (Order date, Notes and 2 more).')
  })

  // Another order may be open by the time of the press: "Taken back." alone
  // would be read as said of that one.
  test('names what was taken back, and what was typed since', () => {
    const named = { noun: 'Order', record: 'k1:63', what: ['Notes'] }
    expect(takenBackSaid(named, false)).toEqual(['Taken back: ', 'Order ', { code: 'k1:63' }, ' (Notes)', '.'])
    expect(takenBackSaid(named, true).at(-1)).toBe('. What was typed since is still in the form, not saved.')
  })

  // In the form's own words and order; what the database made with the save
  // -- a total, a stamp -- is nothing the person did, though they may write
  // it too: an order's total, after a line of it was changed.
  test('names each field this person changed, and the rows saved with the record', () => {
    const sent = { ...BEFORE, notes: 'typed', customer: 'k1:2' }
    const change = { record: 'k1:7', over: '3', version: '4', before: BEFORE, sent, after: { ...sent, total: '20.00' } }
    expect(changedIn(order(), { ...change, rows: [] })).toEqual(['customer', 'notes'])
    const writable = { create: null, update: ['customer', 'notes', 'total'] }
    expect(changedIn(order({ writable }), { ...change, rows: [] })).toEqual(['customer', 'notes'])
    expect(takesBack(order({ writable }), { ...change, rows: [] })).toEqual({ answers: { customer: 'k1:1', notes: 'as it was', total: '10.00' }, rows: [] })
    // Rows that cannot go back were changed too.
    for (const rows of [null, LINES]) expect(changedIn(order(), { ...change, after: BEFORE, rows })).toEqual(['its rows'])
  })

  // Stale has a sentence of its own: the server's says to reload and save
  // again, which is about a form and not about an Undo.
  test('says a stale answer in its own words, and every other in the server’s', () => {
    const definition = order() as PublishedForm
    expect(refusedSaid(definition, { ok: false, status: 409, code: 'stale', message: 'Reload it.' })).toBe('Not taken back: this record has changed since.')
    expect(refusedSaid(definition, { ok: false, status: 403, code: 'forbidden', message: 'You may not change this.' })).toBe(
      'Not taken back. You may not change this.',
    )
  })

  // A customer no longer offered: "a selection is not one of the options"
  // alone would not say which, and there is no field on the line to say it at.
  test('names the field a refusal is about', () => {
    const outcome = {
      ok: false as const,
      status: 422,
      code: 'invalid-values',
      message: 'A selection is not one of the options.',
      fieldErrors: [{ field: 'customer', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
    }
    expect(refusedSaid(order() as PublishedForm, outcome)).toBe('Not taken back. customer: This is not one of the options this form offers.')
  })

  // The deployment's own reason is said as its own, as after a save (0156).
  test('says whose words a declined reason is in', () => {
    expect(refusedSaid(order() as PublishedForm, { ok: false, status: 422, code: 'declined', message: 'The books are closed.' })).toBe(
      "Not taken back. The books are closed. This reason is the database's own.",
    )
  })

  // Only what the read showed: "taken back" of a record somebody else may
  // have changed would be a guess.
  test('says of a lost answer only what a check showed', () => {
    const current = { record: 'k1:7', version: '5', answers: {} }
    expect(checkedSaid({ ok: true, state: 'unchanged', current })).toBe('Not in the record yet. You can press Undo again.')
    expect(checkedSaid({ ok: true, state: 'changed', current })).toBe('The record has changed since, by this Undo or by someone else.')
    expect(checkedSaid({ ok: false, status: 0, code: 'unreachable', message: 'The server did not answer.' })).toBe(
      'It could not be checked: The server did not answer. Whether it was taken back is still unknown.',
    )
  })
})
