import { generateForm } from '../generate/generate.js'
import type { GeneratedForm, GenerationRequest, LookupChoice, Narrowing } from '../generate/types.js'
import type { DatabaseKind } from '../adapter.js'
import type { MetadataSnapshot, NormalizedType, ObjectMeta } from '../metadata.js'
import type { FormPolicy } from '../policy/types.js'
import { col, fk, INT32, INT64, sales, snapshot, table, TENANT, text } from './test-support.js'

/*
 * A visit to a town of a region (0190): what the tests of a lookup narrowed
 * by its record share. A town belongs to a region by its char(2) code, and
 * a district to a town; a visit holds a region, a town and a district, each
 * nullable, a note, a score and an area, a code of up to five characters.
 * Its town lookup is narrowed by the visit's region:
 * it offers the towns whose region_code is the visit's. The parity
 * schema's region, town and visit are a smaller edition of these tables,
 * in both engines' SQL, which the adapters' and the server's suites run
 * against.
 */

export const CODE: NormalizedType = text(2, true)
/** A decimal of one place, which a town's rating of two places spells no value alike with. */
export const SCORE: NormalizedType = { kind: 'decimal', precision: 6, scale: 1 }

/** The region, town, district and visit tables, and a visit's line saved with it (0155), added to the sales fixture. */
export function atlas(kind: DatabaseKind = 'postgres', edit: (objects: ObjectMeta[]) => void = () => {}): MetadataSnapshot {
  return snapshot(kind, (objects) => {
    objects.push(
      table('region', [col('code', 1, CODE), col('name', 2, text(50))], { primaryKey: { name: 'pk_region', columns: ['code'] } }),
      table(
        'town',
        [
          col('id', 1, INT32),
          col('tenant_id', 2, INT32),
          col('region_code', 3, CODE),
          col('name', 4, text(50)),
          col('active', 5, { kind: 'boolean' }),
          col('secret', 6, CODE, { nullable: true, access: { select: false, insert: false, update: false } }),
          col('rating', 7, { kind: 'decimal', precision: 6, scale: 2 }, { nullable: true }),
        ],
        { primaryKey: { name: 'pk_town', columns: ['id'] }, foreignKeys: [fk('fk_town_region', ['region_code'], 'region', ['code'])] },
      ),
      table('district', [col('id', 1, INT32), col('tenant_id', 2, INT32), col('town_id', 3, INT32), col('name', 4, text(50))], {
        primaryKey: { name: 'pk_district', columns: ['id'] },
        foreignKeys: [fk('fk_district_town', ['town_id'], 'town', ['id'])],
      }),
      table(
        'visit',
        [
          col('id', 1, INT32, { generated: 'identity-always' }),
          col('tenant_id', 2, INT32),
          col('region_code', 3, CODE, { nullable: true }),
          col('town_id', 4, INT32, { nullable: true }),
          col('district_id', 5, INT32, { nullable: true }),
          col('note', 6, text(50), { nullable: true }),
          col('score', 7, SCORE, { nullable: true }),
          col('area', 8, text(5), { nullable: true }),
          col('row_version', 9, INT64, { hasDefault: true }),
        ],
        {
          primaryKey: { name: 'pk_visit', columns: ['id'] },
          foreignKeys: [
            fk('fk_visit_region', ['region_code'], 'region', ['code']),
            fk('fk_visit_town', ['town_id'], 'town', ['id']),
            fk('fk_visit_district', ['district_id'], 'district', ['id']),
          ],
        },
      ),
      table(
        'visit_line',
        [
          col('id', 1, INT32, { generated: 'identity-always' }),
          col('visit_id', 2, INT32),
          col('region_code', 3, CODE, { nullable: true }),
          col('row_version', 4, INT64, { hasDefault: true }),
        ],
        { primaryKey: { name: 'pk_visit_line', columns: ['id'] }, foreignKeys: [fk('fk_visit_line_visit', ['visit_id'], 'visit', ['id'])] },
      ),
    )
    edit(objects)
  })
}

/** The town narrowed by the visit's region, as the request names it. */
export const BY_REGION: Narrowing[] = [{ column: 'region_code', by: 'region_code' }]

/**
 * The visit form: its region and its town as lookups, the town narrowed
 * by `narrowedBy` -- by the visit's region unless the test says otherwise,
 * by nothing for `null` -- with `extra` on the town's choice; `lookups`
 * replaces the region's.
 */
export function visitRequest(
  narrowedBy: Narrowing[] | null = BY_REGION,
  extra: Partial<LookupChoice> = {},
  lookups: LookupChoice[] = [{ foreignKey: 'fk_visit_region', display: ['name'] }],
): GenerationRequest {
  return {
    connection: 'erp',
    root: sales('visit'),
    formId: 'visit',
    title: 'Visit',
    lookups: [...lookups, { foreignKey: 'fk_visit_town', display: ['name'], ...(narrowedBy === null ? {} : { narrowedBy }), ...extra }],
    versionColumn: 'row_version',
    pinned: ['tenant_id'],
  }
}

export function visitForm(source: MetadataSnapshot = atlas(), request: GenerationRequest = visitRequest()): GeneratedForm {
  return generateForm(source, request)
}

const RW = { read: ['clerk'], write: ['clerk'] }

/** VISIT_POLICY for a visit form with no region lookup, whose region_code is a column field. */
export const PLAIN_VISIT_POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: {
    id: { read: ['clerk'], write: [] },
    tenant_id: { read: ['clerk'], write: [] },
    region_code: RW,
    town: RW,
    district_id: RW,
    note: RW,
    score: RW,
    area: RW,
  },
  rowFilters: TENANT,
  lookups: { town: TENANT },
}

/** Clerks read, create and update their tenant's visits, pick any region, and pick only their tenant's towns. */
export const VISIT_POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: {
    id: { read: ['clerk'], write: [] },
    tenant_id: { read: ['clerk'], write: [] },
    region: RW,
    town: RW,
    district_id: RW,
    note: RW,
    score: RW,
    area: RW,
  },
  rowFilters: TENANT,
  lookups: { region: [], town: TENANT },
}
