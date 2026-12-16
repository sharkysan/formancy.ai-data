import { answeredNarrowing, buildLookupConfig, encodeKeyToken, findObject, generateForm, pickFilters, pickTerms } from '@formancy/data-core'
import type { FieldBinding, LookupConfig, MetadataSnapshot, RowFilters, RowFilterType } from '@formancy/data-core'
import type { NarrowCase, PostgresFixture } from '@formancy/data-fixtures'
import { covers, NARROW_PARITY, NARROW_TOWNS, narrowCase, NARROWED_TOWN, PARITY_SCOPE, startPostgresFixture } from '@formancy/data-fixtures'
import postgres from 'postgres'
import type { Sql } from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createPostgresLookups, discoverPostgres } from './index.js'

/**
 * What a lookup narrowed by a field of its record offers (0190) against
 * REAL PostgreSQL: the visit's town lookup, narrowed by the region the
 * visit holds, read from a region answer as the query route reads it and
 * appended to the tenant's filter, narrows a search, `rejects` and
 * `byLabel` alike -- a one-letter code compared with a char(2) column
 * that holds it padded -- and `resolve` too, which is why the route asks
 * a resolve under the tenant's filter alone: there it still names every
 * town, so a visit whose town is not in its region keeps its label. What each case offers is NARROW_PARITY's, which SQL
 * Server's suite answers to as well.
 */
let fixture: PostgresFixture
let owner: Sql
let snapshot: MetadataSnapshot

/** Nobody aborts this signal: every statement here runs to its end. */
const NEVER = new AbortController().signal
const VISIT = { schema: 'parity', name: 'visit' } as const
/** A key's token, as a lookup spells it. */
function tokenOf(...values: string[]): string {
  const encoded = encodeKeyToken(values)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}
/** Tenant 1's towns' tokens, by name. */
const TOKENS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(NARROW_TOWNS).map(([name, id]) => [name, tokenOf(String(id))]))
const NAMES = Object.keys(TOKENS).sort()

beforeAll(async () => {
  fixture = await startPostgresFixture()
  owner = postgres(fixture.admin, { onnotice: () => {} })
  snapshot = await discoverPostgres(owner, PARITY_SCOPE)
})

afterAll(async () => {
  await owner?.end()
  await fixture?.stop()
})

/** parity.town.tenant_id's type, as scopeRowFilters types a term from the snapshot: tenant 1's towns. */
function tenant(): RowFilters {
  const found = findObject(snapshot, { schema: 'parity', name: 'town' })?.columns.find((column) => column.name === 'tenant_id')
  if (found?.type.kind !== 'integer') throw new Error('parity.town.tenant_id is an integer')
  return { kind: 'restricted', equal: [{ column: 'tenant_id', type: found.type as RowFilterType, value: '1' }] }
}

/** The visit form's town lookup, as a deployment derives it, and what a search to pick it is asked under while the form holds `region`. */
function narrowing(region: string): { config: LookupConfig; narrowed: RowFilters } {
  const { bindings } = generateForm(snapshot, {
    connection: 'test',
    root: VISIT,
    formId: 'visit',
    title: 'Visit',
    lookups: [{ foreignKey: 'fk_visit_region', display: ['name'] }, NARROWED_TOWN],
  })
  const town = bindings.fields.find(
    (field): field is Extract<FieldBinding, { kind: 'lookup' }> => field.kind === 'lookup' && field.foreignKey === 'fk_visit_town',
  )
  const regionField = bindings.fields.find((field) => field.kind === 'lookup' && field.foreignKey === 'fk_visit_region')
  if (town === undefined || regionField === undefined) throw new Error('the generator made no region and town lookups')
  const terms = answeredNarrowing(snapshot, bindings, town, { [regionField.field]: tokenOf(region) })
  if (terms === null) throw new Error(`the region ${region} narrows nothing`)
  return { config: buildLookupConfig(bindings, town.field, { snapshot }), narrowed: pickFilters(tenant(), [...pickTerms(town), ...terms]) }
}

for (const name of Object.keys(NARROW_PARITY) as NarrowCase[]) {
  const { region, offered } = NARROW_PARITY[name]
  const others = NAMES.filter((each) => !(offered as readonly string[]).includes(each))

  describe(`a town narrowed by the region ${region}`, covers('postgres', narrowCase(name)), () => {
    // A search made to pick offers the tenant's towns of the region, and
    // nothing else of them: a code compared as a padded text that is not,
    // or a term in place of the tenant's, would offer the wrong towns,
    // none, or another tenant's Norvik.
    test('a search offers only the tenant’s towns of the region', async () => {
      const { config, narrowed } = narrowing(region)
      const page = await createPostgresLookups(owner).search(config, { search: '', offset: 0, limit: 50 }, narrowed, NEVER)
      expect(page.rows.map((row) => row.label)).toEqual(offered)
    })

    // A save's check is the same statement shape: a town of another region
    // is no member, in the words another tenant's town gets.
    test('rejects every town of the tenant the region leaves out', async () => {
      const { config, narrowed } = narrowing(region)
      const tokens = NAMES.map((each) => TOKENS[each] as string)
      expect(await createPostgresLookups(owner).rejects(config, tokens, narrowed, NEVER)).toEqual(others.map((each) => TOKENS[each]))
    })

    // No caller narrows a label yet: a file's labels are looked up under
    // the tenant's filter alone, and each line's town then checked under
    // its own region (0190). This holds only that `byLabel` takes the
    // narrowing's term as it takes any filter's, a padded code included.
    test('finds a label only among the region’s towns', async () => {
      const { config, narrowed } = narrowing(region)
      const found = await createPostgresLookups(owner).byLabel(config, NAMES, narrowed, NEVER)
      expect(found).toEqual(
        NAMES.map((label) => ((offered as readonly string[]).includes(label) ? { label, found: 'one', token: TOKENS[label] } : { label, found: 'none' })),
      )
    })

    // Under the narrowing a resolve names only the region's towns, so a
    // visit whose town is not in its region would lose its label; under
    // the tenant's filter alone, as the route and every read ask it, each
    // town keeps its label, whatever the region.
    test("resolves only the region's towns under the narrowing, and every town under the tenant's filter alone", async () => {
      const { config, narrowed } = narrowing(region)
      const lookups = createPostgresLookups(owner)
      const tokens = NAMES.map((each) => TOKENS[each] as string)
      expect((await lookups.resolve(config, tokens, narrowed, NEVER)).map((row) => row.label).sort()).toEqual([...offered].sort())
      expect((await lookups.resolve(config, tokens, tenant(), NEVER)).map((row) => row.label).sort()).toEqual(NAMES)
    })
  })
}
