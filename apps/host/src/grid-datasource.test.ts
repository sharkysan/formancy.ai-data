import { afterEach, describe, expect, test } from 'vitest'
import type { IGetRowsParams } from 'ag-grid-community'
import { answered, CANNOT_OPEN, cellText, columnsOf, createDatasource, listQuery, loading, rowsOf, sortOfModel } from './grid-datasource.js'
import type { DatasourceHooks, GridColumn, GridRow, ListClient } from './grid-datasource.js'
import { speak } from './language.js'
import { COUNT_BOUND } from '@formancy/data-client'
import type { Outcome, PublishedForm, RecordList, RecordListQuery } from '@formancy/data-client'

/*
 * What a grid asks the runtime plane for, and what its status line says
 * about the answer (0047): derived from the page's numbers -- where the page
 * starts, how many rows came, whether more follow -- never typed per state,
 * so "Rows 51-100" cannot say one thing while the grid shows another.
 */

describe('what a cell shows', () => {
  const row: GridRow = { id: 'k1:1', record: 'k1:1', version: '1', answers: { customer: 'k1:1,7', notes: 'k1:1,7' }, labels: {} }
  const customer: GridColumn = { key: 'customer', label: 'Customer', sortable: false, source: 'order.customer' }

  // Until its label is read, or where the person may not read it, a
  // lookup's cell calls its record by the key, never by the token (0218);
  // and text somebody typed is never read as one, whatever it looks like.
  test("a lookup's label, or its record's key where there is none; text as it is", () => {
    expect(cellText({ ...row, labels: { customer: 'Muster AG' } }, customer)).toBe('Muster AG')
    expect(cellText(row, customer)).toBe('1, 7')
    expect(cellText(row, { key: 'notes', label: 'Notes', sortable: true, source: null })).toBe('k1:1,7')
  })

  // A form in a further language names what a column is chosen from (0242),
  // and the record's form beside the list says "bestellt": a list that says
  // "placed" of the same order is the half page nobody is to be offered
  // (0244). A value the form has no word for is as it is stored, and a form
  // as published has one for none.
  test('what a column is chosen from, in the form’s words for it', () => {
    const chosen = (options: Array<{ value: string; label: string }>): GridColumn | undefined =>
      columnsOf(
        { readable: ['status'], list: null, form: { model: { fields: [{ key: 'status', type: 'select', label: 'Status', options }] } } } as never,
        null,
      )[0]
    const german = chosen([
      { value: 'placed', label: 'bestellt' },
      { value: 'draft', label: 'Entwurf' },
    ]) as GridColumn
    const cell = (status: unknown, column: GridColumn): string => cellText({ ...row, answers: { status } }, column)
    expect([cell('placed', german), cell('on_hold', german), cell(null, german)]).toEqual(['bestellt', 'on_hold', ''])
    expect(chosen([{ value: 'placed', label: 'placed' }])).toEqual({ key: 'status', label: 'Status', sortable: false, source: null })
  })
})

describe('what a cell shows of a day and an amount', () => {
  const offers = [
    { field: 'ordered', input: 'date', days: null },
    { field: 'placed_at', input: 'date', days: 'utc' },
    { field: 'called_at', input: 'date', days: 'wall' },
    { field: 'amount', input: 'decimal', days: null },
    { field: 'number', input: 'integer', days: null },
    { field: 'notes', input: 'text', days: null },
  ]
  const model = { fields: [...offers.map(({ field }) => ({ key: field, type: 'text', label: field })), { key: 'margin', type: 'text', label: 'Margin' }] }
  const columns = columnsOf({ readable: model.fields.map(({ key }) => key), list: { filterable: offers }, form: { model } } as never, null)
  const said = (answers: Record<string, unknown>): Record<string, string> =>
    Object.fromEntries(columns.map((column) => [column.key, cellText({ id: 'k1:1', record: 'k1:1', version: '1', answers, labels: {} }, column)]))
  afterEach(() => speak('en', ['en-US']))

  // "2025-05-19" and "4401.5000" stood in a German list beside a form that said 19.05.2025 (0245).
  // What a column holds is the server's word (0104), never guessed from the value: a note that
  // reads like a day stays as somebody typed it, and an order's number is no amount.
  test('the region’s, by what the server says the column holds', () => {
    speak('de', ['de-CH'])
    const answers = { ordered: '2025-05-19', placed_at: '2025-05-19T08:30:00Z', called_at: '2025-05-19T08:30:00', amount: '4401.5000', number: 10422 }
    expect(said({ ...answers, notes: '2025-05-19', margin: '4401.5000' })).toEqual({
      ordered: '19.05.2025',
      placed_at: '19.05.2025, 08:30 UTC',
      called_at: '19.05.2025, 08:30',
      amount: expect.stringMatching(/^4['’]401\.50$/) as string,
      number: '10422',
      notes: '2025-05-19',
      margin: '4401.5000',
    })
    expect(said({ ordered: null })).toMatchObject({ ordered: '', amount: '' })
  })
})

describe('the status line', () => {
  // A page, the last page, and a page some of whose rows have no token.
  test('says the range shown and whether more follow', () => {
    expect(answered({ start: 0, count: 50, hasMore: true, search: '', untokened: 0, canCreate: true })).toEqual({
      text: 'Rows 1–50; more follow.',
      help: null,
      clear: false,
    })
    expect(answered({ start: 50, count: 23, hasMore: false, search: '', untokened: 0, canCreate: true }).text).toBe('Rows 51–73.')
    expect(answered({ start: 0, count: 5, hasMore: false, search: '', untokened: 1, canCreate: true }).text).toBe('Rows 1–5. 1 of these rows cannot be opened.')
  })

  // How many rows the list holds takes the place of "more follow" once it
  // is known (0237): exact, or more than was counted. A list all on one
  // page has said its number already, and a page past what was counted is
  // of no number that would tell anything.
  test('says of how many rows the page is, where that is known', () => {
    const page = { search: '', untokened: 0, canCreate: true }
    const said = (start: number, count: number, hasMore: boolean, total: { count: number; more: boolean } | null) =>
      answered({ ...page, start, count, hasMore, total }).text
    expect([
      said(0, 50, true, { count: 1240, more: false }),
      said(1200, 40, false, { count: 1240, more: false }),
      said(0, 34, false, { count: 34, more: false }),
      said(9950, 50, true, { count: 10_000, more: true }),
      said(10_000, 50, true, { count: 10_000, more: true }),
      said(50, 50, true, null),
    ]).toEqual([
      'Rows 1–50 of 1,240.',
      'Rows 1,201–1,240 of 1,240.',
      'Rows 1–34.',
      'Rows 9,951–10,000 of more than 10,000.',
      'Rows 10,001–10,050; more follow.',
      'Rows 51–100; more follow.',
    ])
    expect(answered({ ...page, start: 0, count: 50, hasMore: true, total: { count: 88, more: false }, filtered: ['Status'], noun: 'Order' }).text).toBe(
      'Order rows 1–50 of 88. Filtered by Status.',
    )
  })

  // Nothing at all, and nothing that matches: the second echoes what was
  // searched for and offers to clear it, so "No records." never reads as
  // an empty table when it is an empty search.
  test('tells no records from no match', () => {
    expect(answered({ start: 0, count: 0, hasMore: false, search: '', untokened: 0, canCreate: true })).toEqual({
      text: 'No records.',
      help: 'New record starts the first one.',
      clear: false,
    })
    expect(answered({ start: 0, count: 0, hasMore: false, search: '', untokened: 0, canCreate: false }).help).toBeNull()
    expect(answered({ start: 0, count: 0, hasMore: false, search: ' Zug ', untokened: 0, canCreate: true })).toEqual({
      text: 'No records match “Zug”.',
      help: null,
      clear: true,
    })
  })

  // A child grid's sentences name it, so a screen reader hears whose rows.
  test("names a child's rows", () => {
    expect(answered({ start: 0, count: 5, hasMore: false, search: '', untokened: 0, canCreate: true, noun: 'Order line' }).text).toBe('Order line rows 1–5.')
    expect(answered({ start: 0, count: 0, hasMore: false, search: '', untokened: 0, canCreate: true, noun: 'Order line' })).toEqual({
      text: 'No Order line rows.',
      help: 'New Order line starts the first one.',
      clear: false,
    })
    expect(loading(50, 50, 'Order line')).toBe('Loading Order line rows 51–100.')
    expect(loading(0, 50)).toBe('Loading rows 1–50.')
  })

  // A filtered list says so, naming the fields the filter is on, after the
  // range and before the rows that cannot be opened; and a filtered list
  // nothing matches names what narrowed it -- the filter, or the search and
  // the filter -- so it never reads as an empty table, and offers to clear
  // the search only where there is one (watched failing with the filter
  // left out of the sentence: "Rows 1–3." for a filtered page, and "No
  // records." for an empty one).
  test('says the filter is on, and by which fields', () => {
    const filtered = ['Notes', 'Amount']
    expect(answered({ start: 0, count: 3, hasMore: false, search: '', filtered, untokened: 1, canCreate: true }).text).toBe(
      'Rows 1–3. Filtered by Notes and Amount. 1 of these rows cannot be opened.',
    )
    expect(answered({ start: 50, count: 50, hasMore: true, search: '', filtered: ['Order date'], untokened: 0, canCreate: true }).text).toBe(
      'Rows 51–100; more follow. Filtered by Order date.',
    )
    expect(answered({ start: 0, count: 0, hasMore: false, search: '', filtered, untokened: 0, canCreate: true })).toEqual({
      text: 'No records match the filter on Notes and Amount.',
      help: null,
      clear: false,
    })
    expect(answered({ start: 0, count: 0, hasMore: false, search: 'Zug', filtered, untokened: 0, canCreate: true })).toEqual({
      text: 'No records match “Zug” and the filter on Notes and Amount.',
      help: null,
      clear: true,
    })
    expect(answered({ start: 0, count: 0, hasMore: false, search: '', filtered: ['Carrier'], untokened: 0, canCreate: true, noun: 'Delivery' })).toEqual({
      text: 'No Delivery rows match the filter on Carrier.',
      help: null,
      clear: false,
    })
    expect(answered({ start: 0, count: 2, hasMore: false, search: '', filtered: [], untokened: 0, canCreate: true }).text).toBe('Rows 1–2.')
  })

  // A row whose key does not fit in a token cannot be opened; said in the
  // page's words, a click on it would otherwise do nothing a person can hear.
  test('says why a row without a token does not open', () => {
    expect(CANNOT_OPEN).toBe('This row cannot be opened: its key does not fit in a record token.')
  })
})

describe('what a grid asks for', () => {
  // The grid's block becomes the route's: the cursor it continues after
  // (0108) and its size the limit; the sort is the section's, which the headers show
  // (0105); the search is the one applied, never per keystroke (0199), and the
  // filter the one applied, on every block, not only the first (watched
  // failing with the filter left out of the request: "filter": []).
  test('is the sort, the page, the parent and the filter the grid shows', () => {
    const filter = [
      { field: 'notes', op: 'contains' as const, text: 'Zug' },
      { field: 'amount', op: 'range' as const, from: '2', to: null },
    ]
    const sort = [
      { field: 'order_date', direction: 'desc' as const },
      { field: 'id', direction: 'asc' as const },
    ]
    expect(listQuery({ search: 'Zug', sort, parent: null, filter, after: 'c1:50', size: 50 })).toEqual({
      search: 'Zug',
      sort,
      parent: null,
      filter,
      after: 'c1:50',
      limit: 50,
    })
    expect(listQuery({ search: '', sort: [], parent: { field: 'order', record: 'k1:1' }, filter: [], after: null, size: 50 })).toMatchObject({
      parent: { field: 'order', record: 'k1:1' },
      filter: [],
      after: null,
    })
  })

  // AG Grid's sort model, in its order, is what the datasource holds to the
  // section's sort before it asks: a column and its direction each (watched
  // failing with the direction read as AG Grid's sort type: "direction":
  // undefined).
  test("reads AG Grid's sort model as a list request's sort", () => {
    expect(
      sortOfModel([
        { colId: 'amount', sort: 'desc' },
        { colId: 'id', sort: 'asc' },
      ]),
    ).toEqual([
      { field: 'amount', direction: 'desc' },
      { field: 'id', direction: 'asc' },
    ])
    expect(sortOfModel([])).toEqual([])
  })

  // A row's id is its token, so the page can find the open record's row;
  // a row with none gets one of its own, never null, in its place.
  test('gives every row an id, its token where it has one', () => {
    const rows = rowsOf(
      [
        { record: 'k1:1', version: '1', answers: { id: '1' } },
        { record: null, version: null, answers: { id: '2' } },
      ],
      100,
    )
    expect(rows.map((row) => row.id)).toEqual(['k1:1', 'row-101'])
  })
})

/**
 * A client that answers each list from `answers`, in turn, and keeps what it
 * was asked: the datasource's own decisions -- what it asks, and when it
 * asks nothing -- with no server. What the server answers is the page
 * suites' (workspace.test.tsx, held-rows.test.tsx), against the real one.
 */
function answering(answers: Array<Outcome<RecordList>>): { client: ListClient; asked: Array<Partial<RecordListQuery>> } {
  const asked: Array<Partial<RecordListQuery>> = []
  const client: ListClient = {
    list: (_formId, query = {}) => {
      asked.push(query)
      const answer = answers.shift()
      return answer === undefined ? Promise.reject(new Error('nothing more to answer')) : Promise.resolve(answer)
    },
    resolve: () => Promise.reject(new Error('no lookup column asks')),
  }
  return { client, asked }
}

const page = (ids: readonly number[], next: string | null): Outcome<RecordList> => ({
  ok: true,
  value: { rows: ids.map((id) => ({ record: `k1:${String(id)}`, version: '1', answers: { id: String(id) } })), hasMore: next !== null, next },
})

/** The hooks a datasource tells, each call kept by its name, and the list each says it came from. */
function told(): { hooks: DatasourceHooks; calls: Array<[string, ...unknown[]]>; from: unknown[] } {
  const calls: Array<[string, ...unknown[]]> = []
  const from: unknown[] = []
  return {
    calls,
    from,
    hooks: {
      loading: (start, end, ahead, source) => {
        calls.push(['loading', start, end, ahead])
        from.push(source)
      },
      answered: (start, rows, _hasMore, _filter, source) => {
        calls.push(['answered', start, rows.length])
        from.push(source)
      },
      refused: (message, code, ahead, source) => {
        calls.push(['refused', message, code, ahead])
        from.push(source)
      },
      moved: (source) => {
        calls.push(['moved'])
        from.push(source)
      },
      restart: (source) => {
        calls.push(['restart'])
        from.push(source)
      },
    },
  }
}

/** A block as AG Grid asks for it, and what it was answered: the rows and the last row, or failed. */
function block(
  startRow: number,
  sortModel: IGetRowsParams['sortModel'] = [],
): { params: IGetRowsParams; got: { rows: GridRow[]; last: number | undefined } | 'failed' | null } {
  const at: { params: IGetRowsParams; got: { rows: GridRow[]; last: number | undefined } | 'failed' | null } = {
    got: null,
    params: {
      startRow,
      endRow: startRow + 50,
      sortModel,
      filterModel: {},
      context: undefined,
      successCallback: (rows, last) => {
        at.got = { rows: rows as GridRow[], last }
      },
      failCallback: () => {
        at.got = 'failed'
      },
      // The grid's API, which the datasource never reads.
    } as IGetRowsParams,
  }
  return at
}

/** Every promise the datasource has chained, settled. */
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const COLUMNS = [{ key: 'id', label: 'Id', sortable: true, source: null }]

function datasource(client: ListClient, hooks: DatasourceHooks): ReturnType<typeof createDatasource> {
  return createDatasource({ client, formId: 'pg-order', columns: COLUMNS, search: '', parent: null, filter: [], sort: [], hooks })
}

// No row is drawn before every lookup's names are here, and each column's
// waited for the one before it: three lookups were three waits (0233)
// (watched failing with one asked after the other: the first alone was).
test("a page's lookups are named at once, and a name that does not come leaves its rows their tokens", async () => {
  const asked: string[] = []
  const answers: Array<() => void> = []
  const client: ListClient = {
    list: () =>
      Promise.resolve({
        ok: true,
        value: { rows: [{ record: 'k1:1', version: '1', answers: { customer: 'k1:7', clerk: 'k1:8' } }], hasMore: false, next: null },
      }),
    resolve: (_formId, source, { tokens }) =>
      new Promise((resolve) => {
        asked.push(source)
        answers.push(() =>
          resolve(
            source === 'staff'
              ? { ok: false, status: 503, code: 'unavailable', message: 'The database cannot be reached.' }
              : { ok: true, value: tokens.map((token) => ({ token, label: 'Muster AG' })) },
          ),
        )
      }),
  }
  const lookup = (key: string, source: string): GridColumn => ({ key, label: key, sortable: false, source })
  const columns = [lookup('customer', 'customers'), lookup('clerk', 'staff')]
  const source = createDatasource({ client, formId: 'pg-order', columns, search: '', parent: null, filter: [], sort: [], hooks: told().hooks })
  const first = block(0)
  source.getRows(first.params)
  await settled()
  expect({ asked, got: first.got }).toEqual({ asked: ['customers', 'staff'], got: null })
  for (const answer of answers.reverse()) answer()
  await settled()
  expect(first.got).toMatchObject({ rows: [{ labels: { customer: 'Muster AG' }, answers: { clerk: 'k1:8' } }] })
})

describe('a page at its place (0237)', () => {
  const gone: Outcome<RecordList> = { ok: false, status: 409, code: 'cursor-gone', message: 'The record these rows come after is gone.' }
  const whole = (from: number): number[] => Array.from({ length: 50 }, (_, index) => from + index)

  // A page turned to by its number has no row to come after that the grid
  // has seen: it is asked for by how many rows come before it, and the page
  // after it after its own last row, as any other. Asked for after nothing,
  // it would be the first page under another page's number.
  test('is asked for by how many rows come before it, and goes on after its last row', async () => {
    const { client, asked } = answering([page(whole(551), 'c1:600'), page([601], null)])
    const source = datasource(client, told().hooks)
    expect(await source.askFirst(550, 600)).toBe('ready')
    const drawn = block(550)
    source.getRows(drawn.params)
    expect(await source.askFirst(600, 650)).toBe('ready')
    expect(asked.map(({ after, skip }) => ({ after, skip }))).toEqual([
      { after: null, skip: 550 },
      { after: 'c1:600', skip: undefined },
    ])
  })

  // The row the page comes after deleted meanwhile, the rows after it are
  // still there: the page is asked for by its place, and the person told
  // that they moved up, rather than sent back to the first page.
  test('is where a page goes whose row before it is gone, and says that the rows moved up', async () => {
    const { client, asked } = answering([page(whole(1), 'c1:50'), gone, page([52], null)])
    const { hooks, calls } = told()
    const source = datasource(client, hooks)
    source.getRows(block(0).params)
    await settled()
    expect(await source.askFirst(50, 100)).toBe('ready')
    expect(asked.slice(1).map(({ after, skip }) => ({ after, skip }))).toEqual([
      { after: 'c1:50', skip: undefined },
      { after: null, skip: 50 },
    ])
    expect(calls.map(([name]) => name)).toEqual(['loading', 'answered', 'loading', 'moved'])
  })

  // Past the rows a page can be asked for by its place in (0236), the
  // server would refuse it: the list starts again at its first page, as
  // every list did.
  test('is not asked for past the bound: the list starts again', async () => {
    const { client, asked } = answering([])
    const { hooks, calls } = told()
    expect(await datasource(client, hooks).askFirst(COUNT_BOUND + 50, COUNT_BOUND + 100)).toBe('dropped')
    expect({ asked, calls }).toEqual({ asked: [], calls: [['restart']] })
  })

  // Counted by the search, the parent and the filter the pages are listed
  // by, and nothing a count is refused for (0236); two lists that differ in
  // their order alone hold the same rows, and are counted once between them.
  test('its list is counted by what narrows it, whatever its order', async () => {
    const counts: unknown[] = []
    const client: ListClient = {
      ...answering([]).client,
      count: (_formId, query) => {
        counts.push(query)
        return Promise.resolve(
          counts.length === 1 ? { ok: true, value: { count: 88, more: false } } : { ok: false, status: 503, code: 'count-timeout', message: '' },
        )
      },
    }
    const filter = [{ field: 'id', op: 'null' as const }]
    const list = (sort: 'asc' | 'desc', search: string) =>
      createDatasource({ client, formId: 'f', columns: COLUMNS, search, parent: null, filter, sort: [{ field: 'id', direction: sort }], hooks: told().hooks })
    const never = new AbortController().signal
    expect(await list('asc', 'leak').count(never)).toEqual({ count: 88, more: false })
    expect(counts).toEqual([{ search: 'leak', parent: null, filter }])
    expect(await list('asc', 'leak').count(never)).toBeNull()
    expect(list('asc', 'leak').narrowing).toBe(list('desc', 'leak').narrowing)
    expect(list('asc', 'leak').narrowing).not.toBe(list('asc', 'leaks').narrowing)
    // A set the page holds itself is never counted by the server.
    expect(await datasource(answering([]).client, told().hooks).count(never)).toBeNull()
  })
})

describe('the rows on screen while the next are asked for (0146)', () => {
  // Next page asks the server before AG Grid is shown the page, so the rows
  // shown stay until it answers: the page asked for after the row the page
  // before ended with, and then given to the grid from that one answer --
  // asked twice, the server would list the page again and the grid would
  // blank while it did (watched failing with the kept answer ignored: two
  // requests for rows 51-100, and the grid's block unanswered until the
  // second came).
  test('asks for a page first, once, and the grid takes that answer', async () => {
    // A page that has more after it is a whole page: the next starts at row 50.
    const whole = Array.from({ length: 50 }, (_, index) => index + 1)
    const { client, asked } = answering([page(whole, 'c1:50'), page([51], null)])
    const { hooks, calls } = told()
    const source = datasource(client, hooks)
    const first = block(0)
    source.getRows(first.params)
    await settled()
    expect(first.got).toMatchObject({ last: undefined })
    expect(await source.askFirst(50, 100)).toBe('ready')
    expect(asked.map((query) => query.after)).toEqual([null, 'c1:50'])
    // Asked, not shown: the grid has not taken the rows, so the line has not said them.
    expect(calls.map(([name]) => name)).toEqual(['loading', 'answered', 'loading'])
    expect(calls[2]).toEqual(['loading', 50, 100, true])
    const second = block(50)
    source.getRows(second.params)
    expect(second.got).toMatchObject({ rows: [{ record: 'k1:51' }], last: 51 })
    expect(asked).toHaveLength(2)
    expect(calls.at(-1)).toEqual(['answered', 50, 1])
  })

  // What was asked first is the grid's once: a page asked for again -- after
  // a save, a delete or Ask again -- asks the server, never shows the rows
  // it showed before (watched failing with the answer kept after it was
  // taken: the second block was answered with the first answer's rows,
  // and nothing was asked).
  test('gives the grid what it asked first once, and asks again after', async () => {
    const { client, asked } = answering([page([1], null), page([2], null)])
    const { hooks } = told()
    const source = datasource(client, hooks)
    expect(await source.askFirst(0, 50)).toBe('ready')
    source.getRows(block(0).params)
    const again = block(0)
    source.getRows(again.params)
    await settled()
    expect(asked).toHaveLength(2)
    expect(again.got).toMatchObject({ rows: [{ record: 'k1:2' }] })
  })

  // A header pressed, or a view's sort shown on the headers, starts AG Grid's
  // list again under an order this list is not in, before the section's new
  // list has answered: the rows on screen are the answer, asking nothing, so
  // the grid keeps them, dimmed, until the new list's first page replaces
  // them (watched failing with that block failed, as before 0146: the grid
  // was left with no rows).
  test('answers a block asked under another order with the rows on screen, asking nothing', async () => {
    const { client, asked } = answering([page([1, 2], null)])
    const { hooks, calls } = told()
    const source = datasource(client, hooks)
    source.getRows(block(0).params)
    await settled()
    const resorted = block(0, [{ colId: 'id', sort: 'desc' }])
    source.getRows(resorted.params)
    expect(resorted.got).toMatchObject({ rows: [{ record: 'k1:1' }, { record: 'k1:2' }], last: 2 })
    expect(asked).toHaveLength(1)
    expect(calls).toHaveLength(2)
  })

  // Rows on screen that had more after them are answered as having more:
  // answered as the last, AG Grid would count one page and clamp the next
  // page turned to back to it, and never ask for it (watched failing with
  // their count given as the last row: 50).
  test('answers the rows on screen as having more where they had', async () => {
    const whole = Array.from({ length: 50 }, (_, index) => index + 1)
    const { client } = answering([page(whole, 'c1:50')])
    const source = datasource(client, told().hooks)
    source.getRows(block(0).params)
    await settled()
    const resorted = block(0, [{ colId: 'id', sort: 'desc' }])
    source.getRows(resorted.params)
    expect(resorted.got).toMatchObject({ last: undefined })
  })

  // A page asked first that AG Grid was never moved to is dropped, so a
  // block it asks for later at that row asks the server, never shows rows
  // from before (watched failing with the drop doing nothing: the kept
  // rows answered it, and nothing was asked).
  test('drops a page asked first, and asks the server for that block after', async () => {
    const whole = Array.from({ length: 50 }, (_, index) => index + 1)
    const { client, asked } = answering([page(whole, 'c1:50'), page([51], null), page([52], null)])
    const source = datasource(client, told().hooks)
    source.getRows(block(0).params)
    await settled()
    expect(await source.askFirst(50, 100)).toBe('ready')
    source.drop()
    const later = block(50)
    source.getRows(later.params)
    await settled()
    expect({ asked: asked.length, got: later.got }).toMatchObject({ asked: 3, got: { rows: [{ record: 'k1:52' }] } })
  })

  // A list asked for again -- a save's reload while its first page is on
  // its way -- is drawn from the second answer: the first, asked before the
  // save and answered after, is dropped whenever it comes (watched failing
  // with an answer kept however its ask ended: the grid drew the first
  // answer's rows).
  test('draws the answer to the last ask, whenever an earlier one comes', async () => {
    const waiting: Array<(answer: Outcome<RecordList>) => void> = []
    const client: ListClient = {
      list: () => new Promise((resolve) => waiting.push(resolve)),
      resolve: () => Promise.reject(new Error('no lookup column asks')),
    }
    const source = datasource(client, told().hooks)
    const before = source.askFirst(0, 50)
    const after = source.askFirst(0, 50)
    waiting[1]?.(page([2], null))
    expect(await after).toBe('ready')
    waiting[0]?.(page([1], null))
    expect(await before).toBe('dropped')
    const drawn = block(0)
    source.getRows(drawn.params)
    expect(drawn.got).toMatchObject({ rows: [{ record: 'k1:2' }] })
  })

  // Every hook says which list it comes from, so the grid can hear the list
  // shown and the list asked for and no other (use-held-rows.ts) (watched
  // failing with the list left unsaid: undefined).
  test('says which list each word comes from', async () => {
    const { client } = answering([page([1], null), { ok: false, status: 503, code: 'unavailable', message: 'The database cannot be reached.' }])
    const { hooks, from } = told()
    const source = datasource(client, hooks)
    source.getRows(block(0).params)
    await settled()
    await source.askFirst(0, 50)
    expect(from).toEqual([source, source, source, source])
  })

  // A page asked first that the server refuses is said as one asked first --
  // the rows on screen are still there, so the grid neither forgets them nor
  // shrinks to none -- and nothing of it is kept for the grid (watched
  // failing with the refusal told as the grid's own: `ahead` false).
  test('says a refusal of a page asked first as one, and keeps nothing of it', async () => {
    const { client, asked } = answering([{ ok: false, status: 503, code: 'unavailable', message: 'The database cannot be reached.' }, page([1], null)])
    const { hooks, calls } = told()
    const source = datasource(client, hooks)
    expect(await source.askFirst(0, 50)).toBe('refused')
    expect(calls.at(-1)).toEqual(['refused', 'The database cannot be reached.', 'unavailable', true])
    const after = block(0)
    source.getRows(after.params)
    await settled()
    expect(asked).toHaveLength(2)
    expect(after.got).toMatchObject({ rows: [{ record: 'k1:1' }] })
  })
})

describe("a grid's columns", () => {
  const definition = {
    form: {
      specVersion: '3',
      id: 'pg-order-line',
      title: 'Order line',
      model: {
        fields: [
          { key: 'order', type: 'select', label: 'Order', optionsSource: 'pg-order-line.order' },
          { key: 'line_no', type: 'number', label: 'Line' },
          { key: 'quantity', type: 'number', label: 'Quantity' },
          { key: 'secret', type: 'text', label: 'Secret' },
        ],
      },
    },
    operations: ['read'],
    readable: ['order', 'line_no', 'quantity'],
    list: { searchable: ['line_no', 'quantity'], sortable: ['line_no'] },
  } as unknown as PublishedForm

  // One column per field the person may read, in the form's order, sortable
  // only where the server says a list may sort; a child grid leaves out the
  // field that points at its parent, which every row shares.
  test('are the readable fields, the parent left out of a child grid', () => {
    expect(columnsOf(definition, null).map((column) => [column.key, column.label, column.sortable, column.source])).toEqual([
      ['order', 'Order', false, 'pg-order-line.order'],
      ['line_no', 'Line', true, null],
      ['quantity', 'Quantity', false, null],
    ])
    expect(columnsOf(definition, 'order').map((column) => column.key)).toEqual(['line_no', 'quantity'])
  })

  // A label may be `{ $t }`, a reference into a catalogue the page cannot
  // read (0079): the column is headed by the key, as the export heads its
  // own, and not "[object Object]" (watched failing with `String(label)`).
  test('are headed by the key where the label is a message reference', () => {
    const referenced = {
      ...definition,
      form: { ...definition.form, model: { fields: [{ key: 'quantity', type: 'integer', label: { $t: 'line.quantity' } }] } },
      readable: ['quantity'],
    } as unknown as PublishedForm
    expect(columnsOf(referenced, null).map((column) => column.label)).toEqual(['quantity'])
  })
})

describe('a block of a page AG Grid does not show (0180)', () => {
  // AG Grid looks a row pinned under the page up by its index alone, as a
  // row of the page -- on every focus of a pinned cell, and in its moves --
  // which past page 1 makes a block of page 1 it does not show. Asked of
  // the server, page 1 came back to the hooks as the page read again: the
  // line and the pager on rows 1-50 over the page drawn, the records created
  // under it no longer pinned, a choice made on it cleared; and a page
  // turn's own ask, on its way, was aborted. Such a block is answered as
  // failed, asking and saying nothing, and the turn's ask goes on.
  test('is answered as failed, asking the server nothing, telling the hooks nothing, and leaving the page’s ask on its way', async () => {
    const whole = Array.from({ length: 50 }, (_, index) => index + 1)
    const answers: Array<(answer: Outcome<RecordList>) => void> = []
    const asked: Array<Partial<RecordListQuery>> = []
    const client: ListClient = {
      list: (_formId, query = {}) => {
        asked.push(query)
        return new Promise((resolve) => answers.push(resolve))
      },
      resolve: () => Promise.reject(new Error('no lookup column asks')),
    }
    let shown = 0
    const { hooks, calls } = told()
    const source = datasource(client, { ...hooks, shows: (start) => start === shown })
    source.getRows(block(0).params)
    answers[0]?.(page(whole, 'c1:50'))
    await settled()
    // Next page: page 2 asked first, and AG Grid moved to it.
    const turn = source.askFirst(50, 100)
    shown = 50
    const before = calls.length
    const stray = block(0)
    source.getRows(stray.params)
    expect({ got: stray.got, asked: asked.length, said: calls.slice(before) }).toEqual({ got: 'failed', asked: 2, said: [] })
    answers[1]?.(page([51], null))
    expect(await turn).toBe('ready')
  })
})
