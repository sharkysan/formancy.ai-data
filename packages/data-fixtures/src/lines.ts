import type { FormPolicy } from '@formancy/data-core'
import { FIRST_SHIPMENT, SECOND_SHIPMENT } from './values.js'

/*
 * A file of a form's records read back into the records it holds (0182),
 * written once for both adapters' `lines.integration.test.ts`.
 *
 * Each suite creates LINES_TABLE as the fixture's owner, in a schema of its
 * own, in its engine's DDL: sales.shipment's columns, types and key, its
 * numbered key starting at 101 -- PostgreSQL's by-default identity, SQL
 * Server's default of a sequence, as sales.shipment's are -- and none of its
 * checks: SQL Server's fixture adds ck_shipment_carrier WITH NOCHECK over
 * the second shipment's carrier 0, which it would refuse as a new row.
 * Outside every scope another suite discovers, so no other suite's model
 * sees it; DEFAULT_TABLE is the same arrangement.
 *
 * The suite lists tenant 1's shipments through its adapter and writes their
 * file with data-core's export -- EXPORT_PARITY's bytes -- then reads it
 * back with `readCsv`, gives its columns to the twin's form with
 * `linesColumns`' default map, plans each line with `lineAnswers` and
 * `planCreate`, inserts it, lists the twin and writes its file again.
 */

/** Where each suite creates the twin of sales.shipment: a schema of the lines suites' own. */
export const LINES_TABLE = { schema: 'lines', name: 'shipment' } as const

const READ_WRITE = { read: ['clerk'], write: ['clerk'] }

/**
 * Who may do what with the shipments' forms and the twin's: a clerk reads
 * every field the generator makes, creates in their tenant, and writes
 * every field a create of the twin's form writes -- the generator's
 * `writes.create`, the key, the pinned tenant and the zoneless timestamp
 * left out, which no policy could grant.
 */
export const LINES_POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: [] },
  fields: {
    id: { read: ['clerk'], write: [] },
    tenant_id: { read: ['clerk'], write: [] },
    tracking_no: READ_WRITE,
    carrier_code: READ_WRITE,
    reference: READ_WRITE,
    pickup_time: READ_WRITE,
    dispatched_at: { read: ['clerk'], write: [] },
    weight_kg: READ_WRITE,
    temperature_c: READ_WRITE,
  },
  rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
  lookups: {},
}

/** The generator's label for each of the twin's columns, which heads its column of either file. */
const HEADERS = ['Id', 'Tenant id', 'Tracking no', 'Carrier code', 'Reference', 'Pickup time', 'Dispatched at', 'Weight kg', 'Temperature c']

/** One line of cells, NULL an empty cell, ended by CRLF. */
const line = (cells: ReadonlyArray<string | number | null>): string => `${cells.map((cell) => (cell === null ? '' : String(cell))).join(',')}\r\n`

/** A shipment as the twin holds it once its line is created under `id`: every value the file gave, and no dispatch time. */
const created = (id: string, row: typeof FIRST_SHIPMENT | typeof SECOND_SHIPMENT): string =>
  line([id, row.tenant_id, row.tracking_no, row.carrier_code, row.reference, row.pickup_time, null, row.weight_kg, row.temperature_c])

/** A sentence a codec or the reading words, as `linesColumns` says it. */
const NEVER_WRITTEN_KEY = 'never-written: The database writes this column (identity-by-default).'
const NEVER_WRITTEN_TIMESTAMP =
  'never-written: A timestamp without a time zone has no formancy field: formancy datetime is an instant, and converting would guess a zone.'

/**
 * The shared expectations, by case. `linesCase(name)` is each one's id.
 *
 * - `shipments`: EXPORT_PARITY's file of tenant 1's shipments, read back
 *   into the twin's form by its default map. `columns` is what each column
 *   does, `written` or the reason it is not and the sentence it is said
 *   in: the key the database numbers, the tenant the context pins, and
 *   the zoneless timestamp, which no codec writes, are not written. `again`
 *   is the twin's file once both lines are created: the same bytes but the
 *   key's column, numbered by the twin's own sequence from 101, and the
 *   dispatch time's, which the reading names as not written -- the double
 *   `0.30000000000000004`, the real `0.1`, the smallint `32767` and the
 *   second shipment's NULLs come back as the first file held them.
 */
export const LINES_PARITY = {
  shipments: {
    columns: [
      ['Id', NEVER_WRITTEN_KEY],
      ['Tenant id', 'pinned: Its value comes from the trusted context, never from a file.'],
      ['Tracking no', 'written'],
      ['Carrier code', 'written'],
      ['Reference', 'written'],
      ['Pickup time', 'written'],
      ['Dispatched at', NEVER_WRITTEN_TIMESTAMP],
      ['Weight kg', 'written'],
      ['Temperature c', 'written'],
    ],
    again: `﻿${line(HEADERS)}${created('101', FIRST_SHIPMENT)}${created('102', SECOND_SHIPMENT)}`,
  },
} as const

export type LinesCase = keyof typeof LINES_PARITY
