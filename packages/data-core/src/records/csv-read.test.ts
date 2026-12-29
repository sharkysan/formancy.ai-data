import { describe, expect, test } from 'vitest'
import { csvHeader, csvRecord } from './csv.js'
import type { CsvCell } from './csv.js'
import { readCsv } from './csv-read.js'
import type { CsvFile, CsvLine } from './csv-read.js'
import { english } from '../test-english.js'

/*
 * A file of records read back (0182): the inverse of csv.ts, so a file the
 * export wrote gives back the cells it was written from, every one. Each
 * case writes through csv.ts and reads through csv-read.ts, never through a
 * spelling typed here, except where the file is one the export never makes
 * -- a semicolon, a header typed by hand, a malformed line -- which is
 * typed as a person's program would save it.
 */

/** The file csv.ts writes of `headers` and `rows`: the byte-order mark, the header, then each row. */
function written(headers: readonly string[], rows: ReadonlyArray<readonly CsvCell[]>): string {
  const parts = [csvHeader(headers), ...rows.map((row) => csvRecord(headers, row))]
  return parts.map((part) => (part.ok ? part.text : `!${part.message}`)).join('')
}

/** The file read, or the test fails with the refusal's words. */
function read(text: string): CsvFile {
  const file = readCsv(text)
  if (!file.ok) throw new Error(`expected a file, got ${file.code} on line ${String(file.line)}: ${file.message}`)
  return file
}

/** Each line's cells, where every line read. */
function cellsOf(lines: readonly CsvLine[]): CsvCell[][] {
  return lines.map((line) => {
    if (!line.ok) throw new Error(`expected line ${String(line.line)} read, got: ${line.message}`)
    return line.cells
  })
}

describe('a file the export wrote', () => {
  // The cells EXPORT_ROWS' customers' names make, restated because
  // data-core cannot depend on the fixtures (data-fixtures' lines.test.ts
  // holds those very rows to this reader): a formula behind its apostrophe
  // and quoted, a comma and quotes, the empty string, a name that starts
  // with an apostrophe, and a negative number the rule leaves alone.
  // Watched failing with the apostrophe left on, with `""` read as NULL,
  // and with a line break inside quotes taken for the cell's and the
  // line's end: "Line 4 has 1 cell where the header has 3."
  test('reads back every cell it was written from, exactly', () => {
    const headers = ['Name', 'Credit limit', 'Notes']
    const rows: CsvCell[][] = [
      ['=HYPERLINK("http://x","y")', '-1.00', null],
      ['Muster "Zug", AG', null, 'one\r\ntwo'],
      ['', null, 'one\ntwo\rthree'],
      ["'s-Hertogenbosch Handel", '0', "'"],
      ['@handle', '+41 44 123 45 67', "''"],
      ['-Infinity', '\tx', '\r\n=x'],
      ['🚚 Zürich', 'it’s', ' '],
    ]
    const file = read(written(headers, rows))
    expect(file.headers).toEqual(headers)
    expect(file.separator).toBe(',')
    expect(cellsOf(file.lines)).toEqual(rows)
    expect(file.lines.map((line) => line.line)).toEqual([2, 3, 4, 5, 6, 7, 8])
  })

  // An unquoted empty cell is NULL and `""` the empty text, PostgreSQL
  // COPY's convention the export writes by (0079), so a reader that took
  // both for one would write '' where NULL was, or the reverse. Watched
  // failing with an unquoted empty cell read as '' -- `['', '', '']` --
  // and with `""` read as NULL -- `[null, null, null]`.
  test('tells NULL, an unquoted empty cell, from the empty text, `""`', () => {
    const file = read(written(['A', 'B', 'C'], [[null, '', null]]))
    expect(cellsOf(file.lines)).toEqual([[null, '', null]])
  })

  // A header is a cell, neutralised as one (0079): an administrator's
  // label that starts as a formula comes back without the apostrophe the
  // file gave it, and is the label a field is headed by again.
  test('takes the apostrophe off a header as off any cell', () => {
    const file = read(written(['=SUM(A1)', "'quoted", 'Plain'], []))
    expect(file.headers).toEqual(['=SUM(A1)', "'quoted", 'Plain'])
    expect(file.lines).toEqual([])
  })

  // The export starts every file with a byte-order mark; a reader that
  // kept it would head the first column U+FEFF + its label, which no field
  // answers. One is dropped, and only one: a second is the header's own.
  test('drops one byte-order mark first, and reads a file without one alike', () => {
    expect(read('﻿Id,Name\r\n1,a\r\n').headers).toEqual(['Id', 'Name'])
    expect(read('Id,Name\r\n1,a\r\n').headers).toEqual(['Id', 'Name'])
    expect(read('﻿﻿Id\r\n').headers).toEqual(['﻿Id'])
  })

  // RFC 4180 ends every record with CRLF; a file a person typed may end
  // lines with LF and leave the last one open. Each reads as the same
  // lines, and the text after the last line break is a line of its own.
  test('ends a line at CRLF or LF, and reads text after the last break as a last line', () => {
    const expected = [
      ['1', 'a'],
      ['2', null],
    ]
    expect(cellsOf(read('Id,Name\r\n1,a\r\n2,\r\n').lines)).toEqual(expected)
    expect(cellsOf(read('Id,Name\n1,a\n2,').lines)).toEqual(expected)
    expect(cellsOf(read('Id,Name\r\n1,a\n2,').lines)).toEqual(expected)
  })

  // A one-column form's NULL is an empty line, which the export writes as
  // CRLF alone: read as anything but a line of one NULL, a file of one
  // column would lose its NULLs.
  test('reads an empty line under one header as one NULL', () => {
    const file = read(written(['Notes'], [[null], ['x'], [null]]))
    expect(cellsOf(file.lines)).toEqual([[null], ['x'], [null]])
  })

  // A form with one readable field labelled "Price; net" heads a file of
  // one column whose header holds a semicolon and no comma, which a header
  // typed with semicolons also is: unquoted, the reader decided a
  // semicolon, read one column as two and refused every line. The export
  // quotes a semicolon, so its own file decides a comma. Watched failing
  // with the semicolon left unquoted: separator ';', headers
  // `['Price', ' net']`.
  test('reads back a file of one column whose header holds a semicolon', () => {
    const file = read(written(['Price; net'], [['12.50'], [null], ['a;b']]))
    expect(file.separator).toBe(',')
    expect(file.headers).toEqual(['Price; net'])
    expect(cellsOf(file.lines)).toEqual([['12.50'], [null], ['a;b']])
  })

  // A quote inside a cell that is not quoted is a character, the only
  // reading it has, as RFC 4180's own readers take it.
  test('reads a quote inside an unquoted cell as a character', () => {
    expect(cellsOf(read('Size,Name\r\n5",a"b\r\n').lines)).toEqual([['5"', 'a"b']])
  })
})

describe('the separator', () => {
  // A spreadsheet in a locale whose list separator is `;` saves its CSV
  // with semicolons (0079 names the opening side of the same fact). The
  // header decides, once, for every line. Watched failing with the
  // separator taken from the first line below the header: a comma file
  // whose first line holds a semicolon read as one column.
  test('is a semicolon where the header holds no comma outside quotes and holds a semicolon', () => {
    const file = read('﻿Id;"Name, first";Notes\r\n1;a,b;"x;y"\r\n')
    expect(file.separator).toBe(';')
    expect(file.headers).toEqual(['Id', 'Name, first', 'Notes'])
    expect(cellsOf(file.lines)).toEqual([['1', 'a,b', 'x;y']])
  })

  // A comma file whose cells hold semicolons is still a comma file: the
  // header alone decides, and a header with a comma outside quotes is a
  // comma header whatever else it holds.
  test('is a comma wherever the header holds one outside quotes, whatever the lines hold', () => {
    expect(read('Id,Name;first\r\n1;2,a\r\n').separator).toBe(',')
    expect(cellsOf(read('Id,Name\r\n1;2;3,a\r\n').lines)).toEqual([['1;2;3', 'a']])
    expect(read('"Id;x"\r\n1\r\n').separator).toBe(',')
    expect(read('Id\r\n1;2\r\n').separator).toBe(',')
  })

  // A quote inside an unquoted header cell -- an inch mark -- is a
  // character, as it is to the scan that reads the cells; counted as
  // opening a quoted stretch, it hid the header's semicolon and every
  // character after it, past the line's end, until a quoted comma in a
  // line below made a two-column semicolon file one column of commas.
  // Watched failing so: separator ',', headers `['Size 5";Name']`.
  test('reads a quote inside an unquoted header cell as a character, as the cells are read', () => {
    const file = read('Size 5";Name\r\n1;a\r\n2;"b, c"\r\n')
    expect(file.separator).toBe(';')
    expect(file.headers).toEqual(['Size 5"', 'Name'])
    expect(cellsOf(file.lines)).toEqual([
      ['1', 'a'],
      ['2', 'b, c'],
    ])
  })
})

describe('a file that cannot be read', () => {
  // No header, no columns: there is nothing to match a field to, and the
  // byte-order mark alone is no header either.
  test('is refused when it is empty', () => {
    expect(readCsv('')).toMatchObject({ ok: false, code: 'empty', line: 1 })
    expect(readCsv('﻿')).toMatchObject({ ok: false, code: 'empty', line: 1 })
  })

  // A quote that never closes runs to the end of the file: where any line
  // after it ends cannot be told, so the file is refused, naming the line
  // the quote opened on, not the file's last.
  test('is refused at a quote that never closes, naming the line it opened on', () => {
    const file = readCsv('Id,Name\r\n1,a\r\n2,"b\r\n3,c\r\n')
    expect(file).toMatchObject({ ok: false, code: 'malformed', line: 3 })
    expect(file.ok ? '' : file.message).toBe('Line 3 opens a quote that never closes.')
  })

  // After a closing quote come a separator or the line's end; anything
  // else leaves every later line's end a guess -- `"b"c,"d` could be read
  // two ways -- so the file is refused there rather than lines guessed.
  test('is refused at a quote in the middle of a cell, naming its line', () => {
    const file = readCsv('Id,Name\r\n1,a\r\n2,"b"c\r\n3,d\r\n')
    expect(file).toMatchObject({ ok: false, code: 'malformed', line: 3 })
    expect(file.ok ? '' : file.message).toBe(
      'Line 3 has a quote in the middle of a cell: a quoted cell ends at its closing quote, then a separator or the line’s end.',
    )
  })

  // A header that cannot be read heads no column, and every line under it
  // would be matched to nothing: the header's problems are the file's.
  test('is refused for a header with a carriage return outside quotes, or a NUL', () => {
    expect(readCsv('Id\rName\r\n1\r\n')).toMatchObject({ ok: false, code: 'malformed', line: 1 })
    const nul = readCsv('Id,Na\u0000me\r\n1,a\r\n')
    expect(nul).toMatchObject({ ok: false, code: 'malformed', line: 1 })
    expect(nul.ok ? '' : nul.message).toContain('column 2')
  })
})

describe('a line that cannot be read', () => {
  // A line a cell short shifts every column after the gap onto the wrong
  // field, and one a cell long has a value no header names: either is
  // refused, that line alone, since its own end is certain and the lines
  // around it read. Watched failing with the count unchecked: both lines
  // read as lines.
  test('is refused, alone, where it has a cell more or fewer than the header', () => {
    const file = read('Id,Name,Notes\r\n1,a,x\r\n2,b\r\n3,c,y,z\r\n4,d,w\r\n')
    expect(english(file.lines)).toEqual([
      { line: 2, ok: true, cells: ['1', 'a', 'x'] },
      { line: 3, ok: false, message: 'Line 3 has 2 cells where the header has 3.' },
      { line: 4, ok: false, message: 'Line 4 has 4 cells where the header has 3.' },
      { line: 5, ok: true, cells: ['4', 'd', 'w'] },
    ])
  })

  // PostgreSQL's text holds no NUL and the export never writes one
  // (0079); a UTF-8 file cannot spell an unpaired surrogate. One rule for
  // both engines, the writer's: the line is refused, naming the header and
  // never the value (0011).
  test('is refused, naming the header and not the value, where a cell holds a NUL or an unpaired surrogate', () => {
    for (const cell of ['a\u0000b', '\ud800x']) {
      const file = read(`Id,Secret column\r\n1,${cell}\r\n2,ok\r\n`)
      expect(file.lines[0]).toMatchObject({ line: 2, ok: false })
      const message = file.lines[0]?.ok === false ? file.lines[0].message : ''
      expect(message).toContain('Secret column')
      expect(message).not.toContain(cell)
      expect(file.lines[1]).toEqual({ line: 3, ok: true, cells: ['2', 'ok'] })
    }
  })

  // The export quotes every value holding a CR, so a CR outside quotes is
  // never its; nor is it a line's end here, since only LF and CRLF end
  // one, so the line runs on to the next LF and is refused, and the lines
  // after it read. Watched failing with a lone CR read as a character:
  // the line read, and so did a header holding one.
  test('is refused where a carriage return stands outside quotes, not followed by a line feed', () => {
    const file = read('Id,Name\r\n1,a\rb\r\n2,c\r\n')
    expect(english(file.lines)).toEqual([
      { line: 2, ok: false, message: 'Line 2 holds a carriage return outside quotes, which ends no line: quote the cell that holds it.' },
      { line: 3, ok: true, cells: ['2', 'c'] },
    ])
  })
})
