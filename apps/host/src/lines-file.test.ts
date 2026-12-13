import { describe, expect, test } from 'vitest'
import { readLinesFile } from '@formancy/data-client'
import type { CsvLine, LinesFile } from '@formancy/data-client'
import { checkDoubt, created, createThem, reconciled, stop } from './lines-flow.js'
import type { LinesSource } from './lines-flow.js'
import { notCreatedFile, notCreatedName, notCreatedOf } from './lines-file.js'
import { NOT_CREATED_HEADER } from './lines-mapping.js'
import { headingsOf } from './lines-said.js'
import { checkedAll, createAnswer, fileOf, lost, ORDERS, pageOf, probedWith } from './test-lines.js'

/*
 * The file of a CSV file's lines a run did not create (0185): the
 * header, those lines as the file held them, and a last column
 * `(not created)` saying why, written by the export's own writer -- so a
 * person mends that file and chooses it again, and the reader gives back
 * every cell exactly, NULL apart from the empty text and a formula behind
 * its apostrophe (0079, 0182). Pure but for the Blob it makes; the page
 * saves it as the export is saved (save-file.ts).
 */

const SOURCE = (read: LinesFile, name = 'orders.csv'): LinesSource => ({ name, separator: read.separator, headers: read.headers, lines: read.lines })

/** The file read back by data-client's reader: its headers and every line's cells. */
async function readBack(file: Blob): Promise<{ headers: string[]; lines: CsvLine[] }> {
  const read = await readLinesFile(file)
  if (!read.ok) throw new Error(read.message)
  return { headers: read.headers, lines: read.lines }
}

describe('the file of lines not created', () => {
  // Read back by the reader, the file is the header, the lines named --
  // in the file's order, each cell exactly as the file held it -- and why
  // each was not created. A writer of its own would lose what the
  // export's keeps: an empty cell's NULL against `""`'s empty text, and
  // the apostrophe a formula cell carries, which the reader takes off.
  test('holds the header, those lines as the file held them, and why, read back exactly', async () => {
    const read = await readLinesFile(new Blob(['Customer (key);Notes\r\nk1:1;""\r\nk1:2;\r\nk1:3;\'=SUM(A1)\r\nk1:4;"two\r\nlines"\r\n']))
    if (!read.ok) throw new Error(read.message)
    const why = new Map([
      [5, 'Not sent, so not created.'],
      [2, 'Customer: Choose one of the options.'],
      [3, 'Not sent, so not created.'],
      [4, 'A record with this Order number already exists.'],
    ])
    const made = notCreatedFile(SOURCE(read), why)
    if (!made.ok) throw new Error(made.message)
    expect(made.name).toBe('orders-not-created.csv')
    expect(made.left).toEqual([])
    expect(await readBack(made.file)).toEqual({
      headers: ['Customer (key)', 'Notes', NOT_CREATED_HEADER],
      lines: [
        { line: 2, ok: true, cells: ['k1:1', '', 'Customer: Choose one of the options.'] },
        { line: 3, ok: true, cells: ['k1:2', null, 'Not sent, so not created.'] },
        { line: 4, ok: true, cells: ['k1:3', '=SUM(A1)', 'A record with this Order number already exists.'] },
        { line: 5, ok: true, cells: ['k1:4', 'two\r\nlines', 'Not sent, so not created.'] },
      ],
    })
  })

  // A file of lines not created chosen again, and not created again,
  // keeps one `(not created)` column, the newest why: a second one would
  // stack a column per round.
  test('chosen again, keeps one last column of why, and one suffix to its name', async () => {
    const read = await readLinesFile(new Blob([`Amount,${NOT_CREATED_HEADER}\r\n12.5,Send an exact decimal.\r\n`]))
    if (!read.ok) throw new Error(read.message)
    const made = notCreatedFile(SOURCE(read, 'orders-not-created.csv'), new Map([[2, 'Amount: Too many digits.']]))
    if (!made.ok) throw new Error(made.message)
    expect(made.name).toBe('orders-not-created.csv')
    expect(await readBack(made.file)).toEqual({
      headers: ['Amount', NOT_CREATED_HEADER],
      lines: [{ line: 2, ok: true, cells: ['12.5', 'Amount: Too many digits.'] }],
    })
  })

  // A line the reader could not read has no cells anybody knows: written
  // as empty cells it would be read back as a line of NULLs and created
  // as one. It is left out, and named, for the page to say.
  test('leaves out a line the reader could not read, and names it', async () => {
    const read = await readLinesFile(new Blob(['Customer (key),Amount\r\nk1:1\r\nk1:2,2.50\r\n']))
    if (!read.ok) throw new Error(read.message)
    const made = notCreatedFile(SOURCE(read), new Map([[2, 'Line 2 has 1 cell where the header has 2.']]))
    if (!made.ok) throw new Error(made.message)
    expect(made.left).toEqual([2])
    const back = await readLinesFile(made.file)
    expect(back).toMatchObject({ ok: false, code: 'no-lines' })
  })

  // The name keeps the file's own, with the suffix once.
  test('is named after the file chosen', () => {
    expect(notCreatedName('orders.csv')).toBe('orders-not-created.csv')
    expect(notCreatedName('Bestellungen 2026.CSV')).toBe('Bestellungen 2026-not-created.csv')
    expect(notCreatedName('orders')).toBe('orders-not-created.csv')
  })
})

describe('which lines it holds', () => {
  const HEADINGS = headingsOf(ORDERS)

  // The preview's file is the lines refused: by the check, each field by
  // its heading, and by the reader or for its size, in its own sentence.
  test('in the preview, every line refused, with the check’s or the reader’s why', async () => {
    const read = await readLinesFile(new Blob(['Customer (key),Amount\r\nk1:1,1.50\r\nk1:2,2.50\r\nk1:3\r\n']))
    if (!read.ok) throw new Error(read.message)
    const preview = checkedAll(probedWith(read), [2])
    expect(notCreatedOf(preview, HEADINGS)).toEqual(
      new Map([
        [2, 'Amount: Send an exact decimal, such as 1234.56.'],
        [4, 'Line 4 has 1 cell where the header has 2.'],
      ]),
    )
  })

  // After the creates, every line not created: those refused before, a
  // create's refusal, those not sent, and those only a search can settle,
  // said so; never a line created, or found by its key.
  test('after the creates, every line not created, and none created or found', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(5)), [3]))
    const page = pageOf(creating)
    const stopped = created(stop(creating), page, createAnswer(page, [5, 6]))
    expect(notCreatedOf(stopped, HEADINGS)).toEqual(
      new Map([
        [3, 'Amount: Send an exact decimal, such as 1234.56.'],
        [5, 'Not sent, so not created.'],
        [6, 'Not sent, so not created.'],
      ]),
    )
    const lostRun = createThem(checkedAll(probedWith(await fileOf(2))))
    const lostPage = pageOf(lostRun)
    const settled = reconciled(checkDoubt(created(lostRun, lostPage, lost(lostPage))), [
      { line: 2, reconciliation: { ok: true, state: 'present', current: { record: 'k1:1', version: '1', answers: {} } } },
      { line: 3, reconciliation: { ok: true, state: 'unverifiable' } },
    ])
    expect(notCreatedOf(settled, HEADINGS)).toEqual(
      new Map([[3, 'It may have been created: only a search of yours can tell. Search for it before choosing it again.']]),
    )
  })
})
