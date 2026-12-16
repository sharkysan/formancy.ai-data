import type { LookupChoice } from '@formancy/data-core'

/*
 * What a lookup narrowed by a field of its record offers (0191), written
 * once for both adapters' `lookups-narrowed.integration.test.ts`.
 *
 * Each suite discovers PARITY_SCOPE and generates a form over parity.visit
 * whose town lookup is narrowed by the visit's region (NARROWED_TOWN). It
 * asks its adapter under tenant 1's filter with the term the query route
 * appends, read from each case's region answer through data-core's
 * `answeredNarrowing`: a search's page, `rejects` of every tenant 1 town's
 * token, `byLabel` of every name -- which no caller narrows yet -- and
 * `resolve`, each answering the case's `offered` alone; then `resolve`
 * under tenant 1's filter alone, as the route and every read ask it: each
 * town still named, whatever the region. A region's code is a
 * char(2) each holds one letter of, so the answer 'N' is compared with a
 * stored 'N ' on both engines -- PostgreSQL's bpchar and SQL Server's
 * padded comparison each ignore the trailing space.
 */

/** The visit form's town lookup, narrowed by the region the visit holds, as a generation request names it. */
export const NARROWED_TOWN: Readonly<LookupChoice> = {
  foreignKey: 'fk_visit_town',
  display: ['name'],
  narrowedBy: [{ column: 'region_code', by: 'region_code' }],
}

/** Tenant 1's towns, by name, and each one's id: parity.town holds them, beside tenant 2's Norvik. */
export const NARROW_TOWNS: Readonly<Record<string, number>> = { Northfield: 2, Northport: 1, Southby: 3 }

/** A case: the region code the form holds, and the names of tenant 1's towns the lookup offers then, in the lookup's order, by name. */
export interface NarrowParity {
  readonly region: string
  readonly offered: readonly string[]
}

/** Each case, by name: a region with two towns, one with one, and one with none. */
export const NARROW_PARITY = {
  north: { region: 'N', offered: ['Northfield', 'Northport'] },
  south: { region: 'S', offered: ['Southby'] },
  // Nothing in it: an empty page, never every town.
  east: { region: 'E', offered: [] },
} as const satisfies Record<string, NarrowParity>

export type NarrowCase = keyof typeof NARROW_PARITY
