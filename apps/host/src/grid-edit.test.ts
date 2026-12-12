import { describe, expect, test } from 'vitest'
import type { FormRecord, PublishedForm } from '@formancy/data-client'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { drawnCopies } from './drawn-copies.js'
import { CANNOT_OPEN } from './grid-datasource.js'
import {
  cellEdit,
  drawnOf,
  editorOf,
  invalidSaid,
  leaving,
  markOf,
  NO_VERSION,
  READ_ONLY,
  ENDED,
  settled,
  stepFrom,
  STALE_KEPT,
  CHECK_IT,
  outcomeSaid,
  HELD_ROW,
  isHere,
  LISTED_LOOKUP,
  NEW_MARK,
  offersNewRow,
  onwardFrom,
  pinnedRows,
  rowMark,
} from './grid-edit.js'
import type { DrawnField } from './grid-edit.js'
import type { GridRow } from './grid-datasource.js'

/*
 * Which of a grid's cells a person edits there, which in the record's form
 * and which never, and why (0179) -- read from the
 * very copy a pane draws the record with (drawn-copies.ts), so a grid and
 * a form can never disagree about what a person may write; a row's states
 * and its mark; when leaving a row saves it; and where Tab goes in an
 * editor. Framework-neutral and asked of no server, so this file needs no
 * database: the behaviour on a real one is grid-editing.test.tsx's.
 */

const field = (def: Partial<FieldDef> & { key: string; type: FieldDef['type'] }): FieldDef => ({ label: def.key[0]?.toUpperCase() + def.key.slice(1), ...def })

/** A published order form as the server serves it to a clerk who may create and update: every kind of field a generated form holds. */
function definition(over: Partial<PublishedForm> = {}): PublishedForm {
  const fields: FieldDef[] = [
    field({ key: 'id', type: 'number' }),
    field({ key: 'number', type: 'text' }),
    field({ key: 'customer', type: 'select', optionsSource: 'customers', widget: 'typeahead' }),
    // A lookup whose display the server cannot search: the generator draws it as a list of its first page (0066).
    field({ key: 'branch', type: 'select', optionsSource: 'branches' }),
    field({ key: 'status', type: 'text' }),
    field({ key: 'amount', type: 'text', pattern: '^[0-9]+(\\.[0-9]{1,4})?$' }),
    field({ key: 'count', type: 'number', step: 1 }),
    field({ key: 'due', type: 'date' }),
    field({ key: 'done', type: 'checkbox' }),
    field({
      key: 'size',
      type: 'select',
      options: [
        { value: 'small', label: 'Small' },
        { value: 'large', label: 'Large' },
      ],
    }),
    field({ key: 'notes', type: 'textarea' }),
    field({ key: 'at', type: 'time' }),
    field({ key: 'stamp', type: 'datetime' }),
    field({ key: 'secret', type: 'text' }),
    field({ key: 'total', type: 'number' }),
    field({ key: 'until', type: 'date' }),
  ]
  const form = {
    specVersion: '5',
    id: 'orders',
    title: 'Order',
    model: { fields },
    // As the generator draws a field nothing writes: Id, which the database writes (generate.ts).
    logic: {
      rules: [
        { target: 'id', kind: 'disabled', cel: 'true' },
        { target: 'total', kind: 'computed', cel: 'count * 2' },
      ],
    },
    layouts: [{ name: 'default', nodes: fields.map((each) => ({ kind: 'field' as const, path: each.key })) }],
  } as FormSchema
  const written = ['customer', 'branch', 'status', 'amount', 'count', 'due', 'done', 'size', 'notes', 'at', 'stamp', 'total', 'until']
  return {
    form,
    operations: ['read', 'create', 'update'],
    readable: fields.map((each) => each.key),
    list: null,
    deleting: null,
    copied: null,
    versions: null,
    writable: { create: ['number', ...written], update: written },
    moves: {
      field: 'status',
      moves: [
        { from: null, to: 'draft' },
        { from: 'draft', to: 'placed' },
        { from: 'placed', to: 'shipped' },
      ],
      labels: [{ state: 'shipped', label: 'Shipped' }],
    },
    opens: [],
    together: null,
    actions: [],
    bulk: { delete: false, update: null, create: false },
    ...over,
  }
}

const SAVED: FormRecord = { record: 'k1:9', version: '3', answers: { status: 'draft', amount: '12.5000' } }

/** How `key` of a saved record -- or of `record` -- is edited, read from the copy a form opened on it draws it with. */
function how(key: string | null, over: Partial<PublishedForm> = {}, record: FormRecord = SAVED, drawn?: DrawnField) {
  const published = definition(over)
  const copy = drawnCopies(published).of(record, false)
  return cellEdit({
    definition: published,
    row: { record: record.record, version: record.version, answers: record.answers },
    field: key,
    drawn: drawn ?? (key === null ? undefined : drawnOf(copy, key)),
  })
}

/** How `key` of the new record the detail holds -- its answers `answers`, a copy's among them (0107) -- is edited in its row under the page (0180), read from the create's copy. */
function howNew(key: string, over: Partial<PublishedForm> = {}, answers: FormRecord['answers'] = {}) {
  const published = definition(over)
  const copy = drawnCopies(published).of(undefined, false)
  return cellEdit({ definition: published, row: { record: null, version: null, answers }, field: key, drawn: drawnOf(copy, key), fresh: true })
}

describe('which cells are edited in the grid, which in the form, and which never (0179)', () => {
  // A cell editor for what a cell can hold whole: one that took a textarea
  // would cut a note's lines, one that took a lookup would offer no
  // typeahead, and a number edited as a JavaScript number in a text field
  // would lose a numeric(18,4)'s digits -- which is why an exact decimal is
  // a text field, edited as text.
  test('a field the copy enables is edited in its cell where a cell holds it whole', () => {
    expect(['amount', 'count', 'due', 'done', 'size'].map((key) => [key, how(key)])).toEqual([
      ['amount', { kind: 'cell', editor: 'text' }],
      ['count', { kind: 'cell', editor: 'number' }],
      ['due', { kind: 'cell', editor: 'date' }],
      ['done', { kind: 'cell', editor: 'checkbox' }],
      ['size', { kind: 'cell', editor: 'select' }],
    ])
  })

  // A textarea, a time and a timestamp are the form's: F2 there takes the
  // keyboard to the field, where the renderer's own control edits the same
  // draft, and says nothing, the form's field saying what it is.
  test('a textarea, a time and a timestamp are edited in the record’s form', () => {
    expect(['notes', 'at', 'stamp'].map((key) => how(key))).toEqual([{ kind: 'form' }, { kind: 'form' }, { kind: 'form' }])
  })

  // A lookup the generator draws as a typeahead is edited in its cell, by a
  // combobox over the form's own source (0181); one drawn as a plain list
  // of its first page has no search a cell could offer, so it stays the
  // form's -- and F2 there says why, since its cell looks like the other.
  test('a lookup drawn as a typeahead is edited in its cell, and one drawn as a list in the form, saying why', () => {
    expect(how('customer')).toEqual({ kind: 'cell', editor: 'lookup' })
    expect(editorOf(field({ key: 'customer', type: 'select', optionsSource: 'customers', widget: 'typeahead' }))).toBe('lookup')
    expect(how('branch')).toEqual({ kind: 'form', why: LISTED_LOOKUP('Branch') })
    expect(editorOf(field({ key: 'branch', type: 'select', optionsSource: 'branches' }))).toBeNull()
  })

  // A row that cannot be opened cannot be edited: its edit would be a draft
  // no record holds. Without its own words F2 there would say nothing.
  test('a row with no token or no version is never edited, and says why', () => {
    expect(how('amount', {}, { ...SAVED, record: null })).toEqual({ kind: 'never', why: CANNOT_OPEN })
    expect(how('amount', {}, { ...SAVED, version: null })).toEqual({ kind: 'never', why: NO_VERSION })
  })

  // A row's box and its Delete take their own keys (0053, 0166): an editor there would hold no field.
  test('a column of the page’s own is never edited, and F2 there says nothing', () => {
    expect(how(null)).toEqual({ kind: 'never', why: null })
  })

  // Id is written by the database: drawn disabled by the published form itself, never by the person's policy.
  test('a field no write of the form takes is never edited, in the words of why', () => {
    expect(how('id')).toEqual({ kind: 'never', why: 'Id is not written from this form.' })
  })

  // 0122: an update refuses a field written on create only, so the update's
  // copy draws it disabled -- and a new record's copy, the create's, does not.
  test('a field written on create only is never edited on a saved record, and is on a new one', () => {
    expect(how('number')).toEqual({ kind: 'never', why: 'Number is given when the record is created.' })
    const created = drawnOf(drawnCopies(definition()).of(undefined, false), 'number')
    expect(created?.disabled).toBe(false)
  })

  // A field the policy lets this person read and not write.
  test('a field this person may only read is never edited, and says so', () => {
    expect(how('secret')).toEqual({ kind: 'never', why: 'You may read Secret, not change it.' })
  })

  // Read only, every field is disabled on the copy (UX-SPEC D19); the words are about the records, not one field.
  test('where this person may not update, no cell of a saved record is edited', () => {
    const readOnly = { operations: ['read', 'create'] as PublishedForm['operations'], writable: { create: ['amount'], update: null } }
    expect(how('amount', readOnly)).toEqual({ kind: 'never', why: READ_ONLY })
  })

  // A version that has ended is history (0113): its copy draws it read-only.
  test('an ended version is never edited', () => {
    const versions = { versions: { from: 'due', to: 'until', key: ['number'] } }
    expect(how('amount', versions, { ...SAVED, answers: { ...SAVED.answers, until: '2026-01-01' } })).toEqual({ kind: 'never', why: ENDED })
    expect(how('amount', versions).kind).toBe('cell')
  })

  // The state field is drawn as its moves (0127): a select of the state it
  // holds and each it may move to; with none, disabled -- in its own words.
  test('a state field is a select of its moves, and never edited where it has none', () => {
    const status = how('status')
    expect(status).toEqual({ kind: 'cell', editor: 'select' })
    const copy = drawnCopies(definition()).of(SAVED, false)
    expect(drawnOf(copy, 'status')?.def.options?.map((option) => option.value)).toEqual(['draft', 'placed'])
    expect(how('status', {}, { ...SAVED, answers: { status: 'shipped' } })).toEqual({ kind: 'never', why: 'Status cannot move from Shipped.' })
  })

  // A computed field's value is the form's rule's (formancy.ai 0181): a cell that took it would be overwritten.
  test('a computed field is never edited', () => {
    expect(how('total')).toEqual({ kind: 'never', why: "Total is worked out by the record's form." })
  })

  // On the open row the engine's snapshot decides, its conditions
  // evaluated: a field a condition disables now is not edited, though the
  // copy's own rules alone would allow it.
  test('the engine’s snapshot decides on the open row, a condition’s disabling among it', () => {
    const copy = drawnCopies(definition()).of(SAVED, false)
    const live = { ...(drawnOf(copy, 'amount') as DrawnField), disabled: true }
    expect(how('amount', {}, SAVED, live)).toEqual({ kind: 'never', why: "Amount cannot be changed now: the record's form holds it disabled." })
    const hidden = { ...(drawnOf(copy, 'amount') as DrawnField), visible: false }
    expect(how('amount', {}, SAVED, hidden)).toEqual({ kind: 'never', why: "Amount is hidden in the record's form now." })
  })
})

describe("a row's states, its mark and when leaving it saves (0179)", () => {
  // The mark is text in the row's first cell, read with the row: without it
  // a refused row would look like every other.
  test('a row says Saving…, Not saved or May have been saved, and nothing otherwise', () => {
    expect(
      [{ kind: 'clean' }, { kind: 'edited' }, { kind: 'saving' }, { kind: 'refused', outcome: 'stale', message: 'm' }, { kind: 'unknown', message: 'm' }].map(
        (state) => markOf(state as Parameters<typeof markOf>[0]),
      ),
    ).toEqual(['', '', 'Saving…', 'Not saved', 'May have been saved'])
  })

  // A save's answer is the row's state: stored, clean; lost, unknown; any
  // other refusal kept with the session's words. A submit the engine
  // refused sent nothing, and is refused too.
  test('a save’s answer is the row’s state', () => {
    expect(settled({ kind: 'saved', message: 'Saved.' })).toEqual({ kind: 'clean' })
    expect(settled({ kind: 'created', message: 'Created.' })).toEqual({ kind: 'clean' })
    expect(settled({ kind: 'stale', message: 'Changed.' })).toEqual({ kind: 'refused', outcome: 'stale', message: 'Changed.' })
    expect(settled({ kind: 'invalid', message: 'Fix.', declined: true })).toEqual({ kind: 'refused', outcome: 'invalid', message: 'Fix.' })
    expect(settled(null)).toEqual({ kind: 'refused', outcome: 'engine', message: '' })
    const unknown = { operation: 'update', record: 'k1:9', version: '3', message: 'Lost.' }
    expect(settled({ kind: 'unknown', message: 'Lost.', unknown } as never)).toEqual({ kind: 'unknown', message: 'Lost.' })
  })

  // Leaving saves only what the grid edited and still differs; a save out
  // holds the move until its answer -- the form's Save of a row the grid
  // edited among them, which is the row's save, so a second sent beside it
  // would be refused as busy and the move lost; a refused row is left
  // through the guard, as today, never by saving it again unchanged, and a
  // row the grid did not edit goes to the guard whatever the form's Save is
  // doing.
  test('leaving a row saves what the grid edited, waits for a save out, and otherwise goes', () => {
    expect(leaving({ kind: 'edited' }, true)).toBe('save')
    expect(leaving({ kind: 'edited' }, false)).toBe('go')
    expect(leaving({ kind: 'clean' }, true)).toBe('go')
    expect(leaving({ kind: 'saving' }, true)).toBe('wait')
    expect(leaving({ kind: 'refused', outcome: 'stale', message: '' }, true)).toBe('go')
    expect(leaving({ kind: 'edited' }, true, true)).toBe('wait')
    expect(leaving({ kind: 'clean' }, true, true)).toBe('go')
  })

  // Tab and Shift+Tab move among the row's editable cells shown, in their
  // order, and past either end leave the row's cells: a Tab that wrapped
  // would never save the row.
  test('Tab and Shift+Tab step through the editable cells and past either end', () => {
    const cells = ['due', 'amount', 'done']
    expect(stepFrom(cells, 'due', false)).toEqual({ kind: 'cell', field: 'amount' })
    expect(stepFrom(cells, 'done', false)).toEqual({ kind: 'past' })
    expect(stepFrom(cells, 'amount', true)).toEqual({ kind: 'cell', field: 'due' })
    expect(stepFrom(cells, 'due', true)).toEqual({ kind: 'past' })
  })
})

describe('what the grid’s line says of a save (0179)', () => {
  // What each answer says on the line, in the server's words where it has
  // some, with what to do: a stale row's changes are kept, a lost answer
  // is checked in the record's notice.
  test('each outcome in its words', () => {
    const order = { noun: 'Order', token: 'k1:9', declinedBy: "These words are the database's own." }
    expect(outcomeSaid({ kind: 'saved', message: 'Saved.' }, order)).toEqual({ said: ['Saved Order ', { code: 'k1:9' }, '.'], kind: 'stored' })
    expect(outcomeSaid({ kind: 'stale', message: 'Changed since.' }, order)).toEqual({ said: ['Changed since. ', STALE_KEPT], kind: 'refused' })
    expect(outcomeSaid({ kind: 'declined', message: 'Closed.' }, order)).toEqual({ said: ["Closed. These words are the database's own."], kind: 'refused' })
    expect(outcomeSaid({ kind: 'refused', message: 'Down.' }, order)).toEqual({ said: ['Down.'], kind: 'refused' })
    expect(outcomeSaid({ kind: 'invalid', message: 'Fix.', declined: true }, order)).toEqual({
      said: ["Not saved. Fix. These words are the database's own."],
      kind: 'refused',
    })
    expect(outcomeSaid({ kind: 'unknown', message: 'Lost.', unknown: {} } as never, order)).toEqual({ said: [`Lost. ${CHECK_IT}`], kind: 'refused' })
  })

  // A create says what it made, by the token it was given (0180): "Saved"
  // would name a record the person never opened. A lost one says no new
  // row opens until it is checked -- a second create would be a second
  // record, so the row is held, and the line says why nothing went on.
  test('a create in the new row says Created, and a lost one that no new row opens until it is checked', () => {
    const order = { noun: 'Order', token: 'k1:51', declinedBy: '' }
    expect(outcomeSaid({ kind: 'created', message: 'Created record k1:51.' }, order)).toEqual({
      said: ['Created Order ', { code: 'k1:51' }, '.'],
      kind: 'stored',
    })
    expect(outcomeSaid({ kind: 'unknown', message: 'Lost.', unknown: {} } as never, { ...order, fresh: true })).toEqual({
      said: [`Lost. ${CHECK_IT} ${HELD_ROW}`],
      kind: 'refused',
    })
  })

  // The first invalid cell shown takes the keyboard; the rest are named on the line as the form's.
  test('an invalid save names the fields to fix, in the cell and in the record’s form', () => {
    expect(invalidSaid('Amount', [])).toBe('Not saved: Amount is to fix.')
    expect(invalidSaid('Amount', ['Notes'])).toBe("Not saved: Amount is to fix, and Notes in the record's form.")
    expect(invalidSaid(null, ['Notes', 'Time'])).toBe("Not saved: Notes and Time are to fix in the record's form.")
  })
})

describe('the new record, a row pinned under the page (0180)', () => {
  // The new row is the detail's new record, drawn with the create's copy:
  // a field written on create only is edited there -- never on a saved
  // record (0122) -- though the row has no token or version yet, which
  // would otherwise say it cannot be opened; a field the create does not
  // take says so in the create's words, not the update's.
  test('its cells are the create copy’s, a field written on create only among them', () => {
    expect(howNew('number')).toEqual({ kind: 'cell', editor: 'text' })
    expect(howNew('amount')).toEqual({ kind: 'cell', editor: 'text' })
    expect(howNew('customer')).toEqual({ kind: 'cell', editor: 'lookup' })
    expect(howNew('id')).toEqual({ kind: 'never', why: 'Id is not written from this form.' })
    expect(howNew('secret')).toEqual({ kind: 'never', why: 'You may read Secret, not change it.' })
    const updateOnly = { writable: { create: ['amount'], update: ['amount', 'due'] } }
    expect(howNew('due', updateOnly)).toEqual({ kind: 'never', why: 'Due is changed once the record is created.' })
    // A saved row with no token is still one that cannot be opened: only the detail's new record goes without one.
    expect(how('amount', {}, { ...SAVED, record: null })).toEqual({ kind: 'never', why: CANNOT_OPEN })
  })

  // A lookup written on create only (0122) is edited in the new row's cell
  // and never in a saved record's, by the rule every other field follows: a
  // combobox that ignored the copy would offer a customer the update refuses.
  test('a lookup written on create only is edited in the new row’s cell alone', () => {
    const createOnly = { writable: { create: ['customer', 'amount'], update: ['amount'] } }
    expect(howNew('customer', createOnly)).toEqual({ kind: 'cell', editor: 'lookup' })
    expect(how('customer', createOnly)).toEqual({ kind: 'never', why: 'Customer is given when the record is created.' })
    // And never a lookup this person may only read.
    expect(how('customer', { writable: { create: ['amount'], update: ['amount'] } })).toEqual({ kind: 'never', why: 'You may read Customer, not change it.' })
  })

  // The words of a field the new row does not write are the create's,
  // never a saved record's: a new record has not ended, whatever its
  // answers hold -- a copy of an ended version carries its end (0107,
  // 0113) -- and a person who may create and not update writes it all
  // the same. Read as an update's, the row would say it is history, or
  // read only, of a record that does not exist yet.
  test('a field it does not write says why in the create’s words, not the update’s', () => {
    const versions = { versions: { from: 'due', to: 'until', key: ['number'] } }
    expect(howNew('secret', versions, { until: '2026-01-01' })).toEqual({ kind: 'never', why: 'You may read Secret, not change it.' })
    expect(howNew('amount', versions, { until: '2026-01-01' })).toEqual({ kind: 'cell', editor: 'text' })
    const createOnly = { operations: ['read', 'create'] as PublishedForm['operations'], writable: { create: ['amount'], update: null } }
    expect(howNew('secret', createOnly)).toEqual({ kind: 'never', why: 'You may read Secret, not change it.' })
    expect(howNew('amount', createOnly)).toEqual({ kind: 'cell', editor: 'text' })
  })

  // A new record's state field is the moves a create may start it in
  // (0127), from no state: a select of those, as the form draws it.
  test('its state field is a select of the states a create starts in', () => {
    expect(howNew('status')).toEqual({ kind: 'cell', editor: 'select' })
    const copy = drawnCopies(definition()).of(undefined, false)
    expect(drawnOf(copy, 'status')?.def.options?.map((option) => option.value)).toEqual(['draft'])
  })

  // The row's first cell names it: the accessibility tree names a row by
  // its cells' text alone, and AG Grid's live region says nothing of a
  // pinned row, so without the mark a new row would be a row of empty
  // cells and a created one a row like any listed. The state's mark comes
  // first, since a save out or not stored is what the person must hear.
  test('a pinned row says New record or Created and its token, unless its save is out or did not store', () => {
    expect(rowMark('new', null, { kind: 'clean' })).toBe(NEW_MARK)
    expect(rowMark('new', null, { kind: 'edited' })).toBe(NEW_MARK)
    expect(rowMark('new', null, { kind: 'saving' })).toBe('Saving…')
    expect(rowMark('new', null, { kind: 'unknown', message: 'm' })).toBe('May have been saved')
    expect(rowMark('created', 'k1:51', null)).toBe('Created k1:51')
    expect(rowMark('created', 'k1:51', { kind: 'refused', outcome: 'stale', message: 'm' })).toBe('Not saved')
    expect(rowMark('listed', 'k1:9', { kind: 'clean' })).toBe('')
  })

  // Tab past a row's last editable cell goes to the next row drawn: the
  // page's, then each record created under it, then the new row -- where
  // the grid offers one -- or nowhere, the edit ending. A Tab past the
  // new row's last cell creates it and opens the next ('new'): without it
  // entry would stop at the first row.
  test('Tab past a row goes to the next row on the page, then under it, then the new row', () => {
    const body = (rowIndex: number) => ({ rowIndex, rowPinned: null })
    const pinned = (rowIndex: number) => ({ rowIndex, rowPinned: 'bottom' as const })
    const ask = { last: 49, created: 2, offersNew: true }
    expect(onwardFrom(body(3), ask)).toEqual({ kind: 'row', place: body(4) })
    expect(onwardFrom(body(49), ask)).toEqual({ kind: 'row', place: pinned(0) })
    expect(onwardFrom(pinned(0), ask)).toEqual({ kind: 'row', place: pinned(1) })
    expect(onwardFrom(pinned(1), ask)).toEqual({ kind: 'new' })
    expect(onwardFrom(pinned(2), ask)).toEqual({ kind: 'new' })
    expect(onwardFrom(body(49), { ...ask, created: 0 })).toEqual({ kind: 'new' })
    expect(onwardFrom(body(49), { ...ask, created: 0, offersNew: false })).toEqual({ kind: 'end' })
    expect(onwardFrom(pinned(1), { ...ask, offersNew: false })).toEqual({ kind: 'end' })
  })

  // No new row where the person may not create, or where a together child
  // requires rows of a new record (0155): the grid cannot add those rows,
  // so a create from it would be refused at the bound every time.
  test('the grid offers a new row only where a create from it can be made', () => {
    expect(offersNewRow(['read', 'create', 'update'], [])).toBe(true)
    expect(offersNewRow(['read', 'update'], [])).toBe(false)
    expect(offersNewRow(['read', 'create'], [undefined, { min: 0 }])).toBe(true)
    expect(offersNewRow(['read', 'create'], [{ min: 1 }])).toBe(false)
  })

  // The rows pinned under the page: each record created there, in the
  // order made, then the new row. Where the well has room for fewer --
  // two of the page's own rows kept above them -- the oldest created go
  // first, so the new row, the one the keyboard is in, is never cut off.
  test('the pinned rows are the records created, then the new row, the oldest created leaving where the well has no room', () => {
    const row = (id: string): GridRow => ({ id, record: id, version: '1', answers: {}, labels: {} })
    const fresh: GridRow = { id: 'new-1', record: null, version: null, answers: {}, labels: {} }
    const created = [row('k1:1'), row('k1:2'), row('k1:3')]
    expect(pinnedRows(created, fresh, Number.POSITIVE_INFINITY).map((each) => each.id)).toEqual(['k1:1', 'k1:2', 'k1:3', 'new-1'])
    expect(pinnedRows(created, fresh, 3).map((each) => each.id)).toEqual(['k1:2', 'k1:3', 'new-1'])
    expect(pinnedRows(created, null, 2).map((each) => each.id)).toEqual(['k1:2', 'k1:3'])
    expect(pinnedRows(created, fresh, 1).map((each) => each.id)).toEqual(['new-1'])
    expect(pinnedRows([], null, 4)).toEqual([])
  })

  // A new record's form keeps its engine, and so its generation, once it
  // has created its record: a state or a wait set while it had no token is
  // that record's -- else the Created row's answer would drop the next
  // row Tab asked for. Another session's form, or one opened again, is not.
  test('what was set while a new record had no token is the record it created, and no other form’s', () => {
    const session = {}
    const held = { session, token: null, generation: 3 }
    expect(isHere(held, { session, token: 'k1:51', generation: 3 })).toBe(true)
    expect(isHere(held, { session, token: null, generation: 3 })).toBe(true)
    expect(isHere(held, { session, token: 'k1:51', generation: 4 })).toBe(false)
    expect(isHere(held, { session: {}, token: 'k1:51', generation: 3 })).toBe(false)
    expect(isHere({ session, token: 'k1:9', generation: 3 }, { session, token: 'k1:51', generation: 3 })).toBe(false)
  })
})
