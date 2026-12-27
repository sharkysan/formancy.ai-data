import type { DataClient, LookupRow, LookupSource } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { forgetNames, namesOf, readNamed, WAITS_MS } from './names.js'

/*
 * What a form's lookups are called (0232), with the server's answers made
 * here: which names are asked for, how often and how long they are waited
 * for is this file's rule and no database's. That a record opened from a
 * list is drawn with its names is the browser gate's to see
 * (scripts/browser/everyday.mjs).
 */

const FORM = {
  model: {
    fields: [
      { key: 'customer', type: 'select', optionsSource: 'customers' },
      { key: 'billed', type: 'select', optionsSource: 'customers' },
      { key: 'clerk', type: 'select', optionsSource: 'staff' },
      { key: 'notes', type: 'text' },
    ],
  },
} as unknown as FormSchema

const MUSTER: LookupRow = { token: 'k1:1,1001', label: 'Muster AG' }
const OTTO: LookupRow = { token: 'k1:14', label: 'Otto' }

/** A server that names what it is asked for among `rows`, each request noted, answered once `gate` is open. */
function server(rows: readonly LookupRow[], gate: Promise<void> = Promise.resolve()) {
  const asked: Array<{ source: string; operation: string; tokens: readonly string[] }> = []
  const answers = { customer: MUSTER.token, billed: MUSTER.token, clerk: OTTO.token, notes: 'k1:7' }
  const client = {
    read: () => Promise.resolve({ ok: true, value: { record: 'k1:38', version: 'v', answers } }),
    resolve: async (_form: string, source: string, { operation, tokens }: { operation: string; tokens: readonly string[] }) => {
      asked.push({ source, operation, tokens })
      await gate
      return { ok: true, value: rows.filter((row) => tokens.includes(row.token)) }
    },
  } as unknown as DataClient
  return { client, asked, answers }
}

/** A renderer's source of `customers`, as `lookupSources` makes one, each request noted. */
function source(rows: readonly LookupRow[] | Error) {
  const asked: string[][] = []
  const given: LookupSource = {
    maxRows: 50,
    resolve: (request) => {
      asked.push([request.kind, ...request.values])
      if (rows instanceof Error) return Promise.reject(rows)
      const options = rows.map((row) => ({ value: row.token, label: row.label }))
      return Promise.resolve(request.kind === 'search' ? { options, more: false, withheld: 0 } : options.filter(({ value }) => request.values.includes(value)))
    },
  }
  return { given, asked }
}

/** `given` as the renderers of one of `formId`'s records have it: over what the page has heard. */
function over(client: DataClient, given: LookupSource, formId = 'orders'): LookupSource {
  const { customers } = namesOf(client, formId).over({ customers: given })
  if (customers === undefined) throw new Error('no source of customers')
  return customers
}

const labels = (values: readonly string[], signal = new AbortController().signal) => ({
  kind: 'labels' as const,
  query: '',
  values,
  answers: {},
  limit: values.length,
  signal,
})

afterEach(() => vi.useRealTimers())

describe('a record read', () => {
  // A form drawn before its names came shows the tokens for as long as they
  // take: `k1:1,1001` where the list beside it says Muster AG.
  test('is given once the records in its lookups are named, each source asked once', async () => {
    const { client, asked } = server([MUSTER, OTTO])
    const read = await readNamed(client, 'orders', FORM, 'k1:38')
    expect(read.ok && read.value.record).toBe('k1:38')
    expect(asked).toEqual([
      { source: 'customers', operation: 'read', tokens: [MUSTER.token] },
      { source: 'staff', operation: 'read', tokens: [OTTO.token] },
    ])
    const { given, asked: again } = source([])
    expect(await over(client, given).resolve(labels([MUSTER.token]))).toEqual([{ value: MUSTER.token, label: 'Muster AG' }])
    expect(again).toEqual([])
  })

  // The list had named them, so opening a row of it waited for a request
  // that could only say the same.
  test('waits for nothing the list has named', async () => {
    const { client, asked } = server([])
    namesOf(client, 'orders').heard('customers', [MUSTER])
    namesOf(client, 'orders').heard('staff', [OTTO])
    await readNamed(client, 'orders', FORM, 'k1:38')
    expect(asked).toEqual([])
  })

  // A lookup whose list is slow would keep a record nobody has trouble
  // reading from the person who pressed it.
  test('waits for a name no longer than a second', async () => {
    vi.useFakeTimers()
    const { client } = server([MUSTER], new Promise(() => undefined))
    const opened = vi.fn()
    void readNamed(client, 'orders', FORM, 'k1:38').then(opened)
    await vi.advanceTimersByTimeAsync(WAITS_MS - 1)
    expect(opened).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(opened).toHaveBeenCalledOnce()
  })
})

describe('a stored value a renderer asks the name of', () => {
  // Both renderers draw every record, and each asked for the same names.
  test('is asked for once, however many renderers ask', async () => {
    const { given, asked } = source([MUSTER])
    const customers = over(server([]).client, given)
    const both = await Promise.all([customers.resolve(labels([MUSTER.token])), customers.resolve(labels([MUSTER.token]))])
    expect(both).toEqual([[{ value: MUSTER.token, label: 'Muster AG' }], [{ value: MUSTER.token, label: 'Muster AG' }]])
    expect(asked).toEqual([['labels', MUSTER.token]])
  })

  // The renderer that was asking is taken off the page: the other is left
  // with a request nobody answers, and says the key for good.
  test('is asked for again by the other renderer where the first took its request back', async () => {
    const first = new AbortController()
    let left = 0
    const given: LookupSource = {
      maxRows: 50,
      resolve: ({ signal }) =>
        left++ === 0
          ? new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('taken back', 'AbortError'))))
          : Promise.resolve([{ value: MUSTER.token, label: 'Muster AG' }]),
    }
    const customers = over(server([]).client, given)
    const taken = customers.resolve(labels([MUSTER.token], first.signal))
    const other = customers.resolve(labels([MUSTER.token]))
    first.abort()
    await expect(taken).rejects.toThrow('taken back')
    expect(await other).toEqual([{ value: MUSTER.token, label: 'Muster AG' }])
  })

  // A record this person may not see has no name, and a list that did not
  // answer gives none: the box said the token, `k1:1,1001`, for as long as
  // the form was open.
  test.each([['the server names no such record', []] as const, ['the list did not answer', new Error('503')] as const])(
    'is said by its key where %s',
    async (_, rows) => {
      const { given } = source(rows)
      const customers = over(server([]).client, given)
      expect(await customers.resolve(labels([MUSTER.token]))).toEqual([{ value: MUSTER.token, label: '1, 1001' }])
    },
  )

  // The box a record is picked in showed its name a moment before.
  test('is not asked for where a search has just named it', async () => {
    const { given, asked } = source([MUSTER])
    const customers = over(server([]).client, given)
    await customers.resolve({ ...labels([]), kind: 'search', query: 'Mus' })
    expect(await customers.resolve(labels([MUSTER.token]))).toEqual([{ value: MUSTER.token, label: 'Muster AG' }])
    expect(asked).toEqual([['search']])
  })
})

// A customer renamed under an order, and the next order opened still under
// the old name; and one sign-in's names told to the next.
test('names are forgotten after a save, and are never another client’s or another form’s', async () => {
  const { client } = server([])
  namesOf(client, 'orders').heard('customers', [MUSTER])
  const unheard = [{ value: MUSTER.token, label: '1, 1001' }]
  const ask = async (of: DataClient, form: string) => over(of, source([]).given, form).resolve(labels([MUSTER.token]))
  expect(await ask(client, 'lines')).toEqual(unheard)
  expect(await ask(server([]).client, 'orders')).toEqual(unheard)
  expect(await ask(client, 'orders')).toEqual([{ value: MUSTER.token, label: 'Muster AG' }])
  forgetNames(client)
  expect(await ask(client, 'orders')).toEqual(unheard)
})
