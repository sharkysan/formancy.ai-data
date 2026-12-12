import type { RuntimeRefusal, UnknownOutcome } from '../runtime.js'
import { LIST_PAGE_SIZE } from '../runtime.js'
import type { CsvCell } from './csv.js'
import type { LinesColumn, LinesMap } from './lines.js'
import type { FormRecord, PlanRefusal } from './plan-types.js'
import { refuse } from './prepare.js'

/*
 * A page of a file's lines as the runtime plane carries it (0183): the
 * file's header, each line's cells as the reader made them and the
 * client's number for it, and the person's map of columns to fields where
 * they gave one. What is decided of the body alone is here -- its shape,
 * held to a page, one cell per header and no line number twice -- and the
 * wire shapes are declared beside it, so the server that answers
 * (`routes/runtime-lines.ts`) and the client that sends compile against
 * one shape (0029). Which field each column fills, and what each cell
 * says, are the form's to read: `linesColumns` and `lineAnswers`, on the
 * server, so a client cannot send answers the reading would not make.
 */

/**
 * `POST /v1/forms/:id/records/check-lines`, `…/create-lines` and
 * `…/create-lines-answer` (0183): the file's headers, one to a page of its
 * lines -- `line` the client's number for each, echoed in its answer and
 * trusted for nothing else, and `cells` one per header, text or NULL --
 * and `map`, one entry per header, where the person gave the columns their
 * fields; left out, the server reads the headers as `linesMap` does.
 */
export interface LinesBody {
  headers: string[]
  map?: LinesMap
  lines: Array<{ line: number; cells: CsvCell[] }>
}

/**
 * What a check says of one line: 200 with the record its create would
 * make, by the token its key makes, where the file gives the key -- `null`
 * where the database numbers it -- or the status and body a create of the
 * line alone would be refused with, before anything is written. Advice and
 * not a promise: the database can still refuse a line it did not see.
 */
export type LineCheck = { line: number; status: 200; record: string | null } | { line: number; status: number; body: RuntimeRefusal }

/** 200 to `check-lines`: each column of the file, written to its field or why not, and each line's check, in the order sent. */
export interface LinesChecked {
  columns: LinesColumn[]
  lines: LineCheck[]
}

/**
 * What became of one line of `create-lines`: the status and body
 * `POST …/records/create` would have answered for it alone -- 201 with the
 * record as stored, its refusal, or 502 `unknown-outcome` -- or
 * `sent: false`, a line no statement was sent for, because the deadline
 * passed or a line before it left the connection in doubt.
 */
export type LineOutcome = { line: number; sent: true; status: number; body: FormRecord | RuntimeRefusal | UnknownOutcome } | { line: number; sent: false }

/** 200 to `create-lines`: each line's outcome, in the order sent. */
export interface LinesCreated {
  lines: LineOutcome[]
}

/**
 * 200 to `create-lines-answer`: the status and body a `create-lines`
 * sending whose answer was lost was given -- 200 with each line's outcome,
 * or the refusal of the whole page, nothing created -- wrapped, so a page
 * refused whole is never read as the route's own refusal, `not-kept`.
 */
export interface LinesKept {
  status: number
  body: LinesCreated | RuntimeRefusal
}

const SHAPE = 'Expected { headers, map?, lines: [{ line, cells }] }.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isCell = (cell: unknown): cell is CsvCell => cell === null || typeof cell === 'string'
const cellsSaid = (count: number): string => (count === 1 ? '1 cell' : `${String(count)} cells`)

/**
 * A page of a file's lines by its shape alone, or `invalid-request`: the
 * headers, at least one, each text; `map`, absent or a list, whose
 * entries `linesColumns` reads against the form; and one to a page,
 * `LIST_PAGE_SIZE`, of lines, each a whole number from 1 and one cell per
 * header, text or NULL, no number twice -- the bound every request over
 * many records has (0165, 0173). Read by the route before it reads a
 * write id or asks the store, so a body past a page is refused before any
 * statement. Any other property is not read, and what is read is copied.
 */
export function readLinesBody(body: unknown): { ok: true; body: LinesBody } | PlanRefusal {
  if (!isRecord(body)) return refuse('invalid-request', SHAPE)
  const headers = body['headers']
  if (!Array.isArray(headers) || headers.length === 0 || !headers.every((header) => typeof header === 'string')) return refuse('invalid-request', SHAPE)
  const map = body['map']
  if (map !== undefined && !Array.isArray(map)) return refuse('invalid-request', SHAPE)
  const sent = body['lines']
  if (!Array.isArray(sent)) return refuse('invalid-request', SHAPE)
  if (sent.length < 1 || sent.length > LIST_PAGE_SIZE)
    return refuse('invalid-request', `A request carries from 1 to ${String(LIST_PAGE_SIZE)} lines: a page of a file.`)
  const lines: LinesBody['lines'] = []
  const seen = new Set<number>()
  for (const entry of sent as unknown[]) {
    if (!isRecord(entry)) return refuse('invalid-request', SHAPE)
    const { line, cells } = entry
    if (typeof line !== 'number' || !Number.isSafeInteger(line) || line < 1 || !Array.isArray(cells) || !cells.every(isCell))
      return refuse('invalid-request', SHAPE)
    if (cells.length !== headers.length)
      return refuse('invalid-request', `Line ${String(line)} has ${cellsSaid(cells.length)} where the header has ${String(headers.length)}.`)
    if (seen.has(line)) return refuse('invalid-request', `Line ${String(line)} is sent twice: each line of a page is sent once.`)
    seen.add(line)
    lines.push({ line, cells: [...cells] })
  }
  return { ok: true, body: { headers: [...headers], ...(map === undefined ? {} : { map: [...(map as LinesMap)] }), lines } }
}
