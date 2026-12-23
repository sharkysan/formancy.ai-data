import {
  exportColumns,
  exportHeader,
  exportRecord,
  generateForm,
  lineAnswers,
  linesColumns,
  NEVER_STOPPED,
  planCreate,
  planList,
  readCsv,
  recordPage,
} from '@formancy/data-core'
import type { MetadataSnapshot, PolicyContext, RecordAdapter, RecordListQuery } from '@formancy/data-core'
import { covers, EXPORT_PARITY, FIXTURE_SCOPE, LINES_PARITY, LINES_POLICY, LINES_TABLE, linesCase, startSqlServerFixture } from '@formancy/data-fixtures'
import type { SqlServerFixture } from '@formancy/data-fixtures'
import mssql from 'mssql'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createSqlServerRecords, discoverSqlServer } from './index.js'

/*
 * A file of a form's records read back (0182), against REAL SQL Server
 * loaded with the shared fixture (0005): tenant 1's shipments listed
 * through this adapter and written by data-core's export, then read by
 * data-core's reader into the twin of sales.shipment this suite creates
 * (LINES_TABLE), each line planned by `planCreate` and inserted through
 * this adapter, and the twin listed and written again. Every expectation
 * is LINES_PARITY's, written once for both engines; the PostgreSQL suite
 * runs the same case, declared with `covers()` (0035).
 */

let fixture: SqlServerFixture
let owner: mssql.ConnectionPool
let records: RecordAdapter
let sales: MetadataSnapshot
let twin: MetadataSnapshot

const CLARA: PolicyContext = { actor: { id: 'u-1', roles: ['clerk'] }, attributes: { tenant: '1' } }
const EVERY: RecordListQuery = { search: '', sort: [], parent: null, filter: [], after: null, limit: 50 }

/** The generator's form over `root`, the tenant pinned, as the list suite's shipments are. */
const formOver = (source: MetadataSnapshot, root: { schema: string; name: string }) =>
  generateForm(source, { connection: 'test', root, formId: 'shipments', title: 'Shipments', lookups: [], pinned: ['tenant_id'] })

/** The file a clerk of tenant 1 exports of `form`'s records, built as the server builds one (0079). */
async function fileOf(source: MetadataSnapshot, form: ReturnType<typeof formOver>): Promise<string> {
  const plan = planList(source, form.bindings, LINES_POLICY, CLARA, EVERY)
  if (!plan.ok) throw new Error(`expected a list, got ${plan.code}: ${plan.message}`)
  const outcome = await records.list(plan.request, NEVER_STOPPED)
  if (!outcome.ok) throw new Error(`expected a page, got ${outcome.code}: ${outcome.message}`)
  const page = recordPage(form.bindings, plan, outcome.rows)
  const columns = exportColumns(form.form, form.bindings, plan.fields)
  return [exportHeader(columns), ...page.rows.map((row) => exportRecord(columns, row, new Map()))].map((line) => (line.ok ? line.text : line.message)).join('')
}

beforeAll(async () => {
  fixture = await startSqlServerFixture()
  owner = await new mssql.ConnectionPool(fixture.admin).connect()
  // sales.shipment's columns and key, its sequence default numbering from 101, and none of its checks.
  await owner.request().batch(`create schema ${LINES_TABLE.schema}`)
  await owner.request().batch(`create sequence ${LINES_TABLE.schema}.shipment_id as int start with 101;
create table ${LINES_TABLE.schema}.${LINES_TABLE.name} (
  id int not null constraint df_lines_shipment_id default (next value for ${LINES_TABLE.schema}.shipment_id)
    constraint pk_lines_shipment primary key,
  tenant_id int not null,
  tracking_no uniqueidentifier not null,
  carrier_code smallint not null,
  reference varchar(20) collate Latin1_General_100_CI_AS_SC_UTF8 not null,
  pickup_time time(0) not null,
  dispatched_at datetime2(3) null,
  weight_kg float null,
  temperature_c real null,
  manifest_hash binary(32) null,
  signature varbinary(256) null,
  constraint uq_lines_shipment_tracking unique (tenant_id, tracking_no)
);`)
  sales = await discoverSqlServer(owner, FIXTURE_SCOPE)
  twin = await discoverSqlServer(owner, { schemas: [LINES_TABLE.schema] })
  records = createSqlServerRecords(owner)
})

afterAll(async () => {
  await owner?.close()
  await fixture?.stop()
})

describe('a file of shipments read back into their twin', covers('sqlserver', linesCase('shipments')), () => {
  // The promise, end to end on this engine: every value the reading writes
  // is the value the export read -- the float's 17 digits, the real's
  // shortest spelling, the smallint, a time(0), a uniqueidentifier, the
  // NULLs -- through this adapter's insert and its read again. What it
  // does not write is said per column: the key the sequence numbers, the
  // pinned tenant, the datetime2 no codec writes. Watched failing with
  // data-core built to read an unquoted empty cell as the empty text, as
  // most readers do: the second shipment's weight refused, "Expected a
  // finite number".
  test('writes the same file again but the columns it says it does not write', async () => {
    const shipments = formOver(sales, { schema: 'sales', name: 'shipment' })
    const file = await fileOf(sales, shipments)
    expect(file).toBe(EXPORT_PARITY.shipments)

    const read = readCsv(file)
    if (!read.ok) throw new Error(read.message)
    const form = formOver(twin, LINES_TABLE)
    const columns = linesColumns(twin, form.form, form.bindings, LINES_POLICY, CLARA, read.headers)
    if (!columns.ok) throw new Error(`expected the columns, got ${columns.code}: ${columns.message}`)
    expect(columns.columns.map((column) => [column.header, column.written ? 'written' : `${column.reason}: ${column.message}`])).toEqual(
      LINES_PARITY.shipments.columns,
    )

    const described = await records.describe(LINES_TABLE)
    if (!described.ok) throw new Error(`expected a description, got ${described.code}`)
    for (const line of read.lines) {
      if (!line.ok) throw new Error(line.message)
      const plan = planCreate(twin, form.bindings, LINES_POLICY, CLARA, lineAnswers(form.bindings, columns.columns, line.cells), described.described)
      if (!plan.ok) throw new Error(`line ${String(line.line)}: ${plan.message} ${JSON.stringify('fieldErrors' in plan ? plan.fieldErrors : [])}`)
      const inserted = await records.insert(plan.request)
      if (!inserted.ok) throw new Error(`line ${String(line.line)}: ${inserted.code}: ${inserted.message}`)
    }
    const again = await fileOf(twin, form)
    expect(again).toBe(LINES_PARITY.shipments.again)
    expect(Buffer.from(again, 'utf8').equals(Buffer.from(LINES_PARITY.shipments.again, 'utf8'))).toBe(true)
  })
})
