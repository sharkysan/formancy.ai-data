import { describe, expect, test } from 'vitest'
import type {
  CheckLinesOutcome,
  CreateLinesOutcome,
  LineCheck,
  LineReconciliation,
  LinesBody,
  Reconciliation,
  UnknownLines,
  UnknownWrite,
} from '@formancy/data-client'
import { createLinesRunner } from './lines-run.js'
import type { LinesClient } from './lines-run.js'
import { checkAnswer, createAnswer, DEFAULT_MAP, lineNumbers, lost, ORDERS } from './test-lines.js'

/*
 * The run of a CSV file's lines as the page drives it (0185): what the
 * states name (lines-flow.ts), sent through the client's calls, injected
 * here, so each request is one the test answers when it chooses. It holds
 * what no state alone can: that one request is out at a time whatever the
 * person presses, that Stop waits for the page out, that an answer to a
 * run the person left is never read, and that the grid is read again once
 * when the creates end. data-client's lines.test.ts holds the calls
 * themselves -- a write id new for every `createLines` -- and the page's
 * suites hold all of it against the real server on both engines.
 */

type Call =
  | { route: 'check'; page: LinesBody; answer: (outcome: CheckLinesOutcome) => void }
  | { route: 'create'; page: LinesBody; answer: (outcome: CreateLinesOutcome) => void }
  | {
      route: 'reconcile-lines'
      unknown: UnknownLines
      checks: readonly LineCheck[]
      answer: (found: Array<{ line: number; reconciliation: LineReconciliation }>) => void
    }
  | { route: 'reconcile'; unknown: UnknownWrite; answer: (found: Reconciliation) => void }

/** A client whose every call waits for the test to answer it, counting the most out at once. */
function fake() {
  const calls: Call[] = []
  let out = 0
  let most = 0
  const wait = <T>(push: (answer: (value: T) => void) => void): Promise<T> => {
    out += 1
    most = Math.max(most, out)
    return new Promise<T>((resolve) =>
      push((value) => {
        out -= 1
        resolve(value)
      }),
    )
  }
  const client: LinesClient = {
    checkLines: (_formId, page) => wait((answer) => calls.push({ route: 'check', page, answer })),
    createLines: (_formId, page) => wait((answer) => calls.push({ route: 'create', page, answer })),
    reconcileLines: (_formId, unknown, checks = []) => wait((answer) => calls.push({ route: 'reconcile-lines', unknown, checks, answer })),
    reconcile: (_formId, unknown) => wait((answer) => calls.push({ route: 'reconcile', unknown, answer })),
  }
  return { client, calls, most: () => most, out: () => out }
}

/** The tasks queued so far run, and those they queue: a file read, the client's answers heard and the next request sent. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** A file of orders.csv's `n` lines, as the person's browser hands it over. */
const ordersCsv = (n: number): Blob =>
  new Blob([['Customer (key),Amount', ...Array.from({ length: n }, (_, index) => `k1:${String(index + 1)},${String(index + 1)}.50`)].join('\r\n')])

/** The last call the client was asked, which the test answers. */
function last<R extends Call['route']>(calls: readonly Call[], route: R): Extract<Call, { route: R }> {
  const call = calls.at(-1)
  if (call?.route !== route) throw new Error(`Expected ${route}, the last call was ${String(call?.route)}.`)
  return call as Extract<Call, { route: R }>
}

/** A runner over `n` lines, read and its columns answered as the export's, the check's first page out. */
async function checking(n: number) {
  const client = fake()
  let created = 0
  const runner = createLinesRunner({ client: client.client, formId: 'pg-order', definition: ORDERS, onCreated: () => (created += 1) })
  runner.open()
  runner.choose(ordersCsv(n), 'orders.csv')
  await settle()
  const probe = last(client.calls, 'check')
  probe.answer(checkAnswer(probe.page))
  await settle()
  return { ...client, runner, reloads: () => created }
}

/** Every page of the check answered, then Create them. */
async function creating(n: number, refused: readonly number[] = []) {
  const run = await checking(n)
  while (run.runner.now().state === 'checking') {
    const page = last(run.calls, 'check')
    page.answer(checkAnswer(page.page, refused))
    await settle()
  }
  run.runner.create()
  await settle()
  return run
}

describe('a run, end to end', () => {
  // One request out at a time from the file's columns to the last create,
  // each page carrying the run's map; each line created by one call --
  // and so under one write id -- and never by two; the lines the check
  // refused never sent; and the grid read again once, when the creates
  // end, not once a page.
  test('one request at a time, each line created by one call, the grid read again once', async () => {
    const run = await creating(120, [7])
    const created: number[] = []
    while (run.runner.now().state === 'creating') {
      const page = last(run.calls, 'create')
      expect(page.page.map).toEqual(DEFAULT_MAP)
      created.push(...lineNumbers(page.page))
      page.answer(createAnswer(page.page))
      await settle()
    }
    expect(run.runner.now()).toMatchObject({ state: 'done' })
    expect(run.most()).toBe(1)
    expect(new Set(created).size).toBe(created.length)
    expect(created).toHaveLength(119)
    expect(created).not.toContain(7)
    expect(run.calls.filter((call) => call.route === 'create')).toHaveLength(3)
    expect(run.reloads()).toBe(1)
  })
})

describe('Stop and Continue', () => {
  // Stop waits for the page out, reads its answer and sends nothing more;
  // Continue sends the lines not sent and no line created before.
  test('Stop waits for the page out; Continue sends only the lines not sent', async () => {
    const run = await creating(120)
    const first = last(run.calls, 'create')
    run.runner.stop()
    expect(run.runner.work()).toBe('creating')
    first.answer(createAnswer(first.page))
    await settle()
    expect(run.runner.now()).toMatchObject({ state: 'stopped' })
    expect(run.calls.filter((call) => call.route === 'create')).toHaveLength(1)
    expect(run.reloads()).toBe(1)
    run.runner.resume()
    await settle()
    const next = last(run.calls, 'create')
    expect(lineNumbers(next.page)[0]).toBe(52)
    expect(lineNumbers(next.page).some((line) => lineNumbers(first.page).includes(line))).toBe(false)
  })

  // A page refused whole stops the run as Stop does: nothing more sent
  // until Continue, which sends that page's lines again in a new call.
  test.each([401, 403, 409, 429, 503])('a page refused %i stops the run until Continue sends its lines again', async (status) => {
    const run = await creating(60)
    const first = last(run.calls, 'create')
    first.answer({ ok: false, status, code: `http-${String(status)}`, message: 'No.' })
    await settle()
    expect(run.runner.now()).toMatchObject({ state: 'stopped', refusal: 'No.' })
    expect(run.out()).toBe(0)
    run.runner.resume()
    await settle()
    expect(lineNumbers(last(run.calls, 'create').page)).toEqual(lineNumbers(first.page))
    expect(run.calls.filter((call) => call.route === 'create')).toHaveLength(2)
  })
})

describe('a lost answer', () => {
  // A lost page stops the run; Check them asks data-client's
  // reconcileLines for that page as sent, with the tokens its check named,
  // once however often it is pressed; and the grid is read again when the
  // check finds a line created.
  test('Check them asks reconcileLines once, and the grid is read again for what it found', async () => {
    const run = await creating(3)
    const page = last(run.calls, 'create')
    page.answer(lost(page.page))
    await settle()
    expect(run.runner.now()).toMatchObject({ state: 'in-doubt' })
    expect(run.reloads()).toBe(0)
    run.runner.checkDoubt()
    run.runner.checkDoubt()
    await settle()
    const asked = last(run.calls, 'reconcile-lines')
    expect(run.calls.filter((call) => call.route === 'reconcile-lines')).toHaveLength(1)
    expect(asked.unknown.page).toBe(page.page)
    expect(asked.checks.map((check) => check.line)).toEqual([2, 3, 4])
    asked.answer(
      lineNumbers(page.page).map((line) => ({
        line,
        reconciliation: { ok: true, state: 'kept', outcome: { ok: true, value: { record: `k1:${String(line)}`, version: '1', answers: {} } } },
      })),
    )
    await settle()
    expect(run.runner.now()).toMatchObject({ state: 'done' })
    expect(run.reloads()).toBe(1)
  })

  // A line answered unknown in a page that arrived is read alone, as a
  // lost create (`reconcile`): the page's kept answer would say no more.
  // A record found with its key may be the one it created, so the grid is
  // read again to show it; none found, and nothing is read.
  test.each([
    ['present', 1],
    ['absent', 0],
  ] as const)('a line answered unknown is read alone through reconcile; found %s, the grid read again %i times', async (state, reloads) => {
    const run = await creating(1)
    const page = last(run.calls, 'create')
    const unknown: UnknownWrite = {
      ok: false,
      status: 502,
      code: 'unknown-outcome',
      message: 'It may have been saved.',
      operation: 'create',
      record: 'k1:9',
      version: null,
      origin: 'database',
    }
    page.answer({ ok: true, value: [{ line: 2, outcome: unknown }] })
    await settle()
    run.runner.checkDoubt()
    await settle()
    const asked = last(run.calls, 'reconcile')
    expect(asked.unknown).toBe(unknown)
    asked.answer(state === 'present' ? { ok: true, state, current: { record: 'k1:9', version: '1', answers: {} } } : { ok: true, state })
    await settle()
    expect(run.runner.now()).toMatchObject({ state: 'done' })
    expect(run.reloads()).toBe(reloads)
  })
})

describe('leaving a run', () => {
  // Do not import while a check page is out closes the region at once; the
  // page's answer is never read, and a new file's columns are asked only
  // once it has come back, so two requests are never out together.
  test('closed with a check out, its answer is never read, and the next run waits for it', async () => {
    const run = await checking(120)
    const old = last(run.calls, 'check')
    expect(run.runner.close()).toBe(true)
    expect(run.runner.now()).toEqual({ state: 'closed' })
    run.runner.open()
    run.runner.choose(ordersCsv(2), 'more.csv')
    await settle()
    expect(last(run.calls, 'check')).toBe(old)
    old.answer(checkAnswer(old.page))
    await settle()
    expect(run.most()).toBe(1)
    const probe = last(run.calls, 'check')
    expect(probe).not.toBe(old)
    expect(lineNumbers(probe.page)).toEqual([2])
    expect(run.runner.now()).toMatchObject({ state: 'reading', name: 'more.csv' })
  })

  // The input stays while a file is read and its columns asked, so a
  // second file chosen then starts again with it: the first's columns'
  // answer is never read, and the second's are asked only once it has come
  // back, so two requests are never out together. Ignored, the second
  // file would be dropped and the first one's run go on (watched failing
  // that way: the run reading "first.csv" where "second.csv" was
  // expected).
  test('a file chosen while another is read starts again with it, the first one’s answer never read', async () => {
    const client = fake()
    const runner = createLinesRunner({ client: client.client, formId: 'pg-order', definition: ORDERS })
    runner.open()
    runner.choose(ordersCsv(3), 'first.csv')
    await settle()
    const old = last(client.calls, 'check')
    runner.choose(ordersCsv(2), 'second.csv')
    expect(runner.now()).toMatchObject({ state: 'reading', name: 'second.csv' })
    await settle()
    expect(last(client.calls, 'check')).toBe(old)
    old.answer(checkAnswer(old.page))
    await settle()
    expect(client.most()).toBe(1)
    const probe = last(client.calls, 'check')
    expect(probe).not.toBe(old)
    probe.answer(checkAnswer(probe.page))
    await settle()
    const run = runner.now()
    expect(run).toMatchObject({ state: 'checking', file: { name: 'second.csv' } })
    expect(run.state === 'checking' ? run.sendable.map(({ line }) => line) : []).toEqual([2, 3])
  })

  // A page of creates out is the records grid's work: Do not import does
  // not close it; leaving anyway, through the guard, drops the run and
  // leaves the page out to finish unread.
  test('a page of creates out keeps the region open, and a discard leaves it to finish unread', async () => {
    const run = await creating(3)
    expect(run.runner.close()).toBe(false)
    run.runner.discard()
    expect(run.runner.now()).toEqual({ state: 'closed' })
    expect(run.runner.work()).toBeNull()
    const page = last(run.calls, 'create')
    page.answer(createAnswer(page.page))
    await settle()
    expect(run.runner.now()).toEqual({ state: 'closed' })
    expect(run.reloads()).toBe(0)
  })

  // Change the columns while a page of the check is out goes back to the
  // step at once; the next check waits for that page, whose answer is not
  // read: its lines were checked with the map the person left.
  test('Change the columns with a page out: its answer is not read, and the next check waits for it', async () => {
    const run = await checking(120)
    const old = last(run.calls, 'check')
    run.runner.changeColumns()
    expect(run.runner.now()).toMatchObject({ state: 'mapping' })
    run.runner.pick(1, '')
    run.runner.check()
    await settle()
    expect(last(run.calls, 'check')).toBe(old)
    old.answer(checkAnswer(old.page))
    await settle()
    const fresh = last(run.calls, 'check')
    expect(fresh).not.toBe(old)
    expect(fresh.page.map).toEqual([DEFAULT_MAP[0], null])
    expect(run.runner.now()).toMatchObject({ state: 'checking', checks: new Map() })
  })
})

describe('the store the page reads', () => {
  // The page re-renders from `subscribe` and reads `now`: told of every
  // state, and of none once it has unsubscribed.
  test('tells every listener of each new state until it unsubscribes', async () => {
    const run = await checking(3)
    const states: string[] = []
    const stop = run.runner.subscribe(() => states.push(run.runner.now().state))
    run.runner.stop()
    const page = last(run.calls, 'check')
    page.answer(checkAnswer(page.page))
    await settle()
    stop()
    run.runner.close()
    expect(states).toEqual(['checking', 'preview'])
  })
})
