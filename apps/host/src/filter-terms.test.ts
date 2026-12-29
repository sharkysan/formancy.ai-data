import { describe, expect, test } from 'vitest'
import type { PublishedForm } from '@formancy/data-client'
import { lineFields, panelFields, panelShown, summaryOf, viewName, withRecords, withTerm } from './filter-terms.js'
import type { PanelField } from './filter-terms.js'

/*
 * What a grid's filter offers and says (0104), as data: the fields the
 * server offers, by their labels, and the sentences that name a condition.
 * What the server does with a condition is the suites' against the real
 * server (filter.test.tsx); this holds what the page makes of a filter
 * before anything is sent.
 */

/** A delivery's form as the server publishes it, with every input kind among its offers: the fields' types are the generator's. */
const definition = {
  form: {
    specVersion: '3',
    id: 'pg-delivery',
    title: 'Delivery',
    model: {
      fields: [
        { key: 'id', type: 'text', label: 'Id', format: 'uuid' },
        { key: 'order', type: 'select', label: 'Order', optionsSource: 'pg-delivery.order' },
        { key: 'carrier', type: 'text', label: 'Carrier' },
        { key: 'shipped_at', type: 'datetime', label: 'Shipped at' },
        { key: 'dispatched_at', type: 'text', label: 'Dispatched at' },
        { key: 'parcels', type: 'number', label: 'Parcels' },
        { key: 'weight', type: 'text', label: 'Weight' },
        { key: 'due', type: 'date', label: 'Due' },
        { key: 'insured', type: 'checkbox', label: 'Insured' },
        { key: 'notes', type: 'textarea', label: 'Notes' },
      ],
    },
  },
  operations: ['read'],
  readable: ['id', 'order', 'carrier', 'shipped_at', 'dispatched_at', 'parcels', 'weight', 'due', 'insured', 'notes'],
  list: {
    searchable: ['carrier'],
    sortable: ['carrier'],
    filterable: [
      { field: 'id', offered: true, operators: ['equals'], input: 'uuid', days: null },
      { field: 'carrier', offered: true, operators: ['equals', 'contains'], input: 'text', days: null },
      { field: 'shipped_at', offered: true, operators: ['range', 'null', 'not-null'], input: 'date', days: 'utc' },
      { field: 'dispatched_at', offered: true, operators: ['range', 'null', 'not-null'], input: 'date', days: 'wall' },
      { field: 'parcels', offered: true, operators: ['equals', 'range'], input: 'integer', days: null },
      { field: 'weight', offered: true, operators: ['equals', 'range', 'null', 'not-null'], input: 'decimal', days: null },
      { field: 'due', offered: true, operators: ['equals', 'range'], input: 'date', days: null },
      { field: 'insured', offered: true, operators: ['equals'], input: 'boolean', days: null },
      { field: 'notes', offered: false, operators: ['equals', 'contains', 'null', 'not-null'], input: 'text', days: null },
    ],
  },
} as unknown as PublishedForm

const fields = panelFields(definition)
const field = (key: string): PanelField => fields.find((offered) => offered.field === key) as PanelField

describe('the fields a filter offers', () => {
  // The filter is drawn for a field it offers, or for a condition applied
  // -- a view's, on a field the administrator left out of it (0123) --
  // which a chip says; with neither, a grid has no filter to draw. Watched
  // failing with the filter drawn for any field filtered by: a list whose
  // every field was left out drew an empty one.
  test('is drawn for a field it offers, or for a condition applied on one it does not', () => {
    const notes = [field('notes')]
    expect(panelShown(fields, [])).toBe(true)
    expect(panelShown(notes, [])).toBe(false)
    expect(panelShown(notes, [{ field: 'notes', op: 'contains', text: 'x' }])).toBe(true)
    expect(panelShown([], [{ field: 'notes', op: 'contains', text: 'x' }])).toBe(false)
  })

  // The server's offers, in its order, each by the label the form gives it,
  // a timestamp's days on the clock the offer names -- UTC's for an instant,
  // the stored clock's for one in no zone -- whatever control the form draws
  // for it (watched failing with the clock guessed from the form's field
  // again: the instant drawn as text below was said to be on the stored
  // clock).
  test("are the server's, by their labels, a timestamp's days on its clock", () => {
    expect(fields.map((offered) => [offered.field, offered.label, offered.days])).toEqual([
      ['id', 'Id', null],
      ['carrier', 'Carrier', null],
      ['shipped_at', 'Shipped at', 'utc'],
      ['dispatched_at', 'Dispatched at', 'wall'],
      ['parcels', 'Parcels', null],
      ['weight', 'Weight', null],
      ['due', 'Due', null],
      ['insured', 'Insured', null],
      ['notes', 'Notes', null],
    ])
    const drawnAsText = { ...definition.form.model.fields.find((given) => given.key === 'shipped_at'), type: 'text' }
    const redrawn = { ...definition, form: { ...definition.form, model: { fields: [drawnAsText] } } } as unknown as PublishedForm
    expect(panelFields(redrawn).find((offered) => offered.field === 'shipped_at')?.days).toBe('utc')
    expect(panelFields({ ...definition, list: null })).toEqual([])
  })

  // A field through a lookup (0139) has no field of the form's to take a
  // label from: it is called by its lookup's label and its column's, as the
  // server names the column, and the line names it after its lookup.
  // Watched failing with the label taken from the form's fields alone: it
  // was the key.
  test('offer a field through a lookup by its lookup’s label and its column', () => {
    const through = {
      ...definition,
      list: {
        ...definition.list,
        filterable: [
          { field: 'order', offered: true, operators: ['equals'], input: 'lookup', days: null },
          {
            field: 'order.order_date',
            offered: true,
            operators: ['equals', 'range'],
            input: 'date',
            days: null,
            related: { lookup: 'order', column: 'Order date' },
          },
        ],
      },
    } as unknown as PublishedForm
    const offered = panelFields(through)
    expect(offered.map((entry) => [entry.field, entry.label])).toEqual([
      ['order', 'Order'],
      ['order.order_date', 'Order › Order date'],
    ])
    expect(lineFields(offered, null).map((entry) => entry.field)).toEqual(['order', 'order.order_date'])
  })

  // A label may be `{ $t }`, which the page cannot resolve (0079): the panel
  // offers the field by its key, never as "[object Object]".
  test('offer a field whose label is a message reference by its key', () => {
    const referenced = {
      ...definition,
      form: { ...definition.form, model: { fields: [{ key: 'carrier', type: 'text', label: { $t: 'shipment.carrier' } }] } },
    } as unknown as PublishedForm
    expect(panelFields(referenced).find((offered) => offered.field === 'carrier')?.label).toBe('carrier')
  })
})

describe('a lookup’s records (0135)', () => {
  const ORDER: PanelField = { field: 'order', label: 'Order', offered: true, operators: ['equals'], input: 'lookup', days: null }
  const known = new Map([['order', new Map([['k1:7', 'Order of 2026-10-08']])]])

  // The records a grid has heard of are the lookup's values in the line,
  // which reads and writes them by their labels, and a chip says the
  // record by its label; one the grid has heard no label for is said by
  // its key, as the list shows it (0218; watched failing with the records
  // left off: the line had no values and the chip said the token).
  test('are the line’s values and the words a chip says the record in', () => {
    const fields = withRecords([ORDER, field('carrier')], known)
    expect(lineFields(fields, null).find((offered) => offered.field === 'order')).toEqual({
      field: 'order',
      label: 'Order',
      operators: ['equals'],
      input: 'lookup',
      values: [{ value: 'k1:7', label: 'Order of 2026-10-08' }],
    })
    expect(lineFields(fields, null).find((offered) => offered.field === 'carrier')).not.toHaveProperty('values')
    expect(summaryOf({ field: 'order', op: 'equals', value: 'k1:7' }, fields[0])).toBe('Order is “Order of 2026-10-08”')
    expect(summaryOf({ field: 'order', op: 'equals', value: 'k1:9' }, fields[0])).toBe('Order is “9”')
    expect(summaryOf({ field: 'order', op: 'any-of', values: ['k1:7', 'k1:9'] }, fields[0])).toBe('Order is “Order of 2026-10-08” or “9”')
    expect(lineFields(withRecords([ORDER], new Map()), null)[0]?.values).toEqual([])
  })
})

// An enum's and a check's values are in the form, as the select a person
// fills it in with: the filter chooses from the same ones (0205), and the
// line completes them, where both had a box to spell them in. A lookup's
// select says no value of its own, and a state's are its moves' and labels'.
test('a column whose field is chosen from a list is filtered by that list', () => {
  const chosen: PublishedForm = {
    ...definition,
    form: {
      ...definition.form,
      model: {
        fields: definition.form.model.fields.map((each) =>
          each.key === 'carrier'
            ? { key: 'carrier', type: 'select', label: 'Carrier', options: [{ value: 'post', label: 'Swiss Post' }] }
            : each.key === 'notes'
              ? { key: 'notes', type: 'select', label: 'Notes', options: [] }
              : each,
        ),
      },
    },
  } as unknown as PublishedForm
  const given = lineFields(panelFields(chosen), null)
  expect(given.find((each) => each.field === 'carrier')?.values).toEqual([{ value: 'post', label: 'Swiss Post' }])
  expect(given.filter((each) => each.values !== undefined).map((each) => each.field)).toEqual(['carrier'])
  const state = lineFields(panelFields(chosen), { field: 'carrier', moves: [{ from: null, to: 'sent' }], labels: [] })
  expect(state.find((each) => each.field === 'carrier')?.values).toEqual([{ value: 'sent', label: 'sent' }])
})

describe('a condition applied', () => {
  // Each field is named once (0104): applying a condition on a field that
  // has one puts it in that one's place, and anywhere else it comes last
  // (watched failing with every condition appended: notes named twice).
  test('takes the place of the condition its field had', () => {
    const notes = { field: 'notes', op: 'contains' as const, text: 'zug' }
    const weight = { field: 'weight', op: 'null' as const }
    const replaced = { field: 'notes', op: 'equals' as const, value: 'Zug' }
    expect(withTerm([notes, weight], replaced)).toEqual([replaced, weight])
    expect(withTerm([notes], weight)).toEqual([notes, weight])
  })
})

describe('what a condition says', () => {
  // A condition as its chip shows it, by its field's label, its value as it
  // was typed, quoted where it is text, a boolean as yes or no, a day and an
  // amount as the list under the chip writes them (0245), a one-sided range
  // by what bounds it (watched failing with the
  // field's key for its label: "shipped_at is on or before …").
  test('names each condition by its field and its value', () => {
    expect(summaryOf({ field: 'carrier', op: 'equals', value: 'Post' }, field('carrier'))).toBe('Carrier is “Post”')
    expect(summaryOf({ field: 'insured', op: 'equals', value: 'false' }, field('insured'))).toBe('Insured is no')
    expect(summaryOf({ field: 'parcels', op: 'equals', value: '7' }, field('parcels'))).toBe('Parcels is 7')
    expect(summaryOf({ field: 'parcels', op: 'range', from: '2', to: '3' }, field('parcels'))).toBe('Parcels is between 2 and 3')
    expect(summaryOf({ field: 'weight', op: 'range', from: '2.5', to: null }, field('weight'))).toBe('Weight is at least 2.5')
    expect(summaryOf({ field: 'shipped_at', op: 'range', from: null, to: '2026-10-08' }, field('shipped_at'))).toBe(
      'Shipped at is on or before 10/08/2026, whole days in UTC',
    )
    expect(summaryOf({ field: 'due', op: 'range', from: '2026-10-01', to: null }, field('due'))).toBe('Due is on or after 10/01/2026')
    expect(summaryOf({ field: 'notes', op: 'contains', text: 'zug' }, field('notes'))).toBe('Notes contains “zug”')
    expect(summaryOf({ field: 'notes', op: 'null' }, field('notes'))).toBe('Notes has no value')
    expect(summaryOf({ field: 'weight', op: 'not-null' }, field('weight'))).toBe('Weight has a value')
  })

  // A value the column is chosen from, by the form's word for it: the chip
  // over a list of "bestellt" said "placed" (0244).
  test('names a value by what the form calls it', () => {
    const status = { label: 'Status', input: 'text' as const, choices: [{ value: 'placed', label: 'bestellt' }] }
    expect(summaryOf({ field: 'status', op: 'equals', value: 'placed' }, status)).toBe('Status is “bestellt”')
    expect(summaryOf({ field: 'status', op: 'any-of', values: ['placed', 'on_hold'] }, status)).toBe('Status is “bestellt” or “on_hold”')
    expect(viewName([{ field: 'status', op: 'equals', value: 'placed' }], [{ ...field('carrier'), ...status, field: 'status' }])).toBe('Status is “bestellt”')
  })

  // Several values (0206) are said as the line reads them, by `or`: joined
  // by commas alone, "Carrier is Post, DHL" would read as both at once.
  test('names each of several values', () => {
    const carriers = (values: string[]) => summaryOf({ field: 'carrier', op: 'any-of', values }, field('carrier'))
    expect(carriers(['Post'])).toBe('Carrier is “Post”')
    expect(carriers(['Post', 'DHL'])).toBe('Carrier is “Post” or “DHL”')
    expect(carriers(['Post', 'DHL', 'UPS'])).toBe('Carrier is “Post”, “DHL” or “UPS”')
    expect(summaryOf({ field: 'parcels', op: 'any-of', values: ['1', '7'] }, field('parcels'))).toBe('Parcels is 1 or 7')
  })

  // A time's range is whole days on its clock (0104): the chip says so,
  // the one place a condition is shown in words, as the panel's hint did
  // before the panel was retired (watched failing with the days unsaid:
  // "Shipped at is between 2026-10-08 and 2026-10-09").
  test('says a time’s range is whole days, on its clock', () => {
    expect(summaryOf({ field: 'shipped_at', op: 'range', from: '2026-10-08', to: '2026-10-09' }, field('shipped_at'))).toBe(
      'Shipped at is between 10/08/2026 and 10/09/2026, whole days in UTC',
    )
    expect(summaryOf({ field: 'dispatched_at', op: 'range', from: '2026-10-08', to: null, exclusive: 'from' }, field('dispatched_at'))).toBe(
      'Dispatched at is after 10/08/2026, whole days as stored',
    )
    expect(summaryOf({ field: 'due', op: 'range', from: '2026-10-01', to: null }, field('due'))).toBe('Due is on or after 10/01/2026')
  })

  // A view's suggested name is its conditions as the chips say them, less
  // the days: ", whole days in UTC" would read as a condition of its own
  // between two others, and spend the 80 characters a name has (0126)
  // (watched failing with the days in the name).
  test('names a view by its conditions, without the days a time’s range is on', () => {
    expect(
      viewName(
        [
          { field: 'shipped_at', op: 'range', from: '2026-10-08', to: '2026-10-09' },
          { field: 'parcels', op: 'equals', value: '5' },
        ],
        fields,
      ),
    ).toBe('Shipped at is between 10/08/2026 and 10/09/2026, Parcels is 5')
  })

  // A bound that leaves out its own value (0130) is named for it, a
  // number's over or under and a day's after or before; named as an
  // inclusive one, "at least 1000" would list 1000 among rows it holds
  // none of (watched failing with every lower bound named "at least").
  test('names an exclusive bound for what it leaves out', () => {
    expect(summaryOf({ field: 'weight', op: 'range', from: '1000', to: null, exclusive: 'from' }, field('weight'))).toBe('Weight is over 1,000')
    expect(summaryOf({ field: 'parcels', op: 'range', from: null, to: '9', exclusive: 'to' }, field('parcels'))).toBe('Parcels is under 9')
    expect(summaryOf({ field: 'parcels', op: 'range', from: '1', to: '9', exclusive: 'both' }, field('parcels'))).toBe('Parcels is over 1 and under 9')
    expect(summaryOf({ field: 'parcels', op: 'range', from: '1', to: '9', exclusive: 'to' }, field('parcels'))).toBe('Parcels is at least 1 and under 9')
    expect(summaryOf({ field: 'due', op: 'range', from: '2026-10-01', to: null, exclusive: 'from' }, field('due'))).toBe('Due is after 10/01/2026')
    expect(summaryOf({ field: 'shipped_at', op: 'range', from: '2026-10-01', to: '2026-11-01', exclusive: 'to' }, field('shipped_at'))).toBe(
      'Shipped at is on or after 10/01/2026 and before 11/01/2026, whole days in UTC',
    )
  })
})
