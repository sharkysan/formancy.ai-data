import { describe, expect, test } from 'vitest'
import { LIST_PAGE_SIZE, REQUEST_BODY_MAX_BYTES } from '../runtime.js'
import { readLinesBody } from './lines-body.js'
import { english } from '../test-english.js'

/*
 * A request carrying a page of a file's lines (0183), by its shape alone:
 * what `check-lines`, `create-lines` and `create-lines-answer` read before
 * anything else, so a body that is not one is refused before the write id
 * is read or the store asked. What each cell says, and which field each
 * column fills, are the form's to read (`linesColumns`, `lineAnswers`).
 */

const HEADERS = ['Order date', 'Notes']
const page = (count: number) => Array.from({ length: count }, (_, index) => ({ line: index + 2, cells: ['2026-12-12', `line ${String(index + 2)}`] }))
const SHAPE = { ok: false, code: 'invalid-request', message: 'Expected { headers, map?, lines: [{ line, cells }] }.' }

describe('readLinesBody', () => {
  // A request is a page of a file: one to LIST_PAGE_SIZE lines, the bound
  // every request over many records has (0165, 0173), never a number of
  // its own, so a body past a page is refused before any statement.
  // Watched failing with the bound taken out: 51 lines were read.
  test('reads one to a page of lines, and refuses none or more', () => {
    expect(readLinesBody({ headers: HEADERS, lines: page(1) })).toEqual({ ok: true, body: { headers: HEADERS, lines: page(1) } })
    expect(readLinesBody({ headers: HEADERS, lines: page(LIST_PAGE_SIZE) })).toEqual({ ok: true, body: { headers: HEADERS, lines: page(LIST_PAGE_SIZE) } })
    const bound = { ok: false, code: 'invalid-request', message: 'A request carries from 1 to 50 lines: a page of a file.' }
    expect(readLinesBody({ headers: HEADERS, lines: [] })).toEqual(bound)
    expect(readLinesBody({ headers: HEADERS, lines: page(LIST_PAGE_SIZE + 1) })).toEqual(bound)
  })

  // The headers are text, at least one; each line is a number and its
  // cells, each text or NULL, as the reader makes them -- anything else is
  // no line a reading made, and the whole body is refused rather than the
  // lines that fit sent. What is read is a copy of those, nothing else.
  // Watched failing with a cell's type unchecked: the line whose cells
  // were `["a", 7]` was read, and 7 would have reached the codecs as an
  // answer no reading of a file makes.
  test('refuses a body that is not { headers, lines: [{ line, cells }] }, and keeps only what it reads', () => {
    for (const body of [
      null,
      [],
      'lines',
      {},
      { headers: HEADERS },
      { lines: page(1) },
      { headers: [], lines: page(1) },
      { headers: ['Order date', 7], lines: page(1) },
      { headers: HEADERS, lines: {} },
      { headers: HEADERS, lines: [null] },
      { headers: HEADERS, lines: [{ cells: ['a', 'b'] }] },
      { headers: HEADERS, lines: [{ line: '2', cells: ['a', 'b'] }] },
      { headers: HEADERS, lines: [{ line: 0, cells: ['a', 'b'] }] },
      { headers: HEADERS, lines: [{ line: 2.5, cells: ['a', 'b'] }] },
      { headers: HEADERS, lines: [{ line: 2, cells: 'a,b' }] },
      { headers: HEADERS, lines: [{ line: 2, cells: ['a', 7] }] },
      { headers: HEADERS, lines: [{ line: 2, cells: ['a', { value: 'b' }] }] },
    ])
      expect(readLinesBody(body), JSON.stringify(body)).toEqual(SHAPE)
    expect(readLinesBody({ headers: HEADERS, lines: [{ line: 2, cells: ['2026-12-12', null], answers: { notes: 'x' } }], answers: {} })).toEqual({
      ok: true,
      body: { headers: HEADERS, lines: [{ line: 2, cells: ['2026-12-12', null] }] },
    })
  })

  // A line has one cell per header, as the reader holds every line it
  // reads to: a line of another length is no line of that file, and its
  // cells cannot be given to the columns. Refused naming it, as the reader
  // words it, before `lineAnswers`, which throws for such a line. Watched
  // failing with the count unchecked: the short line's body was read.
  test('refuses a line whose cells are not one per header, naming it', () => {
    expect(english(readLinesBody({ headers: HEADERS, lines: [{ line: 7, cells: ['2026-12-12'] }] }))).toEqual({
      ok: false,
      code: 'invalid-request',
      message: 'Line 7 has 1 cell where the header has 2.',
    })
    expect(english(readLinesBody({ headers: HEADERS, lines: [...page(1), { line: 9, cells: ['a', 'b', 'c'] }] }))).toEqual({
      ok: false,
      code: 'invalid-request',
      message: 'Line 9 has 3 cells where the header has 2.',
    })
  })

  // A line's number is the client's, echoed in its answer and trusted for
  // nothing else; two lines under one number would be two answers a page
  // could not tell apart. Watched failing with the check left out: both
  // lines were read.
  test('refuses a line number sent twice', () => {
    expect(readLinesBody({ headers: HEADERS, lines: [...page(2), { line: 2, cells: ['a', 'b'] }] })).toEqual({
      ok: false,
      code: 'invalid-request',
      message: 'Line 2 is sent twice: each line of a page is sent once.',
    })
  })

  // The map is the person's, one entry per column, and what each entry
  // may say is `linesColumns`' to decide, against the form: here it is
  // only an array or absent, and is kept as sent. Watched failing with the
  // map dropped from the copy: a person's map was replaced by the default.
  test('keeps a map as sent, and refuses one that is not a list', () => {
    const map = [null, { field: 'notes', holds: 'value' }]
    expect(readLinesBody({ headers: HEADERS, map, lines: page(1) })).toEqual({ ok: true, body: { headers: HEADERS, map, lines: page(1) } })
    const odd = [{ field: 'notes', holds: 'nonsense' }, 3]
    expect(readLinesBody({ headers: HEADERS, map: odd, lines: page(1) })).toEqual({ ok: true, body: { headers: HEADERS, map: odd, lines: page(1) } })
    for (const map of [null, {}, 'notes']) expect(readLinesBody({ headers: HEADERS, map, lines: page(1) })).toEqual(SHAPE)
  })

  // The server's body limit is data-core's, so a client that cuts a file
  // into pages counts against the number the server refuses past (0183).
  test('names the largest body the server takes, a mebibyte', () => {
    expect(REQUEST_BODY_MAX_BYTES).toBe(1024 * 1024)
  })
})
