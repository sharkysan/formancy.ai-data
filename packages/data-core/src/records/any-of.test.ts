import { describe, expect, test } from 'vitest'
import type { FieldBinding } from '../generate/types.js'
import type { ColumnMeta, NormalizedType } from '../metadata.js'
import type { FilterCondition, ListView } from '../runtime.js'
import { ANY_OF_MAX_VALUES, columnFilter, conditionText, filterOffer, readFilter } from './filter.js'
import { listTerms } from './list-terms.js'
import { viewShapeProblems } from '../presentation/views.js'
import { listColumns, planList, viewProblems } from './list.js'
import { lookupConditionProblem, lookupFilter, lookupFilterOffer } from './lookup-filter.js'
import { savedOwnView } from './own-views.js'
import { relatedOffer } from './related-filter.js'
import {
  AMOUNT,
  BOOLEAN,
  CLERK,
  CLERK_FIELDS,
  col,
  DATE,
  fieldOf,
  INT32,
  INT64,
  ORDER_POLICY,
  ORDER_TARGET,
  PG,
  PG_ORDER,
  TENANT_ONE,
  text,
} from './test-support.js'
import type { ListRequest } from './types.js'
import { english } from '../test-english.js'

/*
 * A condition that holds several values of one field (0206): a row holds it
 * when it holds one of them, each compared exactly as `equals` compares it.
 * What offers it, what a body may carry, what an adapter is handed, and how
 * many values one filter takes.
 */

const UUID: NormalizedType = { kind: 'uuid' }
const PRIORITY: NormalizedType = { kind: 'enum', name: { schema: 'sales', name: 'priority' }, labels: ['low', 'high'] }
const column = (type: NormalizedType, nullable = false) => col('c', 1, type, { nullable })
const anyOf = (type: NormalizedType, values: string[]) => columnFilter(column(type), { op: 'any-of', values }, 'c')
const many = (count: number): string[] => Array.from({ length: count }, (_, index) => String(index))

const CUSTOMER = fieldOf(PG_ORDER, 'customer') as Extract<FieldBinding, { kind: 'lookup' }>
const KEY: ColumnMeta[] = [col('tenant_id', 1, INT32), col('customer_no', 2, INT32)]
const customers = (values: string[]) => lookupFilter(CUSTOMER, KEY, { op: 'any-of', values }, 'customer')

describe('what offers any-of', () => {
  // It is equality asked several times over, so it is offered where
  // equality is and nowhere else: a timestamp and a float, which equal
  // nothing a person types, offer neither. A page draws from this, and an
  // offer the planner refused would be a press that cannot work.
  test('is every column that offers equals, and a lookup', () => {
    for (const type of [text(20), INT32, AMOUNT, DATE, UUID, PRIORITY])
      expect(filterOffer(column(type))?.operators.slice(0, 2), type.kind).toEqual(['equals', 'any-of'])
    expect(filterOffer(column({ kind: 'timestamp', withTimeZone: true, precision: 6 }))?.operators).toEqual(['range'])
    expect(filterOffer(column({ kind: 'float', bits: 64 }, true))?.operators).toEqual(['null', 'not-null'])
    expect(lookupFilterOffer({ columns: ['tenant_id', 'customer_no'], nullable: true }).operators).toEqual(['equals', 'any-of'])
    expect(relatedOffer({ type: text(200), nullable: true })?.operators).toEqual(['equals', 'any-of', 'contains', 'not-null'])
  })

  // A yes or no has two values: one of them is an equality and both are
  // every row that has one, which `not-null` says. Offered here, a page
  // would draw a choice that asks for nothing.
  test('is not a boolean, whose two values together are every value', () => {
    expect(filterOffer(column(BOOLEAN, true))?.operators).toEqual(['equals', 'null', 'not-null'])
    expect(english(anyOf(BOOLEAN, ['true', 'false']))).toEqual({ ok: false, message: 'c offers no any-of condition.' })
  })
})

describe('readFilter, of any-of', () => {
  const read = (values: unknown) => readFilter([{ field: 'status', op: 'any-of', values }], 'field')

  test('reads its values as given', () => {
    expect(read(['placed', ' shipped '])).toEqual({ ok: true, filter: [{ field: 'status', op: 'any-of', values: ['placed', ' shipped '] }] })
  })

  // No value at all would hold for no row, or for every one, as each reader
  // guessed; a value twice is a client that lost count; and anything but
  // text would be spelled by whoever stringified it.
  test('refuses values that are not a list of text, at least one and each once', () => {
    const malformed = (message: string) => ({ ok: false, code: 'malformed', message })
    expect(read([])).toEqual(malformed('An any-of condition on status has at least one value.'))
    expect(read(['a', 'b', 'a'])).toEqual(malformed('An any-of condition on status names a value twice.'))
    for (const values of ['placed', null, { 0: 'placed' }, ['a', 7], [null], [{ today: 0 }]])
      expect(read(values), JSON.stringify(values)).toEqual(malformed('The values of an any-of condition on status are a list of text.'))
    expect(readFilter([{ field: 'status', op: 'any-of', value: 'placed' }], 'field')).toMatchObject({ ok: false, code: 'malformed' })
    expect(readFilter([{ field: 'status', op: 'any-of', values: ['a'], value: 'a' }], 'field')).toMatchObject({ ok: false, code: 'malformed' })
  })

  // Each value is at least one parameter, and SQL Server takes 2100 in one
  // request: past that the driver fails and a person reads that the
  // database could not answer. Counted over the whole filter, since two
  // conditions of a hundred bind as many as one of two hundred. It is the
  // person's to correct, so it is not a malformed body.
  test('takes so many values over a whole filter, and says how many when there are more', () => {
    const condition = (field: string, values: string[]) => ({ field, op: 'any-of', values })
    const half = ANY_OF_MAX_VALUES / 2
    expect(readFilter([condition('a', many(half)), condition('b', many(half))], 'field')).toMatchObject({ ok: true })
    expect(english(readFilter([condition('a', many(half)), condition('b', many(half + 1))], 'field'))).toEqual({
      ok: false,
      code: 'not-filterable',
      message: `A filter names at most ${String(ANY_OF_MAX_VALUES)} values in its any-of conditions, and this one names ${String(ANY_OF_MAX_VALUES + 1)}.`,
    })
  })

  // SQL Server's foreign keys have at most 16 columns, each a parameter:
  // the bound leaves room for the statement's own beside the widest key.
  test('leaves a SQL Server statement room beside the widest key a lookup can have', () => {
    expect(ANY_OF_MAX_VALUES * 16).toBeLessThan(2100 - 400)
  })
})

describe('columnFilter, of any-of', () => {
  // Each value is spelled as an equality spells it, or the two would find
  // different rows for the one value a person sees.
  test('plans each value as the equality of it', () => {
    expect(anyOf(AMOUNT, ['50', '+07.5'])).toEqual({
      ok: true,
      filter: {
        op: 'any-of',
        values: [[{ op: 'equals', column: 'c', type: AMOUNT, value: '50.0000' }], [{ op: 'equals', column: 'c', type: AMOUNT, value: '7.5000' }]],
      },
    })
  })

  // `7` and `07` are one number: bound twice, they would be a parameter for
  // nothing. One value left is an equality, which a page after a row's key
  // and an index both read as one value held.
  test('compares two spellings of a value once, and one value as an equality', () => {
    expect(anyOf(INT32, ['7', '07', '8'])).toMatchObject({ ok: true, filter: { values: [[{ value: '7' }], [{ value: '8' }]] } })
    expect(anyOf(INT32, ['7', '07'])).toEqual({ ok: true, filter: { op: 'equals', column: 'c', type: INT32, value: '7' } })
  })

  // One value the column cannot hold refuses the condition: left out, the
  // rows shown would be fewer than the person asked for, unsaid.
  test('refuses a value the column cannot hold, naming the column and not the value', () => {
    expect(english(anyOf(INT32, ['7', 'seven']))).toEqual({ ok: false, message: 'A value given for c is not one it can hold.' })
  })
})

describe('lookupFilter, of any-of', () => {
  const refers = (name: string, value: string) => ({ op: 'refers', column: name, type: INT32, value })

  // A key of two columns is held together, record by record: compared
  // column by column, tenant 1's 1001 and tenant 2's 2002 would find
  // tenant 1's 2002 too.
  test('plans each record as its whole key', () => {
    expect(customers(['k1:1,1001', 'k1:2,2002'])).toEqual({
      ok: true,
      filters: [
        {
          op: 'any-of',
          values: [
            [refers('tenant_id', '1'), refers('customer_no', '1001')],
            [refers('tenant_id', '2'), refers('customer_no', '2002')],
          ],
        },
      ],
    })
  })

  test('plans one record as an equality on it', () => {
    expect(customers(['k1:1,1001'])).toEqual({ ok: true, filters: [refers('tenant_id', '1'), refers('customer_no', '1001')] })
  })

  // A token of another size, or no token, is no record of this lookup's:
  // said when a view is stored, where only the binding is known, and when a
  // list is asked for.
  test('refuses a record the lookup cannot refer to', () => {
    const message = 'A record given for customer is not one it can refer to.'
    expect(english(customers(['k1:1,1001', 'k1:7']))).toEqual({ ok: false, message })
    expect(english(customers(['k1:1,1001', 'k1:1,many']))).toEqual({ ok: false, message })
    const condition: FilterCondition = { op: 'any-of', values: ['k1:1,1001', 'Muster AG'] }
    expect(english(lookupConditionProblem(CUSTOMER, condition, 'customer'))).toEqual({ message })
    expect(lookupConditionProblem(CUSTOMER, { op: 'any-of', values: ['k1:1,1001'] }, 'customer')).toBeNull()
  })
})

describe('listTerms, of any-of', () => {
  const REQUEST: ListRequest = {
    target: ORDER_TARGET.postgres,
    columns: [{ name: 'id', type: INT64 }],
    filters: TENANT_ONE as unknown as ListRequest['filters'],
    through: [],
    equal: [],
    filter: [],
    related: [],
    search: null,
    sort: [
      { column: 'status', direction: 'asc', nulls: null },
      { column: 'id', direction: 'asc', nulls: null },
    ],
    after: null,
    offset: 0,
    limit: 50,
  }
  const filtered = (filter: unknown) => listTerms({ ...REQUEST, filter: filter as ListRequest['filter'] })
  const status = (value: string) => ({ op: 'equals', column: 'status', type: text(20), value })

  test('reads a planned condition, fresh', () => {
    const filter = [
      { op: 'any-of', values: [[status('placed')], [status('shipped')]] },
      {
        op: 'any-of',
        values: [
          [
            { op: 'refers', column: 'tenant_id', type: INT32, value: '1' },
            { op: 'refers', column: 'customer_no', type: INT32, value: '1001' },
          ],
          [
            { op: 'refers', column: 'tenant_id', type: INT32, value: '2' },
            { op: 'refers', column: 'customer_no', type: INT32, value: '1001' },
          ],
        ],
      },
    ]
    const read = filtered(filter)
    expect(read.filter).toEqual(filter)
    expect(read.filter[0]).not.toBe(filter[0])
  })

  // It is the one place a statement holds an `or`, so what may stand on
  // either side of it is held here: one column's values, or one key's,
  // and never two columns either of which would let a row in; never an
  // empty side, which SQL would read as a syntax error or a caller as
  // every row; and never more than a statement has room for.
  test('refuses alternatives the planner would not plan', () => {
    const amount = { op: 'equals', column: 'customer_no', type: INT32, value: '1' }
    for (const values of [
      undefined,
      [],
      [[]],
      [[status('placed')], []],
      [status('placed')],
      [[status('placed')], [amount]],
      [[status('placed')], [status('shipped'), amount]],
      [[status('placed')], [{ ...status('shipped'), op: 'refers' }]],
      // Two of each, since one alternative alone is refused for being one.
      [[], []],
      [[{ op: 'null', column: 'status' }], [{ op: 'null', column: 'status' }]],
      [[{ op: 'any-of', values: [[status('a')], [status('b')]] }], [{ op: 'any-of', values: [[status('c')], [status('d')]] }]],
      [[amount], [{ ...amount, value: '007' }]],
      many(ANY_OF_MAX_VALUES + 1).map((value) => [status(value)]),
    ])
      expect(() => filtered([{ op: 'any-of', values }]), JSON.stringify(values)?.slice(0, 80)).toThrow(/A list request/)
  })

  // A page after a row's key skips the columns the filter holds to one
  // value. A field of several values is not one of them: skipped, the page
  // after the last `placed` row would start over in `shipped`.
  test('still orders a page after a row by the column it filters', () => {
    const after = [{ name: 'id', type: INT64, value: '7' }]
    const seek = (condition: unknown) =>
      listTerms({ ...REQUEST, filter: [condition] as ListRequest['filter'], after: after }).after?.seek.map((term) => ('label' in term ? null : term.column))
    expect(seek(status('placed'))).toEqual(['id'])
    expect(seek({ op: 'any-of', values: [[status('placed')], [status('shipped')]] })).toEqual(['status', 'id'])
  })
})

describe('conditionText', () => {
  // The values are a set: ticked in another order they find the same rows,
  // so two views that differ in nothing else are one, and a grid shows the
  // view it is on. Anything else about a condition is what it asks.
  test('spells two conditions alike when they name the same values in any order', () => {
    const placed = conditionText({ field: 'status', op: 'any-of', values: ['placed', 'shipped'] })
    expect(conditionText({ op: 'any-of', values: ['shipped', 'placed'], field: 'status' })).toBe(placed)
    expect(conditionText({ field: 'status', op: 'any-of', values: ['placed'] })).not.toBe(placed)
    expect(conditionText({ field: 'state', op: 'any-of', values: ['placed', 'shipped'] })).not.toBe(placed)
    expect(conditionText({ field: 'status', op: 'equals', value: 'placed' })).not.toBe(conditionText({ field: 'status', op: 'equals', value: 'shipped' }))
  })
})

describe('a list of several values', () => {
  // The whole path a request takes: a column, a lookup's records and a
  // column through a lookup, each planned beside the policy's own filter,
  // which stays what it was -- the one term no `or` stands beside.
  test('is planned beside the policy, on a column, a lookup and through one', () => {
    const plan = planList(PG, PG_ORDER, ORDER_POLICY, CLERK, {
      search: '',
      sort: [],
      filter: [
        { field: 'status', op: 'any-of', values: ['placed', 'shipped'] },
        { field: 'customer', op: 'any-of', values: ['k1:1,1001', 'k1:1,1002'] },
        { field: 'customer.name', op: 'any-of', values: ['Muster AG', 'Other GmbH'] },
      ],
      parent: null,
      after: null,
      limit: 50,
    })
    if (!plan.ok) throw new Error(plan.message)
    expect(plan.request.filters).toEqual(TENANT_ONE)
    expect(plan.request.filter.map((term) => (term.op === 'any-of' ? term.values.map((value) => value.map((match) => match.value)) : term.op))).toEqual([
      [['placed'], ['shipped']],
      [
        ['1', '1001'],
        ['1', '1002'],
      ],
    ])
    expect(plan.request.related).toMatchObject([
      { target: { name: 'customer' }, filter: [{ op: 'any-of', values: [[{ op: 'equals', value: 'Muster AG' }], [{ op: 'equals', value: 'Other GmbH' }]] }] },
    ])
  })
})

describe('a view of several values', () => {
  const OPEN: ListView = { name: 'Open', filter: [{ field: 'status', op: 'any-of', values: ['placed', 'shipped'] }], sort: [] }
  const turned = (name: string): ListView => ({ ...OPEN, name, filter: [{ field: 'status', op: 'any-of', values: ['shipped', 'placed'] }] })

  test('is stored, offered and kept as a person’s own', () => {
    expect(viewShapeProblems([OPEN])).toEqual([])
    expect(viewProblems([OPEN], PG_ORDER)).toEqual([])
    const columns = listColumns(PG_ORDER, CLERK_FIELDS, [OPEN])
    expect(columns.views).toEqual([OPEN])
    expect(savedOwnView([], { ...OPEN, filter: [{ field: 'status', op: 'any-of', values: ['draft', 'placed'] }] }, PG_ORDER, columns)).toMatchObject({
      ok: true,
    })
  })

  // The same values in another order find the same rows: a picker with
  // both could not say which one a grid is on.
  test('is one view with another that names the same values in another order', () => {
    expect(viewShapeProblems([OPEN, turned('Turned')])).toEqual(['/views/1: asks what “Open” asks, so a picker could not tell them apart'])
    expect(english(savedOwnView([], turned('Mine'), PG_ORDER, listColumns(PG_ORDER, CLERK_FIELDS, [OPEN])))).toEqual({
      ok: false,
      message: 'It asks what the view “Open” asks: pick that one.',
    })
  })

  // A value relative to today or the person is one an equality compares
  // (0125). In a list of values it is refused where it is written, never
  // stored to fail when somebody opens the grid.
  test('names typed values alone, none relative', () => {
    expect(viewShapeProblems([{ ...OPEN, filter: [{ field: 'approved_by', op: 'any-of', values: ['1', { attribute: 'employee' }] }] }])).toEqual([
      '/views/0/filter/0: The values of an any-of condition on approved_by are a list of text.',
    ])
  })

  // The bound is a whole filter's, so a view of two conditions is held to
  // it where it is written, though each alone would pass.
  test('is held to what one filter may name', () => {
    const wide: ListView = {
      ...OPEN,
      filter: [
        { field: 'status', op: 'any-of', values: many(ANY_OF_MAX_VALUES) },
        { field: 'notes', op: 'any-of', values: many(1) },
      ],
    }
    expect(viewShapeProblems([wide])).toEqual([])
    expect(viewProblems([wide], PG_ORDER)).toEqual([
      `/views/0 (“Open”): A filter names at most ${String(ANY_OF_MAX_VALUES)} values in its any-of conditions, and this one names ${String(ANY_OF_MAX_VALUES + 1)}.`,
    ])
  })
})
