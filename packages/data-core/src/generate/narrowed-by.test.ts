import { describe, expect, test } from 'vitest'
import type { ObjectMeta } from '../metadata.js'
import { atlas, BY_REGION, CODE, visitForm, visitRequest } from '../records/test-narrowing.js'
import { fk, INT32 } from '../records/test-support.js'
import { generateForm } from './generate.js'
import type { FieldBinding, GenerationRequest, LookupChoice, Narrowing } from './types.js'

/*
 * What the generator writes for a lookup narrowed by its record (0191),
 * and every narrowing it refuses rather than publish a lookup whose list
 * could never mean what it says. What a search and a save make of the
 * binding is `records/narrowing.test.ts`'s and the routes'; what each
 * engine makes of its term, each adapter's
 * `lookups-narrowed.integration.test.ts`.
 */

type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>
const fieldOf = (bindings: { fields: FieldBinding[] }, field: string) => bindings.fields.find((binding) => binding.field === field) as LookupBinding

/** The visit form whose town is narrowed by `narrowedBy`, generated, or the sentence that refused it. */
function refusal(narrowedBy: Narrowing[], extra: Partial<LookupChoice> = {}, lookups?: LookupChoice[]): string {
  try {
    generateForm(atlas(), visitRequest(narrowedBy, extra, lookups))
  } catch (error) {
    return (error as Error).message
  }
  return 'generated'
}

describe('a lookup narrowed by its record', () => {
  // The pair travels typed as the target holds its column, and with the
  // field that writes the record's column, so the planner and the search
  // read the value through that field's own decoder without the snapshot.
  // Narrowed by a column another lookup writes -- the region's code -- or
  // by a plain column field, it is bound the same way. A lookup no field
  // narrows carries nothing, so every form generated before 0191 generates
  // byte for byte as it did. Watched failing before the generator read
  // `narrowedBy`: the town's binding carried none.
  test('is bound with each pair, the target column typed and the field that writes the record’s column named', () => {
    for (const kind of ['postgres', 'sqlserver'] as const) {
      const { bindings } = visitForm(atlas(kind))
      expect(fieldOf(bindings, 'town').narrowedBy, kind).toEqual([{ column: 'region_code', type: CODE, by: { column: 'region_code', field: 'region' } }])
      const plain = generateForm(atlas(kind), visitRequest(BY_REGION, {}, []))
      expect(fieldOf(plain.bindings, 'town').narrowedBy, kind).toEqual([
        { column: 'region_code', type: CODE, by: { column: 'region_code', field: 'region_code' } },
      ])
      expect(Object.hasOwn(fieldOf(visitForm(atlas(kind), visitRequest(null)).bindings, 'town'), 'narrowedBy')).toBe(false)
    }
    // Nothing else of the bindings moves: the narrowing is the lookup's binding alone. What the
    // form tells the town's list, and the spec version that takes, is reads.test.ts's (0193).
    const narrowed = visitForm()
    const plain = visitForm(atlas(), visitRequest(null))
    expect({ ...fieldOf(narrowed.bindings, 'town'), narrowedBy: undefined }).toEqual({ ...fieldOf(plain.bindings, 'town'), narrowedBy: undefined })
    expect(narrowed.bindings.fields.filter((binding) => binding.field !== 'town')).toEqual(plain.bindings.fields.filter((binding) => binding.field !== 'town'))
  })

  // An administrator reads what the lookup offers in its note, and that
  // it offers nothing while the record holds no region.
  test('says what it offers in a note on the field', () => {
    const { notes } = visitForm()
    expect(notes.filter((note) => note.subject === 'town' && note.message.startsWith('Offers'))).toEqual([
      {
        subject: 'town',
        kind: 'inferred',
        message:
          "Offers only the town rows whose region_code equals the record's region_code to pick, and none while the record holds nothing there; a save checks a pick against the value the record will hold.",
      },
    ])
  })

  // Each would publish a lookup whose search fails, that no value of the
  // record could meet, or whose value nothing gives -- an empty list
  // forever, or one the server could never check. Each is refused in a
  // sentence naming the foreign key and what to change. Watched failing
  // before the generator read `narrowedBy`: each request was generated.
  test.each<[string, Narrowing[], string]>([
    ['an empty list', [], 'fk_visit_town: narrowedBy names no column; leave it out to offer rows whatever the record holds'],
    ['a column the target lacks', [{ column: 'country', by: 'region_code' }], 'fk_visit_town: town has no column country to narrow it by'],
    [
      'a column the account may not read',
      [{ column: 'secret', by: 'region_code' }],
      "fk_visit_town: this connection's account may not read town.secret, so it cannot narrow by it",
    ],
    [
      'a column of a kind no filter compares',
      [{ column: 'active', by: 'region_code' }],
      'fk_visit_town: active is boolean; a lookup is narrowed by text, a whole number, a decimal, a uuid, a date or an enum',
    ],
    [
      'a column named twice',
      [
        { column: 'region_code', by: 'region_code' },
        { column: 'region_code', by: 'note' },
      ],
      'fk_visit_town: region_code is named twice',
    ],
    ['a root column the root lacks', [{ column: 'region_code', by: 'country' }], 'fk_visit_town: visit has no column country to narrow it by'],
    [
      'a root column no field holds',
      [{ column: 'id', by: 'row_version' }],
      'fk_visit_town: no field of this form holds row_version, so nothing gives the value it is narrowed by',
    ],
    ['its own column', [{ column: 'id', by: 'town_id' }], 'fk_visit_town: town_id is its own column; a lookup is narrowed by another field of its record'],
    [
      'two columns of different kinds',
      [{ column: 'region_code', by: 'tenant_id' }],
      'fk_visit_town: tenant_id is integer and region_code text, which compare no value alike',
    ],
    [
      'two decimals of different scales',
      [{ column: 'rating', by: 'score' }],
      'fk_visit_town: score and rating are decimals of different scales, which spell no value alike',
    ],
  ])('refuses %s', (_name, narrowedBy, message) => {
    expect(refusal(narrowedBy)).toBe(message)
  })

  // A lookup saved with its record is filled by the save, and nobody picks
  // it (0155); and a row is not narrowed by the record it is saved with,
  // whose value the save supplies from another record (0191 leaves a
  // child's narrowing by its parent for later). Watched failing before the
  // generator read `narrowedBy`: both were generated.
  test('refuses a lookup saved with its record, and a narrowing by one', () => {
    const lines = (lookups: LookupChoice[]): GenerationRequest => ({
      connection: 'erp',
      root: { schema: 'sales', name: 'visit_line' },
      formId: 'visit-line',
      title: 'Line',
      lookups,
      versionColumn: 'row_version',
    })
    const saved = { foreignKey: 'fk_visit_line_visit', display: ['note'], together: { min: 0, max: 5 } }
    const narrowedSaved = () => generateForm(atlas(), lines([{ ...saved, narrowedBy: [{ column: 'region_code', by: 'region_code' }] }]))
    expect(narrowedSaved).toThrow('fk_visit_line_visit is saved with its record, which the save fills and nobody picks: no field of its record narrows it')
    const source = atlas('postgres', (objects) => {
      const line = objects.find((object) => object.ref.name === 'visit_line') as ObjectMeta
      line.foreignKeys.push(fk('fk_visit_line_region', ['region_code'], 'region', ['code']))
    })
    const byParent = () =>
      generateForm(source, lines([saved, { foreignKey: 'fk_visit_line_region', display: ['name'], narrowedBy: [{ column: 'code', by: 'visit_id' }] }]))
    expect(byParent).toThrow(
      'fk_visit_line_region: visit_id names the record visit is saved with, whose value the save supplies; a row is not narrowed by its record',
    )
  })

  // A stamped column is the server's (0153), never the form's: a new
  // record's list would be told nothing, while its save is checked against
  // the stamp. Watched failing before the generator read the stamps: the
  // narrowing by the stamped area was bound.
  test('refuses a narrowing by a column the server stamps', () => {
    const stamped: GenerationRequest = {
      ...visitRequest([{ column: 'region_code', by: 'area' }]),
      stamps: [{ column: 'area', value: { kind: 'attribute', attribute: 'region' }, on: 'create' }],
    }
    expect(() => generateForm(atlas(), stamped)).toThrow(
      "fk_visit_town: the server stamps area, which the form never writes, so a new record's list is told nothing while its save is checked against the stamp",
    )
  })

  // City narrowed by District, narrowed by City: neither list could be
  // offered first. Refused in this repository's words before formancy's
  // own engine would refuse the loop in the browser. Watched failing before
  // the generator read `narrowedBy`: the loop was generated.
  test('refuses a loop of narrowings', () => {
    const source = atlas('postgres', (objects) => {
      const town = objects.find((object) => object.ref.name === 'town') as ObjectMeta
      town.columns.push({ ...(town.columns[0] as ObjectMeta['columns'][number]), name: 'hub_id', ordinal: 8, nullable: true, type: INT32 })
    })
    const loop = visitRequest([{ column: 'hub_id', by: 'district_id' }], {}, [
      { foreignKey: 'fk_visit_district', display: ['name'], narrowedBy: [{ column: 'town_id', by: 'town_id' }] },
    ])
    expect(() => generateForm(source, loop)).toThrow('town is narrowed by district is narrowed by town: a loop of narrowings has no field to fill first')
  })
})
