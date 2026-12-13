import { describe, expect, test } from 'vitest'
import { EXPORT_MAX_BYTES, readLinesFile } from '@formancy/data-client'
import type { CreateLinesOutcome, LinesColumn, LinesFile } from '@formancy/data-client'
import { checkDoubt, checked, CLOSED, created, createThem, mapped, open, pickColumn, reconciled, resume, stop } from './lines-flow.js'
import type { LinesRun } from './lines-flow.js'
import {
  columnsSaid,
  FILE_HINT,
  headingOf,
  headingsOf,
  linesSaid,
  outcomeSaid,
  previewSaid,
  progressOf,
  refusedSaid,
  spoken,
  statusSaid,
  willBe,
} from './lines-said.js'
import { checkAnswer, checkedAll, createAnswer, fileOf, inState, lost, ORDERS, pageOf, probedWith, WRITTEN } from './test-lines.js'
import { DECLINED_BY } from './words.js'

/*
 * Every sentence the region of a CSV file's lines says (0185), derived
 * from the run's state and the server's words, never typed per state:
 * each step's heading, the counts as a person reads them, each column's
 * fate in the server's sentence, each refused line by its number and its
 * fields by their headings, and the live region, which speaks only when a
 * run starts, stops or ends. Pure: the page draws these, and its suites
 * read them back through the real server on both engines.
 */

const HEADINGS = headingsOf(ORDERS)

/** A file of orders.csv's six lines, the fifth -- line 6 -- one cell short, which the reader refuses. */
async function withShortLine(): Promise<LinesFile> {
  const read = await readLinesFile(new Blob(['Customer (key),Amount\r\nk1:1,1.50\r\nk1:2,2.50\r\nk1:3,3.50\r\nk1:4,4.50\r\nk1:5\r\nk1:6,6.50\r\n']))
  if (!read.ok) throw new Error(read.message)
  return read
}

describe('the headings and the counts', () => {
  // Each step names itself, the form by its title and no plural guessed
  // (0174): "Order records", "1 Order record". Counts are grouped as a
  // person reads them, 1,190; a line keeps the number a spreadsheet shows
  // its row, as the reader names it.
  test('name each step, the form by its title, the count grouped', async () => {
    expect(headingOf(open(CLOSED), 'Order')).toBe('Create Order records from a CSV file')
    const preview = checkedAll(
      probedWith(await fileOf(1204)),
      Array.from({ length: 14 }, (_, index) => 100 + index),
    )
    expect(headingOf(preview, 'Order')).toBe('Create 1,190 Order records?')
    expect(headingOf(createThem(preview), 'Order')).toBe('Create 1,190 Order records')
    const one = checkedAll(probedWith(await fileOf(2)), [3])
    expect(headingOf(one, 'Order')).toBe('Create 1 Order record?')
    expect(headingOf(checkedAll(probedWith(await fileOf(1)), [2]), 'Order')).toBe('No line of orders.csv can be created')
    expect(headingOf(probedWith(await fileOf(1)), 'Order')).toBe('Check the lines of orders.csv')
  })

  // The hint's budget is the export's own, so a file the export made is
  // never one the hint says is too large.
  test('the file’s hint says the export’s own budget', () => {
    expect(FILE_HINT).toContain(`at most ${String(EXPORT_MAX_BYTES / (1024 * 1024))} MB`)
  })

  // The preview says what will be written before anything is: the lines
  // read, those that can be created and those refused -- the reader's
  // among them -- that nothing is written yet, and that each line is its
  // own create; and a file read as semicolons says so.
  test('the preview counts the lines read, those that can be created and those refused, and says nothing is written yet', async () => {
    const preview = checkedAll(probedWith(await withShortLine()), [3])
    expect(previewSaid(inState(preview, 'preview'))).toBe(
      '6 lines read from orders.csv: 4 can be created, 2 are refused. Nothing has been written yet. Each line is created on its own: one the database refuses then is named, and the others are created. Nothing is undone.',
    )
    const semicolons = checkedAll(probedWith(await fileOf(1, undefined, ';')))
    expect(previewSaid(inState(semicolons, 'preview'))).toBe(
      '1 line read from orders.csv: 1 can be created, 0 are refused. Read as separated by semicolons. Nothing has been written yet. Each line is created on its own: one the database refuses then is named, and the others are created. Nothing is undone.',
    )
  })

  // A run of line numbers is said as a range, a pair and a single as
  // themselves, so a hundred lines not sent are one sentence a screen
  // reader reads in a breath.
  test('lines are said as ranges, a pair as two', () => {
    expect(linesSaid([7])).toBe('line 7')
    expect(linesSaid([13, 2, 3, 4, 5, 9, 12])).toBe('lines 2 to 5, 9, 12 and 13')
    expect(linesSaid([1151, 1152, 1153])).toBe('lines 1151 to 1153')
  })
})

describe('what each column does', () => {
  // Every column of the file is said: written to its field by the field's
  // heading -- by its key, or by the one option bearing its label, for a
  // lookup -- or not written, in the server's own sentence. Nothing in a
  // file is dropped without being said.
  test('each column written to a field by its heading, or not written in the server’s words', () => {
    const columns: LinesColumn[] = [
      { header: 'Kunde', target: { field: 'customer', holds: 'label' }, written: true },
      ...WRITTEN,
      { header: '', target: null, written: false, reason: 'left-out', message: 'The map gives this column no field.' },
    ]
    expect(columnsSaid(columns, ['Kunde', 'Customer (key)', 'Amount', 'Column 4'], HEADINGS)).toEqual([
      'Kunde: written to Customer, as the one option bearing its label.',
      'Customer (key): written to Customer, by its key.',
      'Amount: written to Amount.',
      'Column 4: not written. The map gives this column no field.',
    ])
  })
})

describe('the refused lines', () => {
  // A line the check refused is named by its number, each field by its
  // heading and in the server's sentence, every error of it at once; a
  // line the reader refused is said in the reader's sentence, which names
  // it. The grid's last column says the same of every line.
  test('each by its number, a field by its heading in the server’s words, the reader’s in its own', async () => {
    const preview = checkedAll(probedWith(await withShortLine()), [3])
    expect(refusedSaid(inState(preview, 'preview'), HEADINGS)).toEqual([
      { line: 3, said: 'Line 3 — Amount: Send an exact decimal, such as 1234.56.' },
      { line: 6, said: 'Line 6 has 1 cell where the header has 2.' },
    ])
    const will = willBe(inState(preview, 'preview'), HEADINGS)
    expect([will.get(2), will.get(3), will.get(6)]).toEqual([
      'created',
      'refused: Amount: Send an exact decimal, such as 1234.56.',
      'refused: Line 6 has 1 cell where the header has 2.',
    ])
  })
})

describe('what became of each line', () => {
  // The count of lines created, then each line not created by its number
  // in the server's words -- a trigger's reason said as the database's
  // own (0156) -- and the lines not sent in one sentence, which Continue
  // sends.
  test('the count created, each refused in the server’s words, and those not sent together', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(6)), [4]))
    const page = pageOf(creating)
    const answer: CreateLinesOutcome = {
      ok: true,
      value: [
        { line: 2, outcome: { ok: true, value: { record: 'k1:1002', version: '1', answers: {} } } },
        { line: 3, outcome: { ok: false, status: 409, code: 'unique-violation', message: 'A record with this Order number already exists.' } },
        { line: 5, outcome: { ok: false, status: 422, code: 'declined', message: 'Customer is on hold.' } },
        { line: 6, outcome: { ok: false, status: 0, code: 'not-sent', message: 'Not sent.' } },
        { line: 7, outcome: { ok: false, status: 0, code: 'not-sent', message: 'Not sent.' } },
      ],
    }
    const stopped = created(stop(creating), page, answer)
    expect(statusSaid(stopped)).toBe('Created 1 of 5 lines.')
    expect(outcomeSaid(inState(stopped, 'stopped'), HEADINGS)).toEqual({
      lines: [
        { line: 3, said: 'Line 3 — A record with this Order number already exists.' },
        { line: 5, said: `Line 5 — Customer is on hold. ${DECLINED_BY}` },
      ],
      groups: ['Not sent, so not created: lines 6 and 7.'],
    })
  })

  // Lines in doubt are said together with the sentence that put them
  // there, until Check them; after it, a key the database numbers is a
  // person's search, said so, and a line found or found absent by its key
  // is said by its number.
  test('lines in doubt said together, then what Check them found', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(3))))
    const page = pageOf(creating)
    const doubt = created(creating, page, lost(page))
    expect(outcomeSaid(inState(doubt, 'in-doubt'), HEADINGS).groups).toEqual([`Lines 2 to 4 — ${lost(page).message}`])
    const settled = reconciled(checkDoubt(doubt), [
      { line: 2, reconciliation: { ok: true, state: 'present', current: { record: 'k1:1', version: '1', answers: {} } } },
      { line: 3, reconciliation: { ok: true, state: 'absent' } },
      { line: 4, reconciliation: { ok: true, state: 'unverifiable' } },
    ])
    expect(outcomeSaid(inState(settled, 'done'), HEADINGS)).toEqual({
      lines: [
        { line: 2, said: 'Line 2 — A record with its key is there: this line created it, or it was stored before.' },
        { line: 3, said: 'Line 3 — Not created: no record has its key.' },
      ],
      groups: ['Line 4 may have been created: only a search of yours can tell. Search for it before choosing this line again.'],
    })
  })
})

describe('the live region', () => {
  // The polite region speaks when a run starts, stops and ends, and never
  // for a page, so a screen reader is not read a hundred updates: its text
  // changes only at those moments, through a whole run of three pages each
  // way, a stop and a Continue among them.
  test('speaks only at start, stop and end', async () => {
    const said: string[] = []
    const hear = (run: LinesRun): LinesRun => {
      const text = spoken(run, 'Order')
      if (text !== (said.at(-1) ?? '')) said.push(text)
      return run
    }
    let run = hear(probedWith(await fileOf(120)))
    while (run.state === 'checking') run = hear(checked(run, pageOf(run), checkAnswer(pageOf(run), [9])))
    run = hear(createThem(run))
    run = hear(created(stop(run), pageOf(run), createAnswer(pageOf(run))))
    expect(progressOf(run)).toBeNull()
    run = hear(resume(run))
    while (run.state === 'creating') {
      expect(progressOf(run)).toMatchObject({ name: 'Creating records', max: 119 })
      run = hear(created(run, pageOf(run), createAnswer(pageOf(run))))
    }
    expect(said).toEqual([
      'Checking 120 lines of orders.csv.',
      'Checked 120 lines: 119 can be created, 1 is refused.',
      'Creating 119 Order records.',
      'Stopped. Created 50 of 119 lines.',
      'Creating 69 Order records.',
      'Created 119 of 119 lines.',
    ])
  })

  // The step itself says nothing aloud: the keyboard goes to its heading.
  test('says nothing while the columns are given their fields', async () => {
    const step = probedWith(await fileOf(1, ['Kunde', 'Betrag']), [
      { header: 'Kunde', target: null, written: false, reason: 'unmatched', message: 'No field of this form is headed so.' },
      { header: 'Betrag', target: null, written: false, reason: 'unmatched', message: 'No field of this form is headed so.' },
    ])
    expect(spoken(step, 'Order')).toBe('')
    expect(spoken(pickColumn(step, 0, 'key:customer'), 'Order')).toBe('')
    expect(spoken(mapped(pickColumn(pickColumn(step, 0, 'key:customer'), 1, 'value:amount')), 'Order')).toBe('Checking 1 line of orders.csv.')
  })
})
