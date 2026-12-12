import { buildLookupConfig, encodeKeyToken, generateForm } from '@formancy/data-core'
import type { LabelMatch, LookupConfig, MetadataSnapshot, RowFilters } from '@formancy/data-core'
import type { LabelCase, PostgresFixture } from '@formancy/data-fixtures'
import { covers, LABEL_PARITY, LABEL_ROWS, LABEL_TABLE, labelCase, startPostgresFixture } from '@formancy/data-fixtures'
import postgres from 'postgres'
import type { Sql } from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createPostgresLookups, discoverPostgres } from './index.js'

/**
 * A lookup filled by its label (0184) against REAL PostgreSQL: `byLabel`
 * asks for a page's labels in one statement, which reads the rows whose
 * skeleton is a label's, code point for code point, and data-core decides
 * which of them bears it. The firms' names are held under a nondeterministic
 * collation blind to case and accents, under which `Müller AG`, `Muller AG`
 * and `MÜLLER AG` are one value: a statement that compared under the
 * column's collation would read each of them for the others' labels. What each label names is LABEL_PARITY's,
 * which SQL Server's suite answers to as well.
 */
let fixture: PostgresFixture
let owner: Sql
let snapshot: MetadataSnapshot

/** Nobody aborts this signal: every statement here runs to its end. */
const NEVER = new AbortController().signal
const TENANT_ID = { kind: 'integer', min: '-2147483648', max: '2147483647' } as const
const tenant = (value: string): RowFilters => ({ kind: 'restricted', equal: [{ column: 'tenant_id', type: TENANT_ID, value }] })

beforeAll(async () => {
  fixture = await startPostgresFixture()
  owner = postgres(fixture.admin, { onnotice: () => {} })
  const { schema, name, use, foreignKey } = LABEL_TABLE
  // Constants of this file and the fixture's, so they are spliced.
  await owner.unsafe(`
    create schema ${schema};
    create collation ${schema}.blind (provider = icu, locale = 'und-u-ks-level1', deterministic = false);
    create table ${schema}.${name} (tenant_id integer not null, firm_no integer not null, name text collate ${schema}.blind, city text,
      primary key (tenant_id, firm_no));
    create table ${schema}.${use} (id integer primary key, tenant_id integer, firm_no integer,
      constraint ${foreignKey} foreign key (tenant_id, firm_no) references ${schema}.${name} (tenant_id, firm_no));
  `)
  const rows = LABEL_ROWS.map(([tenantId, firmNo, firmName, city]) => ({ tenant_id: tenantId, firm_no: firmNo, name: firmName, city }))
  await owner`insert into ${owner(schema)}.${owner(name)} ${owner(rows, 'tenant_id', 'firm_no', 'name', 'city')}`
  snapshot = await discoverPostgres(owner, { schemas: [schema] })
})

afterAll(async () => {
  await owner?.end()
  await fixture?.stop()
})

/** The firms' lookup as a deployment derives it: discovered, generated, then built, showing the name and the city. */
function firms(maxPageSize?: number): LookupConfig {
  const root = { schema: LABEL_TABLE.schema, name: LABEL_TABLE.use }
  const lookups = [{ foreignKey: LABEL_TABLE.foreignKey, display: ['name', 'city'] }]
  const { bindings } = generateForm(snapshot, { connection: 'test', root, formId: 'firm-use', title: 'Firm use', lookups })
  const field = bindings.fields.find((binding) => binding.kind === 'lookup')
  if (field === undefined) throw new Error('the generator made no lookup of the firms')
  return buildLookupConfig(bindings, field.field, { snapshot, ...(maxPageSize === undefined ? {} : { maxPageSize }) })
}

function tokenOf(key: readonly string[]): string {
  const encoded = encodeKeyToken(key)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}

describe('a lookup’s labels, each the one firm bearing it', () => {
  // The trap is real: the column's own equality holds the three spellings
  // one, so a statement asking `name = $1` would have answered `several`
  // for each, and `muller ag` would have named them.
  test('stands over a name the database compares blind to case and accents', async () => {
    const [found] = await owner<Array<{ n: number }>>`select count(*)::int as n from labels.firm where name = 'muller ag'`
    expect(found?.n).toBe(3)
  })

  for (const name of Object.keys(LABEL_PARITY) as LabelCase[]) {
    const entry = LABEL_PARITY[name]
    // LABEL_PARITY says what each case prevents.
    test(name, covers('postgres', labelCase(name)), async () => {
      const answered = await createPostgresLookups(owner).byLabel(
        firms('maxPageSize' in entry ? entry.maxPageSize : undefined),
        entry.labels,
        tenant(entry.tenant),
        NEVER,
      )
      const expected: LabelMatch[] = entry.answers.map((answer) =>
        answer.found === 'one' ? { label: answer.label, found: 'one', token: tokenOf(answer.key) } : { label: answer.label, found: answer.found },
      )
      expect(answered).toEqual(expected)
    })
  }

  // A page of a file's labels is one statement whatever their number:
  // each skeleton is bound once, beside the filters, the characters a
  // skeleton leaves out and the limit, inside the 65,535 parameters a Bind
  // message can count -- past SQL Server's 2,098, where its statement
  // stops narrowing, and well inside this one. Every label is answered.
  test('answers a page of many labels in one statement', async () => {
    for (const count of [2092, 2093]) {
      const labels = [...Array.from({ length: count }, (_, index) => `Firm ${String(index)}`), 'Solo']
      const answered = await createPostgresLookups(owner).byLabel(firms(), labels, tenant('1'), NEVER)
      expect(answered).toHaveLength(count + 1)
      expect(answered.filter((match) => match.found !== 'none')).toEqual([{ label: 'Solo', found: 'one', token: tokenOf(['1', '6']) }])
    }
  })

  // An empty page asks nothing, and a cell no label could be -- empty, or
  // with a space at its start -- names no firm without a statement.
  test('answers a page with no label it could look up', async () => {
    expect(await createPostgresLookups(owner).byLabel(firms(), [], tenant('1'), NEVER)).toEqual([])
    expect(await createPostgresLookups(owner).byLabel(firms(), ['', ' Solo'], tenant('1'), NEVER)).toEqual([
      { label: '', found: 'none' },
      { label: ' Solo', found: 'none' },
    ])
  })

  // An abandoned request asks nothing: the signal is the lookup deadline's
  // and the browser's (0061).
  test('stops before asking when its signal is aborted', async () => {
    const stopped = new AbortController()
    stopped.abort(new Error('the lookup deadline passed'))
    await expect(createPostgresLookups(owner).byLabel(firms(), ['Solo'], tenant('1'), stopped.signal)).rejects.toThrow()
  })
})
