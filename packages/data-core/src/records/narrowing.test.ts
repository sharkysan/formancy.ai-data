import { describe, expect, test } from 'vitest'
import { generateForm } from '../generate/generate.js'
import { encodeKeyToken } from '../lookup/token.js'
import type { RowFilters } from '../lookup/types.js'
import type { ObjectMeta } from '../metadata.js'
import type { FormPolicy } from '../policy/types.js'
import { planCreate, planUpdate } from './plan.js'
import type { FormRecord, MembershipCheck, PlannedInsert, PlannedSupersede, PlannedUpdate } from './plan-types.js'
import { planSupersede } from './supersede.js'
import { atlas, CODE, PLAIN_VISIT_POLICY, VISIT_POLICY, visitRequest } from './test-narrowing.js'
import { actor, BOOLEAN, CLERK, CLERK_RW, col, described, fk, INT32, sales, term, withDeleteFacts } from './test-support.js'
import { PRICE_POLICY, priced } from './test-versions.js'
import { recordToken } from './token.js'

/*
 * What a save checks a lookup narrowed by its record against (0190): the
 * value the record will hold once the write is done -- a create's, an
 * update's where it sets the column, else the record as read at the
 * version the update is guarded by -- never a value only a search was
 * told. A narrowed selection is checked under the narrowing when it is a
 * create's, when it changed, or when a field narrowing it changed, with the
 * town the record holds where the update does not send it; an unrelated
 * save of a pair already inconsistent in the data keeps it, checked under
 * the tenant's filter alone, as before 0190.
 */

const PG = atlas()
const VISITS = generateForm(PG, visitRequest()).bindings
const token = (...values: string[]): string => {
  const encoded = encodeKeyToken(values)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}
const NORTH = token('N')
const SOUTH = token('S')
const VISIT = token('1')
/** Town 7, which is in the north. */
const TOWN = token('7')

/** Tenant 1's towns: what a town the visit keeps, its region unchanged, is checked under. */
const TENANT_ONLY = { kind: 'restricted', equal: [term('tenant_id', INT32, '1')] } as RowFilters
/** Tenant 1's towns of region `code`: what a town is checked under where it, or the region, is chosen now. */
const inRegion = (code: string): RowFilters =>
  ({ kind: 'restricted', equal: [term('tenant_id', INT32, '1'), { column: 'region_code', type: CODE, value: code }] }) as RowFilters

/** The visit as the clerk read it at version 1: in the north, at town 7. */
const asRead = (answers: FormRecord['answers'] = {}, version = '1'): FormRecord => ({
  record: VISIT,
  version,
  answers: { id: 1, tenant_id: 1, region: NORTH, town: TOWN, district_id: null, note: null, score: null, ...answers },
})

const create = (answers: Record<string, unknown>, bindings = VISITS, policy: FormPolicy = VISIT_POLICY): PlannedInsert =>
  planCreate(PG, bindings, policy, CLERK, answers, described(PG, bindings))
/** The update planned over `read`, the record as read; `null` for an update planned without one. */
const update = (answers: Record<string, unknown>, read: FormRecord | null = asRead(), version = '1', policy: FormPolicy = VISIT_POLICY): PlannedUpdate =>
  planUpdate(PG, VISITS, policy, CLERK, VISIT, version, answers, read ?? undefined, described(PG, VISITS))

/** Each check the plan asks, by field: its tokens and its filters. */
function checks(planned: PlannedInsert | PlannedUpdate | PlannedSupersede): Array<Pick<MembershipCheck, 'field' | 'tokens' | 'filters'>> {
  if (!planned.ok) throw new Error(`refused: ${JSON.stringify(planned)}`)
  return planned.memberships.map(({ field, tokens, filters }) => ({ field, tokens, filters }))
}

/** What a town no region of the record admits is answered: the one sentence a token outside the lookup gets, on its field, with no statement. */
const NOT_AN_OPTION = {
  ok: false,
  code: 'invalid-values',
  message: 'A selection is not one of the options.',
  fieldErrors: [{ field: 'town', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
}

describe('a create', () => {
  // Every value a create holds is chosen now, the town among them: it is
  // checked under the region the create writes. Watched failing before the
  // planner read `narrowedBy`: the town was checked under the tenant alone.
  test('checks its town under the region it writes', () => {
    expect(checks(create({ region: NORTH, town: TOWN }))).toEqual([
      { field: 'region', tokens: [NORTH], filters: { kind: 'unrestricted' } },
      { field: 'town', tokens: [TOWN], filters: inRegion('N') },
    ])
  })

  // The value the record will hold is the create's, whichever field writes
  // it: narrowed by a plain column, the town is checked under that
  // column's value as its codec reads it. Watched failing as the case above.
  // A char(2) answer's padding is the codec's to drop (0028), as it is
  // written. Watched failing as the case above.
  test('reads the value from a plain column field as its codec writes it', () => {
    const plain = generateForm(PG, visitRequest(undefined, {}, [])).bindings
    expect(checks(create({ region_code: 'S ', town: TOWN }, plain, PLAIN_VISIT_POLICY))).toEqual([{ field: 'town', tokens: [TOWN], filters: inRegion('S') }])
  })

  // While the record holds no region, the town offers nothing (fail
  // closed): a town is refused, in the words another tenant's gets and on
  // its field, and nothing is asked of the database. Left out, NULL, or a
  // value the town's char(2) column could not hold -- a varchar(5) area
  // too long for it, or ending in a space, which no row reads back as --
  // each is no region. Watched failing before the planner read
  // `narrowedBy`: each was planned with the town checked under the tenant
  // alone.
  test('refuses a town while the record holds no region, with no check', () => {
    expect(create({ town: TOWN })).toEqual(NOT_AN_OPTION)
    expect(create({ region: null, town: TOWN })).toEqual(NOT_AN_OPTION)
    const byArea = generateForm(PG, visitRequest([{ column: 'region_code', by: 'area' }], {}, [])).bindings
    expect(create({ area: 'SOUTH', town: TOWN }, byArea, PLAIN_VISIT_POLICY)).toEqual(NOT_AN_OPTION)
    expect(create({ area: 'S ', town: TOWN }, byArea, PLAIN_VISIT_POLICY)).toEqual(NOT_AN_OPTION)
    expect(checks(create({ area: 'S', town: TOWN }, byArea, PLAIN_VISIT_POLICY))).toEqual([{ field: 'town', tokens: [TOWN], filters: inRegion('S') }])
    // No town, nothing to narrow: a visit with no region and no town is planned.
    expect(checks(create({ region: null, town: null }))).toEqual([])
  })
})

describe('an update', () => {
  // A renderer submits every field, so the town arrives unchanged with a
  // change of the note. Neither it nor the region changed: it is the
  // record's, checked under the tenant alone, so a pair already
  // inconsistent in the data is kept by a save that does not touch it.
  // Watched failing with every narrowed selection checked under the
  // narrowing: the unchanged town was asked under the region too.
  test('keeps a town and a region it does not change, under the tenant alone', () => {
    expect(checks(update({ region: NORTH, town: TOWN, note: 'rush' }))).toEqual([
      { field: 'region', tokens: [NORTH], filters: { kind: 'unrestricted' } },
      { field: 'town', tokens: [TOWN], filters: TENANT_ONLY },
    ])
  })

  // A town picked now, the region not sent, is checked under the region
  // the record holds, read from the record as read: the value the record
  // will hold, never one a search was told. Watched failing before the
  // planner read `narrowedBy`: the new town was checked under the tenant alone.
  test('checks a changed town under the region the record holds', () => {
    expect(checks(update({ town: token('8') }))).toEqual([{ field: 'town', tokens: [token('8')], filters: inRegion('N') }])
    expect(checks(update({ town: token('8') }, asRead({ region: SOUTH })))).toEqual([{ field: 'town', tokens: [token('8')], filters: inRegion('S') }])
  })

  // A region changed under a town the update does not send rechecks the
  // town the record holds under the new region, so the update cannot leave
  // a town of the old one behind; sent unchanged, as a renderer sends it,
  // the town is checked the same way. Watched failing before the planner
  // read `narrowedBy`: the town the record holds was not checked at all,
  // and the one sent was checked under the tenant alone.
  test('rechecks the town the record holds when the region changes', () => {
    expect(checks(update({ region: SOUTH }))).toEqual([
      { field: 'region', tokens: [SOUTH], filters: { kind: 'unrestricted' } },
      { field: 'town', tokens: [TOWN], filters: inRegion('S') },
    ])
    expect(checks(update({ region: SOUTH, town: TOWN }))).toEqual([
      { field: 'region', tokens: [SOUTH], filters: { kind: 'unrestricted' } },
      { field: 'town', tokens: [TOWN], filters: inRegion('S') },
    ])
  })

  // A region cleared under a town the record keeps leaves the town in no
  // region: refused on the town, with no statement. A town cleared with
  // it, or none held, is nothing to check. Watched failing before the
  // planner read `narrowedBy`: the clearing was planned with no check.
  test('refuses a town the record keeps when the region is cleared', () => {
    expect(update({ region: null })).toEqual(NOT_AN_OPTION)
    expect(checks(update({ region: null, town: null }))).toEqual([])
    expect(checks(update({ region: SOUTH }, asRead({ town: null })))).toEqual([{ field: 'region', tokens: [SOUTH], filters: { kind: 'unrestricted' } }])
  })

  // Whatever cannot be compared with the record as read -- a read at
  // another version, which the guarded statement will answer stale
  // whatever is checked -- counts as changed: the stricter check. Watched
  // failing before the planner read `narrowedBy`: the town was asked under
  // the tenant alone.
  test('narrows a town it cannot tell unchanged, under the region the record will hold', () => {
    expect(checks(update({ region: NORTH, town: TOWN }, asRead({}, '2')))).toEqual([
      { field: 'region', tokens: [NORTH], filters: { kind: 'unrestricted' } },
      { field: 'town', tokens: [TOWN], filters: inRegion('N') },
    ])
  })

  // The town the record holds is what a changed region is checked
  // against; an update planned without the record as read, or by an actor
  // the record as read does not show the town to, cannot know it, and is
  // refused as an update carrying a cut echo is (0040): the caller's
  // mistake, which the policy's own check makes a misconfiguration
  // (`policy/narrowed-fit.ts`). Watched failing before the planner read
  // `narrowedBy`: each was planned with no check of the town.
  test('refuses a changed region it cannot recheck the town for', () => {
    const unread = (planned: PlannedUpdate) => (planned.ok ? 'planned' : planned.code)
    expect(unread(update({ region: SOUTH }, null))).toBe('record-not-read')
    const { town: _town, ...hidden } = asRead().answers
    expect(unread(update({ region: SOUTH }, { ...asRead(), answers: hidden }))).toBe('record-not-read')
  })
})

describe('a pick of a lookup narrowed and conditioned', () => {
  // A town picked now is held to the lookup's condition and to the
  // region, in that order after the tenant's filter; a town the record
  // keeps, rechecked because the region changed, is held to the region
  // alone -- it is not picked again, so a town since made inactive is not
  // refused for that. Watched failing before the planner read
  // `narrowedBy`: the pick held the condition alone.
  test('appends the narrowing after the condition, and only the narrowing to a town the record keeps', () => {
    const bindings = generateForm(PG, visitRequest(undefined, { onlyWhere: [{ column: 'active', value: 'true' }] })).bindings
    const plan = (answers: Record<string, unknown>) =>
      planUpdate(PG, bindings, VISIT_POLICY, actor(['clerk']), VISIT, '1', answers, asRead(), described(PG, bindings))
    expect(checks(plan({ town: token('8') }))).toEqual([
      {
        field: 'town',
        tokens: [token('8')],
        filters: {
          kind: 'restricted',
          equal: [term('tenant_id', INT32, '1'), { column: 'active', type: BOOLEAN, value: 'true' }, { column: 'region_code', type: CODE, value: 'N' }],
        },
      },
    ])
    expect(checks(plan({ region: SOUTH })).at(-1)).toEqual({ field: 'town', tokens: [TOWN], filters: inRegion('S') })
  })
})

describe('a change from a date', () => {
  // The next version is inserted as a create, and holds what the open
  // version holds but for what the person changed (0189): an employee it
  // carries over is checked against the team lead the next version will
  // hold, and under the employee lookup's filter alone where that lead is
  // the one the version it ends holds. Watched failing with the next
  // version's narrowing judged as a create's, which keeps nothing: the
  // carried employee of an unchanged lead was checked under it.
  test('rechecks an employee carried over only where the field it is narrowed by changes', () => {
    const source = priced('postgres', (objects) => {
      const price = objects.find((object) => object.ref.name === 'price') as ObjectMeta
      price.columns.push(col('team_lead', 8, INT32, { nullable: true }), col('employee_id', 9, INT32, { nullable: true }))
      price.foreignKeys.push(fk('fk_price_employee', ['employee_id'], 'employee', ['id']))
      withDeleteFacts(objects)
    })
    const bindings = generateForm(source, {
      connection: 'erp',
      root: sales('price'),
      formId: 'sales-price',
      title: 'Price',
      lookups: [{ foreignKey: 'fk_price_employee', display: ['name'], narrowedBy: [{ column: 'manager_id', by: 'team_lead' }] }],
      pinned: ['tenant_id'],
      versionColumn: 'row_version',
      validity: { from: 'valid_from', to: 'valid_to' },
    }).bindings
    const lookup = bindings.fields.find((binding) => binding.kind === 'lookup')
    if (lookup === undefined) throw new Error('the price form has no employee lookup')
    const policy: FormPolicy = {
      ...PRICE_POLICY,
      fields: { ...PRICE_POLICY.fields, team_lead: CLERK_RW, [lookup.field]: CLERK_RW },
      lookups: { [lookup.field]: [] },
    }
    const record = recordToken(['tenant_id', 'product_no', 'valid_from'], { tenant_id: '1', product_no: '7', valid_from: '2026-01-01' })
    if (!record.ok) throw new Error(record.message)
    const EMPLOYEE = token('9')
    const open: FormRecord = {
      record: record.token,
      version: '1',
      answers: { tenant_id: 1, product_no: 7, valid_from: '2026-01-01', valid_to: null, amount: '9.5000', note: null, team_lead: 4, [lookup.field]: EMPLOYEE },
    }
    const change = (lead: number) =>
      checks(
        planSupersede(
          source,
          bindings,
          policy,
          CLERK,
          record.token,
          '1',
          { valid_from: '2026-07-01', amount: '10.0000', team_lead: lead, [lookup.field]: EMPLOYEE },
          open,
          described(source, bindings),
        ),
      )
    expect(change(4)).toEqual([{ field: lookup.field, tokens: [EMPLOYEE], filters: { kind: 'unrestricted' } }])
    expect(change(5)).toEqual([
      { field: lookup.field, tokens: [EMPLOYEE], filters: { kind: 'restricted', equal: [{ column: 'manager_id', type: INT32, value: '5' }] } },
    ])
  })
})
