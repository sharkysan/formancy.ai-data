import mssql from 'mssql'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { ListOutcome, ListRequest, StatementSignal } from '@formancy/data-core'
import { NEVER_STOPPED, planBrowse } from '@formancy/data-core'
import type { BlockedTable, SqlServerFixture, TcpHop } from '@formancy/data-fixtures'
import { blockTable, startSqlServerFixture, startTcpHop } from '@formancy/data-fixtures'
import { createSqlServerRecords, discoverSqlServer } from './index.js'

/**
 * A list stops when its caller gives up (0198), against REAL SQL Server: the
 * adapter answers the abort with `request.cancel()`, a TDS attention on the
 * statement's own connection, as it does for a lookup (0061).
 *
 * "Stopped" is proved in the database, never by the promise alone: the list
 * waits behind `blockTable`'s exclusive lock on `sales.order`, seen in
 * `sys.dm_exec_requests`, and is gone while the lock is still held. Every
 * wait is polled and bounded below mssql's 15 s default request timeout, so
 * a missing cancel fails the case as one and not as the driver's timeout.
 *
 * One pooled connection, through a TCP hop that only forwards bytes (0031):
 * the next statement after a cancel is on the very connection the attention
 * was sent on, and "nothing was sent" is counted on the wire.
 */
let fixture: SqlServerFixture
let hop: TcpHop
let pool: mssql.ConnectionPool
let page: ListRequest
/** The page as it is answered before any case stops one. */
let expected: ListOutcome

const ORDER = { schema: 'sales', name: 'order' } as const
const PATIENCE = 10_000

beforeAll(async () => {
  fixture = await startSqlServerFixture()
  hop = await startTcpHop({ kind: 'sqlserver', host: String(fixture.admin.server), port: fixture.admin.port ?? 1433 })
  pool = await new mssql.ConnectionPool({
    ...fixture.admin,
    server: '127.0.0.1',
    port: hop.port,
    pool: { min: 0, max: 1, idleTimeoutMillis: 3_600_000 },
  }).connect()
  const plan = planBrowse(await discoverSqlServer(pool, { schemas: ['sales'] }), {
    object: ORDER,
    equal: [],
    filter: [],
    search: '',
    sort: [],
    offset: 0,
    limit: 50,
  })
  if (!plan.ok) throw new Error(`expected a page, got ${plan.code}: ${plan.message}`)
  page = plan.request
  expected = await list(NEVER_STOPPED)
})

afterAll(async () => {
  await pool?.close()
  await hop?.close()
  await fixture?.stop()
})

const list = (signal: StatementSignal): Promise<ListOutcome> => createSqlServerRecords(pool).list(page, signal)

async function until(check: () => Promise<boolean>, what: string): Promise<void> {
  const giveUp = performance.now() + PATIENCE
  while (!(await check())) {
    if (performance.now() > giveUp) throw new Error(`after ${String(PATIENCE)} ms: ${what}`)
  }
}

/** Runs `body` with `sales.order` locked, releasing the lock however it ends; `body` may release it early. */
async function whileBlocked(body: (blocked: BlockedTable) => Promise<void>): Promise<void> {
  const held = await blockTable({ kind: 'sqlserver', admin: fixture.admin }, ORDER)
  let released: Promise<void> | undefined
  const blocked: BlockedTable = { waiting: () => held.waiting(), release: () => (released ??= held.release()) }
  try {
    await body(blocked)
  } finally {
    await blocked.release()
  }
}

/** What a list meant to be stopped rejected with, and whether it has yet. */
function stopping(pending: Promise<unknown>): { rejection: Promise<unknown>; settled(): boolean } {
  let settled = false
  const rejection = pending.then(
    () => {
      settled = true
      throw new Error('the list answered; it was meant to be stopped')
    },
    (error: unknown) => {
      settled = true
      return error
    },
  )
  // A case that fails before it awaits the rejection reports that failure, not an unhandled one.
  rejection.catch(() => undefined)
  return { rejection, settled: () => settled }
}

describe('a list whose caller gives up', () => {
  // The defect 0198 closes: the grid moves on, and the page it no longer
  // wants goes on waiting, then sorting, in the database for nobody. The
  // rejection comes at once, before the event loop turns, so the page is not
  // held for the attention's answer; and it is the reason itself, so the
  // server tells its own abort from a failure by identity.
  test('stops in the database, and rejects at once with exactly the reason', async () => {
    await whileBlocked(async (blocked) => {
      const controller = new AbortController()
      const running = stopping(list(controller.signal))
      await until(async () => (await blocked.waiting()) === 1, 'the list never waited on the lock')
      controller.abort(new Error('the grid moved on'))
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(running.settled()).toBe(true)
      expect(await running.rejection).toBe(controller.signal.reason)
      await until(async () => (await blocked.waiting()) === 0, 'the list still waits in the database after its abort')
    })
    expect(await list(NEVER_STOPPED)).toEqual(expected)
  })

  // Lists share the writes' pool here, which PostgreSQL's cannot: an
  // attention travels on its statement's own connection, so it can reach no
  // other. A write queued behind a stopped list, on that connection, is made
  // whole, in no transaction left over from it.
  test('leaves its connection to the next write, which is made', async () => {
    await whileBlocked(async (blocked) => {
      const controller = new AbortController()
      const running = stopping(list(controller.signal))
      await until(async () => (await blocked.waiting()) === 1, 'the list never waited on the lock')
      controller.abort(new Error('the grid moved on'))
      expect(await running.rejection).toBe(controller.signal.reason)
      // It writes a table nobody holds, on the connection the attention was sent on.
      const written = await pool
        .request()
        .query<{ trancount: number }>(
          'update sales.customer set name = name where tenant_id = 1 and customer_no = 1001; select @@rowcount as written, @@trancount as trancount',
        )
      expect(written.recordset[0]).toEqual({ written: 1, trancount: 0 })
    })
  })

  // A page asked for by a request already gone is the work this removes. The
  // list after it costs its own two turns, the pool's check of the
  // connection and the statement, so nothing went ahead of them.
  test('sends nothing when it had given up already', async () => {
    const reason = new Error('gone before it was asked')
    const turns = hop.countRoundTrips()
    expect(await stopping(list(AbortSignal.abort(reason))).rejection).toBe(reason)
    expect(await list(NEVER_STOPPED)).toEqual(expected)
    expect(turns()).toBe(2)
  })
})

describe('a count whose caller gives up', () => {
  // A count (0236) past its deadline is told to stop as a page is: left
  // running, it would read on for a number nobody is told, on the one
  // connection the next page needs.
  test('stops in the database, rejects with exactly the reason, and leaves its connection to the next', async () => {
    const count = (signal: StatementSignal) => createSqlServerRecords(pool).count(page, 10, signal)
    const before = await count(NEVER_STOPPED)
    expect(before).toMatchObject({ ok: true })
    const reason = new Error('the deadline passed')
    await whileBlocked(async (blocked) => {
      const controller = new AbortController()
      const running = stopping(count(controller.signal))
      await until(async () => (await blocked.waiting()) === 1, 'the count never waited on the lock')
      controller.abort(reason)
      expect(await running.rejection).toBe(reason)
      await until(async () => (await blocked.waiting()) === 0, 'the count still waits in the database after its abort')
    })
    const turns = hop.countRoundTrips()
    expect(await stopping(count(AbortSignal.abort(reason))).rejection).toBe(reason)
    expect(await count(NEVER_STOPPED)).toEqual(before)
    expect(turns()).toBe(2)
  })
})
