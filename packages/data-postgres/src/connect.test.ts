import { afterEach, describe, expect, test, vi } from 'vitest'
import { connectPostgres } from './connect.js'

/**
 * What a client is made with, read off postgres.js itself: it opens nothing
 * before its first statement, so no server is asked. That it connects and
 * works so is every other suite's here.
 */
const ENTRY = { host: 'db.example', port: 5432, database: 'erp', user: 'formancy', password: 'unused', tls: { enabled: true, rejectUnauthorized: true } }

/** The client's options as postgres.js holds them, the drawn and the callable ones by their kind. */
function optionsOf(): Record<string, unknown> {
  const { options } = connectPostgres(ENTRY) as unknown as { options: Record<string, unknown> }
  const kinds = Object.entries(options).map(([name, value]) => [name, name === 'max_lifetime' || typeof value === 'function' ? typeof value : value])
  return Object.fromEntries(kinds) as Record<string, unknown>
}

afterEach(() => vi.unstubAllEnvs())

describe('a client', () => {
  // postgres.js reads PG<NAME> for each option left out, so a variable of
  // the process would change a connection its entry describes: PGDEBUG puts
  // a statement's values where an error logger finds them. The names are the
  // driver's own options, so one a later release adds is asked about here.
  // Watched failing with the options left to the driver.
  test('is what its entry says, whatever the environment holds', () => {
    const plain = optionsOf()
    const names = Object.keys(plain).filter((name) => name !== 'target_session_attrs')
    expect(names).toEqual(expect.arrayContaining(['debug', 'max', 'ssl', 'prepare', 'fetch_types', 'connect_timeout']))
    for (const name of [...names, 'host', 'port', 'user', 'username', 'password', 'database', 'appname']) vi.stubEnv(`PG${name.toUpperCase()}`, '7')
    expect(optionsOf()).toEqual(plain)
  })

  // The options are the driver's own defaults written out, and one that was
  // not would be a decision nobody made: ten connections, a statement
  // prepared, thirty seconds to connect. The notices alone are ours, unheard.
  test('is otherwise as the driver makes one', async () => {
    const { default: postgres } = await import('postgres')
    const { host, port, database, user: username, password } = ENTRY
    const theirs = postgres({ host, port, database, username, password, ssl: { rejectUnauthorized: true } }) as unknown as { options: Record<string, unknown> }
    const ours = optionsOf()
    const same = Object.keys(theirs.options).filter((name) => typeof theirs.options[name] !== 'function' && !['max_lifetime', 'onnotice'].includes(name))
    expect(Object.fromEntries(same.map((name) => [name, ours[name] ?? null]))).toEqual(
      Object.fromEntries(same.map((name) => [name, theirs.options[name] ?? null])),
    )
  })
})
