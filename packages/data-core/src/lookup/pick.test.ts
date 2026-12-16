import { describe, expect, test } from 'vitest'
import type { FieldBinding } from '../generate/types.js'
import { pickFilters, pickTerms } from './pick.js'
import type { RowFilterTerm, RowFilters } from './types.js'

/*
 * What a lookup offers a person to pick (0189): the actor's filters with
 * the lookup's condition appended. Which calls append it is the planner's
 * and the routes' (`records/selections.test.ts`, data-server's
 * `runtime-picks.test.ts`); what an engine makes of the terms is each
 * adapter's `lookups-picks.integration.test.ts`.
 */

const INT32 = { kind: 'integer', min: '-2147483648', max: '2147483647' } as const
const TENANT: RowFilterTerm = { column: 'tenant_id', type: INT32, value: '1' }
const ACTIVE: RowFilterTerm = { column: 'active', type: { kind: 'boolean' }, value: 'true' }
const NO_COUNTRY: RowFilterTerm = { column: 'country_code', empty: true }

type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>
const binding = (onlyWhere?: LookupBinding['onlyWhere']): LookupBinding => ({
  kind: 'lookup',
  field: 'customer',
  foreignKey: 'fk_order_customer',
  columns: ['tenant_id', 'customer_no'],
  target: { table: { schema: 'sales', name: 'customer' }, columns: ['tenant_id', 'customer_no'] },
  display: ['name'],
  source: 'erp.sales.order.fk_order_customer',
  nullable: false,
  writes: { create: true, update: true },
  ...(onlyWhere === undefined ? {} : { onlyWhere }),
})

describe('pickFilters', () => {
  // The condition narrows what the policy already admits and never stands
  // in for it: a pick that dropped the tenant's term would offer another
  // tenant's active customers.
  test("appends the condition's terms after the actor's, which it keeps", () => {
    const actor: RowFilters = { kind: 'restricted', equal: [TENANT] }
    expect(pickFilters(actor, [ACTIVE, NO_COUNTRY])).toEqual({ kind: 'restricted', equal: [TENANT, ACTIVE, NO_COUNTRY] })
    // The actor's filters are not changed in place: resolve and a read search are scoped by them alone.
    expect(actor).toEqual({ kind: 'restricted', equal: [TENANT] })
  })

  // `unrestricted` is the policy saying every row; a condition still
  // narrows that, so it becomes the condition alone, never every row.
  test('narrows an unrestricted actor to the condition alone', () => {
    expect(pickFilters({ kind: 'unrestricted' }, [ACTIVE])).toEqual({ kind: 'restricted', equal: [ACTIVE] })
  })

  // A lookup with no condition offers what it offered before 0189, and a
  // membership check of it keys as it did (`vouchedAs`), so nothing a
  // request vouches for is asked twice.
  test('leaves the filters as they are where the lookup has no condition', () => {
    const actor: RowFilters = { kind: 'restricted', equal: [TENANT] }
    expect(pickFilters(actor, [])).toBe(actor)
    expect(pickFilters({ kind: 'unrestricted' }, [])).toEqual({ kind: 'unrestricted' })
  })
})

describe('pickTerms', () => {
  // The terms are read from the bindings, which the generator wrote from the
  // snapshot and the bundle check holds to the request: never from a request.
  test("makes each of the binding's conditions a term, in its order, and none where it has none", () => {
    expect(
      pickTerms(
        binding([
          { column: 'active', type: { kind: 'boolean' }, value: 'true' },
          { column: 'country_code', empty: true },
        ]),
      ),
    ).toEqual([ACTIVE, NO_COUNTRY])
    expect(pickTerms(binding())).toEqual([])
  })
})
