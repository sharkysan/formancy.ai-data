import { describe, expect, test } from 'vitest'
import { COLUMN_FILTER_PARITY, COLUMN_FILTER_ROWS } from './column-filters.js'
import { LIST_ROWS } from './lists.js'
import { FIXTURE_CUSTOMERS } from './sized.js'
import { EDGE_VALUES } from './values.js'

/*
 * The column filters' expectations (0104), held to the rows they are about
 * before any suite holds an adapter to them: an instant's day worked out by
 * hand in the wrong offset would fail both engines' suites for the
 * fixture's mistake, and look like the adapters agreeing on a wrong answer.
 */

const DAY = 24 * 60 * 60 * 1000

/** The midnight starting `day` on a clock read as UTC, in milliseconds. */
const midnight = (day: string): number => Date.parse(`${day}T00:00:00Z`)

/** Which bounds of a range leave out their own value (0130), as the cases write it. */
type Exclusive = 'from' | 'to' | 'both' | undefined

/** Whether a range's `side` leaves out its own value. */
const leaves = (exclusive: Exclusive, side: 'from' | 'to'): boolean => exclusive === side || exclusive === 'both'

/**
 * Whether `at` is in the whole days from `from` to `to`, either end left
 * open by `null`: after an exclusive `from`'s day, before an exclusive
 * `to`'s.
 */
const within = (at: number, from: string | null, to: string | null, exclusive: Exclusive): boolean =>
  (from === null || at >= midnight(from) + (leaves(exclusive, 'from') ? DAY : 0)) && (to === null || at < midnight(to) + (leaves(exclusive, 'to') ? 0 : DAY))

/** Tenant 1's customers as the list suites leave them: the fixture's 1001, LIST_ROWS', each made active or not by COLUMN_FILTER_ROWS. */
const CUSTOMERS = [
  ...FIXTURE_CUSTOMERS.filter((row) => row.tenantId === 1).map((row) => [String(row.customerNo), row.name, EDGE_VALUES.largestCreditLimit] as const),
  ...LIST_ROWS.customers,
].map(([number, name, credit]) => ({
  customer_no: number,
  name,
  credit_limit: credit,
  active: String(COLUMN_FILTER_ROWS.customers.find(([customer]) => customer === number)?.[2]),
}))

type Customer = (typeof CUSTOMERS)[number]

/** A condition on a customer, as the cases write one. */
interface Condition {
  readonly field: string
  readonly op: string
  readonly value?: string
  readonly values?: readonly string[]
  readonly from?: string | null
  readonly to?: string | null
  readonly exclusive?: Exclusive
  readonly text?: string
}

/**
 * Whether `condition` holds for `customer`, worked out here as the cases
 * mean it: numbers compared as numbers, so `50` equals `50.00`, bounds
 * inclusive unless `exclusive` names them, a contains case folded, and
 * NULL in no range and equal to nothing.
 */
function holds(customer: Customer, condition: Condition): boolean {
  const value = customer[condition.field as keyof Customer]
  if (condition.op === 'null') return value === null
  if (value === null) return false
  switch (condition.op) {
    case 'not-null':
      return true
    case 'contains':
      return value.toLowerCase().includes(String(condition.text).toLowerCase())
    case 'equals':
      return condition.field === 'active' ? value === condition.value : Number(value) === Number(condition.value)
    case 'any-of':
      return (condition.values ?? []).some((one) => Number(value) === Number(one))
    case 'range': {
      const [number, from, to] = [Number(value), Number(condition.from), Number(condition.to)]
      const above = condition.from == null || (leaves(condition.exclusive, 'from') ? number > from : number >= from)
      return above && (condition.to == null || (leaves(condition.exclusive, 'to') ? number < to : number <= to))
    }
    default:
      throw new Error(`no ${condition.op} here`)
  }
}

/** The customer numbers every condition holds for, in key order. */
const where = (conditions: readonly Condition[]): string[] =>
  CUSTOMERS.filter((customer) => conditions.every((condition) => holds(customer, condition))).map((customer) => customer.customer_no)

describe('COLUMN_FILTER_ROWS', () => {
  // The suites update these customers rather than insert them; a number
  // that is not tenant 1's would update nothing, and its expectation would
  // be about a row no suite has.
  test("gives values to tenant 1's customers, each once", () => {
    const tenant = [
      ...FIXTURE_CUSTOMERS.filter((row) => row.tenantId === 1).map((row) => String(row.customerNo)),
      ...LIST_ROWS.customers.map(([number]) => number),
    ]
    expect(COLUMN_FILTER_ROWS.customers.map(([number]) => number)).toEqual(tenant)
  })

  // A tracking number twice in one tenant is uq_shipment_tracking's
  // violation before anything is filtered, and one in upper case would be
  // read back in lower and match no expectation spelled as written.
  test('inserts shipments with tracking numbers of their own, in lower case', () => {
    const numbers = COLUMN_FILTER_ROWS.shipments.map(([, tracking]) => tracking)
    expect(new Set(numbers).size).toBe(numbers.length)
    expect(numbers.filter((number) => number !== number.toLowerCase())).toEqual([])
  })
})

describe('COLUMN_FILTER_PARITY', () => {
  // The instants are written in three offsets: the day each is in is UTC's,
  // which Date.parse reads them in, never the day their own clock shows.
  test('instant: each range holds the customers whose instant is in its days in UTC', () => {
    for (const entry of COLUMN_FILTER_PARITY.instant.entries) {
      const { from, to, keys } = entry
      const exclusive = 'exclusive' in entry ? entry.exclusive : undefined
      const inside = COLUMN_FILTER_ROWS.customers.filter(([, at]) => within(Date.parse(at), from, to, exclusive)).map(([number]) => number)
      expect(inside, `${String(from)}..${String(to)} ${String(exclusive)}`).toEqual(keys)
    }
  })

  // A zoneless timestamp is compared on its own clock: read as UTC here,
  // which moves nothing, and NULL in no range.
  test('zoneless: each range holds the shipments dispatched in its days on their own clock', () => {
    for (const entry of COLUMN_FILTER_PARITY.zoneless.entries) {
      const { from, to, references } = entry
      const exclusive = 'exclusive' in entry ? entry.exclusive : undefined
      const inside = COLUMN_FILTER_ROWS.shipments
        .filter(([, , at]) => at !== null && within(Date.parse(`${at}Z`), from, to, exclusive))
        .map(([reference]) => reference)
      expect(inside, `${String(from)}..${String(to)} ${String(exclusive)}`).toEqual(references)
    }
  })

  // Text equals exactly: every unit counts, a trailing space included.
  test('text and uuid: each value names the shipments that hold it exactly', () => {
    for (const { value, references } of COLUMN_FILTER_PARITY.text.entries) {
      expect(
        COLUMN_FILTER_ROWS.shipments.filter(([reference]) => reference === value).map(([reference]) => reference),
        JSON.stringify(value),
      ).toEqual(references)
    }
    const { value, references } = COLUMN_FILTER_PARITY.uuid
    expect(value).not.toBe(value.toLowerCase())
    expect(COLUMN_FILTER_ROWS.shipments.filter(([, tracking]) => tracking === value.toLowerCase()).map(([reference]) => reference)).toEqual(references)
  })

  // The four named rows' codes each hold `CM` case folded, the fillers'
  // `fill-<n>` none; were a named row left out, or the text one an accent
  // decides, both engines would agree on a smaller answer than the case
  // claims. And every FILTER_PARITY value a row filter accepts is an equals
  // here, the refused `AB ` alone left out.
  test('collation: contains names every named row, and equals what FILTER_PARITY admits', () => {
    const { equals, contains } = COLUMN_FILTER_PARITY.collation
    expect(contains.keys.map(([, item]) => item)).toEqual(['1', '2', '3', '4'])
    expect(contains.keys.filter(([code]) => !code.toLowerCase().includes(contains.text.toLowerCase()))).toEqual([])
    expect(equals.map((entry) => `${entry.column}=${entry.value}`)).toEqual([
      'tenant_code=acme',
      'tenant_code=acme ',
      'tenant_code=ACME',
      'tenant_code=Acmé',
      'tenant_code=Acme',
      'fixed_code=AB',
      'fixed_code=ab',
    ])
  })

  // Worked out over the customers the suites write, so an expectation typed
  // wrong fails here before it fails both engines alike. And each condition
  // of `together` leaves out a customer the others hold for: one that
  // narrowed nothing would pass with the adapter's spelling of it removed,
  // as the range of an earlier entry did on SQL Server.
  test('the customer cases: each holds the customers its conditions hold for, and none of together is idle', () => {
    for (const name of ['integer', 'decimal'] as const) {
      const { field, entries } = COLUMN_FILTER_PARITY[name]
      for (const entry of entries) expect(where([{ field, ...entry.condition }]), `${name} ${entry.condition.op}`).toEqual(entry.keys)
    }
    const { field: contained, entries: texts } = COLUMN_FILTER_PARITY.contains
    for (const entry of texts) expect(where([{ field: contained, op: 'contains', text: entry.text }]), entry.text).toEqual(entry.keys)
    const nulls = COLUMN_FILTER_PARITY.nulls
    expect(where([{ field: nulls.field, op: 'null' }])).toEqual(nulls.null)
    expect(where([{ field: nulls.field, op: 'not-null' }])).toEqual(nulls['not-null'])
    for (const entry of COLUMN_FILTER_PARITY.together) {
      expect(where(entry.filter)).toEqual(entry.keys)
      entry.filter.forEach((condition, index) => {
        const others = entry.filter.filter((_, other) => other !== index)
        expect(where(others).length, `without ${condition.field} ${condition.op}`).toBeGreaterThan(entry.keys.length)
      })
    }
  })

  // Several values are worked out as one of their equalities (0206). The
  // customer number both tenants have comes last among the values, where an
  // `or` with no parentheses around it stands beside nothing: first, it
  // would be joined to the tenant's filter and hide the mistake. And the
  // two keys that must find nothing hold between them both parts of a key
  // an order has, or the case would pass with the parts compared apart.
  test('several: each condition names the rows that hold one of its values', () => {
    const { text, customers, dates, codes, customer } = COLUMN_FILTER_PARITY.several
    expect(
      COLUMN_FILTER_ROWS.shipments.filter(([reference]) => (text.values as readonly string[]).includes(reference)).map(([reference]) => reference),
    ).toEqual(text.references)
    for (const entry of customers) expect(where(entry.filter), JSON.stringify(entry.filter)).toEqual(entry.keys)
    const shared = FIXTURE_CUSTOMERS.filter((row) => row.tenantId === 2).map((row) => String(row.customerNo))
    for (const { filter } of customers)
      for (const condition of filter) if (condition.field === 'customer_no') expect(shared, 'a number tenant 2 has too').toContain(condition.values.at(-1))
    expect(dates.ids).toEqual(LIST_ROWS.orders.map(([id]) => id).sort((left, right) => (BigInt(left) < BigInt(right) ? -1 : 1)))
    expect(codes.keys.map(([code]) => code).sort()).toEqual(['ACME', 'acme'])
    const parts = customer.map(({ records }) => records.map((record) => record.slice('k1:'.length).split(',')))
    const [, apart = []] = parts
    expect(apart.map(([tenant]) => tenant)).toContain('1')
    expect(apart.map(([, number]) => number)).toContain('1001')
    expect(apart).not.toContainEqual(['1', '1001'])
  })

  // The flags are set by the update the instants are: an expectation typed
  // from memory of which customer is inactive would hold the adapters to it.
  test('boolean: each value names the customers that hold it', () => {
    for (const { condition, keys } of COLUMN_FILTER_PARITY.boolean.entries) {
      expect(COLUMN_FILTER_ROWS.customers.filter(([, , active]) => String(active) === condition.value).map(([number]) => number)).toEqual(keys)
    }
  })
})
