import { EMPTY_PRESENTATION } from '@formancy/data-core'
import type { FormPolicy } from '@formancy/data-core'
// From its own entry, never the package's index, which starts containers and
// fails to load in the jsdom this file runs in (packages/data-fixtures/tsdown.config.ts).
import { NARROWED_TOWN } from '@formancy/data-fixtures/narrowings'
import mssql from 'mssql'
import type postgres from 'postgres'
import { ENGINES } from './test-plane.js'
import type { Engine } from './test-plane.js'

/*
 * What `startPlane({ narrowed: true })` publishes (0191, 0193): on each
 * engine, a visit of the parity schema whose town is narrowed by its
 * region, generated in spec 7 with the town told the region -- and how a
 * suite writes the towns as the database's owner, beside the page, as
 * another application would. The parity fixture's regions are North,
 * South and East, and tenant 1's towns Northport and Northfield in the
 * north and Southby in the south.
 */

const RW = { read: ['clerk'], write: ['clerk'] }
const READS = { read: ['clerk'], write: [] }
const TENANT = [{ column: 'tenant_id', attribute: 'tenant' }]

/** Clerks read, create and update their tenant's visits, pick any region and their tenant's towns: the server's e2e-narrowed policy. */
const POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: { id: READS, tenant_id: READS, region: RW, town: RW, note: RW },
  rowFilters: TENANT,
  lookups: { region: [], town: TENANT },
}

/** Publishes each engine's visit through the administrator's plane. */
export async function publishNarrowed(admin: (url: string, payload: Record<string, unknown>) => Promise<Record<string, unknown>>): Promise<void> {
  for (const { parity: connection, visit } of ENGINES) {
    const { form, bindings, snapshot, generation } = await admin('/v1/form-proposals', {
      connection,
      root: { schema: 'parity', name: 'visit' },
      formId: visit,
      title: 'Visit',
      lookups: [{ foreignKey: 'fk_visit_region', display: ['name'] }, NARROWED_TOWN],
      versionColumn: 'version',
      pinned: ['tenant_id'],
    })
    await admin(`/v1/forms/${visit}/versions`, {
      expectedBase: null,
      bundle: { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy: POLICY, snapshot },
    })
  }
}

export interface VisitDb {
  /** A town of tenant 1 in the region `code` holds, written through the database's owner, as another application would. */
  insertTown(connection: Engine['connection'], id: number, name: string, code: 'N' | 'S'): Promise<void>
  /** The town `id` moved to the region `code` by the owner: no longer one a visit of its old region may hold (0191). */
  moveTown(connection: Engine['connection'], id: number, code: 'N' | 'S'): Promise<void>
}

export function visitDb(pgAdmin: postgres.Sql, msAdmin: mssql.ConnectionPool): VisitDb {
  return {
    insertTown: async (connection, id, name, code) => {
      if (connection === 'pg') await pgAdmin`insert into parity.town (id, tenant_id, region_code, name) values (${id}, 1, ${code}, ${name})`
      else
        await msAdmin
          .request()
          .input('id', mssql.Int, id)
          .input('name', mssql.VarChar(50), name)
          .input('code', mssql.Char(2), code)
          .query('insert into parity.town (id, tenant_id, region_code, name) values (@id, 1, @code, @name)')
    },
    moveTown: async (connection, id, code) => {
      if (connection === 'pg') await pgAdmin`update parity.town set region_code = ${code} where id = ${id}`
      else
        await msAdmin.request().input('id', mssql.Int, id).input('code', mssql.Char(2), code).query('update parity.town set region_code = @code where id = @id')
    },
  }
}
