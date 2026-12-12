import mssql from 'mssql'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildLookupConfig, encodeKeyToken, generateForm } from '@formancy/data-core'
import type { LabelMatch, LookupConfig, MetadataSnapshot, RowFilters } from '@formancy/data-core'
import type { LabelCase, SqlServerFixture } from '@formancy/data-fixtures'
import { covers, LABEL_PARITY, LABEL_ROWS, LABEL_TABLE, labelCase, startSqlServerFixture } from '@formancy/data-fixtures'
import { createSqlServerLookups, discoverSqlServer } from './index.js'

/**
 * A lookup filled by its label (0184) against REAL SQL Server: `byLabel`
 * asks for a page's labels in one statement, which reads the rows whose
 * skeleton is a label's, code point for code point, and data-core decides
 * which of them bears it. The firms' names are held under `Latin1_General_100_CI_AI`,
 * under which `Müller AG`, `Muller AG` and `MÜLLER AG` are one value: a
 * statement that compared under the column's collation would read each of
 * them for the others' labels. What each label names is LABEL_PARITY's,
 * which PostgreSQL's suite answers to as well.
 */
let fixture: SqlServerFixture
let owner: mssql.ConnectionPool
let snapshot: MetadataSnapshot

/** Nobody aborts this signal: every statement here runs to its end. */
const NEVER = new AbortController().signal
const TENANT_ID = { kind: 'integer', min: '-2147483648', max: '2147483647' } as const
const tenant = (value: string): RowFilters => ({ kind: 'restricted', equal: [{ column: 'tenant_id', type: TENANT_ID, value }] })

beforeAll(async () => {
  fixture = await startSqlServerFixture()
  owner = await new mssql.ConnectionPool(fixture.admin).connect()
  const { schema, name, use, foreignKey } = LABEL_TABLE
  // Constants of this file and the fixture's, so they are spliced.
  await owner.request().batch(`create schema ${schema}`)
  await owner.request().batch(`create table ${schema}.${name} (tenant_id int not null, firm_no int not null,
      name nvarchar(100) collate Latin1_General_100_CI_AI null, city nvarchar(100) null,
      constraint pk_${name} primary key (tenant_id, firm_no));
    create table ${schema}.${use} (id int not null constraint pk_${use} primary key, tenant_id int null, firm_no int null,
      constraint ${foreignKey} foreign key (tenant_id, firm_no) references ${schema}.${name} (tenant_id, firm_no))`)
  for (const [tenantId, firmNo, firmName, city] of LABEL_ROWS) {
    await owner
      .request()
      .input('tenant', mssql.Int, tenantId)
      .input('no', mssql.Int, firmNo)
      .input('name', mssql.NVarChar(100), firmName)
      .input('city', mssql.NVarChar(100), city)
      .query(`insert into ${schema}.${name} (tenant_id, firm_no, name, city) values (@tenant, @no, @name, @city)`)
  }
  snapshot = await discoverSqlServer(owner, { schemas: [schema] })
})

afterAll(async () => {
  await owner?.close()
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
  // one, so a statement asking `name = @label` would have answered
  // `several` for each, and `muller ag` would have named them.
  test('stands over a name the database compares blind to case and accents', async () => {
    const found = await owner.request().query<{ n: number }>(`select count(*) as n from labels.firm where name = N'muller ag'`)
    expect(found.recordset[0]?.n).toBe(3)
  })

  for (const name of Object.keys(LABEL_PARITY) as LabelCase[]) {
    const entry = LABEL_PARITY[name]
    // LABEL_PARITY says what each case prevents.
    test(name, covers('sqlserver', labelCase(name)), async () => {
      const answered = await createSqlServerLookups(owner).byLabel(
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

  // A page of a file's labels is one statement whatever their number, and
  // SQL Server refuses one of more than 2,098 parameters (8003): each
  // skeleton is bound once beside the filter, the three sets of characters
  // a skeleton is made with and the TOP, so 2,093 labels are the most one
  // statement narrows by, and more are read for under the filter alone,
  // up to their bound. Either way every label is answered. Watched failing with one skeleton more allowed: 8003.
  test('answers a page of many labels in one statement, at the parameter limit and past it', async () => {
    for (const count of [2092, 2093]) {
      const labels = [...Array.from({ length: count }, (_, index) => `Firm ${String(index)}`), 'Solo']
      const answered = await createSqlServerLookups(owner).byLabel(firms(), labels, tenant('1'), NEVER)
      expect(answered).toHaveLength(count + 1)
      expect(answered.filter((match) => match.found !== 'none')).toEqual([{ label: 'Solo', found: 'one', token: tokenOf(['1', '6']) }])
    }
  })

  // A NUL is text SQL Server holds and PostgreSQL never does: the label
  // cleans it to a space, and the skeleton leaves it out, so the firm whose
  // name holds one is found by the label a page of options shows it under.
  test('finds a firm whose name holds a NUL by the label it is shown under', async () => {
    await owner
      .request()
      .input('name', mssql.NVarChar(100), `Null${String.fromCodePoint(0)}Byte`)
      .query(`insert into labels.firm (tenant_id, firm_no, name, city) values (3, 1, @name, null)`)
    expect(await createSqlServerLookups(owner).byLabel(firms(), ['Null Byte'], tenant('3'), NEVER)).toEqual([
      { label: 'Null Byte', found: 'one', token: tokenOf(['3', '1']) },
    ])
  })

  // An empty page asks nothing, and a cell no label could be -- empty, or
  // with a space at its start -- names no firm without a statement.
  test('answers a page with no label it could look up', async () => {
    expect(await createSqlServerLookups(owner).byLabel(firms(), [], tenant('1'), NEVER)).toEqual([])
    expect(await createSqlServerLookups(owner).byLabel(firms(), ['', ' Solo'], tenant('1'), NEVER)).toEqual([
      { label: '', found: 'none' },
      { label: ' Solo', found: 'none' },
    ])
  })

  // A signal already aborted asks nothing. The server hands this one the
  // lookup deadline's signal alone: a file's lines are a write, which goes
  // on after its client leaves (0031, 0061).
  test('stops before asking when its signal is aborted', async () => {
    const stopped = new AbortController()
    stopped.abort(new Error('the lookup deadline passed'))
    await expect(createSqlServerLookups(owner).byLabel(firms(), ['Solo'], tenant('1'), stopped.signal)).rejects.toThrow()
  })
})
