import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, test } from 'vitest'

/**
 * The built server's start, `node dist/main.mjs` as the image runs it, with
 * an allowlist that names Entra principals (0074): what it says about them
 * before the first request, and what in its environment stops it. main.ts
 * is a script and no package test runs it, so the sentences
 * connections.test.ts holds would otherwise reach nobody unchecked. Nothing
 * here opens a connection: the registry opens one on first use, and no
 * request is sent.
 *
 * It needs `pnpm build`, as mint-token.test.mjs does.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const MAIN = join(repo, 'packages', 'data-server', 'dist', 'main.mjs')

const TENANT = '7c1f6a2e-3b4d-4e5f-9a8b-0c1d2e3f4a5b'
const CLIENT = '0f9e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f'
// Random per run, so "the secret is not in the output" cannot pass because
// the output happens to avoid one fixed string.
const CLIENT_SECRET = `Zq8~${randomBytes(24).toString('base64url')}`
const TOKEN_FILE = '/var/run/secrets/azure/tokens/azure-identity-token'

/**
 * How long a test waits for its servers: one start took 1.7 to 1.8 s on a
 * Windows 11 workstation alone (2026-10-17), and more than vitest's default
 * 5 s with the rest of `pnpm test:repo` running beside it.
 */
const STARTS = 60_000

const scratch = mkdtempSync(join(tmpdir(), 'server-start-'))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const ADDRESS = { kind: 'sqlserver', host: 'erp.database.windows.net', port: 1433, database: 'erp', schemas: ['sales'] }
const CONNECTIONS = [
  { id: 'erp-sql', ...ADDRESS, user: 'formancy', password: 'env:ERP_PASSWORD' },
  { id: 'erp-mi', ...ADDRESS, login: { type: 'entra-managed-identity', client: CLIENT } },
  { id: 'erp-sp', ...ADDRESS, login: { type: 'entra-service-principal', tenant: TENANT, client: CLIENT, secret: 'env:ERP_CLIENT_SECRET' } },
]

/**
 * The server in a child process with only the settings it is given: the
 * test's own environment would let a FORMANCY_DATA_* or AZURE_* variable on a
 * developer's machine decide the outcome. Resolves when it says it is
 * listening, and stops it, or when it exits on its own.
 */
function start(extra = {}, connections = CONNECTIONS) {
  const dir = mkdtempSync(join(scratch, 'run-'))
  const store = join(dir, 'store')
  mkdirSync(store)
  const allowlist = join(dir, 'connections.json')
  writeFileSync(allowlist, typeof connections === 'string' ? connections : JSON.stringify(connections))
  const env = {
    PATH: process.env.PATH,
    ...(process.env.SystemRoot === undefined ? {} : { SystemRoot: process.env.SystemRoot }),
    PORT: '0',
    FORMANCY_DATA_ISSUER: 'server-start-test',
    FORMANCY_DATA_AUDIENCE: 'formancy-data',
    FORMANCY_DATA_IDENTITY_SECRET: 'env:IDENTITY_SECRET',
    IDENTITY_SECRET: randomBytes(48).toString('base64url'),
    FORMANCY_DATA_STORE_DIR: store,
    FORMANCY_DATA_CONNECTIONS: allowlist,
    ERP_PASSWORD: 'unused-sql-password',
    ERP_CLIENT_SECRET: CLIENT_SECRET,
    ...extra,
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MAIN], { env, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    let listening = false
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      stdout += chunk
      if (!listening && stdout.includes('Server listening at')) {
        listening = true
        child.kill()
      }
    })
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr += chunk
    })
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`the server neither listened nor exited in 30 s:\n${stdout}\n${stderr}`))
    }, 30_000)
    child.on('error', reject)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolve({
        listening,
        code,
        stdout,
        stderr,
        lines: stdout
          .split('\n')
          .filter((line) => line.startsWith('{'))
          .map((line) => JSON.parse(line)),
      })
    })
  })
}

describe('the built server, with Entra connections in its allowlist', () => {
  // What the operator is told before the first request: once for each
  // connection that logs in as an Entra principal, at warn, that no test
  // of this release logs in as one, naming the connection and nothing of
  // the principal; nothing for a SQL login. Watched failing with main.ts's
  // loop over the sentences removed.
  test(
    'says at start, once for each Entra connection, that no test logs in as one, naming the connection alone',
    async () => {
      const run = await start()
      expect(run.listening, run.stderr).toBe(true)
      const said = run.lines.filter((line) => typeof line.msg === 'string' && line.msg.startsWith('No test of this release'))
      expect(said.map((line) => [line.level, line.msg])).toEqual([
        [40, 'No test of this release logs in as an Entra principal; connection erp-mi logs in as one.'],
        [40, 'No test of this release logs in as an Entra principal; connection erp-sp logs in as one.'],
      ])
      for (const value of [TENANT, CLIENT, CLIENT_SECRET]) expect(run.stdout + run.stderr).not.toContain(value)
    },
    STARTS,
  )

  // With AZURE_FEDERATED_TOKEN_FILE set, @azure/identity's managed identity
  // logs in by workload identity, as the environment's tenant, client and
  // authority (connections.ts). The server stops before it listens,
  // naming the connection and the variable and never the variable's
  // value; a service principal alone starts. Watched failing with the
  // check removed from main.ts (the server listened).
  test(
    'stops at start for a managed identity while AZURE_FEDERATED_TOKEN_FILE is set, naming the variable and never its value',
    async () => {
      const workload = { AZURE_FEDERATED_TOKEN_FILE: TOKEN_FILE, AZURE_TENANT_ID: TENANT, AZURE_CLIENT_ID: CLIENT }
      const run = await start(workload)
      expect(run.listening).toBe(false)
      expect(run.code).toBe(1)
      expect(run.stderr.trim()).toBe(
        'connection erp-mi logs in as a managed identity, which logs in by workload identity while AZURE_FEDERATED_TOKEN_FILE is set, as the tenant, client and authority the environment names; this release does not take workload identity. Unset it, or log in as a service principal (0074).',
      )
      for (const value of [TOKEN_FILE, TENANT, CLIENT]) expect(run.stdout + run.stderr).not.toContain(value)
      const principalOnly = await start(
        workload,
        CONNECTIONS.filter((connection) => connection.id !== 'erp-mi'),
      )
      expect(principalOnly.listening, principalOnly.stderr).toBe(true)
    },
    STARTS,
  )
})

describe('the built server, with a save deadline (0155)', () => {
  // A save may run nearly twice its deadline before it is rolled back, and
  // on SQL Server past mssql's request timeout of 15 s it would be unknown
  // where the deadline rolls it back: with a SQL Server connection allowed
  // the server stops before it listens where twice the deadline is not
  // below the timeout, naming the setting, and starts one millisecond
  // under it; an allowlist of PostgreSQL alone is held to nothing of the
  // kind. Watched failing with main.ts's fit check removed: the server
  // listened at 7500.
  test(
    'stops at start where twice the save deadline is not below mssql’s request timeout beside SQL Server, and starts below it',
    async () => {
      const over = await start({ FORMANCY_DATA_SAVE_DEADLINE_MS: '7500' })
      expect([over.listening, over.code]).toEqual([false, 1])
      expect(over.stderr.trim()).toBe(
        "FORMANCY_DATA_SAVE_DEADLINE_MS is 7500, and with a SQL Server connection allowed twice it must be below mssql's request timeout of 15000 ms: at most 7499.",
      )
      const under = await start({ FORMANCY_DATA_SAVE_DEADLINE_MS: '7499' })
      expect(under.listening, under.stderr).toBe(true)
      const postgres = [
        { id: 'erp-pg', kind: 'postgres', host: 'db.example', port: 5432, database: 'erp', user: 'formancy', password: 'env:ERP_PASSWORD', schemas: ['sales'] },
      ]
      const alone = await start({ FORMANCY_DATA_SAVE_DEADLINE_MS: '8000' }, postgres)
      expect(alone.listening, alone.stderr).toBe(true)
    },
    STARTS,
  )
})

describe('the built server, with an action deadline (0161)', () => {
  // main.ts reads the run's deadline before anything opens, as every
  // deadline: one a run's statement timeout could not hold stops the server
  // before it listens, naming the setting and quoting what was written,
  // and a whole number of milliseconds starts it. Watched failing with
  // main.ts reading no action deadline: the server listened at "15s".
  test(
    'stops at start on an action deadline that is not a whole number of milliseconds, and starts on one that is',
    async () => {
      const junk = await start({ FORMANCY_DATA_ACTION_DEADLINE_MS: '15s' })
      expect([junk.listening, junk.code]).toEqual([false, 1])
      expect(junk.stderr.trim()).toBe('FORMANCY_DATA_ACTION_DEADLINE_MS is a whole number of milliseconds from 1 to 2147483647; it is "15s".')
      const taken = await start({ FORMANCY_DATA_ACTION_DEADLINE_MS: '20000' })
      expect(taken.listening, taken.stderr).toBe(true)
    },
    STARTS,
  )
})

describe('the built server, with a deadline for chosen records (0173)', () => {
  // main.ts reads how long a request over chosen records may go on sending
  // them before anything opens, by the lookup deadline's rule: one that is
  // not a whole number of milliseconds stops the server before it listens,
  // naming the setting and quoting what was written, and one that is
  // starts it. Watched failing with main.ts reading no such deadline: the
  // server listened at "20s".
  test(
    'stops at start on a deadline for chosen records that is not a whole number of milliseconds, and starts on one that is',
    async () => {
      const junk = await start({ FORMANCY_DATA_BULK_DEADLINE_MS: '20s' })
      expect([junk.listening, junk.code]).toEqual([false, 1])
      expect(junk.stderr.trim()).toBe('FORMANCY_DATA_BULK_DEADLINE_MS is a whole number of milliseconds from 1 to 2147483647; it is "20s".')
      const taken = await start({ FORMANCY_DATA_BULK_DEADLINE_MS: '30000' })
      expect(taken.listening, taken.stderr).toBe(true)
    },
    STARTS,
  )
})

describe('the built server, with what it is given at its start (0228)', () => {
  // The console of a start that failed is copied into a ticket: a password
  // in the allowlist beside a missing comma went with it. Watched failing
  // with main.ts parsing the file itself.
  test(
    'stops on an allowlist that is no JSON, naming the place and quoting nothing',
    async () => {
      const run = await start({}, `[{ "id": "erp", "password": "${CLIENT_SECRET}" "user": "formancy" }]`)
      expect([run.listening, run.code]).toEqual([false, 1])
      expect(run.stderr.trim()).toMatch(/connections\.json is not JSON from line 1, column \d+ on\.$/)
      expect(run.stdout + run.stderr).not.toContain(CLIENT_SECRET.slice(0, 8))
    },
    STARTS,
  )

  // Watched failing with main.ts asking nothing of the key: it listened.
  test(
    'stops on an audit key somebody could try, and starts on one of 32 bytes',
    async () => {
      const short = await start({ FORMANCY_DATA_AUDIT_KEY: 'env:AUDIT', AUDIT: 'Fd1-short-audit-key' })
      expect([short.listening, short.code]).toEqual([false, 1])
      expect(short.stderr.trim()).toMatch(/^FORMANCY_DATA_AUDIT_KEY names a key of fewer than 32 bytes/)
      expect(short.stdout + short.stderr).not.toContain('Fd1-short-audit-key')
      const long = await start({ FORMANCY_DATA_AUDIT_KEY: 'env:AUDIT', AUDIT: randomBytes(24).toString('base64url') })
      expect(long.listening, long.stderr).toBe(true)
    },
    STARTS,
  )

  // Watched failing with main.ts saying the sentences and listening.
  test(
    'refuses a connection without TLS, or that takes any certificate, unless its host is loopback or the operator allows it',
    async () => {
      const postgres = { kind: 'postgres', host: 'db.example', port: 5432, database: 'erp', user: 'formancy', password: 'env:ERP_PASSWORD', schemas: ['sales'] }
      const unprotected = [
        { id: 'plain', ...postgres, tls: { enabled: false } },
        { id: 'any', ...postgres, tls: { trustServerCertificate: true } },
        { id: 'checked', ...postgres },
      ]
      const refused = await start({}, unprotected)
      expect([refused.listening, refused.code]).toEqual([false, 1])
      expect(refused.stderr).toContain('Connection plain does not use TLS and its host is not loopback')
      expect(refused.stderr).toContain('Connection any takes any certificate and its host is not loopback')

      const allowed = await start({ FORMANCY_DATA_ALLOW_UNPROTECTED_TLS: 'true' }, unprotected)
      expect(allowed.listening, allowed.stderr).toBe(true)
      expect(allowed.lines.filter((line) => line.level === 40).map((line) => line.msg)).toEqual([
        'Connection plain does not use TLS: every row it reads and writes crosses the network as it is.',
        'Connection any takes any certificate: whoever answers at its address is taken for the database.',
        "The host identity key is a shared secret (HS256). A production deployment should verify with RS256, ES256 or EdDSA, or a key set of those, so a copy of the server's configuration cannot mint tokens.",
      ])

      const loopback = await start({}, [
        { id: 'plain', ...postgres, host: '127.0.0.1', tls: { enabled: false } },
        { id: 'any', ...postgres, host: 'localhost', tls: { trustServerCertificate: true } },
        { id: 'v6', ...postgres, host: '::1', tls: { enabled: false } },
      ])
      expect(loopback.listening, loopback.stderr).toBe(true)

      const bad = await start({ FORMANCY_DATA_ALLOW_UNPROTECTED_TLS: 'yes' })
      expect([bad.listening, bad.code]).toEqual([false, 1])
      expect(bad.stderr.trim()).toBe('FORMANCY_DATA_ALLOW_UNPROTECTED_TLS is true or false; it is "yes".')
    },
    STARTS,
  )
})
