import { describe, expect, test } from 'vitest'
import { generateForm } from '../generate/generate.js'
import type { LookupChoice } from '../generate/types.js'
import type { RowFilters } from '../lookup/types.js'
import type { ObjectMeta } from '../metadata.js'
import type { FormPolicy } from '../policy/types.js'
import { bulkAnswers } from './bulk.js'
import { planCreate, planUpdate } from './plan.js'
import type { FormRecord, MembershipCheck, PlanRefusal } from './plan-types.js'
import { selectionScope } from './selections.js'
import { planSupersede } from './supersede.js'
import {
  ANSWERS,
  BOOLEAN,
  CLERK,
  CLERK_RW,
  col,
  described,
  fk,
  INT32,
  INTAKE,
  ORDER_POLICY,
  ORDER_TOKEN,
  sales,
  snapshot,
  TENANT_ONE,
  term,
  text,
  withDeleteFacts,
} from './test-support.js'
import { priced, PRICE_POLICY } from './test-versions.js'
import { recordToken } from './token.js'

/*
 * Which of a write's selections are picks (0189), held to their lookup's
 * condition beside the actor's filters, and which are values the record
 * already holds, held to the filters alone: so a stored customer since made
 * inactive is kept by a save of the order's note, and never picked anew.
 *
 * A create picks every value it holds, a change of chosen records every
 * value it sets; an update and a change from a date pick what differs from
 * the record as read at the version they are guarded by. Whatever cannot
 * be compared -- no read, a field the actor may not read, a record that
 * moved on -- is a pick: the stricter check, never the looser one.
 */

const PG = snapshot('postgres')
const ACTIVE = { column: 'active', value: 'true' } as const
/** The order form, its customer lookup offering only active customers -- or, for `null`, every customer. */
const orderBindings = (onlyWhere: LookupChoice['onlyWhere'] | null = [ACTIVE]) =>
  generateForm(PG, {
    connection: 'erp',
    root: sales('order'),
    formId: 'sales-order',
    title: 'Order',
    lookups: [
      { foreignKey: 'fk_order_customer', display: ['name'], ...(onlyWhere === null || onlyWhere === undefined ? {} : { onlyWhere }) },
      { foreignKey: 'fk_order_created_by', display: ['name'] },
    ],
    versionColumn: 'row_version',
  }).bindings
const ORDERS = orderBindings()

/** Tenant 1's customers that are active: what a pick of one is checked under. */
const PICKED: RowFilters = { kind: 'restricted', equal: [term('tenant_id', INT32, '1'), { column: 'active', type: BOOLEAN, value: 'true' }] } as RowFilters
const KEPT = TENANT_ONE as unknown as RowFilters

/** Each check's filters by its field, or the refusal the plan was. */
function filtersBy(planned: { ok: true; memberships: MembershipCheck[] } | PlanRefusal | { ok: false }): Record<string, RowFilters> {
  if (!planned.ok) throw new Error(`refused: ${JSON.stringify(planned)}`)
  return Object.fromEntries(planned.memberships.map((check) => [check.field, check.filters]))
}

/** The order as the clerk read it at version 1: customer 1001 of tenant 1, the employee 1. */
const asRead = (answers: FormRecord['answers'] = {}, version = '1'): FormRecord => ({
  record: ORDER_TOKEN,
  version,
  answers: { id: ORDER_TOKEN.slice(3), customer: 'k1:1,1001', employee: 'k1:1', order_date: '2026-10-08', notes: null, ...answers },
})
/** The update planned over `read`, the record as read; `null` for an update planned without one. */
const update = (
  answers: Record<string, unknown>,
  read: FormRecord | null = asRead(),
  options: { version?: string; who?: typeof CLERK; policy?: FormPolicy; allPicked?: boolean } = {},
) =>
  planUpdate(
    PG,
    ORDERS,
    options.policy ?? ORDER_POLICY,
    options.who ?? CLERK,
    ORDER_TOKEN,
    options.version ?? '1',
    answers,
    read ?? undefined,
    described(PG, ORDERS),
    {
      ...(options.allPicked === undefined ? {} : { allPicked: options.allPicked }),
    },
  )

describe('a create', () => {
  // Every value a create holds is one somebody chose now -- a form's, a
  // duplicate's (0107), a file's line (0182) -- so an inactive customer is
  // refused there, in the sentence another tenant's gets. A lookup with no
  // condition is checked as it always was. Watched failing with every
  // check under the policy's filter alone: the customer's held no
  // `active` term.
  test("picks every selection, under the policy's filter and the lookup's condition", () => {
    const planned = planCreate(PG, ORDERS, ORDER_POLICY, CLERK, ANSWERS, described(PG, ORDERS))
    expect(filtersBy(planned)).toEqual({ customer: PICKED, employee: KEPT })
  })
})

describe('an update', () => {
  // The case 0189 is for: a renderer submits every field, so the order's
  // customer arrives with a change of its note. Equal to the record as
  // read at the version the update is guarded by, it is the record's, and
  // is checked as before -- under the tenant alone -- so an inactive
  // customer is kept. Watched failing with every update's selections
  // picked: the unchanged customer was checked under `active` too.
  test("checks a selection the record holds under the policy's filter alone", () => {
    expect(filtersBy(update({ customer: 'k1:1,1001', notes: 'rush' }))).toEqual({ customer: KEPT })
  })

  // A changed selection is a pick, whatever else the update changes.
  // Watched failing with no selection picked on update: the new customer
  // was checked under the tenant alone.
  test("checks a changed selection under the lookup's condition", () => {
    expect(filtersBy(update({ customer: 'k1:1,1002', notes: 'rush' }))).toEqual({ customer: PICKED })
  })

  // Read at another version, the person's read is older than the row: the
  // guarded statement will answer stale whatever is checked, and nothing
  // tells what they kept from what they changed. Without the read, or for
  // a field this actor may not read, there is nothing to compare with --
  // and comparing would tell them whether they had guessed the value. Each
  // is a pick: the stricter check. Watched failing with a missing read
  // taken as unchanged: each of the three was checked under the tenant alone.
  test('picks every selection it cannot compare with the record as read', () => {
    expect(filtersBy(update({ customer: 'k1:1,1001' }, asRead({}, '2')))).toEqual({ customer: PICKED })
    expect(filtersBy(update({ customer: 'k1:1,1001' }, null))).toEqual({ customer: PICKED })
    // The intake role may update the customer and may not read it: its read holds no customer to compare with.
    const blind: FormPolicy = { ...ORDER_POLICY, operations: { ...ORDER_POLICY.operations, update: ['clerk', 'intake'] } }
    const { customer: _hidden, ...unread } = asRead().answers
    expect(filtersBy(update({ customer: 'k1:1,1001' }, { ...asRead(), answers: unread }, { who: INTAKE, policy: blind }))).toEqual({ customer: PICKED })
  })

  // A record as read that is another record says nothing of this one's
  // values, and is refused as `withoutCutEchoes` refuses it, never taken
  // as unchanged.
  test('picks a selection compared with another record', () => {
    expect(filtersBy(update({ customer: 'k1:1,1001' }, { ...asRead(), record: 'k1:7' }))).toEqual({ customer: PICKED })
  })

  // A change of chosen records sets one value on every record (0175), each
  // a pick, and checks it once for the request; each record's update then
  // asks the same check, which the request vouched for, even where the
  // record holds the value already. Watched failing with the option
  // unread: the record holding customer 1001 asked a check of its own.
  test('picks every selection of a change of chosen records, held already or not', () => {
    expect(filtersBy(update({ customer: 'k1:1,1001' }, asRead(), { allPicked: true }))).toEqual({ customer: PICKED })
  })
})

describe('a change of chosen records', () => {
  // The one check the request makes for every record is a pick's.
  // Watched failing with `bulkAnswers` checking under the tenant alone.
  test("checks the value it sets under the lookup's condition, once", () => {
    const changing: FormPolicy = { ...ORDER_POLICY, bulk: { update: { roles: ['clerk'], fields: ['customer'] } } }
    expect(filtersBy(bulkAnswers(PG, ORDERS, changing, CLERK, { customer: 'k1:1,1001' }))).toEqual({ customer: PICKED })
  })
})

describe('a change from a date', () => {
  // The next version is inserted as a create, and every value it holds
  // came from the open version it follows unless the person changed it. A
  // customer the open version holds, since made inactive, would refuse
  // every change of a price from a date if the next version were checked
  // as a bare create: the unrelated save 0189 keeps. So it is compared with
  // the version it ends. Watched failing with the next version's
  // selections all picked: the kept country was checked under `active`.
  test('picks only what differs from the version it ends', () => {
    const source = priced('postgres', (objects) => {
      const country = objects.find((object) => object.ref.name === 'country') as ObjectMeta
      country.columns.push(col('active', 4, BOOLEAN, { hasDefault: true }))
      const price = objects.find((object) => object.ref.name === 'price') as ObjectMeta
      price.columns.push(col('country_code', 8, text(2, true), { nullable: true }))
      price.foreignKeys.push(fk('fk_price_country', ['country_code'], 'country', ['iso_code']))
      withDeleteFacts(objects)
    })
    const bindings = generateForm(source, {
      connection: 'erp',
      root: sales('price'),
      formId: 'sales-price',
      title: 'Price',
      lookups: [{ foreignKey: 'fk_price_country', display: ['name'], onlyWhere: [ACTIVE] }],
      pinned: ['tenant_id'],
      versionColumn: 'row_version',
      validity: { from: 'valid_from', to: 'valid_to' },
    }).bindings
    const policy: FormPolicy = { ...PRICE_POLICY, fields: { ...PRICE_POLICY.fields, country: CLERK_RW }, lookups: { country: [] } }
    const encoded = recordToken(['tenant_id', 'product_no', 'valid_from'], { tenant_id: '1', product_no: '7', valid_from: '2026-01-01' })
    if (!encoded.ok) throw new Error(encoded.message)
    const open: FormRecord = {
      record: encoded.token,
      version: '1',
      answers: { tenant_id: 1, product_no: 7, valid_from: '2026-01-01', valid_to: null, amount: '9.5000', note: null, country: 'k1:CH' },
    }
    const change = (country: string, read = open) =>
      planSupersede(
        source,
        bindings,
        policy,
        CLERK,
        encoded.token,
        '1',
        { valid_from: '2026-07-01', amount: '10.0000', country },
        read,
        described(source, bindings),
      )
    const ACTIVE_ONLY = { kind: 'restricted', equal: [{ column: 'active', type: BOOLEAN, value: 'true' }] }
    expect(filtersBy(change('k1:CH'))).toEqual({ country: { kind: 'unrestricted' } })
    expect(filtersBy(change('k1:DE'))).toEqual({ country: ACTIVE_ONLY })
    // Read at another version, the person's read is not the version the change ends.
    expect(filtersBy(change('k1:CH', { ...open, version: '2' }))).toEqual({ country: ACTIVE_ONLY })
  })
})

describe('selectionScope', () => {
  // A file's label is looked up under the scope a create's selection is
  // checked under (0184), and a file's line is a create: so a label of an
  // inactive customer names no option. A kept value's scope is the
  // policy's alone. Watched failing with the flag unread.
  test("scopes a pick by the lookup's condition and a kept value by the policy alone", () => {
    const scope = (picked: boolean) => {
      const scoped = selectionScope(PG, ORDERS, ORDER_POLICY, CLERK, 'create', 'customer', picked)
      if (!scoped.ok) throw new Error(scoped.message)
      return scoped.filters
    }
    expect(scope(true)).toEqual(PICKED)
    expect(scope(false)).toEqual(KEPT)
    // A lookup with no condition is scoped as it always was, either way.
    const plain = selectionScope(PG, orderBindings(null), ORDER_POLICY, CLERK, 'create', 'customer', true)
    expect(plain.ok && plain.filters).toEqual(KEPT)
  })
})
