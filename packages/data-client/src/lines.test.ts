import { EXPORT_MAX_BYTES, LIST_PAGE_SIZE, REQUEST_BODY_MAX_BYTES, WRITE_ID_HEADER } from '@formancy/data-core'
import type { CsvLine, LinesBody, LinesChecked } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import { createDataClient } from './client.js'
import { isUnknownLines, linesPages, readLinesFile } from './lines.js'
import type { UnknownLines } from './lines.js'

/*
 * A file's lines in the browser (0183): read from the bytes a person
 * chose -- decoded as UTF-8 alone, read by data-core's reader -- and cut
 * into pages each the server takes; then checked, created a page at a
 * time, and a page whose answer was lost settled without sending it
 * again. The reading is the client's own and needs no server; the
 * requests are answered here by a fake `fetch`, since the rules of what
 * an answer says are the client's, and lines.integration's cases ask the
 * real server on both engines.
 */

const encoder = new TextEncoder()
/** The bytes a page's body is sent as: what the server's body limit counts. */
const bytesOf = (page: LinesBody): number => encoder.encode(JSON.stringify(page)).byteLength

/** A file of `text`'s UTF-8 bytes, or of these bytes, as a browser's `File` is a `Blob`. */
const file = (content: string | Uint8Array<ArrayBuffer>): Blob => new Blob([content])

/**
 * A `Blob` that says it is `size` bytes long and holds `text`, or whose
 * read fails as a browser's does for a file changed on disk after it was
 * chosen: a size budget is held against what the file says it is, before
 * a byte of it is read.
 */
function sized(size: number, text: string | null): Blob {
  const read = async (): Promise<ArrayBuffer> => {
    if (text === null) throw new DOMException('The file could not be read.', 'NotReadableError')
    return encoder.encode(text).buffer
  }
  return { size, arrayBuffer: read } as unknown as Blob
}

/** `count` lines of one cell each, numbered from 2 as a spreadsheet numbers the rows under its header. */
function numbered(count: number, cell: (line: number) => string = (line) => `cell ${String(line)}`): CsvLine[] {
  return Array.from({ length: count }, (_, index) => ({ line: index + 2, ok: true as const, cells: [cell(index + 2)] }))
}

describe('readLinesFile', () => {
  // A file the export wrote reads back to the cells it was written from:
  // the mark the export puts first is taken off once, an empty cell is
  // NULL and `""` the empty text, and every line is in a page as the
  // server is sent it. A second mark is the first header's own character:
  // one rule, the reader's, takes one off, and a decoder that took one
  // too would hand the reader a file it then shortens again (watched
  // failing with the decoder left to take the mark off: the header read
  // as "Id").
  test('reads a file the export wrote back to its cells, the byte-order mark taken off once', async () => {
    const read = await readLinesFile(file('﻿Id,Name,Note\r\n7,Muster AG,\r\n8,"Smith, ""J""",""\r\n'))
    expect(read).toEqual({
      ok: true,
      separator: ',',
      headers: ['Id', 'Name', 'Note'],
      lines: [
        { line: 2, ok: true, cells: ['7', 'Muster AG', null] },
        { line: 3, ok: true, cells: ['8', 'Smith, "J"', ''] },
      ],
      pages: [
        {
          headers: ['Id', 'Name', 'Note'],
          lines: [
            { line: 2, cells: ['7', 'Muster AG', null] },
            { line: 3, cells: ['8', 'Smith, "J"', ''] },
          ],
        },
      ],
      refused: [],
    })
    expect(await readLinesFile(file('﻿﻿Id\n1\n'))).toMatchObject({ ok: true, headers: ['﻿Id'] })
  })

  // Bytes that are not UTF-8 are refused, never read in a code page
  // guessed for them: Windows-1252's `ü` read as UTF-8 would be a
  // replacement character written into every name that holds one, and a
  // file a spreadsheet saved as "Unicode text" is UTF-16, whose mark is
  // not UTF-8 either (watched failing with the decoder not fatal: both
  // read, the first as "�").
  test('refuses bytes that are not UTF-8, guessing no code page', async () => {
    const refused = { ok: false, code: 'not-utf-8', line: null, message: expect.stringMatching(/UTF-8/) }
    expect(await readLinesFile(file(new Uint8Array([0x49, 0x64, 0x0a, 0xfc, 0x0a])))).toEqual(refused)
    expect(await readLinesFile(file(new Uint8Array([0xff, 0xfe, 0x49, 0x00, 0x64, 0x00])))).toEqual(refused)
  })

  // Every file the export makes can be read back, and none larger: the
  // budget is the export's own, `EXPORT_MAX_BYTES`, inclusive as the
  // export's is, and a file past it is refused by the size it says it is,
  // before a byte of it is held in the page (watched failing with the size
  // unchecked: the file was read, and its read failed).
  test('refuses a file past EXPORT_MAX_BYTES before reading it, and reads one of exactly that size', async () => {
    expect(await readLinesFile(sized(EXPORT_MAX_BYTES + 1, null))).toEqual({
      ok: false,
      code: 'too-large',
      line: null,
      message: expect.stringContaining(`${String(EXPORT_MAX_BYTES / (1024 * 1024))} MB`),
      said: {
        text: 'The file is larger than {max} MB, the most a file of records can be. Choose a smaller file.',
        values: { max: String(EXPORT_MAX_BYTES / (1024 * 1024)) },
      },
    })
    expect(await readLinesFile(sized(EXPORT_MAX_BYTES, 'Id\n1\n'))).toMatchObject({ ok: true, headers: ['Id'] })
  })

  // What cannot be read at all is said once, for the file: a read that
  // failed, an empty file, a quote that never closes -- by the line the
  // reader could read no further than -- and a header with nothing under
  // it, which no request could carry, since a request holds a line at
  // least (watched failing with the last left to `readCsv`: a file of no
  // pages read as one).
  test('refuses a file that cannot be read, is empty, is malformed past a line, or has no line under its header', async () => {
    expect(await readLinesFile(sized(3, null))).toMatchObject({ ok: false, code: 'unreadable', line: null })
    expect(await readLinesFile(file(''))).toMatchObject({ ok: false, code: 'empty', line: 1 })
    expect(await readLinesFile(file('Id\n1\n"open\n'))).toMatchObject({ ok: false, code: 'malformed', line: 3, message: expect.stringMatching(/^Line 3 /) })
    expect(await readLinesFile(file('Id,Name\r\n'))).toEqual({ ok: false, code: 'no-lines', line: null, message: expect.stringMatching(/no line/) })
  })

  // A line the reader refuses is never sent, and is named with the
  // reader's sentence, so nothing in a file is dropped without being said;
  // the lines around it are sent, in the file's order (watched failing
  // with the refused line dropped unnamed: no line refused).
  test('leaves a line the reader refuses out of every page, named with why', async () => {
    const read = await readLinesFile(file('Id,Name\n1,A\n2\n3,C\n'))
    if (!read.ok) throw new Error(read.message)
    const said = { text: 'Line {line} has 1 cell where the header has {headers}.', values: { line: '3', headers: '2' } }
    expect(read.refused).toEqual([{ line: 3, message: 'Line 3 has 1 cell where the header has 2.', said }])
    expect(read.pages.map((page) => page.lines.map(({ line }) => line))).toEqual([[2, 4]])
  })
})

describe('linesPages', () => {
  // A page is at most LIST_PAGE_SIZE lines, the bound the server refuses
  // a request past (0165, 0173), and the pages hold every line in the
  // file's order (watched failing with the count unchecked: one page of
  // 120 lines, which the server refuses 400).
  test('cuts the lines into pages of at most LIST_PAGE_SIZE, in the file’s order', () => {
    const { pages, refused } = linesPages(['Id'], numbered(120))
    expect(refused).toEqual([])
    expect(pages.map((page) => page.lines.length)).toEqual([LIST_PAGE_SIZE, LIST_PAGE_SIZE, 120 - 2 * LIST_PAGE_SIZE])
    expect(pages.flatMap((page) => page.lines.map(({ line }) => line))).toEqual(Array.from({ length: 120 }, (_, index) => index + 2))
  })

  // A page's body is at most REQUEST_BODY_MAX_BYTES as sent -- UTF-8 --
  // where `ü` is two bytes and one unit of a string's length; and each
  // page but the last is as full as the limit lets it be, so the count is
  // the sent body's and not a guess below it (watched failing with the
  // length of the JSON counted: pages of twice the bytes, every one past
  // the limit the server refuses 413).
  test('cuts a page before its body passes REQUEST_BODY_MAX_BYTES, counted as the UTF-8 it is sent as', () => {
    const { pages } = linesPages(
      ['Note'],
      numbered(30, () => 'ü'.repeat(60_000)),
    )
    expect(pages.length).toBeGreaterThan(1)
    for (const [index, page] of pages.entries()) {
      expect(bytesOf(page)).toBeLessThanOrEqual(REQUEST_BODY_MAX_BYTES)
      const next = pages[index + 1]?.lines[0]
      if (next !== undefined) expect(bytesOf({ ...page, lines: [...page.lines, next] })).toBeGreaterThan(REQUEST_BODY_MAX_BYTES)
    }
  })

  // The person's map goes with every page, so its bytes count in each:
  // one map past a few kilobytes would otherwise make every full page one
  // the server refuses (watched failing with the map left out of the
  // count: a page of 1,200,309 bytes).
  test('carries the map in every page, and counts it', () => {
    const map = [{ field: 'f'.repeat(200_000), holds: 'value' as const }]
    const { pages } = linesPages(
      ['Note'],
      numbered(30, () => 'x'.repeat(100_000)),
      map,
    )
    for (const page of pages) {
      expect(page.map).toEqual(map)
      expect(bytesOf(page)).toBeLessThanOrEqual(REQUEST_BODY_MAX_BYTES)
    }
    expect(pages.flatMap((page) => page.lines.map(({ line }) => line))).toHaveLength(30)
  })

  // A line no request can carry is named, never sent, and the lines
  // around it are paged: the server would refuse it 413 in any page, and
  // with it every line it shared a page with (watched failing with the
  // line paged alone: a page past the limit).
  test('names a line too large for any request, and pages the lines around it', () => {
    const lines = numbered(3, (line) => (line === 3 ? 'x'.repeat(REQUEST_BODY_MAX_BYTES) : 'small'))
    const { pages, refused } = linesPages(['Note'], lines)
    const said = {
      text: 'Line {line} is too large to send: a request to the data server carries at most {max} bytes.',
      values: { line: '3', max: String(REQUEST_BODY_MAX_BYTES) },
    }
    expect(refused).toEqual([{ line: 3, message: expect.stringMatching(/^Line 3 is too large to send/), said }])
    expect(pages.map((page) => page.lines.map(({ line }) => line))).toEqual([[2, 4]])
  })
})

interface Seen {
  url: string
  method: string
  headers: Record<string, string>
  body: unknown
}

/** A client whose every request is answered by `answer`, and the requests it sent. */
function clientAnswering(answer: (seen: Seen) => Response | Promise<Response>): { client: ReturnType<typeof createDataClient>; seen: Seen[] } {
  const seen: Seen[] = []
  const fetch = async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request: Seen = {
      url: typeof url === 'string' ? url : url instanceof URL ? url.href : url.url,
      method: init?.method ?? 'GET',
      headers: { ...(init?.headers as Record<string, string>) },
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    }
    seen.push(request)
    return answer(request)
  }
  return { client: createDataClient({ token: () => 'the-token', fetch }), seen }
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const PAGE: LinesBody = {
  headers: ['id', 'name'],
  lines: [
    { line: 2, cells: ['7', 'Ada'] },
    { line: 3, cells: ['x', 'Grace'] },
    { line: 4, cells: ['9', null] },
  ],
}
const CHECKED: LinesChecked = {
  columns: [
    { header: 'id', target: { field: 'id', holds: 'value' }, written: true },
    { header: 'name', target: { field: 'name', holds: 'value' }, written: true },
  ],
  lines: [
    { line: 2, status: 200, record: 'k1:7' },
    { line: 3, status: 422, body: { code: 'invalid-values', message: 'Some answers are not valid.' } },
    { line: 4, status: 200, record: 'k1:9' },
  ],
}
const RECORD = (id: string) => ({ record: `k1:${id}`, version: null, answers: { id: Number(id), name: 'Ada' } })
const REFUSED = {
  code: 'invalid-values',
  message: 'Some answers are not valid.',
  fieldErrors: [{ field: 'id', code: 'invalid', message: 'Send a whole number.' }],
}

describe('checkLines', () => {
  // Exactly the page's keys -- the headers, the map where there is one,
  // each line's number and cells -- whatever else the caller's objects
  // carry, to the check's route, with the token in its header and no
  // write id, since a check writes nothing; and the answer is each
  // column's fate and each line's check, as the server said them.
  test('sends exactly the page’s keys, with no write id, and reads each column and each line', async () => {
    const { client, seen } = clientAnswering(() => json(200, CHECKED))
    const map = [{ field: 'id', holds: 'value' as const, note: 'not sent' }, null]
    const page = { ...PAGE, map, note: 'not sent', lines: PAGE.lines.map((line) => ({ ...line, note: 'not sent' })) }
    expect(await client.checkLines('employee', page)).toEqual({ ok: true, value: CHECKED })
    expect(seen).toEqual([
      {
        url: '/v1/forms/employee/records/check-lines',
        method: 'POST',
        headers: { authorization: 'Bearer the-token', accept: 'application/json', 'content-type': 'application/json' },
        body: { headers: PAGE.headers, map: [{ field: 'id', holds: 'value' }, null], lines: PAGE.lines },
      },
    ])
  })

  // A file whose columns cannot be given the form's fields is refused
  // once, with every problem the server named, so a person sees each
  // header to mend at once (watched failing with the problems left out of
  // the refusal: the server's list never reached the page).
  test('refuses a page whose columns cannot be given their fields, with every problem', async () => {
    const problems = ['“Name” is the heading of two fields, first_name and last_name: head its column by the key of the one it fills.']
    const { client } = clientAnswering(() =>
      json(422, { code: 'file-columns', message: 'The file’s columns cannot be given to this form’s fields.', problems }),
    )
    expect(await client.checkLines('employee', PAGE)).toEqual({
      ok: false,
      status: 422,
      code: 'file-columns',
      message: 'The file’s columns cannot be given to this form’s fields.',
      problems,
    })
  })

  // An answer is the server's only with one check per line sent, each the
  // line it names in the order sent, and a column per header: a page that
  // drew another line's check, or none, would tell a person the wrong
  // line will be created (watched failing with the lines unchecked: a
  // check of line 5 taken for line 4's).
  test('takes an answer that is not one check for each line sent for one it does not understand', async () => {
    const answers = [
      { ...CHECKED, lines: CHECKED.lines.slice(0, 2) },
      { ...CHECKED, lines: [...CHECKED.lines.slice(0, 2), { line: 5, status: 200, record: null }] },
      { ...CHECKED, columns: CHECKED.columns.slice(0, 1) },
      { ...CHECKED, lines: [...CHECKED.lines.slice(0, 2), { line: 4, status: 200 }] },
    ]
    for (const answer of answers) {
      const { client } = clientAnswering(() => json(200, answer))
      expect(await client.checkLines('employee', PAGE), JSON.stringify(answer)).toMatchObject({ ok: false, code: 'unexpected' })
    }
  })
})

describe('createLines', () => {
  // The page with a write id of its own, new for every call, as every
  // write's is (0031): one id on two pages would answer the second with
  // the first's lines (watched failing with one id for every call).
  test('sends exactly the page’s keys with a write id, new for every call', async () => {
    const { client, seen } = clientAnswering(() => json(200, { lines: PAGE.lines.map(({ line }) => ({ line, sent: false })) }))
    await client.createLines('employee', { ...PAGE, lines: PAGE.lines.map((line) => ({ ...line, note: 'not sent' })) })
    await client.createLines('employee', PAGE)
    expect(seen.map(({ url, method, body }) => ({ url, method, body }))).toEqual([
      { url: '/v1/forms/employee/records/create-lines', method: 'POST', body: PAGE },
      { url: '/v1/forms/employee/records/create-lines', method: 'POST', body: PAGE },
    ])
    const ids = seen.map(({ headers }) => headers[WRITE_ID_HEADER])
    expect(ids[0]).toMatch(/^[0-9a-f]{32}$/)
    expect(ids[1]).not.toBe(ids[0])
  })

  // Each line is what `create` would resolve to for it alone -- the record
  // as stored, a refusal with its field problems, the server's lost answer
  // as an unknown write naming the token it would have -- named by its
  // line; and a line the server sent nothing for is `not-sent`, never
  // created and never unknown.
  test('reads each line as a create of it alone, named by its line, and one not sent as not sent', async () => {
    const lost = { code: 'unknown-outcome', message: 'It may have been saved.', operation: 'create', record: 'k1:9', version: null }
    const { client } = clientAnswering(() =>
      json(200, {
        lines: [
          { line: 2, sent: true, status: 201, body: RECORD('7') },
          { line: 3, sent: true, status: 422, body: REFUSED },
          { line: 4, sent: true, status: 502, body: lost },
        ],
      }),
    )
    expect(await client.createLines('employee', PAGE)).toEqual({
      ok: true,
      value: [
        { line: 2, outcome: { ok: true, value: RECORD('7') } },
        { line: 3, outcome: { ok: false, status: 422, ...REFUSED } },
        {
          line: 4,
          outcome: {
            ok: false,
            status: 502,
            code: 'unknown-outcome',
            message: lost.message,
            operation: 'create',
            record: 'k1:9',
            version: null,
            origin: 'database',
          },
        },
      ],
    })
    const stopped = clientAnswering(() =>
      json(200, {
        lines: [
          { line: 2, sent: true, status: 201, body: RECORD('7') },
          { line: 3, sent: false },
          { line: 4, sent: false },
        ],
      }),
    )
    expect(await stopped.client.createLines('employee', PAGE)).toMatchObject({
      ok: true,
      value: [
        { line: 2, outcome: { ok: true } },
        { line: 3, outcome: { ok: false, status: 0, code: 'not-sent', message: expect.stringMatching(/not sent, so no record was created/) } },
        { line: 4, outcome: { ok: false, status: 0, code: 'not-sent' } },
      ],
    })
  })

  // A refusal of the page is nothing created, in the server's words: the
  // grant's 403, and the columns' 422 with each problem.
  test('reads a refusal of the page as nothing created', async () => {
    const denied = clientAnswering(() => json(403, { code: 'operation-denied', message: 'No role of yours may create records from a file.' }))
    expect(await denied.client.createLines('employee', PAGE)).toEqual({
      ok: false,
      status: 403,
      code: 'operation-denied',
      message: 'No role of yours may create records from a file.',
    })
    const columns = clientAnswering(() => json(422, { code: 'file-columns', message: 'Not these columns.', problems: ['One.', 'Two.'] }))
    expect(await columns.client.createLines('employee', PAGE)).toEqual({
      ok: false,
      status: 422,
      code: 'file-columns',
      message: 'Not these columns.',
      problems: ['One.', 'Two.'],
    })
  })

  // An answer lost -- nothing arrived, a 500, a 2xx that is not one entry
  // per line sent, the server's own 502 -- is a page nobody here can say
  // what became of, never a refusal a page would show as "not created":
  // an `UnknownLines` naming the page exactly as it was sent and its write
  // id, which is all the server's kept answer can be asked by (watched
  // failing with the write id left out of it: no UnknownLines, and
  // nothing to ask the kept answer by).
  test('reads an answer lost on the way as an UnknownLines, naming the page as sent and its write id', async () => {
    const answers: Array<[() => Response, number, 'database' | 'transport']> = [
      [
        () => {
          throw new TypeError('Failed to fetch')
        },
        0,
        'transport',
      ],
      [() => json(500, { message: 'Internal Server Error' }), 500, 'transport'],
      [() => json(200, { lines: [] }), 200, 'transport'],
      [() => json(502, { code: 'unknown-outcome', message: 'The database did not answer.' }), 502, 'database'],
    ]
    for (const [answer, status, origin] of answers) {
      const { client, seen } = clientAnswering(answer)
      const outcome = await client.createLines('employee', { ...PAGE, note: 'not sent' } as LinesBody)
      expect(isUnknownLines(outcome), JSON.stringify(outcome)).toBe(true)
      expect(outcome).toEqual({
        ok: false,
        status,
        code: 'unknown-outcome',
        message: expect.any(String),
        operation: 'create-lines',
        page: PAGE,
        writeId: seen[0]?.headers[WRITE_ID_HEADER],
        origin,
      })
    }
  })
})

/** A page whose answer was lost on the way, as `createLines` names it. */
const LOST: UnknownLines = {
  ok: false,
  status: 0,
  code: 'unknown-outcome',
  message: 'Lost.',
  operation: 'create-lines',
  page: PAGE,
  writeId: '0123456789abcdef0123456789abcdef',
  origin: 'transport',
}
const NOT_KEPT = { code: 'not-kept', message: 'This server holds no answer for that request.' }

describe('linesAnswer', () => {
  // The kept answer is asked for by exactly what was sent -- the same
  // body and the same write id -- since the server keeps it under both
  // (0031), and read as the lost answer would have been, from the status
  // and body the server kept; a server that kept none says so, a refusal
  // like any other (watched failing with a new write id: every answer
  // asked for was another sending's).
  test('asks with the page as sent and its write id, and reads what the server kept', async () => {
    const { client, seen } = clientAnswering(() =>
      json(200, {
        status: 200,
        body: {
          lines: [
            { line: 2, sent: true, status: 201, body: RECORD('7') },
            { line: 3, sent: true, status: 422, body: REFUSED },
            { line: 4, sent: false },
          ],
        },
      }),
    )
    expect(await client.linesAnswer('employee', LOST)).toMatchObject({
      ok: true,
      value: {
        ok: true,
        value: [
          { line: 2, outcome: { ok: true, value: RECORD('7') } },
          { line: 3, outcome: { ok: false, code: 'invalid-values' } },
          { line: 4, outcome: { ok: false, code: 'not-sent' } },
        ],
      },
    })
    expect(seen.map(({ url, body, headers }) => ({ url, body, id: headers[WRITE_ID_HEADER] }))).toEqual([
      { url: '/v1/forms/employee/records/create-lines-answer', body: PAGE, id: LOST.writeId },
    ])
    const none = clientAnswering(() => json(404, NOT_KEPT))
    expect(await none.client.linesAnswer('employee', LOST)).toEqual({ ok: false, status: 404, ...NOT_KEPT })
  })

  // A page the server refused whole when it was sent is kept as that
  // refusal, and read back wrapped: the kept refusal is the page's, read
  // as createLines would have read it, never the question's own -- and a
  // 200 that is no kept answer is one the client does not understand.
  test('reads a page refused whole as what was kept, and an answer in no kept shape as unexpected', async () => {
    const drift = { code: 'drift', message: 'The database changed since this form was published.' }
    const refused = clientAnswering(() => json(200, { status: 409, body: drift }))
    expect(await refused.client.linesAnswer('employee', LOST)).toEqual({ ok: true, value: { ok: false, status: 409, ...drift } })
    const lines = clientAnswering(() => json(200, { lines: [] }))
    expect(await lines.client.linesAnswer('employee', LOST)).toMatchObject({ ok: false, status: 200, code: 'unexpected' })
  })
})

describe('reconcileLines', () => {
  /** A client answering the kept answer with `kept` and each read by the record it asks for. */
  function settling(kept: () => Response, reads: Record<string, Response>) {
    return clientAnswering(({ url, body }) => {
      if (url.endsWith('/create-lines-answer')) return kept()
      const record = (body as { record: string }).record
      return reads[record] ?? json(404, { code: 'not-found', message: 'No such record.' })
    })
  }
  const asked = (seen: Seen[]) => seen.map(({ url, body }) => (url.endsWith('/read') ? `read ${(body as { record: string }).record}` : url.split('/').at(-1)))

  // What the server kept settles every line it knows the outcome of --
  // created, refused, not sent -- and nothing else is asked: the kept
  // answer is the sending's own, where a read can tell only what a record
  // holds now (watched failing with the kept answer not asked: each line
  // read by its key, and line 3 unverifiable).
  test('settles each line from the kept answer, and asks nothing else', async () => {
    const { client, seen } = settling(
      () =>
        json(200, {
          status: 200,
          body: {
            lines: [
              { line: 2, sent: true, status: 201, body: RECORD('7') },
              { line: 3, sent: true, status: 422, body: REFUSED },
              { line: 4, sent: false },
            ],
          },
        }),
      {},
    )
    expect(await client.reconcileLines('employee', LOST, CHECKED.lines)).toMatchObject([
      { line: 2, reconciliation: { ok: true, state: 'kept', outcome: { ok: true, value: RECORD('7') } } },
      { line: 3, reconciliation: { ok: true, state: 'kept', outcome: { ok: false, code: 'invalid-values' } } },
      { line: 4, reconciliation: { ok: true, state: 'kept', outcome: { ok: false, code: 'not-sent' } } },
    ])
    expect(asked(seen)).toEqual(['create-lines-answer'])
  })

  // A page refused whole when it was sent -- drift, a lookup that could
  // not vouch -- created nothing, and that refusal is what the server
  // kept: every line is `kept` with it, and nothing is read. Read as the
  // question's own refusal, a page of lines whose keys the database
  // numbers would be `unverifiable` though none was created (watched
  // failing with the kept refusal read as no answer kept: line 3, which
  // no check named, unverifiable, and lines 2 and 4 read by their keys).
  test('settles every line of a page the kept answer refused whole, and reads none', async () => {
    for (const [status, code] of [
      [409, 'drift'],
      [503, 'unavailable'],
    ] as const) {
      const refusal = { code, message: 'Nothing was saved.' }
      const { client, seen } = settling(() => json(200, { status, body: refusal }), {})
      const kept = { ok: true, state: 'kept', outcome: { ok: false, status, ...refusal } }
      expect(await client.reconcileLines('employee', LOST, CHECKED.lines), code).toEqual([
        { line: 2, reconciliation: kept },
        { line: 3, reconciliation: kept },
        { line: 4, reconciliation: kept },
      ])
      expect(asked(seen), code).toEqual(['create-lines-answer'])
    }
  })

  // A line the kept answer says the database lost is read by the token
  // the server named for it, as a create whose answer was lost is (0031).
  test('reads a line the kept answer says was lost, by the token the server named', async () => {
    const lost = { code: 'unknown-outcome', message: 'It may have been saved.', operation: 'create', record: 'k1:9', version: null }
    const { client, seen } = settling(
      () =>
        json(200, {
          status: 200,
          body: {
            lines: [
              { line: 2, sent: true, status: 201, body: RECORD('7') },
              { line: 3, sent: true, status: 422, body: REFUSED },
              { line: 4, sent: true, status: 502, body: lost },
            ],
          },
        }),
      { 'k1:9': json(200, RECORD('9')) },
    )
    expect((await client.reconcileLines('employee', LOST))[2]).toEqual({ line: 4, reconciliation: { ok: true, state: 'present', current: RECORD('9') } })
    expect(asked(seen)).toEqual(['create-lines-answer', 'read k1:9'])
  })

  // With no answer kept -- ten minutes on, a restart, another replica --
  // each line whose key the file gives is read by the token its check
  // named, `present` or `absent`, and every other line is `unverifiable`
  // without a request, since only a person's search can find a record the
  // database numbered; nothing is sent again (watched failing with the
  // check's tokens unread: every line unverifiable).
  test('without a kept answer, reads each line by the token its check named, and says the rest unverifiable unasked', async () => {
    const { client, seen } = settling(() => json(404, NOT_KEPT), { 'k1:7': json(200, RECORD('7')) })
    expect(await client.reconcileLines('employee', LOST, CHECKED.lines)).toEqual([
      { line: 2, reconciliation: { ok: true, state: 'present', current: RECORD('7') } },
      { line: 3, reconciliation: { ok: true, state: 'unverifiable' } },
      { line: 4, reconciliation: { ok: true, state: 'absent' } },
    ])
    expect(asked(seen)).toEqual(['create-lines-answer', 'read k1:7', 'read k1:9'])
  })
})
