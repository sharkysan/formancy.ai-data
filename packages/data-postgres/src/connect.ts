import postgres from 'postgres'
import type { Sql } from 'postgres'

export interface PostgresConnectOptions {
  host: string
  port: number
  database: string
  user: string
  password: string
  /** TLS, and whether the server's certificate is checked. The composition root decides. */
  tls: { enabled: boolean; rejectUnauthorized: boolean }
  /**
   * The client's `application_name`, so a DBA tells one client from another
   * in pg_stat_activity: the server names its lookups' client (0061).
   * Absent, the driver's own default stands.
   */
  applicationName?: string
}

/**
 * What postgres.js 3.4.9 takes from the environment where an option is left
 * out -- PGMAX for `max`, PGDEBUG for `debug` -- each at the driver's own
 * default, so that a connection is what its entry says and no variable of
 * the process changes it: with PGDEBUG set, an error carries the values of
 * its statement where a logger finds them. `max_lifetime` is drawn once a
 * client here and once a connection there. PGTARGETSESSIONATTRS alone is
 * still read: the driver has no value for it that means none.
 */
const NOT_FROM_THE_ENVIRONMENT = {
  max: 10,
  sslnegotiation: null,
  idle_timeout: undefined,
  connect_timeout: 30,
  max_pipeline: 100,
  backoff: (attempt: number): number => (0.5 + Math.random() / 2) * Math.min(3 ** attempt / 100, 20),
  keep_alive: 60,
  prepare: true,
  debug: false,
  fetch_types: true,
  publications: 'alltables',
}

/**
 * A client, from this package's own copy of postgres.js.
 *
 * The adapter package opens its connections for the reason
 * `@formancy/data-sqlserver`'s `connectSqlServer` gives: a driver object built
 * by one copy of a driver and used by another is a defect no unit test sees.
 * postgres.js keeps no identity-checked types today, so this is the same rule
 * applied before it is needed rather than after.
 */
export function connectPostgres(options: PostgresConnectOptions): Sql {
  return postgres({
    ...NOT_FROM_THE_ENVIRONMENT,
    max_lifetime: 60 * (30 + Math.random() * 30),
    host: options.host,
    port: options.port,
    database: options.database,
    username: options.user,
    password: options.password,
    ssl: options.tls.enabled ? { rejectUnauthorized: options.tls.rejectUnauthorized } : false,
    // The adapters read every value as text converted in SQL (0016); notices
    // are the server talking to a console nobody reads.
    onnotice: () => {},
    connection: { application_name: options.applicationName ?? 'postgres.js' },
  })
}
