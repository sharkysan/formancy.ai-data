import { describe, expect, test } from 'vitest'
import type { LinesColumn, PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { choicesOf, columnsMatched, mapOf, mappingOf, NOT_CREATED_HEADER, NOT_WRITTEN, pick, twice } from './lines-mapping.js'

/*
 * The mapping step of creating records from a CSV file (0185): which
 * fields a column can be given, what each column starts at, what a field
 * given two columns says, and the map every request of the run carries.
 * Pure: the step is drawn, named and checked by axe against the real
 * server by the page's suites, and what the server makes of a map is
 * data-core's lines.test.ts and data-server's runtime-lines.test.ts.
 */

const FORM: FormSchema = {
  specVersion: '3',
  id: 'pg-order',
  title: 'Order',
  model: {
    fields: [
      { key: 'id', type: 'number', label: 'Id' },
      { key: 'customer', type: 'select', label: 'Customer', optionsSource: 'pg-order.customer' },
      { key: 'amount', type: 'text', label: 'Amount' },
      { key: 'status', type: 'select', label: 'Status', options: ['draft', 'placed'].map((value) => ({ value, label: value })) },
      { key: 'notes', type: 'text' },
      { key: 'created_by', type: 'text', label: 'Created by' },
    ],
  },
}

/** The order form as the server serves it to a clerk who may create, the grant's fields listed in another order than the form's. */
const ORDERS = {
  form: FORM,
  writable: { create: ['notes', 'status', 'amount', 'customer'], update: null },
} as unknown as Pick<PublishedForm, 'form' | 'writable'>

/** What the check says of the columns of the file this form's Download CSV made: the export's own headers, each given its field by position. */
const EXPORTED: LinesColumn[] = [
  { header: 'Id', target: { field: 'id', holds: 'value' }, written: false, reason: 'never-written', message: 'The database fills this key by its default.' },
  {
    header: 'Customer',
    target: { field: 'customer', holds: 'label' },
    written: false,
    reason: 'label',
    message: 'The “Customer (key)” column is the one this lookup is read from: a label is for recognising a row.',
  },
  { header: 'Customer (key)', target: { field: 'customer', holds: 'key' }, written: true },
  { header: 'Amount', target: { field: 'amount', holds: 'value' }, written: true },
  { header: 'Status', target: { field: 'status', holds: 'value' }, written: true },
  { header: 'notes', target: { field: 'notes', holds: 'value' }, written: true },
  {
    header: 'Created by',
    target: { field: 'created_by', holds: 'value' },
    written: false,
    reason: 'stamped',
    message: 'The server stamps it: who wrote a record, and when, never comes from a file.',
  },
]
const HEADERS = EXPORTED.map((column) => column.header)

describe('the choices a column offers', () => {
  // Every field the person may write on create, in the form's order and by
  // its heading -- the key where it has no label, as the export heads it --
  // and a lookup twice, by its label and by its key, after Not written.
  // Offering a field the person reads but may not write would send a map
  // the server answers "You may not write it" for; offering a lookup once
  // would leave a file of names, or one of keys, unable to fill it.
  test('are Not written and every field the person may write on create, a lookup by its label and by its key', () => {
    expect(choicesOf(ORDERS).map(({ id, label, target }) => ({ id, label, target }))).toEqual([
      { id: '', label: NOT_WRITTEN, target: null },
      { id: 'label:customer', label: 'Customer (label)', target: { field: 'customer', holds: 'label' } },
      { id: 'key:customer', label: 'Customer (key)', target: { field: 'customer', holds: 'key' } },
      { id: 'value:amount', label: 'Amount', target: { field: 'amount', holds: 'value' } },
      { id: 'value:status', label: 'Status', target: { field: 'status', holds: 'value' } },
      { id: 'value:notes', label: 'notes', target: { field: 'notes', holds: 'value' } },
    ])
  })

  // A form this person creates nothing on offers no field to fill: the
  // page draws no Import CSV there, and nothing here invents a choice.
  test('are Not written alone where the person may create nothing', () => {
    expect(choicesOf({ form: FORM, writable: { create: null, update: null } })).toEqual([{ id: '', label: NOT_WRITTEN, target: null }])
  })
})

describe('what each column starts at', () => {
  // The server's own default map, as its check answered it: every column at
  // the choice the server gave it, and a column it gave a field this person
  // may not write -- the numbered key, the stamp -- at Not written, which
  // then sends that same field, so the server says why in its words and the
  // map is exactly its default. A map that sent such a column as nothing
  // would say "The map gives this column no field." of an exported file's
  // Id, where the server knows "The database fills this key by its default."
  test('is the server’s default, and Not written sends a field the person may not write as the server gave it', () => {
    const mapping = mappingOf(ORDERS, HEADERS, EXPORTED)
    expect(mapping.columns.map((column) => column.chosen)).toEqual(['', 'label:customer', 'key:customer', 'value:amount', 'value:status', 'value:notes', ''])
    expect(mapOf(mapping)).toEqual(EXPORTED.map((column) => column.target))
  })

  // A file the server could not give its columns -- a header two fields
  // answer, a field every create needs with no column -- comes back with
  // no columns, and nothing here guesses one from a header: every column
  // starts at Not written, and the person gives each its field.
  test('is Not written for every column where the server could give none', () => {
    const mapping = mappingOf(ORDERS, ['Kunde', 'Betrag'], null)
    expect(mapping.columns.map((column) => column.chosen)).toEqual(['', ''])
    expect(mapOf(mapping)).toEqual([null, null])
  })

  // Each select is named by its column's header, the only name a person
  // knows the column by; a header the file leaves empty, or one it
  // repeats, is told apart by its place, so no two selects share a name a
  // screen reader or a test could not tell apart.
  test('is named by its header, and by its place where the header is empty or repeated', () => {
    const mapping = mappingOf(ORDERS, ['Name', '', 'Name', 'Amount'], null)
    expect(mapping.columns.map((column) => column.name)).toEqual(['Name (column 1)', 'Column 2', 'Name (column 3)', 'Amount'])
  })
})

describe('a choice made', () => {
  // A choice is one the step offers, or nothing changes: a value the page
  // did not draw would be sent as a field nobody offered.
  test('changes that column alone, and a choice nobody offered changes nothing', () => {
    const mapping = mappingOf(ORDERS, ['Kunde', 'Betrag'], null)
    const chosen = pick(mapping, 1, 'value:amount')
    expect(mapOf(chosen)).toEqual([null, { field: 'amount', holds: 'value' }])
    expect(pick(chosen, 0, 'value:id')).toBe(chosen)
    expect(pick(chosen, 5, 'value:amount')).toBe(chosen)
  })

  // A field given two columns is said at each of them, naming the other,
  // so the check is not sent -- the server would refuse the whole file for
  // it; a lookup's label and its key are two choices, never one twice, as
  // the server reads them: the key wins and the label is said as not
  // written (0184).
  test('twice is said at each column that chose it, naming the others; a lookup’s label and key are not twice', () => {
    let mapping = mappingOf(ORDERS, ['Betrag', 'Kunde', 'Preis', 'Kundennummer'], null)
    mapping = pick(pick(pick(pick(mapping, 0, 'value:amount'), 1, 'label:customer'), 2, 'value:amount'), 3, 'key:customer')
    expect(twice(mapping)).toEqual(
      new Map([
        [0, 'Amount is chosen for “Preis” too: choose it for one column.'],
        [2, 'Amount is chosen for “Betrag” too: choose it for one column.'],
      ]),
    )
    expect(twice(pick(mapping, 2, ''))).toEqual(new Map())
  })
})

describe('whether the step is shown', () => {
  // A file Download CSV made is matched by its headers, and needs no step;
  // one whose header no field answers does. The column the page writes on
  // a file of lines not created is its own, and asks for no step when such
  // a file is chosen again.
  test('not where every column is matched by its header, the page’s own last column aside', () => {
    expect(columnsMatched(EXPORTED)).toBe(true)
    const unmatched: LinesColumn = { header: 'Colour', target: null, written: false, reason: 'unmatched', message: 'No field of this form is headed so.' }
    expect(columnsMatched([...EXPORTED, unmatched])).toBe(false)
    expect(columnsMatched([...EXPORTED, { ...unmatched, header: NOT_CREATED_HEADER }])).toBe(true)
  })
})
