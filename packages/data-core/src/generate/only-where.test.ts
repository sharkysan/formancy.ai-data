import { describe, expect, test } from 'vitest'
import type { ColumnMeta, ObjectMeta } from '../metadata.js'
import { BOOLEAN, col, DATE, orderForm, sales, snapshot, text } from '../records/test-support.js'
import { generateForm } from './generate.js'
import type { FieldBinding, GenerationRequest, LookupChoice, PickCondition } from './types.js'

/*
 * What the generator writes for a lookup that offers only some rows to
 * pick (0189), and every condition it refuses rather than publish a lookup
 * whose condition could not mean what it says. What a search, a save and a
 * file make of the binding is `records/selections.test.ts`'s and the
 * routes'; what each engine makes of its terms, each adapter's
 * `lookups-picks.integration.test.ts`.
 */

/** The fixture with a customer's `left_on`, a nullable date, and `region`, an enum's label. */
const SOURCE = (kind: 'postgres' | 'sqlserver' = 'postgres') =>
  snapshot(kind, (objects) => {
    const customer = objects.find((object) => object.ref.name === 'customer') as ObjectMeta
    customer.columns.push(col('left_on', 8, DATE, { nullable: true }))
    customer.columns.push(col('secret', 9, text(10), { nullable: true, access: { select: false, insert: false, update: false } }))
    customer.columns.push(col('rating', 10, { kind: 'float', bits: 64 }, { nullable: true }))
  })

const ORDERS = (onlyWhere: PickCondition[] | undefined, extra: Partial<LookupChoice> = {}): GenerationRequest => ({
  connection: 'erp',
  root: sales('order'),
  formId: 'sales-order',
  title: 'Order',
  lookups: [
    { foreignKey: 'fk_order_customer', display: ['name'], ...(onlyWhere === undefined ? {} : { onlyWhere }), ...extra },
    { foreignKey: 'fk_order_created_by', display: ['name'] },
  ],
  versionColumn: 'row_version',
})

const customerOf = (bindings: { fields: FieldBinding[] }) =>
  bindings.fields.find((binding) => binding.field === 'customer') as Extract<FieldBinding, { kind: 'lookup' }>

describe('a lookup that offers only some rows', () => {
  // The conditions travel typed as the target holds each column, so the
  // planner and drift read them without the snapshot; an empty one compares
  // no value and carries no type. A lookup with none carries nothing, so
  // every form generated before 0189 generates byte for byte as it did.
  test("is bound with each condition, a value's column typed as the target holds it", () => {
    for (const kind of ['postgres', 'sqlserver'] as const) {
      const source = SOURCE(kind)
      const { bindings } = generateForm(
        source,
        ORDERS([
          { column: 'active', value: 'true' },
          { column: 'left_on', empty: true },
        ]),
      )
      expect(customerOf(bindings).onlyWhere, kind).toEqual([
        { column: 'active', type: BOOLEAN, value: 'true' },
        { column: 'left_on', empty: true },
      ])
      expect(Object.hasOwn(customerOf(generateForm(source, ORDERS(undefined)).bindings), 'onlyWhere')).toBe(false)
    }
    // Nothing else of the form moves: the condition is the lookup's binding alone.
    const plain = orderForm(SOURCE())
    const offered = generateForm(SOURCE(), ORDERS([{ column: 'active', value: 'true' }]))
    expect(offered.form).toEqual(plain.form)
    expect({ ...customerOf(offered.bindings), onlyWhere: undefined }).toEqual({ ...customerOf(plain.bindings), onlyWhere: undefined })
  })

  // An administrator reads what the lookup offers in its note, in the
  // words a person would say it, beside the lookup's own.
  test('says what it offers in a note on the field', () => {
    const { notes } = generateForm(
      SOURCE(),
      ORDERS([
        { column: 'active', value: 'true' },
        { column: 'left_on', empty: true },
        { column: 'name', value: 'Muster AG' },
      ]),
    )
    expect(notes.filter((note) => note.subject === 'customer' && note.message.startsWith('Offers'))).toEqual([
      {
        subject: 'customer',
        kind: 'inferred',
        message:
          'Offers only the customer rows whose active is yes, whose left_on is empty and whose name is “Muster AG” to pick; a value already chosen outside them keeps its label, and a save that does not change it keeps it.',
      },
    ])
  })

  // Each refusal is a condition that could not mean what it says: a column
  // the target lacks or the account may not read fails every search; a
  // float or a timestamp has no spelling both engines compare alike; a
  // value spelled otherwise than the column holds it matches nothing; a
  // column named twice says two things of one column; an empty condition
  // on a NOT NULL column offers nothing; a lookup saved with its record is
  // filled by the save and never picked (0155); and a list naming nothing
  // says nothing it would be read for.
  test('is refused where its condition could not mean what it says', () => {
    const source = SOURCE()
    const refused =
      (onlyWhere: PickCondition[], extra: Partial<LookupChoice> = {}) =>
      () =>
        generateForm(source, ORDERS(onlyWhere, extra))
    expect(refused([{ column: 'nope', value: 'x' }])).toThrow('fk_order_customer: customer has no column nope to offer rows by')
    expect(refused([{ column: 'secret', empty: true }])).toThrow("fk_order_customer: this connection's account may not read customer.secret")
    expect(refused([{ column: 'rating', value: '1' }])).toThrow(
      'fk_order_customer: rating is float; a lookup offers rows by text, a whole number, a decimal, a uuid, a date, an enum or a yes/no',
    )
    expect(refused([{ column: 'created_at', value: '2026-10-30T00:00:00Z' }])).toThrow('created_at is timestamp; a lookup offers rows by')
    expect(refused([{ column: 'active', value: 'TRUE' }])).toThrow('fk_order_customer: the value for active is not spelled as customer.active holds it')
    expect(refused([{ column: 'customer_no', value: '007' }])).toThrow('not spelled as customer.customer_no holds it')
    expect(refused([{ column: 'name', value: 'x'.repeat(201) }])).toThrow('not spelled as customer.name holds it')
    expect(
      refused([
        { column: 'active', value: 'true' },
        { column: 'active', value: 'false' },
      ]),
    ).toThrow('fk_order_customer: active is named twice')
    expect(refused([{ column: 'name', empty: true }])).toThrow('fk_order_customer: customer.name is never empty, so the lookup would offer nothing')
    expect(refused([])).toThrow('fk_order_customer: onlyWhere names no condition; leave it out to offer every row')
    expect(refused([{ column: 'active', value: 'true' }], { together: { min: 1, max: 3 } })).toThrow(
      'fk_order_customer is saved with its record, which the save fills and nobody picks: it offers no rows to pick',
    )
  })

  // An empty condition compares no value, so the column's kind does not
  // matter: a soft delete's timestamp is the case it is for.
  test("is empty on a column of any kind the account may read, a timestamp's included", () => {
    const source = snapshot('postgres', (objects) => {
      const customer = objects.find((object) => object.ref.name === 'customer') as ObjectMeta
      customer.columns.push(col('deleted_at', 8, { kind: 'timestamp', withTimeZone: true, precision: 6 }, { nullable: true }))
      ;(customer.columns.find((column) => column.name === 'deleted_at') as ColumnMeta).databaseType = 'timestamp with time zone'
    })
    expect(customerOf(generateForm(source, ORDERS([{ column: 'deleted_at', empty: true }])).bindings).onlyWhere).toEqual([
      { column: 'deleted_at', empty: true },
    ])
  })
})
