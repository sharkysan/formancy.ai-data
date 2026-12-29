import { describe, expect, test } from 'vitest'
import type { NormalizedType } from '../metadata.js'
import type { FilterCondition } from '../runtime.js'
import { columnFilter, dayAfter, filterOffer, readFilter } from './filter.js'
import { AMOUNT, BOOLEAN, col, DATE, INT32, text } from './test-support.js'
import { english } from '../test-english.js'

/*
 * A person's conditions on a list's columns (0104), decided once for a
 * form's list, its export and a browse: what a column offers, what a body
 * may carry, and the condition an adapter compares, every value spelled as
 * its column holds it before anything is bound.
 */

const UUID: NormalizedType = { kind: 'uuid' }
const INSTANT: NormalizedType = { kind: 'timestamp', withTimeZone: true, precision: 6 }
const WALL_CLOCK: NormalizedType = { kind: 'timestamp', withTimeZone: false, precision: 3 }
const FLOAT: NormalizedType = { kind: 'float', bits: 64 }
const TIME: NormalizedType = { kind: 'time', precision: 0 }
const UNSCALED: NormalizedType = { kind: 'decimal', precision: null, scale: null }

const column = (type: NormalizedType, nullable = false) => col('c', 1, type, { nullable })
const planned = (type: NormalizedType, condition: FilterCondition) => columnFilter(column(type), condition, 'c')
const equals = (type: NormalizedType, value: string) => planned(type, { op: 'equals', value })

describe('filterOffer', () => {
  // The studio's panel and the host's grid offer what this says, and the
  // planners accept exactly that: one table, so an offer is never refused.
  test('offers each kind its own operators, and the NULL ones where the column holds NULLs', () => {
    expect(filterOffer(column(text(20)))).toEqual({ operators: ['equals', 'any-of', 'contains'], input: 'text', days: null })
    expect(filterOffer(column(INT32))).toEqual({ operators: ['equals', 'any-of', 'range'], input: 'integer', days: null })
    expect(filterOffer(column(AMOUNT))).toEqual({ operators: ['equals', 'any-of', 'range'], input: 'decimal', days: null })
    expect(filterOffer(column(DATE))).toEqual({ operators: ['equals', 'any-of', 'range'], input: 'date', days: null })
    expect(filterOffer(column(UUID))).toEqual({ operators: ['equals', 'any-of'], input: 'uuid', days: null })
    expect(filterOffer(column(BOOLEAN, true))).toEqual({ operators: ['equals', 'null', 'not-null'], input: 'boolean', days: null })
  })

  // A timestamp is shown cut to the second, so an equality with what a page
  // shows would miss the row holding a fraction: it offers whole days, and
  // says whose clock they are on, which a page would otherwise guess from
  // the field it draws.
  test('offers a timestamp a range of days on its own clock, and no equality', () => {
    expect(filterOffer(column(INSTANT))).toEqual({ operators: ['range'], input: 'date', days: 'utc' })
    expect(filterOffer(column(WALL_CLOCK, true))).toEqual({ operators: ['range', 'null', 'not-null'], input: 'date', days: 'wall' })
  })

  // A float is not equal to the decimal a person types and a time is read
  // cut to the minute: neither offers a value, and without NULLs, nothing.
  test('offers a float or a time only its NULLs, and nothing when it holds none', () => {
    expect(filterOffer(column(FLOAT, true))).toEqual({ operators: ['null', 'not-null'], input: null, days: null })
    expect(filterOffer(column(TIME))).toBeNull()
    expect(filterOffer(column({ kind: 'binary', maxLength: null, fixedLength: false }))).toBeNull()
  })
})

describe('columnFilter', () => {
  // What a person types is spelled as the column reads it back, so the
  // adapter binds one value both engines convert alike; a number the column
  // cannot hold is refused, never rounded or clamped. Watched failing with
  // the trimming and the padding removed.
  test('spells an equality as its column holds it', () => {
    expect(equals(INT32, ' +007 ')).toMatchObject({ ok: true, filter: { op: 'equals', column: 'c', value: '7' } })
    expect(equals(INT32, '-0')).toMatchObject({ ok: true, filter: { value: '0' } })
    expect(equals(INT32, '-00012')).toMatchObject({ ok: true, filter: { value: '-12' } })
    expect(equals(AMOUNT, '5')).toMatchObject({ ok: true, filter: { value: '5.0000' } })
    expect(equals(AMOUNT, '.5')).toMatchObject({ ok: true, filter: { value: '0.5000' } })
    expect(equals(AMOUNT, '12.500000')).toMatchObject({ ok: true, filter: { value: '12.5000' } })
    expect(equals(AMOUNT, '-0.000')).toMatchObject({ ok: true, filter: { value: '0.0000' } })
    expect(equals(UNSCALED, '012.50')).toMatchObject({ ok: true, filter: { value: '12.50' } })
    expect(equals(UUID, ' 6F9619FF-8B86-D011-B42D-00CF4FC964FF ')).toMatchObject({ ok: true, filter: { value: '6f9619ff-8b86-d011-b42d-00cf4fc964ff' } })
    expect(equals(DATE, ' 2026-02-28 ')).toMatchObject({ ok: true, filter: { value: '2026-02-28' } })
    expect(equals(BOOLEAN, 'false')).toMatchObject({ ok: true, filter: { op: 'equals', type: BOOLEAN, value: 'false' } })
  })

  // Text is compared unit for unit (0028), so it is never trimmed: a
  // trailing space is part of what a varchar holds.
  test('takes text exactly as it is typed', () => {
    expect(equals(text(20), ' Muster ')).toMatchObject({ ok: true, filter: { value: ' Muster ' } })
    expect(english(equals(text(2, true), 'C '))).toEqual({ ok: false, message: 'A value given for c is not one it can hold.' })
  })

  // Each of these binds as something else on one engine, or fails the
  // whole statement: refused here, naming the column and never the value.
  test('refuses a value its column cannot hold', () => {
    for (const [type, value] of [
      [INT32, '2147483648'],
      [INT32, '1e3'],
      [INT32, '1.0'],
      [AMOUNT, '1.00005'],
      [AMOUNT, '12345678901234567'],
      [AMOUNT, '.'],
      [DATE, '2026-02-29'],
      [DATE, '26-02-01'],
      [UUID, 'not-a-uuid'],
      [BOOLEAN, 'TRUE'],
      [BOOLEAN, '1'],
      [text(3), 'four'],
    ] as const) {
      expect(english(equals(type, value)), `${type.kind} ${value}`).toEqual({ ok: false, message: 'A value given for c is not one it can hold.' })
    }
  })

  // A value is the body's, as long as the body may be: spelling one must
  // take time in proportion to it. A pattern that could match a run of
  // zeros two ways took 4.4 s for 100,000 of them before a stray letter, and
  // a body holds ten times that, so one request would hold the server's
  // CPU for minutes. Watched failing, past the timeout, with `0*([0-9]+)`
  // for an integer and `/0+$/` for a fraction's trailing zeros.
  test('spells a value of any length in time proportional to it', { timeout: 2_000 }, () => {
    const zeros = '0'.repeat(200_000)
    expect(equals(INT32, `${zeros}x`)).toMatchObject({ ok: false })
    expect(equals(INT32, `-${zeros}7`)).toMatchObject({ ok: true, filter: { value: '-7' } })
    expect(equals(AMOUNT, `1.${zeros}1`)).toMatchObject({ ok: false })
    expect(equals(AMOUNT, `1.5${zeros}`)).toMatchObject({ ok: true, filter: { value: '1.5000' } })
    expect(planned(UNSCALED, { op: 'range', from: `${zeros}x`, to: null })).toMatchObject({ ok: false })
  })

  // A planner that let an operator through on a kind that does not offer it
  // would hand an adapter a contains on a number, which each spells apart.
  test('refuses an operator the column does not offer', () => {
    expect(english(planned(INT32, { op: 'contains', text: '7' }))).toEqual({ ok: false, message: 'c offers no contains condition.' })
    expect(english(planned(text(20), { op: 'range', from: 'a', to: 'b' }))).toEqual({ ok: false, message: 'c offers no range condition.' })
    expect(english(planned(INSTANT, { op: 'equals', value: '2026-10-01' }))).toEqual({ ok: false, message: 'c offers no equals condition.' })
    expect(english(planned(INT32, { op: 'null' }))).toEqual({ ok: false, message: 'c offers no null condition.' })
    expect(columnFilter(column(INT32, true), { op: 'null' }, 'c')).toEqual({ ok: true, filter: { op: 'null', column: 'c' } })
    expect(planned(text(20), { op: 'contains', text: 'AG' })).toEqual({ ok: true, filter: { op: 'contains', column: 'c', type: text(20), text: 'AG' } })
  })

  // A number's and a date's bounds are values of the column, both ends
  // inclusive; a bound left out is no bound.
  test('plans a range of numbers or dates, inclusive', () => {
    expect(planned(AMOUNT, { op: 'range', from: '10', to: null })).toEqual({
      ok: true,
      filter: { op: 'range', column: 'c', type: AMOUNT, from: '10.0000', above: null, to: null, before: null },
    })
    expect(planned(DATE, { op: 'range', from: '2026-01-01', to: '2026-01-31' })).toMatchObject({
      ok: true,
      filter: { from: '2026-01-01', to: '2026-01-31', before: null },
    })
    expect(english(planned(INT32, { op: 'range', from: 'x', to: '7' }))).toEqual({ ok: false, message: 'A value given for c is not one it can hold.' })
    expect(english(planned(INT32, { op: 'range', from: null, to: null }))).toEqual({ ok: false, message: 'A range on c has a from, a to or both.' })
  })

  // A timestamp's range is whole days, compared with the stored value: a
  // row at 23:59:59.9 on the last day is inside, which an inclusive upper
  // bound at the last second would miss. An instant's days are UTC's, as a
  // page shows it. Watched failing with `before` set to `to`'s midnight.
  test('plans a range of timestamps as whole days', () => {
    expect(planned(INSTANT, { op: 'range', from: '2026-10-01', to: '2026-10-31' })).toEqual({
      ok: true,
      filter: { op: 'range', column: 'c', type: INSTANT, from: '2026-10-01T00:00:00Z', above: null, to: null, before: '2026-11-01T00:00:00Z' },
    })
    expect(planned(WALL_CLOCK, { op: 'range', from: null, to: '2024-02-28' })).toMatchObject({
      ok: true,
      filter: { from: null, to: null, before: '2024-02-29T00:00:00' },
    })
    expect(english(planned(WALL_CLOCK, { op: 'range', from: '2026-10-01T12:00:00', to: null }))).toEqual({
      ok: false,
      message: 'A value given for c is not one it can hold.',
    })
  })

  // `>` and `<` in a filter line (0130): an exclusive bound is the column's
  // own strict comparison, never an inclusive bound moved by one, which a
  // decimal of a scale the page does not know could not be, and which
  // would print back as something the person never typed.
  test('plans an exclusive bound of a number or a date as a strict comparison', () => {
    expect(planned(INT32, { op: 'range', from: '1000', to: null, exclusive: 'from' })).toEqual({
      ok: true,
      filter: { op: 'range', column: 'c', type: INT32, from: null, above: '1000', to: null, before: null },
    })
    expect(planned(INT32, { op: 'range', from: '1', to: '9', exclusive: 'both' })).toMatchObject({
      ok: true,
      filter: { from: null, above: '1', to: null, before: '9' },
    })
    expect(planned(AMOUNT, { op: 'range', from: '0', to: '10', exclusive: 'from' })).toMatchObject({
      ok: true,
      filter: { from: null, above: '0.0000', to: '10.0000', before: null },
    })
    expect(planned(DATE, { op: 'range', from: null, to: '2026-11-01', exclusive: 'to' })).toMatchObject({
      ok: true,
      filter: { from: null, above: null, to: null, before: '2026-11-01' },
    })
    expect(english(planned(INT32, { op: 'range', from: '1.5', to: null, exclusive: 'from' }))).toEqual({
      ok: false,
      message: 'A value given for c is not one it can hold.',
    })
  })

  // A timestamp's bounds are days: after a day is from the next midnight
  // on, and before a day is below its own midnight, so a row late on the
  // day named is outside either way.
  test('plans an exclusive day of a timestamp from the midnight it means', () => {
    expect(planned(INSTANT, { op: 'range', from: '2026-10-01', to: null, exclusive: 'from' })).toEqual({
      ok: true,
      filter: { op: 'range', column: 'c', type: INSTANT, from: '2026-10-02T00:00:00Z', above: null, to: null, before: null },
    })
    expect(planned(INSTANT, { op: 'range', from: null, to: '2026-10-31', exclusive: 'to' })).toMatchObject({
      ok: true,
      filter: { from: null, above: null, before: '2026-10-31T00:00:00Z' },
    })
    expect(planned(WALL_CLOCK, { op: 'range', from: '2026-10-01', to: '2026-10-03', exclusive: 'both' })).toMatchObject({
      ok: true,
      filter: { from: '2026-10-02T00:00:00', above: null, to: null, before: '2026-10-03T00:00:00' },
    })
    // Before the first day is a real range, below a midnight both engines
    // store: nothing on SQL Server, and on PostgreSQL its days before the
    // common era and -infinity, which a refusal would leave out of reach.
    expect(planned(INSTANT, { op: 'range', from: null, to: '0001-01-01', exclusive: 'to' })).toMatchObject({
      ok: true,
      filter: { from: null, before: '0001-01-01T00:00:00Z' },
    })
  })

  // After the last day SQL Server stores there is no midnight to compare
  // with: said in a sentence rather than planned as a range that holds
  // every value, which is what a missing lower end would mean. The
  // sentence never says nothing comes after it, which PostgreSQL's later
  // years and infinity would make false, and names the range that finds
  // them, on an instant and a wall-clock timestamp alike.
  test('says where a range after the last day SQL Server stores may start', () => {
    for (const column of [INSTANT, WALL_CLOCK])
      expect(english(planned(column, { op: 'range', from: '9999-12-31', to: null, exclusive: 'from' }))).toEqual({
        ok: false,
        message:
          'A range on c cannot start after 9999-12-31, since the next midnight is past what SQL Server stores. From 9999-12-31 on finds that day and anything later.',
      })
  })

  // 9999-12-31 has no next midnight SQL Server stores, so a range to it has
  // no upper end; with no lower end either it holds every value there is.
  test('leaves a range to the last day open above', () => {
    expect(planned(INSTANT, { op: 'range', from: '2026-10-01', to: '9999-12-31' })).toMatchObject({
      ok: true,
      filter: { from: '2026-10-01T00:00:00Z', to: null, before: null },
    })
    expect(planned(INSTANT, { op: 'range', from: null, to: '9999-12-31' })).toEqual({ ok: true, filter: { op: 'not-null', column: 'c' } })
  })
})

describe('dayAfter', () => {
  // Counted by hand, where a Date would put the year 1 in 1901.
  test('counts months, leap years and the edges of the calendar', () => {
    expect(dayAfter('2026-01-31')).toBe('2026-02-01')
    expect(dayAfter('2024-02-28')).toBe('2024-02-29')
    expect(dayAfter('2023-02-28')).toBe('2023-03-01')
    expect(dayAfter('1900-02-28')).toBe('1900-03-01')
    expect(dayAfter('2000-02-28')).toBe('2000-02-29')
    expect(dayAfter('2026-12-31')).toBe('2027-01-01')
    expect(dayAfter('0001-01-01')).toBe('0001-01-02')
    expect(dayAfter('9999-12-31')).toBeNull()
  })
})

describe('readFilter', () => {
  // A body names each condition's column once, by the key the caller uses,
  // with exactly its operator's properties; what contains finds is read as
  // a search is, trimmed.
  test('reads a filter by field or by column, and fills nothing in', () => {
    expect(readFilter(undefined, 'field')).toEqual({ ok: true, filter: [] })
    const body = [
      { field: 'name', op: 'contains', text: '  AG ' },
      { field: 'amount', op: 'range', from: '10', to: null },
      { field: 'paid', op: 'equals', value: 'true' },
      { field: 'notes', op: 'not-null' },
    ]
    expect(readFilter(body, 'field')).toEqual({
      ok: true,
      filter: [
        { field: 'name', op: 'contains', text: 'AG' },
        { field: 'amount', op: 'range', from: '10', to: null },
        { field: 'paid', op: 'equals', value: 'true' },
        { field: 'notes', op: 'not-null' },
      ],
    })
    expect(readFilter([{ column: 'notes', op: 'null' }], 'column')).toEqual({ ok: true, filter: [{ column: 'notes', op: 'null' }] })
  })

  // A range may leave out its bounds' own values (0130), and says which:
  // `exclusive` is read as given and never filled in, so a body without it
  // means what it always meant.
  test('reads which of a range’s bounds are exclusive', () => {
    const range = { field: 'amount', op: 'range', from: '1000', to: null, exclusive: 'from' }
    expect(readFilter([range], 'field')).toEqual({ ok: true, filter: [range] })
    const both = { column: 'n', op: 'range', from: '1', to: '9', exclusive: 'both' }
    expect(readFilter([both], 'column')).toEqual({ ok: true, filter: [both] })
  })

  // An exclusive bound that is not there would be read as no bound at all,
  // and a word other than the three would be a property half-read.
  test('refuses an exclusive bound the range does not have', () => {
    expect(readFilter([{ field: 'amount', op: 'range', from: '1', to: null, exclusive: 'to' }], 'field')).toEqual({
      ok: false,
      code: 'malformed',
      message: 'An exclusive to on amount needs a to.',
    })
    expect(readFilter([{ field: 'amount', op: 'range', from: null, to: '1', exclusive: 'both' }], 'field')).toEqual({
      ok: false,
      code: 'malformed',
      message: 'An exclusive from on amount needs a from.',
    })
    for (const exclusive of ['neither', true, null, 'From'])
      expect(readFilter([{ field: 'amount', op: 'range', from: '1', to: '2', exclusive }], 'field'), String(exclusive)).toMatchObject({
        ok: false,
        code: 'malformed',
      })
    expect(readFilter([{ field: 'amount', op: 'equals', value: '1', exclusive: 'from' }], 'field')).toMatchObject({ ok: false, code: 'malformed' })
  })

  // Anything else would be half-read, and a property ignored today is one
  // somebody reads tomorrow; a column twice would read as one condition
  // where the person set two.
  test('refuses a condition that is not exactly its operator’s shape', () => {
    for (const filter of [
      'name',
      { field: 'name', op: 'null' },
      [null],
      [{ op: 'null' }],
      [{ field: '', op: 'null' }],
      [{ column: 'name', op: 'null' }],
      [{ field: 'name', op: 'like', text: 'a' }],
      [{ field: 'name', op: 'null', value: 'x' }],
      [{ field: 'name', op: 'equals' }],
      [{ field: 'name', op: 'equals', value: 7 }],
      [{ field: 'name', op: 'range', from: '1' }],
      [{ field: 'name', op: 'range', from: 1, to: null }],
      [{ field: 'name', op: 'range', from: null, to: null }],
      [{ field: 'name', op: 'contains', text: '   ' }],
      [{ field: 'name', op: 'contains', text: 7 }],
      [{ field: 'name', op: 'sql', where: '1=1' }],
      [
        { field: 'name', op: 'null' },
        { field: 'name', op: 'not-null' },
      ],
    ]) {
      expect(readFilter(filter, 'field'), JSON.stringify(filter)).toMatchObject({ ok: false, code: 'malformed' })
    }
  })

  // What contains finds is held to a search's limits, and refused as the
  // condition it is: a page that heard a search's code would offer to ask
  // again, or blame a search box the person never typed in.
  test('holds what contains finds to a search’s rules, refused as a condition', () => {
    expect(english(readFilter([{ field: 'name', op: 'contains', text: 'x'.repeat(201) }], 'field'))).toEqual({
      ok: false,
      code: 'not-filterable',
      message: 'What a contains condition on name finds is at most 200 characters, and this has 201.',
    })
    expect(english(readFilter([{ field: 'name', op: 'contains', text: 'a\u0007b' }], 'field'))).toEqual({
      ok: false,
      code: 'not-filterable',
      message: 'What a contains condition on name finds cannot contain a control character.',
    })
    expect(english(readFilter([{ field: 'name', op: 'contains', text: 'a\ud800b' }], 'field'))).toEqual({
      ok: false,
      code: 'not-filterable',
      message: 'What a contains condition on name finds cannot contain an unpaired UTF-16 surrogate.',
    })
    expect(readFilter([{ field: 'name', op: 'contains', text: 7 }], 'field')).toMatchObject({ ok: false, code: 'malformed' })
  })
})
