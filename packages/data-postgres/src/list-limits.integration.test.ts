import { NEVER_STOPPED, planBrowse } from '@formancy/data-core'
import type { CountOutcome, ListOutcome, ListRequest, StatementSignal } from '@formancy/data-core'
import type { BlockedTable, PostgresFixture, TcpHop } from '@formancy/data-fixtures'
import { blockTable, startPostgresFixture, startTcpHop } from '@formancy/data-fixtures'
import postgres from 'postgres'
import type { Sql } from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { createPostgresRecords, discoverPostgres } from './index.js'

/**
 * A list stops when its caller gives up (0198), against REAL PostgreSQL
 * behind the fixtures' TCP hop, which only forwards bytes (0003).
 *
 * "Stopped" is read from the database, never from the promise, as the
 * lookups' limits suite reads it (0061): a statement waits behind a lock
 * `blockTable` holds, and is gone when pg_locks stops counting it while the
 * lock is still held. How a cancel meets a statement not yet sent, not yet
 * described or already finished is `sql/cancel.ts`'s, which that suite
 * holds; this one holds what a list adds: the client it runs on, the page
 * asked again behind a lock, and what the caller hears.
 *
 * Every client here is a pool of one, so the connection a cancel touched is
 * the one the next statement gets.
 */
let fixture: PostgresFixture
let owner: Sql
let hop: TcpHop
let page: ListRequest
const clients: Sql[] = []
const blocks: BlockedTable[] = []

const ORDER = { schema: 'sales', name: 'order' } as const
/** How long something that should happen may take before the case fails instead of hanging: far past a loopback answer. */
const WITHIN = 10_000

beforeAll(async () => {
  fixture = await startPostgresFixture()
  owner = postgres(fixture.admin, { onnotice: () => {} })
  const target = new URL(fixture.admin)
  hop = await startTcpHop({ kind: 'postgres', host: target.hostname, port: Number(target.port) })
  const plan = planBrowse(await discoverPostgres(owner, { schemas: ['sales'] }), {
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
})

afterEach(async () => {
  hop.delayAnswers(0)
  await Promise.all(blocks.splice(0).map((blocked) => blocked.release()))
  // Bounded: postgres.js 3.4.9's end() with no timeout waits forever for a statement it lost track of.
  await Promise.all(clients.splice(0).map((client) => client.end({ timeout: 1 })))
})

afterAll(async () => {
  await owner?.end()
  await hop?.close()
  await fixture?.stop()
})

/** A client of one connection through the hop, named so pg_stat_activity finds its backend. */
function client(application: string, connection: Record<string, string> = {}): Sql {
  const url = new URL(fixture.admin)
  const made = postgres({
    host: '127.0.0.1',
    port: hop.port,
    database: url.pathname.slice(1),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    max: 1,
    onnotice: () => {},
    connection: { application_name: application, ...connection },
  })
  clients.push(made)
  return made
}

/** The page, listed on a client of the lists' own; the records' client is one no list may reach. */
const listOn = (lists: Sql, signal: StatementSignal = NEVER_STOPPED): Promise<ListOutcome> =>
  createPostgresRecords(client('list-limits-records'), { lists }).list(page, signal)

/** The page's list, counted on a client of the lists' own (0236). */
const countOn = (lists: Sql, signal: StatementSignal = NEVER_STOPPED): Promise<CountOutcome> =>
  createPostgresRecords(client('list-limits-records'), { lists }).count(page, 10, signal)

async function block(): Promise<BlockedTable> {
  const blocked = await blockTable({ kind: 'postgres', admin: fixture.admin }, ORDER)
  blocks.push(blocked)
  return blocked
}

async function release(blocked: BlockedTable): Promise<void> {
  blocks.splice(blocks.indexOf(blocked), 1)
  await blocked.release()
}

async function until(condition: () => Promise<boolean>, what: string): Promise<void> {
  const deadline = Date.now() + WITHIN
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting until ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

/** What a promise meant to be stopped rejected with. */
const failure = (pending: Promise<unknown>): Promise<unknown> =>
  pending.then(
    () => {
      throw new Error('the list answered; it was meant to be stopped')
    },
    (error: unknown) => error,
  )

interface Backend {
  pid: number
  state: string
  query: string
  /** When its statement began, as text: another statement, or the same one again, has another. */
  since: string
}

/** The backend `application` holds, as pg_stat_activity sees it from another connection. */
async function backendOf(application: string): Promise<Backend> {
  const [row] = await owner<Backend[]>`
    select pid, state, query, query_start::pg_catalog.text as since from pg_catalog.pg_stat_activity where application_name = ${application}`
  if (row === undefined) throw new Error(`no backend is called ${application}`)
  return row
}

describe('a list whose caller gives up', () => {
  // The defect 0198 closes: the grid moves on, and the page it no longer
  // wants waits in the database for as long as the lock, then sorts for
  // nobody, holding a connection the next page needs. The list after it, on
  // the same backend, shows that the cancel cost no connection.
  test('stops in the database, rejects with exactly the reason, and leaves its connection to the next', async () => {
    const lists = client('list-limits-abort')
    const expected = await listOn(lists)
    const { pid } = await backendOf('list-limits-abort')
    const blocked = await block()
    const controller = new AbortController()
    const pending = failure(listOn(lists, controller.signal))
    await until(async () => (await blocked.waiting()) === 1, 'the list waited behind the lock')
    const reason = new Error('the grid moved on')
    controller.abort(reason)
    expect(await pending).toBe(reason)
    await until(async () => (await blocked.waiting()) === 0, 'the list stopped waiting while the lock was held')
    await release(blocked)
    expect(await listOn(lists, AbortSignal.timeout(WITHIN))).toEqual(expected)
    expect((await backendOf('list-limits-abort')).pid).toBe(pid)
  })

  // A page asked for by a request already gone is the work this removes. The
  // list before it shows that the hop counts this client.
  test('sends nothing when it had given up already', async () => {
    const lists = client('list-limits-already')
    const before = hop.countRoundTrips()
    await listOn(lists)
    expect(before()).toBeGreaterThan(0)
    const trips = hop.countRoundTrips()
    const reason = new Error('gone before it was asked')
    expect(await failure(listOn(lists, AbortSignal.abort(reason)))).toBe(reason)
    expect(trips()).toBe(0)
  })

  // PostgreSQL stops whatever a backend runs when a cancel arrives, so one
  // sent on a client that also writes could stop a write, which 0015 never
  // runs twice. Handed no client for lists, the adapter must send none: the
  // caller is answered at once, the statement still waits, and the write
  // after it on that connection is made.
  test('is never cancelled on a client that also writes', async () => {
    const records = client('list-limits-shared')
    const blocked = await block()
    const controller = new AbortController()
    const pending = failure(createPostgresRecords(records).list(page, controller.signal))
    await until(async () => (await blocked.waiting()) === 1, 'the list waited behind the lock')
    const { since } = await backendOf('list-limits-shared')
    const reason = new Error('the grid moved on')
    controller.abort(reason)
    expect(await pending).toBe(reason)
    // Past the 250 ms after which `sql/cancel.ts` sends another: a cancel would have arrived by now.
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await blocked.waiting()).toBe(1)
    expect((await backendOf('list-limits-shared')).since).toBe(since)
    const write = records`update sales.customer set name = name where tenant_id = 1 and customer_no = 1001`
    await release(blocked)
    expect((await write).count).toBe(1)
  })
})

describe("a list stopped by another list's late cancel", () => {
  // A cancel that crosses its statement's answer stops the next list on the
  // backend. Answered as a failure, a person's page would say the database
  // was unavailable because somebody else had typed on.
  test('runs once more, and answers its page', async () => {
    const lists = client('list-limits-late')
    const expected = await listOn(lists)
    const blocked = await block()
    const pending = listOn(lists)
    await until(async () => (await blocked.waiting()) === 1, 'the list waited behind the lock')
    const { pid, since } = await backendOf('list-limits-late')
    await owner`select pg_catalog.pg_cancel_backend(${pid})`
    await until(async () => (await blocked.waiting()) === 1 && (await backendOf('list-limits-late')).since !== since, 'the list ran once more')
    await release(blocked)
    expect(await pending).toEqual(expected)
  })
})

/*
 * On a connection whose isolation is not READ COMMITTED, a page is asked
 * again in a transaction behind the table's lock (0041), and that is where
 * these cases stop it. The first statement reads the table too, so the lock
 * must be taken between the two: the hop holds each answer back, and the
 * table is locked once PostgreSQL has finished the first statement and
 * before the adapter has heard so.
 */
describe('a page asked again behind the lock', () => {
  const REPEATABLE = { default_transaction_isolation: 'repeatable read' }
  /** Long enough to lock a table in, on a loaded runner; chosen, not measured. */
  const HELD = 1_000

  async function atTheLock(application: string, lists: Sql, signal: StatementSignal): Promise<{ blocked: BlockedTable; pending: Promise<ListOutcome> }> {
    const before = (await backendOf(application)).since
    hop.delayAnswers(HELD)
    const pending = listOn(lists, signal)
    // A case that fails before it awaits the list reports that failure, not an unhandled one.
    pending.catch(() => undefined)
    await until(async () => {
      const { state, since, query } = await backendOf(application)
      // By its first word: the view keeps a statement's first 1024 bytes, and the page's own words come past them.
      return state === 'idle' && since !== before && query.startsWith('select')
    }, 'the first statement had finished in the database')
    const blocked = await block()
    await until(async () => (await blocked.waiting()) === 1, 'the list waited for the table')
    expect((await backendOf(application)).query).toMatch(/^lock table/)
    hop.delayAnswers(0)
    return { blocked, pending }
  }

  // Given up on there, the backend must neither wait on nor sit in the
  // transaction it began: idle in a transaction, it would keep its snapshot,
  // and hold vacuum back, until the pool closed it.
  test('stops, and its connection is in no transaction', async () => {
    const application = 'list-limits-locked'
    const lists = client(application, REPEATABLE)
    const expected = await listOn(lists)
    const controller = new AbortController()
    const { blocked, pending } = await atTheLock(application, lists, controller.signal)
    const reason = new Error('the grid moved on')
    controller.abort(reason)
    expect(await failure(pending)).toBe(reason)
    await until(async () => (await blocked.waiting()) === 0, 'the list stopped waiting while the lock was held')
    await until(async () => (await backendOf(application)).state === 'idle', 'its connection left the transaction')
    await release(blocked)
    expect(await listOn(lists, AbortSignal.timeout(WITHIN))).toEqual(expected)
  })

  // A statement alone cannot run again in a transaction its failure ended:
  // run so, the page would be refused with 25P02, for another list's cancel.
  test("runs its whole transaction once more after another's cancel", async () => {
    const application = 'list-limits-locked-late'
    const lists = client(application, REPEATABLE)
    const expected = await listOn(lists)
    const { blocked, pending } = await atTheLock(application, lists, NEVER_STOPPED)
    const { pid, since } = await backendOf(application)
    await owner`select pg_catalog.pg_cancel_backend(${pid})`
    await until(async () => (await blocked.waiting()) === 1 && (await backendOf(application)).since !== since, 'the list waited for the table once more')
    await release(blocked)
    expect(await pending).toEqual(expected)
  })
})

/*
 * A count (0236) runs where a list does and stops as one: a filter few rows
 * match has it read on for its number, and its deadline is the caller's.
 */
describe('a count whose caller gives up', () => {
  // Left running, a count past its deadline would keep reading for a number
  // nobody is told, on a connection the next page needs. The count after it,
  // on the same backend, shows that the cancel cost no connection.
  test('stops in the database, rejects with exactly the reason, and leaves its connection to the next', async () => {
    const lists = client('list-limits-count')
    const expected = await countOn(lists)
    expect(expected).toMatchObject({ ok: true })
    const { pid } = await backendOf('list-limits-count')
    const blocked = await block()
    const controller = new AbortController()
    const pending = failure(countOn(lists, controller.signal))
    await until(async () => (await blocked.waiting()) === 1, 'the count waited behind the lock')
    const reason = new Error('the deadline passed')
    controller.abort(reason)
    expect(await pending).toBe(reason)
    await until(async () => (await blocked.waiting()) === 0, 'the count stopped waiting while the lock was held')
    await release(blocked)
    expect(await countOn(lists, AbortSignal.timeout(WITHIN))).toEqual(expected)
    expect((await backendOf('list-limits-count')).pid).toBe(pid)
    const trips = hop.countRoundTrips()
    expect(await failure(countOn(lists, AbortSignal.abort(reason)))).toBe(reason)
    expect(trips()).toBe(0)
  })

  // Under REPEATABLE READ a description can be older than the rows it is
  // read beside (0041), so the count is taken again behind the table's lock,
  // as a page is: decided over the first, a column changed meanwhile would
  // be counted by the filter of the form as it was.
  test('is taken again behind the lock under REPEATABLE READ, and answers the same', async () => {
    const application = 'list-limits-count-locked'
    const lists = client(application, { default_transaction_isolation: 'repeatable read' })
    const answer = await countOn(lists)
    const committed = await countOn(client('list-limits-count-committed'))
    if (!answer.ok || !committed.ok) throw new Error('expected both to count')
    expect(answer.count).toBe(committed.count)
    // The transaction's last word, where a count asked once would have been its own last statement.
    expect((await backendOf(application)).query).toMatch(/^commit/i)
  })
})
