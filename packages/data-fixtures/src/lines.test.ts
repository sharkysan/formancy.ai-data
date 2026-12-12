import { readCsv } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import { EXPORT_PARITY, EXPORT_ROWS } from './exports.js'
import { LINES_PARITY, LINES_POLICY } from './lines.js'

/*
 * A file read back (0182), its expectations held to themselves and to the
 * export's before any suite holds an adapter to them: a twin's file typed
 * by hand that differed from the export's in a column the reading writes
 * would fail both engines for the fixture's mistake.
 */

/** The byte-order mark the export writes first. */
const BOM = '﻿'

/** Each line of a file, split into cells, the byte-order mark and the last CRLF dropped: no cell here is quoted. */
const cellsOf = (file: string): string[][] =>
  (file.startsWith(BOM) ? file.slice(1) : file)
    .split('\r\n')
    .slice(0, -1)
    .map((line) => line.split(','))

describe('LINES_PARITY', () => {
  // The twin's file is the shipments' file again but for the two columns
  // the reading says it does not write the way they were: the key the
  // twin numbers and the zoneless timestamp no codec writes. Every other
  // cell -- the double's 17 digits, the real, the smallint, the NULLs --
  // is the export's, column for column. Watched failing with the twin's
  // file keeping the dispatch time, and with its weight left empty.
  test('is the shipments’ file again but the key’s and the dispatch time’s columns', () => {
    const before = cellsOf(EXPORT_PARITY.shipments)
    const after = cellsOf(LINES_PARITY.shipments.again)
    expect(after[0]).toEqual(before[0])
    const kept = (rows: string[][]) => rows.slice(1).map((row) => row.filter((_, index) => index !== 0 && index !== 6))
    expect(kept(after)).toEqual(kept(before))
    expect(after.slice(1).map((row) => [row[0], row[6]])).toEqual([
      ['101', ''],
      ['102', ''],
    ])
    expect(LINES_PARITY.shipments.columns.map(([header]) => header)).toEqual(before[0])
  })

  // A column the policy lets a clerk write is one the reading writes; one
  // it does not is said as not written. The two lists are one fact, so a
  // policy edited without the expectation fails here first. Watched
  // failing with the reference granted to nobody.
  test('writes exactly the columns of the fields the policy lets a clerk write', () => {
    const writes = Object.entries(LINES_POLICY.fields)
      .filter(([, grant]) => grant.write.includes('clerk'))
      .map(([field]) => field)
    expect(writes).toEqual(['tracking_no', 'carrier_code', 'reference', 'pickup_time', 'weight_kg', 'temperature_c'])
    expect(LINES_PARITY.shipments.columns.filter(([, fate]) => fate === 'written').map(([header]) => header)).toEqual([
      'Tracking no',
      'Carrier code',
      'Reference',
      'Pickup time',
      'Weight kg',
      'Temperature c',
    ])
  })
})

describe('EXPORT_ROWS read back', () => {
  // The cells spelled by hand for the export's suite are what data-core's
  // reader takes back to the names they were written for: the formula
  // without its apostrophe, the comma and quotes, `""` as the empty text
  // and not NULL, the doubled apostrophe as one. Watched failing with the
  // reader built to read `""` as NULL: null where '' was the name.
  test('each cell is its name again, through data-core’s reader', () => {
    const file = readCsv(`﻿Name\r\n${EXPORT_ROWS.customers.map((row) => `${row.cell}\r\n`).join('')}`)
    if (!file.ok) throw new Error(file.message)
    expect(file.lines).toEqual(EXPORT_ROWS.customers.map((row, index) => ({ line: index + 2, ok: true, cells: [row.name] })))
  })
})
