import { buildLookupConfig, encodeKeyToken, findObject, generateForm, pickFilters, pickTerms } from '@formancy/data-core'
import type { FieldBinding, LookupConfig, MetadataSnapshot, RowFilters, RowFilterType } from '@formancy/data-core'
import type { PickCase, PostgresFixture } from '@formancy/data-fixtures'
import { covers, PICK_CUSTOMERS, PICK_PARITY, pickCase, startPostgresFixture } from '@formancy/data-fixtures'
import postgres from 'postgres'
import type { Sql } from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createPostgresLookups, discoverPostgres } from './index.js'

/**
 * What a lookup offers to pick under its condition (0189) against REAL
 * PostgreSQL: the condition's terms appended to the tenant's filter --
 * a yes/no cast to bool, `empty` as `is null` -- narrow a search,
 * `rejects` and `byLabel` alike, and `resolve` under the tenant's filter
 * alone still names every customer, so a value stored outside the
 * condition keeps its label. What each case offers is PICK_PARITY's,
 * which SQL Server's suite answers to as well.
 */
let fixture: PostgresFixture
let owner: Sql
let snapshot: MetadataSnapshot

/** Nobody aborts this signal: every statement here runs to its end. */
const NEVER = new AbortController().signal
const ORDER = { schema: 'sales', name: 'order' } as const
/** A tenant 1 customer's token, as a lookup spells its key. */
function tokenOf(customerNo: number): string {
  const encoded = encodeKeyToken(['1', String(customerNo)])
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}
/** Tenant 1's customers' tokens, by name: the fixture's own and the two each suite inserts. */
const TOKENS: Readonly<Record<string, string>> = {
  'Muster AG': tokenOf(1001),
  ...Object.fromEntries(PICK_CUSTOMERS.map(([customerNo, name]) => [name, tokenOf(customerNo)])),
}
const NAMES = Object.keys(TOKENS).sort()

beforeAll(async () => {
  fixture = await startPostgresFixture()
  owner = postgres(fixture.admin, { onnotice: () => {} })
  const rows = PICK_CUSTOMERS.map(([customerNo, name, countryCode, active]) => ({
    tenant_id: 1,
    customer_no: customerNo,
    name,
    country_code: countryCode,
    active,
  }))
  await owner`insert into sales.customer ${owner(rows, 'tenant_id', 'customer_no', 'name', 'country_code', 'active')}`
  snapshot = await discoverPostgres(owner, { schemas: ['sales'] })
})

afterAll(async () => {
  await owner?.end()
  await fixture?.stop()
})

/** sales.customer.tenant_id's type, as scopeRowFilters types a term from the snapshot. */
function tenant(): RowFilters {
  const found = findObject(snapshot, { schema: 'sales', name: 'customer' })?.columns.find((column) => column.name === 'tenant_id')
  if (found?.type.kind !== 'integer') throw new Error('sales.customer.tenant_id is an integer')
  return { kind: 'restricted', equal: [{ column: 'tenant_id', type: found.type as RowFilterType, value: '1' }] }
}

/** The order form's customer lookup with the case's condition, as a deployment derives it, and what a pick of it is asked under. */
function picking(name: PickCase): { config: LookupConfig; picked: RowFilters } {
  const { bindings } = generateForm(snapshot, {
    connection: 'test',
    root: ORDER,
    formId: 'order',
    title: 'Order',
    lookups: [{ foreignKey: 'fk_order_customer', display: ['name'], onlyWhere: [...PICK_PARITY[name].onlyWhere] }],
  })
  const binding = bindings.fields.find((field): field is Extract<FieldBinding, { kind: 'lookup' }> => field.kind === 'lookup')
  if (binding === undefined) throw new Error('the generator made no customer lookup')
  return { config: buildLookupConfig(bindings, binding.field, { snapshot }), picked: pickFilters(tenant(), pickTerms(binding)) }
}

for (const name of Object.keys(PICK_PARITY) as PickCase[]) {
  const { offered } = PICK_PARITY[name]
  const others = NAMES.filter((each) => !(offered as readonly string[]).includes(each))

  describe(`a lookup offering ${name}`, covers('postgres', pickCase(name)), () => {
    // A search made to pick offers what the condition admits within the
    // tenant's rows, and nothing else of them: a yes/no compared as text,
    // or an empty column compared with an empty value, would offer the
    // wrong customers or none.
    test('a search offers only the rows the condition admits', async () => {
      const { config, picked } = picking(name)
      const page = await createPostgresLookups(owner).search(config, { search: '', offset: 0, limit: 50 }, picked, NEVER)
      expect(page.rows.map((row) => row.label)).toEqual(offered)
    })

    // A save's check is the same statement shape: a customer outside the
    // condition is no member, in the words another tenant's gets.
    test('rejects every customer of the tenant the condition leaves out', async () => {
      const { config, picked } = picking(name)
      const tokens = NAMES.map((each) => TOKENS[each] as string)
      expect(await createPostgresLookups(owner).rejects(config, tokens, picked, NEVER)).toEqual(others.map((each) => TOKENS[each]))
    })

    // A file's label of a customer outside the condition names no option (0184).
    test('finds a label only among the rows the condition admits', async () => {
      const { config, picked } = picking(name)
      const found = await createPostgresLookups(owner).byLabel(config, NAMES, picked, NEVER)
      expect(found).toEqual(
        NAMES.map((label) => ((offered as readonly string[]).includes(label) ? { label, found: 'one', token: TOKENS[label] } : { label, found: 'none' })),
      )
    })

    // Resolve is asked under the tenant's filter alone, as every read asks
    // it: each customer keeps its label, whatever the condition.
    test("resolves every customer's label under the tenant's filter alone", async () => {
      const { config } = picking(name)
      const rows = await createPostgresLookups(owner).resolve(config, Object.values(TOKENS), tenant(), NEVER)
      expect(rows.map((row) => row.label).sort()).toEqual(NAMES)
    })
  })
}
