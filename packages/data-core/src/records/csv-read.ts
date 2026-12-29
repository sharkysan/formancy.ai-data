import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { UNENCODABLE, unencodableHeader } from './csv.js'
import type { CsvCell } from './csv.js'

/*
 * A file of records read back (0182): the inverse of csv.ts, so a file the
 * export wrote gives back exactly the cells it was written from. Pure and
 * isomorphic, over text: the bytes are decoded as UTF-8 by whoever holds
 * them, since data-core has no `TextDecoder` typing (formancy.ai 0008), and
 * no other code page is ever guessed.
 *
 * - One byte-order mark first is dropped, as the export writes one.
 * - A line ends at CRLF or LF outside quotes; text after the last end is a
 *   last line of its own, so a file typed by hand reads. A CR outside
 *   quotes not followed by LF ends nothing: the export never writes one,
 *   and its line is refused.
 * - A cell starting with `"` is quoted: `""` inside is one quote, a line
 *   break inside is the value's, and after the closing quote come a
 *   separator or the line's end. A quote inside a cell that is not quoted
 *   is a character.
 * - An unquoted empty cell is NULL and `""` the empty text, PostgreSQL
 *   COPY's convention the export writes by (0079).
 * - One leading apostrophe is taken off every cell that has one, headers
 *   included, after unquoting: 0079's rule undone.
 * - The separator is a comma, unless the header holds no comma outside
 *   quotes and holds a semicolon: then a semicolon, for every line.
 *
 * What cannot be read is refused, by the number a spreadsheet gives its
 * row, the header's 1. The file is refused where no line after the fault
 * can be told -- a quote that never closes or one in the middle of a cell
 * -- and where the header cannot be read; a line is refused alone where
 * its own end is certain: a cell more or fewer than the header, a CR
 * outside quotes, and text the writer refuses to write -- a NUL, which
 * PostgreSQL's text cannot hold, or an unpaired surrogate.
 */

/** What separates a file's cells: a comma, or a semicolon where the header says so. */
export type CsvSeparator = ',' | ';'

/** One line below the header, numbered as a spreadsheet numbers its row: its cells, one per header, or why it cannot be read. */
export type CsvLine = { line: number; ok: true; cells: CsvCell[] } | ({ line: number; ok: false } & Sentence)

/** A file read: its separator, its headers, and every line below them in order. */
export interface CsvFile {
  ok: true
  separator: CsvSeparator
  headers: string[]
  lines: CsvLine[]
}

/** A file that cannot be read at all: `empty`, or `malformed` on `line`. */
export interface CsvReadRefusal extends Sentence {
  ok: false
  code: 'empty' | 'malformed'
  line: number
}

const BOM = '﻿'

/** One record as scanned from `start`: its cells, where the next begins, and whether a CR stood outside quotes. */
type Scanned = { ok: true; cells: CsvCell[]; next: number; strayReturn: boolean } | { ok: false; fault: 'unclosed' | 'mid-cell' }

/** A quoted cell from the quote at `start`: its text and where the scan goes on, or `null` where no closing quote follows. */
function quotedCell(text: string, start: number): { value: string; after: number } | null {
  let value = ''
  let from = start + 1
  for (;;) {
    const quote = text.indexOf('"', from)
    if (quote < 0) return null
    value += text.slice(from, quote)
    if (text[quote + 1] !== '"') return { value, after: quote + 1 }
    value += '"'
    from = quote + 2
  }
}

/** Where a record ends at `at`, if it does: past its LF or CRLF, or the text's end; `null` where it does not end here. */
function recordEnd(text: string, at: number): number | null {
  if (at >= text.length) return text.length
  if (text[at] === '\n') return at + 1
  if (text[at] === '\r' && text[at + 1] === '\n') return at + 2
  return null
}

/** The record starting at `start`, read with `separator`. */
function scan(text: string, start: number, separator: CsvSeparator): Scanned {
  const cells: CsvCell[] = []
  let strayReturn = false
  let at = start
  for (;;) {
    if (text[at] === '"') {
      const quoted = quotedCell(text, at)
      if (quoted === null) return { ok: false, fault: 'unclosed' }
      cells.push(quoted.value)
      at = quoted.after
      if (text[at] !== separator && recordEnd(text, at) === null) return { ok: false, fault: 'mid-cell' }
    } else {
      let end = at
      while (end < text.length && text[end] !== separator && text[end] !== '\n') {
        if (text[end] === '\r') {
          if (text[end + 1] === '\n') break
          strayReturn = true
        }
        end += 1
      }
      cells.push(end === at ? null : text.slice(at, end))
      at = end
    }
    if (text[at] === separator) {
      at += 1
      continue
    }
    return { ok: true, cells, next: recordEnd(text, at) as number, strayReturn }
  }
}

/**
 * The header's separator: a semicolon where the header line holds no comma
 * outside quotes and holds a semicolon, otherwise a comma. A quote opens a
 * quoted cell only at a cell's start -- the line's, or after a comma or a
 * semicolon -- and closes as `quotedCell` closes it, so a quoted
 * `"Name, first"` hides its comma whichever separator is read, and a quote
 * inside an unquoted cell is the character `scan` reads it as.
 */
function separatorOf(text: string): CsvSeparator {
  let commas = 0
  let semicolons = 0
  let cellStart = true
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at]
    if (cellStart && char === '"') {
      const quoted = quotedCell(text, at)
      // A quote that never closes is the header's fault, which `scan` says.
      if (quoted === null) break
      at = quoted.after - 1
      cellStart = false
      continue
    }
    if (char === '\n') break
    if (char === ',') commas += 1
    if (char === ';') semicolons += 1
    cellStart = char === ',' || char === ';'
  }
  return commas === 0 && semicolons > 0 ? ';' : ','
}

/** 0079's apostrophe undone: one taken off a cell that starts with one. */
const undone = (cell: CsvCell): CsvCell => (cell !== null && cell.startsWith("'") ? cell.slice(1) : cell)

function malformed(line: number, said: Sentence): CsvReadRefusal {
  return { ok: false, code: 'malformed', line, ...said }
}

function faultOf(line: number, fault: 'unclosed' | 'mid-cell'): CsvReadRefusal {
  return fault === 'unclosed'
    ? malformed(line, sentence('Line {line} opens a quote that never closes.', { line }))
    : malformed(
        line,
        sentence('Line {line} has a quote in the middle of a cell: a quoted cell ends at its closing quote, then a separator or the line’s end.', { line }),
      )
}

/** That a line has another number of cells than its header, read from a file or sent in a request (`readLinesBody`). */
export const otherCells = (line: number, cells: number, headers: number): Sentence =>
  cells === 1
    ? sentence('Line {line} has 1 cell where the header has {headers}.', { line, headers })
    : sentence('Line {line} has {cells} cells where the header has {headers}.', { line, cells, headers })

/** One line below the header, read or refused alone. */
function lineOf(line: number, scanned: Extract<Scanned, { ok: true }>, headers: readonly string[]): CsvLine {
  if (scanned.strayReturn) {
    return { line, ok: false, ...sentence('Line {line} holds a carriage return outside quotes, which ends no line: quote the cell that holds it.', { line }) }
  }
  if (scanned.cells.length !== headers.length) return { line, ok: false, ...otherCells(line, scanned.cells.length, headers.length) }
  const cells = scanned.cells.map(undone)
  const bad = cells.findIndex((cell) => cell !== null && UNENCODABLE.test(cell))
  if (bad >= 0) {
    const header = headers[bad] as string
    return {
      line,
      ok: false,
      ...sentence('Line {line}: {header} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.', { line, header }),
    }
  }
  return { line, ok: true, cells }
}

/**
 * The file `text` holds, decoded already: its separator, its headers and
 * every line below them, each read or refused -- or the refusal of the
 * whole file, naming the line it could read no further than. A header
 * cell that is unquoted and empty is the empty heading, which no field
 * has.
 */
export function readCsv(text: string): CsvFile | CsvReadRefusal {
  const body = text.startsWith(BOM) ? text.slice(1) : text
  if (body === '') return { ok: false, code: 'empty', line: 1, message: 'The file is empty: it has no header.' }
  const separator = separatorOf(body)
  const header = scan(body, 0, separator)
  if (!header.ok) return faultOf(1, header.fault)
  if (header.strayReturn)
    return malformed(1, sentence('Line 1, the header, holds a carriage return outside quotes, which ends no line: quote the cell that holds it.'))
  const headers = header.cells.map((cell) => undone(cell) ?? '')
  const bad = headers.findIndex((cell) => UNENCODABLE.test(cell))
  if (bad >= 0) return malformed(1, unencodableHeader(bad + 1))

  const lines: CsvLine[] = []
  let at = header.next
  for (let line = 2; at < body.length; line += 1) {
    const scanned = scan(body, at, separator)
    if (!scanned.ok) return faultOf(line, scanned.fault)
    lines.push(lineOf(line, scanned, headers))
    at = scanned.next
  }
  return { ok: true, separator, headers, lines }
}
