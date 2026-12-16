import { describe, expect, test } from 'vitest'
import { format2Problems } from './bundle-format2.js'
import { readGeneration } from './generation.js'

/*
 * One reading of a generation request (0030), as the proposal route and
 * the bundle check share it, for what 0155 adds: a lookup saved with its
 * record and a rowversion's touch column, each carried exactly when given
 * -- and what makes a server that does not read one refuse a bundle that
 * carries it, rather than serve the child's rows one at a time.
 */

const REQUEST = {
  connection: 'erp',
  root: { schema: 'sales', name: 'order_line' },
  formId: 'order-line',
  title: 'Order line',
  lookups: [{ foreignKey: 'fk_line_order', display: ['notes'], together: { min: 1, max: 3 } }],
  pinned: [],
}

describe('readGeneration (0155)', () => {
  // The reading carries a lookup's bounds and a touch column as given, and
  // neither where it is not given, so a request stored before 0155 reads
  // back byte for byte. Watched failing with `touchColumn` not carried:
  // the reading had none.
  test('carries together and a touch column exactly when they are given', () => {
    expect(readGeneration({ ...REQUEST, touchColumn: 'notes' })).toEqual({ ok: true, generation: { ...REQUEST, touchColumn: 'notes' } })
    const { together: _bounds, ...plain } = REQUEST.lookups[0] as (typeof REQUEST.lookups)[number]
    const read = readGeneration({ ...REQUEST, lookups: [plain] })
    expect(read).toEqual({ ok: true, generation: { ...REQUEST, lookups: [plain] } })
    expect(readGeneration({ ...REQUEST, touchColumn: 7 })).toEqual({ ok: false, problems: ['touchColumn must name a column'] })
  })

  // A server that does not read a key of a lookup choice leaves it out of
  // its reading, and a stored request that is not its own reading is not
  // in its normalised form: the bundle is not served. That is how a server
  // older than 0155 treats `together` -- so it never serves a child whose
  // rows are saved with their record, and never creates or deletes them
  // one at a time past the bound -- and how this one treats whatever a
  // later release adds to a choice, here `rank`. Watched failing with the
  // normalised comparison taken out: the request with `rank` was served,
  // its `rank` read by nothing.
  test('an older reading leaves together out, so the bundle is not served', () => {
    const later = { ...REQUEST, lookups: [{ ...(REQUEST.lookups[0] as object), rank: 1 }] }
    const read = readGeneration(later)
    expect(read.ok && read.generation.lookups[0]).toEqual(REQUEST.lookups[0])
    expect(
      format2Problems({ connection: 'erp', generation: later }, { id: 'order-line', title: 'Order line' } as never, { fields: [] } as never, null),
    ).toContainEqual('generation: is not in its normalised form (lookups and pinned as lists, versionColumn only when given, nothing else)')
  })
})

describe('readGeneration (0189)', () => {
  const ORDERS = {
    connection: 'erp',
    root: { schema: 'sales', name: 'order' },
    formId: 'order',
    title: 'Order',
    lookups: [
      {
        foreignKey: 'fk_order_customer',
        display: ['name'],
        onlyWhere: [
          { column: 'active', value: 'true' },
          { column: 'left_on', empty: true },
        ],
      },
    ],
    pinned: [],
  }

  // The reading carries what a lookup offers to pick as given, each
  // condition a column and a value or a column and `empty: true`, and none
  // where it is not given, so a request stored before 0189 reads back byte
  // for byte, and the bundle check compares the conditions with the
  // bindings. Watched failing before the reader read `onlyWhere`: the
  // reading had none.
  test('carries what a lookup offers to pick exactly when it is given', () => {
    expect(readGeneration(ORDERS)).toEqual({ ok: true, generation: ORDERS })
    const { onlyWhere: _conditions, ...plain } = ORDERS.lookups[0] as (typeof ORDERS.lookups)[number]
    expect(readGeneration({ ...ORDERS, lookups: [plain] })).toEqual({ ok: true, generation: { ...ORDERS, lookups: [plain] } })
  })

  // A condition is read by shape and copied: anything else is refused with
  // the shape, so a hand edit carries nothing a generator never checked --
  // a value that is not text, an `empty` that is not true, a key beside
  // them -- to a statement. What a condition means is the generator's to
  // refuse. Watched failing before the reader read `onlyWhere`: every one
  // of these was read, and dropped, without a word.
  test('refuses a condition that is not a column and a value, or a column and empty', () => {
    for (const onlyWhere of [
      {},
      [{ column: 'active' }],
      [{ column: 'active', value: true }],
      [{ column: 'left_on', empty: false }],
      [{ column: 'left_on', empty: true, value: 'x' }],
      [{ column: 'active', value: 'true', type: { kind: 'boolean' } }],
      [{ column: 7, value: 'true' }],
      ['active = true'],
    ]) {
      const read = readGeneration({ ...ORDERS, lookups: [{ foreignKey: 'fk_order_customer', display: ['name'], onlyWhere }] })
      expect(read.ok, JSON.stringify(onlyWhere)).toBe(false)
      expect(!read.ok && read.problems[0], JSON.stringify(onlyWhere)).toMatch(/onlyWhere\?: \[\{ column, value \} \| \{ column, empty: true \}\]/)
    }
  })
})

describe('readGeneration (0191)', () => {
  const VISITS = {
    connection: 'erp',
    root: { schema: 'parity', name: 'visit' },
    formId: 'visit',
    title: 'Visit',
    lookups: [
      { foreignKey: 'fk_visit_region', display: ['name'] },
      { foreignKey: 'fk_visit_town', display: ['name'], narrowedBy: [{ column: 'region_code', by: 'region_code' }] },
    ],
    pinned: [],
  }

  // The reading carries a lookup's narrowing as given, each pair a column
  // of its target and a column of the root, and none where it is not
  // given, so a request stored before 0191 reads back byte for byte and
  // the bundle check compares the narrowing with the bindings. Watched
  // failing before the reader read `narrowedBy`: the reading had none.
  test('carries a lookup narrowed by its record exactly when it is given', () => {
    expect(readGeneration(VISITS)).toEqual({ ok: true, generation: VISITS })
    const { narrowedBy: _pairs, ...plain } = VISITS.lookups[1] as (typeof VISITS.lookups)[number] & { narrowedBy?: unknown }
    const lookups = [VISITS.lookups[0], plain]
    expect(readGeneration({ ...VISITS, lookups })).toEqual({ ok: true, generation: { ...VISITS, lookups } })
  })

  // A pair is read by shape and copied: anything else is refused with the
  // shape, so a hand edit carries nothing a generator never checked -- a
  // type, a field, a column that is not text -- to a statement. What a
  // pair means is the generator's to refuse. Watched failing before the
  // reader read `narrowedBy`: every one of these was read, and dropped,
  // without a word.
  test('refuses a narrowing that is not a list of a column and the root column it equals', () => {
    for (const narrowedBy of [
      {},
      [{ column: 'region_code' }],
      [{ column: 'region_code', by: 7 }],
      [{ column: 'region_code', by: 'region_code', type: { kind: 'text' } }],
      [{ column: 'region_code', by: { column: 'region_code', field: 'region' } }],
      ['region_code = region_code'],
    ]) {
      const read = readGeneration({ ...VISITS, lookups: [{ foreignKey: 'fk_visit_town', display: ['name'], narrowedBy }] })
      expect(read.ok, JSON.stringify(narrowedBy)).toBe(false)
      expect(!read.ok && read.problems[0], JSON.stringify(narrowedBy)).toMatch(/narrowedBy\?: \[\{ column, by \}\]/)
    }
  })
})
