import { describe, expect, test } from 'vitest'
import type { ListFilterTerm } from '../runtime.js'
import { completeFilterLine } from './filter-complete.js'
import { headerCondition, headerText } from './filter-header.js'
import { parseFilterLine, printFilterLine } from './filter-line.js'
import type { LineField } from './filter-line.js'
import { english } from '../test-english.js'

/*
 * Several values of one field in the filter line (0206): `status = placed
 * or shipped`. `or` joins the values after one `=` and nothing else, so a
 * line never says that one condition or another holds, which a filter
 * cannot (0104).
 */

const STATUS: LineField = {
  field: 'status',
  label: 'Status',
  operators: ['equals', 'any-of', 'contains', 'null', 'not-null'],
  input: 'text',
  values: [
    { value: 'placed', label: 'Placed' },
    { value: 'on_hold', label: 'On hold' },
    { value: 'shipped', label: 'Shipped' },
  ],
}
const AMOUNT: LineField = { field: 'amount', label: 'Amount', operators: ['equals', 'any-of', 'range'], input: 'decimal' }
const RUSH: LineField = { field: 'rush', label: 'Rush', operators: ['equals'], input: 'boolean' }
const EMPLOYEE: LineField = {
  field: 'employee',
  label: 'Employee',
  operators: ['equals', 'any-of'],
  input: 'lookup',
  values: [
    { value: 'k1:1', label: 'Ada Lovelace' },
    { value: 'k1:2', label: 'Grace Hopper' },
    { value: 'k1:3', label: 'Grace Hopper' },
  ],
}
const FIELDS = [STATUS, AMOUNT, RUSH, EMPLOYEE]

const read = (text: string) => english(parseFilterLine(text, FIELDS))
const terms = (text: string): ListFilterTerm[] => {
  const line = read(text)
  if (!line.ok) throw new Error(line.message)
  return line.filter
}
const options = (text: string) => english(completeFilterLine(text, text.length, FIELDS).options)

describe('several values in the line', () => {
  // The words between the values are the person's own: "placed or
  // shipped" is how the question is asked, with no bracket to close. Each
  // value is read as the first is: a state by its label, a record by what
  // the page shows of it.
  test('reads the values an or joins as one condition', () => {
    expect(terms('status = placed or shipped')).toEqual([{ field: 'status', op: 'any-of', values: ['placed', 'shipped'] }])
    expect(terms('status = "On hold" OR shipped or placed and amount = 5 or 7')).toEqual([
      { field: 'status', op: 'any-of', values: ['on_hold', 'shipped', 'placed'] },
      { field: 'amount', op: 'any-of', values: ['5', '7'] },
    ])
    expect(terms('employee = "Ada Lovelace" or k1:3')).toEqual([{ field: 'employee', op: 'any-of', values: ['k1:1', 'k1:3'] }])
  })

  // A value may be the word itself, before an `or` and after one: only the
  // place says which it is.
  test('reads and or or as a value where one comes', () => {
    expect(terms('status = or or and')).toEqual([{ field: 'status', op: 'any-of', values: ['or', 'and'] }])
  })

  // SQL's habit: a whole condition after `or`. Read as a value, `amount`
  // would be a status, and the refusal would come at the operator after
  // it, about something the person did not get wrong.
  test('refuses a condition after or, and says what or does', () => {
    const message = 'or joins more values of Status, as in status = a or b: conditions are joined by and.'
    expect(read('status = placed or amount > 5')).toEqual({ ok: false, at: 16, length: 9, message })
    expect(read('status = placed or status = shipped')).toMatchObject({ ok: false, message })
    expect(read('status = placed or employee is empty')).toMatchObject({ ok: false, message })
    // A state called "is" beside one that follows is two words, not a condition.
    expect(read('status = placed or late is')).toMatchObject({ ok: false, message: 'Join conditions with and.' })
  })

  test('refuses an or where no further value may come', () => {
    expect(read('amount > 5 or 7')).toEqual({
      ok: false,
      at: 11,
      length: 2,
      message: 'Only values after = are joined by or: conditions are joined by and, and every one holds.',
    })
    expect(read('status contains pla or shi')).toMatchObject({ ok: false, message: expect.stringMatching(/^Only values after =/) as string })
    // A yes or no: both are every row that has one.
    expect(read('rush = yes or no')).toMatchObject({
      ok: false,
      message: 'Rush equals one value: conditions are joined by and, and every one holds.',
    })
  })

  // The server refuses a value named twice; here the person still sees
  // which. Read by its label the second time, it is the same value.
  test('refuses a value named twice, and an or nothing follows', () => {
    expect(read('status = placed or Placed')).toEqual({ ok: false, at: 19, length: 6, message: 'Status names Placed twice: keep one.' })
    expect(read('status = placed or')).toEqual({ ok: false, at: 16, length: 2, message: 'After or comes another value of Status.' })
    expect(read('status = placed or =')).toMatchObject({ ok: false, at: 16, message: 'After or comes another value of Status.' })
  })

  // A chip removed, a view picked and the panel applied each write the
  // line again: written otherwise than it reads, the next Enter would ask
  // for something else.
  test('writes several values as it reads them', () => {
    const filter: ListFilterTerm[] = [
      { field: 'status', op: 'any-of', values: ['in transit', 'or', 'a"b'] },
      { field: 'employee', op: 'any-of', values: ['k1:1', 'k1:2'] },
      { field: 'amount', op: 'any-of', values: ['5', '7'] },
    ]
    const line = printFilterLine(filter, FIELDS)
    expect(line).toBe('status = "in transit" or or or "a\\"b" and employee = "Ada Lovelace" or k1:2 and amount = 5 or 7')
    expect(terms(line)).toEqual(filter)
  })

  // A column's box holds its condition without the name (0132, 0147). A
  // value with the word or in it, typed bare, is still one value.
  test('reads and writes them in a column’s box', () => {
    const several: ListFilterTerm = { field: 'amount', op: 'any-of', values: ['5', '7'] }
    expect(headerText(several, AMOUNT)).toBe('= 5 or 7')
    expect(headerCondition('= 5 or 7', AMOUNT)).toEqual({ ok: true, term: several })
    expect(headerCondition('salt or pepper', STATUS)).toEqual({ ok: true, term: { field: 'status', op: 'contains', text: 'salt or pepper' } })
  })
})

describe('several values, offered', () => {
  // The line is learned by using it: after a value of `=` it says that
  // another may follow, and only where the server takes one.
  test('offers or after a value of =, beside and', () => {
    const both = [
      { insert: 'and ', label: 'and', hint: 'and another condition that holds too' },
      { insert: 'or ', label: 'or', hint: 'or another value of Status' },
    ]
    expect(options('status = placed ')).toEqual(both)
    expect(options('status = placed or shipped ')).toEqual(both)
    expect(options('amount > 5 ').map((option) => option.label)).toEqual(['and'])
    expect(options('rush = yes ').map((option) => option.label)).toEqual(['and'])
  })

  // Offered again, a value already there would be picked and refused.
  test('offers the values not named yet after or', () => {
    expect(options('status = placed or ').map((option) => option.label)).toEqual(['On hold', 'Shipped'])
    // One of two that share a name left: still by its token, which alone names it.
    expect(options('employee = k1:2 or ')).toEqual([
      { insert: '"Ada Lovelace" ', label: 'Ada Lovelace', hint: '' },
      { insert: 'k1:3 ', label: 'Grace Hopper', hint: 'k1:3' },
    ])
  })
})
