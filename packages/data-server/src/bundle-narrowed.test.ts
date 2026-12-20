import { createSnapshot, EMPTY_PRESENTATION, generateForm } from '@formancy/data-core'
import type { ColumnMeta, FormPolicy, GenerationRequest, MetadataSnapshot, NormalizedType } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import type { BundleV2 } from './bundle.js'
import { validateBundle } from './bundle.js'
import { storable } from './publishing.js'

/*
 * A lookup narrowed by its record (0191), as the bundle check holds it:
 * the request alone declares which of the target's columns equals which
 * of the root's, the bindings carry each pair typed from the snapshot and
 * with the field that writes the root's column, and the two agree on every
 * read, so a narrowing edited into one of them alone -- one a person would
 * pick under, or one taken out to offer every town -- is never served.
 */

const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const CODE: NormalizedType = { kind: 'text', maxLength: 2, lengthUnit: 'utf16-code-units', fixedLength: true }
const NAME: NormalizedType = { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }
const parity = (name: string) => ({ schema: 'parity', name })

function column(name: string, ordinal: number, type: NormalizedType, extra: Partial<ColumnMeta> = {}): ColumnMeta {
  return {
    name,
    ordinal,
    databaseType: type.kind,
    type,
    nullable: false,
    hasDefault: false,
    defaultExpression: null,
    generated: 'none',
    comment: null,
    access: { select: true, insert: true, update: true },
    ...extra,
  }
}

/** A visit in a region and a town, each town in one region. */
function snapshot(): MetadataSnapshot {
  const table = { kind: 'table' as const, comment: null, uniqueKeys: [], checks: [], rowSecurity: 'none' as const, access: { delete: true } }
  const referrer = (from: string, name: string, columns: string[], referencedColumns: string[]) => ({
    table: parity(from),
    name,
    columns,
    referencedColumns,
    onDelete: 'no-action' as const,
    onUpdate: 'no-action' as const,
    enforced: true,
  })
  const fk = (name: string, columns: string[], target: string, targetColumns: string[]) => ({
    name,
    columns,
    references: { table: parity(target), columns: targetColumns },
    onUpdate: 'no-action' as const,
    onDelete: 'no-action' as const,
    enforced: true,
    validated: true,
  })
  return createSnapshot({
    kind: 'postgres',
    serverVersion: '17.0',
    account: { user: 'owner', login: 'owner' },
    scope: { schemas: ['parity'] },
    gaps: [],
    objects: [
      {
        ...table,
        ref: parity('region'),
        columns: [column('code', 1, CODE), column('name', 2, NAME)],
        primaryKey: { name: 'pk_region', columns: ['code'] },
        foreignKeys: [],
        referencedBy: [referrer('town', 'fk_town_region', ['region_code'], ['code']), referrer('visit', 'fk_visit_region', ['region_code'], ['code'])],
      },
      {
        ...table,
        ref: parity('town'),
        columns: [column('id', 1, INT32), column('tenant_id', 2, INT32), column('region_code', 3, CODE), column('name', 4, NAME)],
        primaryKey: { name: 'pk_town', columns: ['id'] },
        foreignKeys: [fk('fk_town_region', ['region_code'], 'region', ['code'])],
        referencedBy: [referrer('visit', 'fk_visit_town', ['town_id'], ['id'])],
      },
      {
        ...table,
        ref: parity('visit'),
        columns: [
          column('id', 1, INT32, { generated: 'identity-always' }),
          column('tenant_id', 2, INT32),
          column('region_code', 3, CODE, { nullable: true }),
          column('town_id', 4, INT32, { nullable: true }),
        ],
        primaryKey: { name: 'pk_visit', columns: ['id'] },
        foreignKeys: [fk('fk_visit_region', ['region_code'], 'region', ['code']), fk('fk_visit_town', ['town_id'], 'town', ['id'])],
        referencedBy: [],
      },
    ],
  })
}

const REQUEST: GenerationRequest = {
  connection: 'erp',
  root: parity('visit'),
  formId: 'visit',
  title: 'Visit',
  lookups: [
    { foreignKey: 'fk_visit_region', display: ['name'] },
    { foreignKey: 'fk_visit_town', display: ['name'], narrowedBy: [{ column: 'region_code', by: 'region_code' }] },
  ],
  pinned: ['tenant_id'],
}

const RW = { read: ['clerk'], write: ['clerk'] }
const POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: [] },
  fields: { id: { read: ['clerk'], write: [] }, tenant_id: { read: ['clerk'], write: [] }, region: RW, town: RW },
  rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
  lookups: { region: [], town: [{ column: 'tenant_id', attribute: 'tenant' }] },
}

function bundle(request: GenerationRequest = REQUEST): BundleV2 {
  const taken = snapshot()
  const { form, bindings } = generateForm(taken, request)
  return { format: 2, connection: 'erp', generation: request, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy: POLICY, snapshot: taken }
}

const copy = (document: BundleV2): BundleV2 => JSON.parse(JSON.stringify(document)) as BundleV2

const problemsOf = (document: unknown): string[] => {
  const checked = validateBundle(document)
  return checked.ok ? [] : checked.problems
}

/** The town lookup's binding in a copy, to edit as a hand on the store would. */
const townOf = (document: BundleV2) => document.bindings.fields.find((binding) => binding.field === 'town') as { narrowedBy: unknown }
const NARROWED = "fk_visit_town showing name, narrowed by its record where its region_code equals the record's region_code"

describe('a lookup narrowed by its record (0191)', () => {
  // The baseline: what the generator writes validates and is stored. A
  // check that refused it would refuse every publish of such a lookup.
  test('as generated, validates and is stored', () => {
    const document = bundle()
    expect(problemsOf(document)).toEqual([])
    expect(storable(document, 'visit', () => true)).toMatchObject({ ok: true })
  })

  // The request alone declares the narrowing, and a regeneration reads it
  // there: bindings with another narrowing, or none, would offer a person
  // every town, or towns by another column, until the next draft,
  // unannounced. Watched failing with the narrowing left out of a lookup
  // choice's comparison: each of these was served.
  test('a request and bindings that disagree about the narrowing are refused', () => {
    const unnarrowed = copy(bundle())
    delete (unnarrowed.generation.lookups[1] as { narrowedBy?: unknown }).narrowedBy
    expect(problemsOf(unnarrowed)).toEqual([
      'generation: chooses a lookup over fk_visit_town showing name, which the bindings do not have',
      `generation: the bindings have a lookup over ${NARROWED}, which it does not choose`,
    ])

    const widened = copy(bundle())
    ;(townOf(widened).narrowedBy as unknown[]).splice(0, 1)
    expect(problemsOf(widened)).toContainEqual(`generation: chooses a lookup over ${NARROWED}, which the bindings do not have`)

    const moved = copy(bundle())
    ;((townOf(moved).narrowedBy as Array<{ by: { column: string } }>)[0] as { by: { column: string } }).by.column = 'tenant_id'
    expect(problemsOf(moved)).toContainEqual(
      "generation: the bindings have a lookup over fk_visit_town showing name, narrowed by its record where its region_code equals the record's tenant_id, which it does not choose",
    )
  })

  // A binding's narrowing that is not a list of pairs -- a hand edit's, a
  // pair whose root column is a bare name, as the request spells it -- is
  // refused, not read as the request's or as none. Watched failing with
  // the request's spelling read in a binding too: the bare name was
  // served.
  test('a narrowing that is not a list of bound pairs is refused, not read as the request’s or none', () => {
    const bare = copy(bundle())
    townOf(bare).narrowedBy = [{ column: 'region_code', by: 'region_code' }]
    expect(problemsOf(bare)).toContainEqual(`generation: chooses a lookup over ${NARROWED}, which the bindings do not have`)

    const named = copy(bundle())
    delete (named.generation.lookups[1] as { narrowedBy?: unknown }).narrowedBy
    townOf(named).narrowedBy = 'region_code'
    expect(problemsOf(named)).toEqual([
      'generation: chooses a lookup over fk_visit_town showing name, which the bindings do not have',
      'generation: the bindings have a lookup over fk_visit_town showing name, narrowed by its record where "region_code", which it does not choose',
    ])
  })

  // Format 1 keeps no generation request, where a narrowing is declared
  // and compared: one carrying a narrowing is refused, not served with its
  // narrowing unchecked. Watched failing with format 1 read as before: it
  // validated.
  test('a narrowing in format 1 is refused', () => {
    const { generation: _generation, base: _base, presentation: _presentation, ...parts } = bundle()
    expect(problemsOf({ ...parts, format: 1 })).toContainEqual(
      'format 1 keeps no generation request, which is where a lookup narrowed by its record is declared (0191): publish format 2',
    )
  })
})

describe('the form of a lookup narrowed by its record, in spec 7 (0193)', () => {
  /** The town's field in a form of a copy, to edit as a hand on the store would. */
  const townField = (form: BundleV2['form']) => form.model.fields.find((field) => field.key === 'town') as { optionsReads?: string[] }
  const PLAIN: GenerationRequest = {
    ...REQUEST,
    lookups: [REQUEST.lookups[0] as GenerationRequest['lookups'][number], { foreignKey: 'fk_visit_town', display: ['name'] }],
  }

  // What the generator writes is served: a spec 7 form, the town told the
  // region. A server that served spec 3 and 5 alone would refuse every
  // narrowing form at publish and every one stored on read, as corrupt.
  // Watched failing with data-core's served versions left at 3 and 5: the
  // form was refused as spec "7", and so was every narrowing case above.
  test('as generated, is spec 7, its town told the region, and is served and stored', () => {
    const document = bundle()
    expect([document.form.specVersion, townField(document.form).optionsReads]).toEqual(['7', ['region']])
    expect(problemsOf(document)).toEqual([])
    expect(storable(document, 'visit', () => true)).toMatchObject({ ok: true })
  })

  // A hand that drops the town's reads from the base and the form serves
  // a lookup whose search is told no region, and so offers nothing, while
  // its save still checks; one that moves a narrowing form to spec 5 has
  // nowhere to tell the list, and spec 5 cannot hold the reads; one that
  // moves a plain form to spec 7 puts before a renderer at 0.14.0 a form
  // it refuses for nothing the form uses. Each refused on every read, the
  // form and the base each named. Watched failing before the bundle check
  // asked readsProblems: each edit was served.
  test('a form or base whose version or reads its narrowings do not say is refused', () => {
    const dropped = copy(bundle())
    for (const form of [dropped.base, dropped.form]) delete townField(form).optionsReads
    expect(problemsOf(dropped)).toEqual([
      'form: field town tells its list nothing, where its bindings narrow it by "region" (0193)',
      'base: field town tells its list nothing, where its bindings narrow it by "region" (0193)',
    ])

    const five = copy(bundle())
    for (const form of [five.base, five.form]) {
      form.specVersion = '5'
      delete townField(form).optionsReads
    }
    const narrowsInSeven =
      'is spec "5", and this server generates a form that narrows a lookup by its record in spec "7", whose optionsReads tells the lookup\'s list the answers that narrow it (0193)'
    expect(problemsOf(five)).toEqual([
      `form: ${narrowsInSeven}`,
      'form: field town tells its list nothing, where its bindings narrow it by "region" (0193)',
      `base: ${narrowsInSeven}`,
      'base: field town tells its list nothing, where its bindings narrow it by "region" (0193)',
    ])

    const seven = copy(bundle(PLAIN))
    expect(problemsOf(bundle(PLAIN))).toEqual([])
    for (const form of [seven.base, seven.form]) form.specVersion = '7'
    const onlyNarrowing = 'is spec "7", which this server generates only for a form that narrows a lookup by its record, and this one narrows none (0193)'
    expect(problemsOf(seven)).toEqual([`form: ${onlyNarrowing}`, `base: ${onlyNarrowing}`])
  })

  // Spec 5 cannot say what a list reads at all: the validator refuses the
  // property there, with this server's reason rather than its advice to
  // move the document, as any later construct in an earlier version is.
  test('reads in a spec 5 form are a later version’s construct', () => {
    const early = copy(bundle())
    for (const form of [early.base, early.form]) form.specVersion = '5'
    const at = early.form.model.fields.findIndex((field) => field.key === 'town')
    expect(problemsOf(early)).toEqual([
      `form: /model/fields/${String(at)}/optionsReads needs spec "7", and this server serves only spec "5" and spec "7", the versions it generates, and spec "3", which it generated before (0118, 0193)`,
    ])
  })
})
