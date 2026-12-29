import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'

/*
 * The text of an exported file (0079): RFC 4180, comma-separated, a record
 * per line ended by CRLF, the last included, in UTF-8 after a byte-order
 * mark. Pure and isomorphic: the server counts the bytes, since `data-core`
 * has no `TextEncoder` typing (formancy.ai 0008).
 *
 * - A cell is quoted when it holds `"`, `,`, `;`, CR or LF, or is the
 *   empty string; a quote inside is doubled. The semicolon is the file
 *   reader's (0182): a one-column file headed `Price; net` reads back as
 *   one column only quoted. A line break inside a value is
 *   written as stored, inside the quotes. NULL is an empty cell, unquoted:
 *   PostgreSQL's COPY CSV convention, by which a reader that knows it tells
 *   '' from NULL. Excel cannot.
 * - A byte-order mark first: without one, Excel on Windows reads the file in
 *   the system's code page. A reader that does not expect one glues U+FEFF
 *   to the first header (Python's csv without `utf-8-sig`, cut, awk).
 * - Comma, always. Excel in a locale whose list separator is `;` opens the
 *   file as one column; a `sep=,` line would fix Excel and be a data row to
 *   everything else, so none is written.
 *
 * And one rule against formula injection (CWE-1236): a cell that starts
 * with one of OWASP's formula characters -- `=`, `+`, `-`, `@`, TAB, CR --
 * and is not a number gets one apostrophe in front, and so does a cell that
 * already starts with an apostrophe. So taking one leading apostrophe off
 * every cell that has one gives back every cell exactly. What it costs: a
 * phone number `+41 …`, an `@handle` or PostgreSQL's `-Infinity` carries an
 * apostrophe the database does not hold. Not covered: a cell starting with
 * a space, or a full-width `＝`, which OWASP's list does not name.
 */

/** The byte-order mark the file starts with. */
const BOM = '﻿'

/** What ends every record of the file, the last included. */
const CRLF = '\r\n'

/** A cell as the file holds it before quoting: text, or NULL. */
export type CsvCell = string | null

/** A cell's text the file cannot carry: an unpaired surrogate, which UTF-8 has no spelling for, or a NUL. Its sentence names the column, never the value (0011). */
export interface CsvRefusal extends Sentence {
  ok: false
  code: 'unencodable'
}

/** Text of the file -- a header or one record, ended by CRLF -- or why it cannot be written. */
export type CsvText = { ok: true; text: string } | CsvRefusal

/** Where a spreadsheet starts reading a formula. */
const FORMULA_START = /^[=+\-@\t\r]/
/**
 * A number a spreadsheet reads as one: every canonical integer and decimal,
 * and every `String(n)` of a finite float. The file's reader takes a float's
 * cell as a number by this same pattern (0182).
 */
export const NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/
/** In `u` mode a surrogate pair is one code point and only an unpaired surrogate is `Cs`. The file's reader refuses what this finds as the writer does (0182). */
// eslint-disable-next-line no-control-regex -- NUL is a character a file cannot hold, which the pattern exists to find
export const UNENCODABLE = /[\p{Cs}\u0000]/u
/** A semicolon among them: the file's reader takes a header holding one and no comma for a semicolon file's (0182). */
const NEEDS_QUOTES = /[",;\r\n]/

/** One apostrophe in front of a formula's start or an apostrophe, so one taken off every cell that has one gives back the cell. */
function neutralised(cell: string): string {
  return cell.startsWith("'") || (FORMULA_START.test(cell) && !NUMBER.test(cell)) ? `'${cell}` : cell
}

function quoted(cell: CsvCell): string {
  if (cell === null) return ''
  const text = neutralised(cell)
  return text === '' || NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function unencodable(said: Sentence): CsvRefusal {
  return { ok: false, code: 'unencodable', ...said }
}

/** That a file cannot hold the header of the column at `place`, counted from 1: the writer's refusal, and the reader's (0182). */
export const unencodableHeader = (place: number): Sentence =>
  sentence('The header of column {place} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.', { place })

const line = (cells: readonly CsvCell[]): string => `${cells.map(quoted).join(',')}${CRLF}`

/** The file's first line: the byte-order mark, then a cell per header. A header is a cell, and is neutralised as one. */
export function csvHeader(headers: readonly string[]): CsvText {
  const bad = headers.findIndex((header) => UNENCODABLE.test(header))
  if (bad >= 0) return unencodable(unencodableHeader(bad + 1))
  return { ok: true, text: `${BOM}${line(headers)}` }
}

/**
 * One record of the file: a cell per column, under `headers`, which name a
 * column whose cell cannot be written. Throws when the two differ in
 * number: a record and its header that disagree are the caller's mistake.
 */
export function csvRecord(headers: readonly string[], cells: readonly CsvCell[]): CsvText {
  if (cells.length !== headers.length) throw new Error(`A record of ${String(cells.length)} cells under ${String(headers.length)} headers.`)
  const bad = cells.findIndex((cell) => cell !== null && UNENCODABLE.test(cell))
  if (bad >= 0)
    return unencodable(sentence('{header} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.', { header: headers[bad] as string }))
  return { ok: true, text: line(cells) }
}
