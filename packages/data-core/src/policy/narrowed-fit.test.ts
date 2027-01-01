import { describe, expect, test } from 'vitest'
import { copiedFields } from '../records/copy.js'
import { atlas, PLAIN_VISIT_POLICY, VISIT_POLICY, visitForm, visitRequest } from '../records/test-narrowing.js'
import { actor } from '../records/test-support.js'
import { unsettableField } from './bulk-fit.js'
import type { FormPolicy } from './types.js'
import { fitPolicy, validatePolicy } from './validate.js'

/*
 * What a policy and the other paths a record is written by are held to
 * for a lookup narrowed by its record (0191): who writes the town reads
 * the region, or the town's list is told nothing and offers nothing; who
 * updates the region reads the town, or no update of it can recheck the
 * town it keeps; a change of chosen records sets neither, since each
 * record holds its own region; and a copy carries the town only with the
 * region that narrows it.
 */

const VISITS = visitForm().bindings
const problems = (policy: FormPolicy, bindings = VISITS) => {
  const fitted = validatePolicy(policy, bindings)
  return fitted.ok ? [] : fitted.problems
}
const reads = (roles: string[], write: string[] = []) => ({ read: roles, write })

describe('a policy over a lookup narrowed by its record (0191)', () => {
  // Each says something untrue: a role that may pick a town the region's
  // answer never reaches -- its form does not hold it -- is offered no
  // town; a role that may change the region and not read the town has
  // every such update refused, since the town the record keeps cannot be
  // rechecked. Said in words the studio shows beside the grant. Watched
  // failing before validatePolicy read the narrowing: both were fitted.
  test('refuses a writer of the town who may not read the region, and an updater of the region who may not read the town', () => {
    const blind: FormPolicy = { ...VISIT_POLICY, fields: { ...VISIT_POLICY.fields, region: reads([]), town: reads(['clerk'], ['clerk']) } }
    expect(problems(blind)).toContain(
      'fields.region: clerk may write town, which region narrows, and may not read region, so the list of town is told nothing and offers nothing',
    )
    const hidden: FormPolicy = { ...VISIT_POLICY, fields: { ...VISIT_POLICY.fields, region: reads(['clerk'], ['clerk']), town: reads([]) } }
    expect(problems(hidden)).toContain(
      'fields.town: clerk may update region, which narrows town, and may not read town, so no update of region can recheck the town the record keeps',
    )
    expect(problems(VISIT_POLICY)).toEqual([])
  })

  // A role that may update and not read with this form is planned with no
  // record as read: an update of the region without the town cannot
  // recheck the town the record keeps, and one of the town without the
  // region cannot know the region it is checked under -- each refused
  // `record-not-read` whatever the fields grant. The courier reads both
  // fields and writes both, and is refused on each half. Watched failing
  // with the fields' read alone asked: both were fitted.
  test('refuses an updater of either half who may not read with this form', () => {
    const courier: FormPolicy = {
      ...VISIT_POLICY,
      operations: { read: ['clerk'], create: ['clerk'], update: ['clerk', 'courier'] },
      fields: {
        ...VISIT_POLICY.fields,
        region: reads(['clerk', 'courier'], ['clerk', 'courier']),
        town: reads(['clerk', 'courier'], ['clerk', 'courier']),
      },
    }
    expect(problems(courier)).toEqual([
      'operations.update grants courier, who may not read with this form: an update names the version its person read, so grant read to every role that may update',
      'operations.read: courier may update town, which region narrows, and may not read with this form, so an update of town without region cannot know the region the record holds',
      'operations.read: courier may update region, which narrows town, and may not read with this form, so an update of region without town cannot recheck the town the record keeps',
    ])
    // A stored form with that grant is still fitted (0257): publish
    // refuses it, and the planner refuses this person's update.
    expect(fitPolicy(courier, VISITS).parsed).not.toBeNull()
  })

  // A column a row filter pins is written from the context, which a new
  // record's form never holds, so its list would be told nothing while
  // its save is checked against the context's value. What it would say,
  // the policy's lookup filter by the same attribute already says, alike
  // for a search and a save. Watched failing before the fit read the row
  // filters: the narrowing by the pinned tenant was fitted.
  test('refuses a narrowing by a column a row filter pins, naming the lookup filter that says it', () => {
    const byTenant = visitForm(atlas(), visitRequest([{ column: 'tenant_id', by: 'tenant_id' }])).bindings
    expect(problems(VISIT_POLICY, byTenant)).toEqual([
      "lookups.town: town is narrowed by tenant_id, which a row filter pins to tenant, so a new record's list is told nothing while its save is checked against the context's value: pin sales.town.tenant_id to tenant in lookups.town instead",
    ])
  })

  // A grant nobody could use is not one: a role that may not create or
  // update writes the town on neither, and one that writes the region
  // only on create never changes it under a town the record keeps.
  test('asks neither of a role whose write of the field no operation honours', () => {
    const neither: FormPolicy = {
      ...VISIT_POLICY,
      operations: { read: ['clerk', 'auditor'], create: ['clerk'], update: ['clerk'] },
      fields: { ...VISIT_POLICY.fields, region: reads(['clerk'], ['clerk', 'auditor']), town: reads(['clerk'], ['clerk', 'auditor']) },
    }
    expect(problems(neither)).toEqual([])
  })
})

describe('a change of chosen records (0175)', () => {
  // Setting a region on fifty visits would recheck fifty towns, each
  // against its own visit's region, and refuse most; setting a town would
  // need each visit's own region, which one answer for fifty records does
  // not have. Both are refused by the rule the studio offers a field by.
  // Watched failing before `unsettable` read the narrowing: both were
  // offered.
  test('sets neither a narrowed lookup nor a field that narrows one', () => {
    expect(unsettableField(VISIT_POLICY, VISITS, 'town')).toBe('is narrowed by another field of its record, whose value each record holds its own of (0191)')
    expect(unsettableField(VISIT_POLICY, VISITS, 'region')).toBe('narrows town, which each record would be rechecked against one by one (0191)')
    expect(unsettableField(VISIT_POLICY, VISITS, 'note')).toBeNull()
    expect(problems({ ...VISIT_POLICY, bulk: { update: { roles: ['clerk'], fields: ['note', 'town'] } } })).toContain(
      'bulk.update.fields: town is narrowed by another field of its record, whose value each record holds its own of (0191)',
    )
  })
})

describe('a copy of a record (0107)', () => {
  // Copied without the region that narrows it, the town would be refused
  // at the copy's first save; copied together, the pair is the record's.
  // A region the copy does not carry -- here one the person may not write
  // -- leaves the town out too. Watched failing before `copiedFields` read
  // the narrowing: the town was copied without its region.
  test('carries a narrowed lookup only with each field that narrows it', () => {
    const clerk = actor(['clerk'])
    const source = atlas()
    expect(copiedFields(source, VISITS, VISIT_POLICY, clerk)).toEqual(['region', 'town', 'district_id', 'note', 'score', 'area'])
    const regionless: FormPolicy = { ...VISIT_POLICY, fields: { ...VISIT_POLICY.fields, region: reads(['clerk']) } }
    expect(copiedFields(source, VISITS, regionless, clerk)).toEqual(['district_id', 'note', 'score', 'area'])
    const byArea = visitForm(source, visitRequest([{ column: 'region_code', by: 'area' }], {}, [])).bindings
    const arealess: FormPolicy = { ...PLAIN_VISIT_POLICY, fields: { ...PLAIN_VISIT_POLICY.fields, area: reads(['clerk']) } }
    expect(copiedFields(source, byArea, arealess, clerk)).toEqual(['region_code', 'district_id', 'note', 'score'])
  })
})
