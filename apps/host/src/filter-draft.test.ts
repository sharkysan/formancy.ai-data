import { describe, expect, test } from 'vitest'
import type { LineField, ListFilterTerm } from '@formancy/data-client'
import { draftOf, edited, shapeOf, termOf } from './filter-draft.js'
import type { FilterDraft } from './filter-draft.js'

/*
 * A column's condition as its filter panel holds it (0205), as data: what
 * the panel shows of it, and the condition it makes of what a person left
 * there. Nothing is drawn and no server asked; what the panel does with a
 * draft is filter-panel.test.tsx's.
 */

const field = (over: Partial<LineField> & Pick<LineField, 'field' | 'input' | 'operators'>): LineField => ({ label: over.field, ...over })
const NOTES = field({ field: 'notes', label: 'Notes', input: 'text', operators: ['equals', 'contains', 'null', 'not-null'] })
const AMOUNT = field({ field: 'amount', label: 'Amount', input: 'decimal', operators: ['equals', 'range', 'null', 'not-null'] })
const DAY = field({ field: 'order_date', label: 'Order date', input: 'date', operators: ['equals', 'range'] })
const MADE = field({ field: 'created_at', label: 'Created at', input: 'date', operators: ['range', 'null', 'not-null'] })
const GUID = field({ field: 'ref', label: 'Ref', input: 'uuid', operators: ['equals', 'null', 'not-null'] })
const RUSH = field({ field: 'rush', label: 'Rush', input: 'boolean', operators: ['equals', 'null', 'not-null'] })
const STATUS = field({
  field: 'status',
  label: 'Status',
  input: 'text',
  operators: ['equals', 'any-of', 'contains'],
  values: [
    { value: 'on_hold', label: 'On hold' },
    { value: 'placed', label: 'Placed' },
    { value: 'shipped', label: 'Shipped' },
  ],
})
const CUSTOMER = field({
  field: 'customer',
  label: 'Customer',
  input: 'lookup',
  operators: ['equals', 'any-of', 'null', 'not-null'],
  values: [
    { value: 'k1:1', label: 'Muster AG' },
    { value: 'k1:2', label: 'Grace Trading' },
  ],
})
const BLOB = field({ field: 'photo', label: 'Photo', input: null, operators: ['null', 'not-null'] })

/** The condition a draft makes, or the refusal's words. */
const made = (given: LineField, draft: FilterDraft): ListFilterTerm | null | string => {
  const read = termOf(given, draft)
  return read.ok ? read.term : read.message
}
const blank = (given: LineField): FilterDraft => draftOf(given, undefined)

describe('a condition the panel can say', () => {
  // Opened and closed with Done, a panel must leave the filter as it was: a
  // condition lost or respelled on the way through would list other records
  // than the person was looking at.
  test.each<[string, LineField, ListFilterTerm]>([
    ['text, contained', NOTES, { field: 'notes', op: 'contains', text: 'rush' }],
    ['text that reads as an operator', NOTES, { field: 'notes', op: 'contains', text: 'is empty' }],
    ['text with a quote and a backslash', NOTES, { field: 'notes', op: 'contains', text: 'a "b\\" >= c' }],
    ['text with a space at its end', NOTES, { field: 'notes', op: 'contains', text: 'rush ' }],
    ['no value', NOTES, { field: 'notes', op: 'null' }],
    ['a value', NOTES, { field: 'notes', op: 'not-null' }],
    ['a number, from', AMOUNT, { field: 'amount', op: 'range', from: '1000', to: null }],
    ['a number, to', AMOUNT, { field: 'amount', op: 'range', from: null, to: '1000.50' }],
    ['a number, both', AMOUNT, { field: 'amount', op: 'range', from: '-5', to: '1000.50' }],
    ['a date, both', DAY, { field: 'order_date', op: 'range', from: '2026-10-01', to: '2026-10-31' }],
    ['a time, by its days', MADE, { field: 'created_at', op: 'range', from: '2026-10-01', to: null }],
    ['a uuid', GUID, { field: 'ref', op: 'equals', value: '0b7a8a5e-6a0e-4a35-9f5e-1f2f4c1d2e3f' }],
    ['a boolean', RUSH, { field: 'rush', op: 'equals', value: 'false' }],
    ['a state, by its value', STATUS, { field: 'status', op: 'equals', value: 'on_hold' }],
    ['several values of a state', STATUS, { field: 'status', op: 'any-of', values: ['on_hold', 'shipped'] }],
    ['several records of a lookup, one not heard of', CUSTOMER, { field: 'customer', op: 'any-of', values: ['k1:2', 'k1:77'] }],
    ['a lookup’s record, by its token', CUSTOMER, { field: 'customer', op: 'equals', value: 'k1:1' }],
    ['a lookup’s record the page has not heard of', CUSTOMER, { field: 'customer', op: 'equals', value: 'k1:77' }],
    ['a kind with no value to type', BLOB, { field: 'photo', op: 'not-null' }],
  ])('comes back as it was: %s', (_, given, term) => {
    const draft = draftOf(given, term)
    expect(draft.kept).toBeNull()
    expect(made(given, draft)).toEqual(term)
  })

  test('is none where nothing is set', () => {
    for (const given of [NOTES, AMOUNT, DAY, MADE, GUID, RUSH, STATUS, CUSTOMER, BLOB]) expect(made(given, blank(given)), given.field).toBeNull()
  })
})

describe('a condition the panel cannot say', () => {
  // Said by the line, a view or `=` on a cell. Shown in the panel as what
  // it is and given back untouched: read into the panel's boxes, "over
  // 1000" would come out as "at least 1000", another list, on a Done that
  // changed nothing.
  test.each<[string, LineField, ListFilterTerm]>([
    ['a bound that leaves out its own value', AMOUNT, { field: 'amount', op: 'range', from: '1000', to: '5000', exclusive: 'from' }],
    ['a number exactly', AMOUNT, { field: 'amount', op: 'equals', value: '12.5000' }],
    ['a text exactly', NOTES, { field: 'notes', op: 'equals', value: 'rush' }],
    ['a value no choice names', STATUS, { field: 'status', op: 'equals', value: 'archived' }],
    ['several values, one no choice names', STATUS, { field: 'status', op: 'any-of', values: ['placed', 'archived'] }],
    ['several values of a yes or no', RUSH, { field: 'rush', op: 'any-of', values: ['true', 'false'] }],
    ['several numbers', AMOUNT, { field: 'amount', op: 'any-of', values: ['1', '2'] }],
    ['part of a value with choices', STATUS, { field: 'status', op: 'contains', text: 'hold' }],
  ])('is kept, and gives way to the first edit: %s', (_, given, term) => {
    const draft = draftOf(given, term)
    expect(draft.kept).toEqual(term)
    expect(made(given, draft)).toEqual(term)
    // An edit is the person's own condition in its place, the kept one gone.
    for (const change of [{ emptiness: 'not-null' }, { text: 'x' }, { from: '1' }, { values: [] }] as const) expect(edited(draft, change).kept).toBeNull()
  })
})

describe('what a person typed', () => {
  // The line's own reader, so the panel refuses what the line refuses, in
  // its words, and says which box: two readings of a number would let the
  // panel send what the line calls wrong.
  test('is refused as the line refuses it, naming the box', () => {
    const typed = edited(blank(AMOUNT), { from: '10', to: "1'000,50" })
    expect(termOf(AMOUNT, typed)).toEqual({ ok: false, at: 'to', message: 'Write numbers with a point and no separators: 1000.50.' })
    expect(termOf(AMOUNT, edited(typed, { from: '1,234' }))).toEqual({ ok: false, at: 'from', message: 'Write numbers with a point and no separators: 1.234.' })
    expect(termOf(CUSTOMER, edited(blank(CUSTOMER), { text: 'Nobody' }))).toMatchObject({ ok: false, at: 'text' })
    expect(termOf(NOTES, edited(blank(NOTES), { text: '   ' }))).toMatchObject({ ok: true, term: null })
  })

  // Spaces around a number or a date are a slip; inside text they are the text.
  test('loses the spaces around a number, a date and a uuid', () => {
    expect(made(AMOUNT, edited(blank(AMOUNT), { from: ' 10 ' }))).toEqual({ field: 'amount', op: 'range', from: '10', to: null })
    expect(made(GUID, edited(blank(GUID), { text: ' 0b7a8a5e-6a0e-4a35-9f5e-1f2f4c1d2e3f ' }))).toMatchObject({
      op: 'equals',
      value: '0b7a8a5e-6a0e-4a35-9f5e-1f2f4c1d2e3f',
    })
  })

  // Whether a column has a value and what it is are one condition or the
  // other: a bound left in its box under "is empty" would be sent as well,
  // or dropped without a word. The last one touched holds.
  test('and whether the column has a value put each other out', () => {
    const bounded = edited(blank(AMOUNT), { from: '10' })
    const empty = edited(bounded, { emptiness: 'null' })
    expect(empty).toMatchObject({ from: '', to: '', emptiness: 'null' })
    expect(made(AMOUNT, empty)).toEqual({ field: 'amount', op: 'null' })
    expect(edited(empty, { to: '5' })).toMatchObject({ emptiness: null, to: '5' })
    expect(edited(edited(blank(STATUS), { emptiness: 'null' }), { values: ['placed'] })).toMatchObject({ emptiness: null, values: ['placed'] })
  })

  // A label typed whole names the record the page has heard of, as in the
  // line -- one more beside those ticked, or, on a lookup that takes one
  // record, in its place; one ticked already is not named twice, which the
  // server refuses.
  test('names a lookup’s record by its label, beside those ticked', () => {
    expect(made(CUSTOMER, edited(blank(CUSTOMER), { text: 'muster ag' }))).toEqual({ field: 'customer', op: 'equals', value: 'k1:1' })
    const ticked = edited(blank(CUSTOMER), { values: ['k1:2'] })
    expect(made(CUSTOMER, edited(ticked, { text: 'Muster AG' }))).toEqual({ field: 'customer', op: 'any-of', values: ['k1:2', 'k1:1'] })
    expect(made(CUSTOMER, edited(ticked, { text: 'Grace Trading' }))).toEqual({ field: 'customer', op: 'equals', value: 'k1:2' })
    const single = { ...CUSTOMER, operators: ['equals'] } satisfies LineField
    expect(made(single, edited(ticked, { text: 'Muster AG' }))).toEqual({ field: 'customer', op: 'equals', value: 'k1:1' })
  })

  // What is ticked is the condition: nothing is any, one is a value like
  // `=` on a cell, and more are one of several, in the order the column
  // lists them however they were ticked, so the chip reads as the panel.
  test('ticks no value, one or several', () => {
    const ticked = (...values: string[]) => made(STATUS, edited(blank(STATUS), { values }))
    expect(ticked()).toBeNull()
    expect(ticked('placed')).toEqual({ field: 'status', op: 'equals', value: 'placed' })
    expect(ticked('shipped', 'on_hold')).toEqual({ field: 'status', op: 'any-of', values: ['on_hold', 'shipped'] })
  })
})

// Which controls a column's panel draws: by what its values are, never by
// its name. A state or an enum offers `contains` too, which its choices replace.
test('a column’s shape is what its values are', () => {
  expect([NOTES, AMOUNT, DAY, MADE, GUID, RUSH, STATUS, CUSTOMER, BLOB].map(shapeOf)).toEqual([
    'text',
    'range',
    'range',
    'range',
    'text',
    'choice',
    'choice',
    'lookup',
    'none',
  ])
})
