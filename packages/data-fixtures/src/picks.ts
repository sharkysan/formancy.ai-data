import type { PickCondition } from '@formancy/data-core'

/*
 * What a lookup offers to pick under its condition (0189), written once for
 * both adapters' `lookups-picks.integration.test.ts`.
 *
 * Each suite inserts PICK_CUSTOMERS into the fixture's sales.customer as its
 * owner, beside tenant 1's own Muster AG, which is active and in CH;
 * generates a form over sales.order whose customer lookup carries each
 * case's condition; and asks its adapter under tenant 1's filter with the
 * condition appended (`pickFilters`): a search's page, `rejects` of every
 * tenant 1 customer's token, and `byLabel` of every name, each answering
 * the case's `offered` alone. Then `resolve`, under tenant 1's filter
 * alone, as every read asks it: each customer still named, whatever the
 * condition. A yes/no is bound as a bit on SQL Server and cast to bool on
 * PostgreSQL; `empty` is `is null` on both.
 */

/** A customer each suite inserts for tenant 1: its number, name, country and whether it is active. */
export type PickCustomer = readonly [customerNo: number, name: string, countryCode: string | null, active: boolean]

/** An inactive customer with no country, and an active one with none: with Muster AG, every pairing the cases tell apart. */
export const PICK_CUSTOMERS: readonly PickCustomer[] = [
  [1002, 'Ruhend AG', null, false],
  [1003, 'Offen AG', null, true],
]

/** A case: the customer lookup's condition, and the names of tenant 1's customers it offers, in the lookup's order, by name. */
export interface PickParity {
  readonly onlyWhere: readonly PickCondition[]
  readonly offered: readonly string[]
}

/** Each case, by name: a yes/no each way, an empty column, and both at once, all required. */
export const PICK_PARITY = {
  // Bound as the column's type on each engine: a bit on SQL Server, bool on PostgreSQL.
  yes: { onlyWhere: [{ column: 'active', value: 'true' }], offered: ['Muster AG', 'Offen AG'] },
  no: { onlyWhere: [{ column: 'active', value: 'false' }], offered: ['Ruhend AG'] },
  // A char(2) column NULL: `is null` on both, which neither engine reads as an empty text.
  empty: { onlyWhere: [{ column: 'country_code', empty: true }], offered: ['Offen AG', 'Ruhend AG'] },
  'yes and empty': {
    onlyWhere: [
      { column: 'active', value: 'true' },
      { column: 'country_code', empty: true },
    ],
    offered: ['Offen AG'],
  },
} as const satisfies Record<string, PickParity>

export type PickCase = keyof typeof PICK_PARITY
