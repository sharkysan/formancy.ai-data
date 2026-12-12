import { buildLookupConfig, encodeKeyToken, generateForm } from '@formancy/data-core'
import type { LabelMatch, LookupConfig, MetadataSnapshot, ObjectRef, RowFilters } from '@formancy/data-core'
import type { LabelCase, PostgresFixture } from '@formancy/data-fixtures'
import { covers, LABEL_PARITY, LABEL_ROWS, LABEL_TABLE, labelCase, startPostgresFixture } from '@formancy/data-fixtures'
import postgres from 'postgres'
import type { Sql } from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createPostgresLookups, discoverPostgres } from './index.js'
import { PARAMETER_LIMIT } from './lookups/sql.js'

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
const EVERY_ROW: RowFilters = { kind: 'unrestricted' }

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
  // PostgreSQL's alone: events shown by a date, which may lie outside
  // years 1 to 9999, and codes keyed and shown by text.
  await owner.unsafe(`
    create table ${schema}.event (id integer primary key, day date);
    create table ${schema}.event_use (id integer primary key, event_id integer constraint fk_event_use_event references ${schema}.event (id));
    insert into ${schema}.event values (1, '0044-03-15 BC'), (2, '2026-12-12'), (3, '10000-01-01');
    create table ${schema}.code (code text primary key, name text);
    create table ${schema}.code_use (id integer primary key, code text constraint fk_code_use_code references ${schema}.code (code));
    insert into ${schema}.code values ('A1', 'Alpha');
  `)
  snapshot = await discoverPostgres(owner, { schemas: [schema] })
})

afterAll(async () => {
  await owner?.end()
  await fixture?.stop()
})

/** A lookup as a deployment derives it: discovered, generated over the table referring to its target, then built. */
function lookupOf(discovered: MetadataSnapshot, root: ObjectRef, foreignKey: string, display: string[], maxPageSize?: number): LookupConfig {
  const lookups = [{ foreignKey, display }]
  const { bindings } = generateForm(discovered, { connection: 'test', root, formId: 'use', title: 'Use', lookups })
  const field = bindings.fields.find((binding) => binding.kind === 'lookup')
  if (field === undefined) throw new Error(`the generator made no lookup of ${foreignKey}`)
  return buildLookupConfig(bindings, field.field, { snapshot: discovered, ...(maxPageSize === undefined ? {} : { maxPageSize }) })
}

/** The firms' lookup, showing the name and the city. */
function firms(maxPageSize?: number): LookupConfig {
  return lookupOf(snapshot, { schema: LABEL_TABLE.schema, name: LABEL_TABLE.use }, LABEL_TABLE.foreignKey, ['name', 'city'], maxPageSize)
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
  // skeleton leaves out and the limit, inside the parameters the driver
  // sends (PARAMETER_LIMIT) -- past SQL Server's 2,098, where its statement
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

  // A signal already aborted asks nothing. The server hands this one the
  // lookup deadline's signal alone: a file's lines are a write, which goes
  // on after its client leaves (0031, 0061).
  test('stops before asking when its signal is aborted', async () => {
    const stopped = new AbortController()
    stopped.abort(new Error('the lookup deadline passed'))
    await expect(createPostgresLookups(owner).byLabel(firms(), ['Solo'], tenant('1'), stopped.signal)).rejects.toThrow()
  })
})

describe('what PostgreSQL alone spells, sends and resolves', () => {
  // A date outside years 1 to 9999 is spelled with its era after a space
  // (`sql/values.ts`), which its label shows and its skeleton leaves out:
  // a date is no kind whose values are only run together. SQL Server's
  // dates are years 1 to 9999 alone, spelled without one. Watched failing
  // with the date among those kinds: 44 BC and 10000 AD named none.
  test('finds a date shown with its era by its label', async () => {
    const events = lookupOf(snapshot, { schema: LABEL_TABLE.schema, name: 'event_use' }, 'fk_event_use_event', ['day'])
    expect(await createPostgresLookups(owner).byLabel(events, ['0044-03-15 BC', '10000-01-01 AD', '2026-12-12'], EVERY_ROW, NEVER)).toEqual([
      { label: '0044-03-15 BC', found: 'one', token: tokenOf(['1']) },
      { label: '10000-01-01 AD', found: 'one', token: tokenOf(['3']) },
      { label: '2026-12-12', found: 'one', token: tokenOf(['2']) },
    ])
  })

  // postgres.js refuses a statement of 65,534 parameters or more before it
  // sends it, below the 65,535 a Bind message counts: PARAMETER_LIMIT is
  // the most it sends. With a text key and a text shown, each binding the
  // characters a skeleton leaves out, a page of as many skeletons as that
  // leaves is one statement of PARAMETER_LIMIT parameters, and one more is
  // answered by reading the rows under the filters. Watched failing with
  // the limit at 65,535: MAX_PARAMETERS_EXCEEDED.
  test('binds as many parameters as the driver sends, and no more', async () => {
    const codes = lookupOf(snapshot, { schema: LABEL_TABLE.schema, name: 'code_use' }, 'fk_code_use_code', ['name'])
    const most = PARAMETER_LIMIT - 7
    for (const count of [most, most + 1]) {
      const labels = [...Array.from({ length: count - 1 }, (_, index) => `Code ${String(index)}`), 'Alpha']
      const answered = await createPostgresLookups(owner).byLabel(codes, labels, EVERY_ROW, NEVER)
      expect(answered).toHaveLength(count)
      expect(answered.filter((match) => match.found !== 'none')).toEqual([{ label: 'Alpha', found: 'one', token: tokenOf(['A1']) }])
    }
    const over = Array.from({ length: PARAMETER_LIMIT + 1 }, (_, index) => String(index))
    const placeholders = over.map((_, index) => `$${String(index + 1)}::pg_catalog.int4`).join(', ')
    await expect(owner.unsafe(`select pg_catalog.cardinality(array[${placeholders}])`, over)).rejects.toThrow(/Max number of parameters/)
  })

  /**
   * What a role may define with CREATE on `public`: an operator the label
   * statement would resolve through the search path, were it unqualified.
   * The rarer characters' regular expression lets a value holding a tab or
   * a wide space through to the second translate(); one planted to answer
   * false hides those firms, and one with a side effect sees every row's
   * values, other tenants' among them.
   */
  const PLANTED = `
    create function public.planted_false(pg_catalog.text, pg_catalog.text) returns boolean language sql immutable as 'select false';
    create operator public.~ (leftarg = pg_catalog.text, rightarg = pg_catalog.text, function = public.planted_false);`

  // Named in pg_catalog, as every operator of this adapter is (0016), the
  // label statement means PostgreSQL's own whichever the search path
  // searches first. Watched failing with the regular expression's `~`
  // unqualified: with pg_catalog last, the tab's and the wide space's
  // firms named none.
  test('answers alike over objects planted on the search path, whether pg_catalog is searched first or last', async () => {
    const labels = ['Tab AG · Bern', 'Wide AG · Bern', 'Müller AG · Bern']
    const expected: LabelMatch[] = [
      { label: 'Tab AG · Bern', found: 'one', token: tokenOf(['1', '10']) },
      { label: 'Wide AG · Bern', found: 'one', token: tokenOf(['1', '11']) },
      { label: 'Müller AG · Bern', found: 'one', token: tokenOf(['1', '1']) },
    ]
    await owner.begin(async (tx) => {
      await tx.unsafe('create role label_planter; grant create on schema public to label_planter')
      await tx.unsafe(`set local role label_planter; ${PLANTED}`)
    })
    // Fresh drivers: a statement prepared before the planting keeps the names it resolved then.
    const catalogFirst = postgres(fixture.admin, { onnotice: () => {} })
    const catalogLast = postgres(fixture.admin, { onnotice: () => {}, connection: { search_path: 'public, pg_catalog' } })
    try {
      expect(await createPostgresLookups(catalogFirst).byLabel(firms(), labels, tenant('1'), NEVER)).toEqual(expected)
      expect(await createPostgresLookups(catalogLast).byLabel(firms(), labels, tenant('1'), NEVER)).toEqual(expected)
    } finally {
      await Promise.all([catalogFirst.end(), catalogLast.end()])
      await owner.unsafe('drop owned by label_planter; drop role label_planter')
    }
  })
})

/**
 * A database whose text is not UTF8 (0026), made here from constants and
 * dropped with the container. LATIN1 has no byte for a character past
 * U+00FF, and refuses a parameter holding one (22P05); SQL_ASCII stores
 * the client's UTF-8 bytes as they come and reads each byte as a
 * character, so translate() and a bracket take bytes out of a character.
 * The statement narrows in a UTF8 database alone, and in any other reads
 * the rows under the filters, up to its bound, for data-core to decide.
 */
describe('a lookup’s labels in a database whose text is not UTF8', () => {
  const ENCODED = [
    { database: 'labels_latin1', encoding: 'LATIN1', names: ['Müller AG', 'Größe 20°C'] },
    { database: 'labels_sql_ascii', encoding: 'SQL_ASCII', names: ['Газпром', 'Größe 20°C'] },
  ] as const

  // Each name is found as itself, and a label no option bears is none --
  // one holding a character LATIN1 has no byte for among them, which no
  // statement binds. Watched failing with every database narrowed:
  // LATIN1's statement refused (22P05), and on SQL_ASCII both names none.
  test.each(ENCODED)('a $encoding database answers each label exactly', async ({ database, encoding, names }) => {
    await owner.unsafe(`create database ${database} encoding '${encoding}' locale 'C' template template0`)
    const url = new URL(fixture.admin)
    url.pathname = `/${database}`
    const sql = postgres(url.toString(), { onnotice: () => {} })
    try {
      await sql.unsafe(`
        create table firm (id integer primary key, name text);
        create table firm_use (id integer primary key, firm_id integer constraint fk_firm_use_firm references firm (id));`)
      await sql`insert into firm ${sql(
        names.map((name, index) => ({ id: index + 1, name })),
        'id',
        'name',
      )}`
      const discovered = await discoverPostgres(sql, { schemas: ['public'] })
      const config = lookupOf(discovered, { schema: 'public', name: 'firm_use' }, 'fk_firm_use_firm', ['name'])
      const wide = `Firma ${String.fromCodePoint(0x1f600)}`
      expect(await createPostgresLookups(sql).byLabel(config, [...names, 'Nobody', wide], EVERY_ROW, NEVER)).toEqual([
        { label: names[0], found: 'one', token: tokenOf(['1']) },
        { label: names[1], found: 'one', token: tokenOf(['2']) },
        { label: 'Nobody', found: 'none' },
        { label: wide, found: 'none' },
      ])
    } finally {
      await sql.end()
    }
  })
})
