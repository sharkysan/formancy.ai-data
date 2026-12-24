// @vitest-environment node
//
// Node rather than jsdom: nothing here renders. A stored view whose range
// leaves out a bound (0130) through the form that edits it -- a view the
// studio does not author but reads, from a version imported or published
// by another client.
import { describe, expect, test } from 'vitest'
import type { FilterableField, StoredListView } from '@formancy/data-core'
import { EMPTY_VALUES, hintOf } from './condition-draft.js'
import { draftOfView, EMPTY_VIEW, sayViewCondition, viewOf } from './view-form.js'

const AMOUNT: FilterableField = { field: 'amount', offered: true, operators: ['equals', 'range', 'null', 'not-null'], input: 'decimal', days: null }
const ORDER_DATE: FilterableField = { field: 'order_date', offered: true, operators: ['equals', 'range'], input: 'date', days: null }
const OFFERS = [AMOUNT, ORDER_DATE]

describe('a view whose range leaves out a bound', () => {
  // Opened and saved again, renamed and nothing else, the view is the one
  // stored: a form that rebuilt the range from its two boxes would publish
  // `amount from 1000`, a wider view than the one it was asked to rename,
  // without a word.
  test('keeps what it leaves out through being edited', () => {
    const stored: StoredListView = {
      name: 'Large',
      filter: [
        { field: 'amount', op: 'range', from: '1000', to: null, exclusive: 'from' },
        { field: 'order_date', op: 'range', from: { today: -7 }, to: { today: 0 }, exclusive: 'both' },
      ],
      sort: [],
    }
    const draft = draftOfView(stored)
    expect(viewOf({ ...draft, name: 'Larger' }, OFFERS)).toEqual({ ...stored, name: 'Larger' })
  })

  // A bound the person empties takes its exclusion with it: what is left
  // says only the bound still there, and a range with none left out is the
  // inclusive range it always was. Kept, the view would name a bound it has
  // not got, which the server refuses.
  test('leaves out only a bound still there', () => {
    const draft = draftOfView({ name: 'Between', filter: [{ field: 'amount', op: 'range', from: '1', to: '9', exclusive: 'both' }], sort: [] })
    const [row] = draft.filter
    if (row === undefined) throw new Error('the draft has no row')
    expect(viewOf({ ...draft, filter: [{ ...row, to: '' }] }, OFFERS).filter).toEqual([
      { field: 'amount', op: 'range', from: '1', to: null, exclusive: 'from' },
    ])
    expect(viewOf({ ...draft, filter: [{ ...row, from: '', to: '' }] }, OFFERS).filter).toEqual([{ field: 'amount', op: 'range', from: null, to: null }])
  })

  // The list of views says what a view finds: `amount from 1000` for a
  // view that leaves 1000 out would tell the administrator it holds an
  // order it does not.
  test('is said by what it leaves out', () => {
    expect(sayViewCondition('Amount', { op: 'range', from: '1000', to: null, exclusive: 'from' })).toBe('Amount > 1000')
    expect(sayViewCondition('Amount', { op: 'range', from: '1', to: '9', exclusive: 'both' })).toBe('Amount > 1 and < 9')
    expect(sayViewCondition('Order date', { op: 'range', from: '2026-10-01', to: '2026-11-01', exclusive: 'to' })).toBe(
      'Order date >= 2026-10-01 and < 2026-11-01',
    )
    expect(sayViewCondition('Order date', { op: 'range', from: { today: -7 }, to: null, exclusive: 'from' })).toBe('Order date > 7 days before today')
    expect(sayViewCondition('Amount', { op: 'range', from: '1', to: '9' })).toBe('Amount from 1 to 9')
  })

  // The hint under the boxes describes them: "From and To are both
  // included" over a view that leaves From out is the one sentence on the
  // form that is false.
  test('is described under its boxes by what they leave out', () => {
    expect(hintOf('Amount', AMOUNT, 'range', 'from')).toBe('From is left out and To included, and either may be left empty.')
    expect(hintOf('Amount', AMOUNT, 'range', 'both')).toBe('From and To are both left out, and either may be left empty.')
    expect(hintOf('Created', { ...AMOUNT, input: 'date', days: 'utc' }, 'range', 'to')).toBe(
      'Created is filtered by whole days in UTC: from the start of the day From names, and before the day To names. Either may be left empty.',
    )
    expect(hintOf('Amount', AMOUNT, 'range')).toBe('From and To are both included, and either may be left empty.')
  })
})

describe('a view whose condition holds several values', () => {
  const STATUS: FilterableField = { field: 'status', offered: true, operators: ['equals', 'any-of', 'contains'], input: 'text', days: null }
  const NUMBER: FilterableField = { field: 'number', offered: true, operators: ['equals', 'any-of', 'range'], input: 'integer', days: null }
  const typed = (field: FilterableField, values: string[]) =>
    viewOf({ ...EMPTY_VIEW, name: 'Open', filter: [{ ...EMPTY_VALUES, field: field.field, op: 'any-of', values }] }, [STATUS, NUMBER]).filter

  // One value a line (0206). A line left empty is where the next would be
  // typed, not a value; one typed twice is one; and text keeps its spaces,
  // which its equality counts, where a number has none to keep.
  test('reads a value from each line', () => {
    expect(typed(STATUS, ['placed', '', 'on hold ', 'placed'])).toEqual([{ field: 'status', op: 'any-of', values: ['placed', 'on hold '] }])
    expect(typed(NUMBER, [' 7', '8 ', '  '])).toEqual([{ field: 'number', op: 'any-of', values: ['7', '8'] }])
  })

  // A value another client stored may hold a line break: opened and
  // renamed, the view is the one stored, never one of its halves.
  test('keeps the values stored through being edited', () => {
    const stored: StoredListView = { name: 'Open', filter: [{ field: 'status', op: 'any-of', values: ['placed', 'on\nhold'] }], sort: [] }
    expect(viewOf({ ...draftOfView(stored), name: 'Opened' }, [STATUS])).toEqual({ ...stored, name: 'Opened' })
  })

  // Said as the filter line writes it, a value of two words in quotes, or
  // `on hold or placed` would read as three.
  test('is said with or between its values', () => {
    expect(sayViewCondition('Status', { op: 'any-of', values: ['placed', 'on hold', 'shipped'] })).toBe('Status = placed or “on hold” or shipped')
    expect(hintOf('Status', STATUS, 'any-of')).toBe(
      'One value on each line; a record holds one of them. Each is the whole value, exactly: case and spaces count.',
    )
    expect(hintOf('Number', NUMBER, 'any-of')).toBe('One value on each line; a record holds one of them.')
  })
})
