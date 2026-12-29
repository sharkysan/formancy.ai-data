import { afterEach, describe, expect, test } from 'vitest'
import { createDataClient, readLinesFile } from '@formancy/data-client'
import type { CreateLinesOutcome, LineReconciliation, LinesColumn } from '@formancy/data-client'
import {
  changeColumns,
  checkDoubt,
  checked,
  chosen,
  close,
  CLOSED,
  created,
  createThem,
  fileRead,
  halt,
  linesWork,
  mapped,
  nextRequest,
  open,
  pickColumn,
  probed,
  reconciled,
  resume,
  stop,
} from './lines-flow.js'
import type { LinesRun } from './lines-flow.js'
import { speak } from './language.js'
import { checkAnswer, checkedAll, createAnswer, DEFAULT_MAP, fileOf, HEADERS, lineNumbers, lost, ORDERS, pageOf, probedWith, WRITTEN } from './test-lines.js'

/*
 * A run of a CSV file's lines on the host page (0185), as a table of
 * states: the file read, its columns asked of the server, the mapping
 * step, the check a page at a time, the preview, the creates a page at a
 * time, and each way a run stops. Pure: what is sent next is
 * `nextRequest`'s, so one request out at a time, Stop after the page out
 * and Continue over the lines not sent are each a property of the states;
 * lines-run.test.ts drives the same states through injected client
 * calls, and the page's suites through the real server on both engines.
 */

afterEach(() => speak('en'))

/**
 * What data-client's own `reconcileLines` makes of the answer the server
 * kept for the page `run` is in doubt over, `kept` as the server's
 * `create-lines-answer` says it: the run reads the client's shape, never
 * one a fake guessed.
 */
async function keptAnswer(kept: { status: number; body: unknown }, run: LinesRun): Promise<Array<{ line: number; reconciliation: LineReconciliation }>> {
  const request = nextRequest(run)
  if (request?.kind !== 'reconcile-page') throw new Error(`Nothing to check in ${run.state}.`)
  const fetch = async (): Promise<Response> => new Response(JSON.stringify(kept), { status: 200, headers: { 'content-type': 'application/json' } })
  return createDataClient({ token: () => 'the-token', fetch }).reconcileLines('pg-order', request.unknown, request.checks)
}

describe('the file read, and its columns', () => {
  // Opening takes the keyboard to the region; choosing a file reads it and
  // sends nothing; a file the reader refuses is said at the input, with the
  // keyboard left there to choose again -- the same `n` -- and nothing is
  // ever sent for it.
  test('a file refused is said at once, the keyboard left on the input, nothing sent', () => {
    const choosing = open(CLOSED)
    expect(choosing).toMatchObject({ state: 'choosing', refusal: null, n: 1 })
    const reading = chosen(choosing, 'orders.csv')
    expect(reading).toMatchObject({ state: 'reading', name: 'orders.csv', n: 1 })
    expect(nextRequest(reading)).toBeNull()
    const refused = fileRead(reading, { ok: false, code: 'not-utf-8', line: null, message: 'The file is not UTF-8 text.' })
    expect(refused).toMatchObject({ state: 'choosing', refusal: { message: 'The file is not UTF-8 text.', lines: [] }, n: 1 })
    expect(nextRequest(refused)).toBeNull()
  })

  // A file none of whose lines can be sent -- every one refused by the
  // reader -- is refused as a file, each line's reason kept, rather than
  // asking the server for the columns of nothing.
  test('a file no line of which can be sent is refused as a file, each line said', async () => {
    const read = await readLinesFile(new Blob(['Customer (key),Amount\r\nk1:1\r\nk1:2,3,4\r\n']))
    if (!read.ok) throw new Error(read.message)
    const refused = fileRead(chosen(open(CLOSED), 'orders.csv'), read)
    expect(refused).toMatchObject({ state: 'choosing', refusal: { lines: [{ line: 2 }, { line: 3 }] } })
    expect(nextRequest(refused)).toBeNull()
  })

  // A file is read in the browser, so nothing it is refused for passes the
  // client: its sentences are put into words here (0243), the file's and
  // each line's, which the list, the preview and the file of refused lines
  // all show from here.
  test('a file is refused in the page’s language, and each of its lines', async () => {
    speak('de', [])
    const reading = chosen(open(CLOSED), 'orders.csv')
    const empty = await readLinesFile(new Blob(['']))
    if (empty.ok) throw new Error('an empty file was read')
    expect(fileRead(reading, empty)).toMatchObject({ refusal: { message: 'Die Datei ist leer: Sie hat keine Kopfzeile.', lines: [] } })
    const none = await readLinesFile(new Blob(['Customer (key),Amount\r\nk1:1\r\n']))
    if (!none.ok) throw new Error(none.message)
    expect(fileRead(reading, none)).toMatchObject({ refusal: { lines: [{ line: 2, message: 'Zeile 2 hat 1 Zelle, die Kopfzeile hat 2.' }] } })
    const some = await readLinesFile(new Blob(['Customer (key),Amount\r\nk1:1,1.50\r\nk1:2\r\n']))
    if (!some.ok) throw new Error(some.message)
    expect(probedWith(some)).toMatchObject({ unsent: [{ line: 3, message: 'Zeile 3 hat 1 Zelle, die Kopfzeile hat 2.' }] })
  })

  // The columns are asked of the server with the file's first line alone
  // and no map, so its answer is the server's default map for these
  // headers (`linesMap`); a page of fifty would check fifty lines a map
  // the person then changes makes stale.
  test('its columns are asked with its headers, its first line alone and no map', async () => {
    const reading = fileRead(chosen(open(CLOSED), 'orders.csv'), await fileOf(120))
    expect(nextRequest(reading)).toEqual({ kind: 'probe', page: { headers: HEADERS, lines: [{ line: 2, cells: ['k1:1', '1.50'] }] } })
  })

  // A file whose every column the server matched by its header needs no
  // step: the check starts at once, with the server's default as the map
  // every page carries, and says it was matched.
  test('matched by its headers, it is checked at once with the server’s map, which every page carries', async () => {
    const checking = probedWith(await fileOf(120))
    expect(checking).toMatchObject({ state: 'checking', matched: true, map: DEFAULT_MAP, n: 2 })
    expect(pageOf(checking).map).toEqual(DEFAULT_MAP)
  })

  // A column no field answers asks for the step, each column at the
  // server's default; Check the lines with a field given twice sends
  // nothing and stays; once mended, the check carries the person's map.
  test('a column no field answers asks for the step, whose map every page carries', async () => {
    const file = await fileOf(3, ['Customer (key)', 'Betrag'])
    const unmatched: LinesColumn[] = [
      WRITTEN[0] as LinesColumn,
      { header: 'Betrag', target: null, written: false, reason: 'unmatched', message: 'No field of this form is headed so.' },
    ]
    const mapping = probedWith(file, unmatched)
    expect(mapping).toMatchObject({ state: 'mapping', problems: [], n: 2 })
    expect(nextRequest(mapping)).toBeNull()
    const twice = pickColumn(mapping, 1, 'key:customer')
    expect(mapped(twice)).toBe(twice)
    const checking = mapped(pickColumn(twice, 1, 'value:amount'))
    expect(checking).toMatchObject({ state: 'checking', matched: false, n: 3 })
    expect(pageOf(checking).map).toEqual(DEFAULT_MAP)
  })

  // The server's `file-columns` -- a header two fields answer, a field
  // every create needs with no column -- is the step again, its problems
  // said, rather than a refusal that ends the run; any other refusal of
  // the columns is said whole, nothing checked.
  test('a file whose columns the server cannot read asks for the step with its problems; another refusal is said whole', async () => {
    const file = await fileOf(3)
    const reading = fileRead(chosen(open(CLOSED), 'orders.csv'), file)
    const problems = ['Amount (amount): every record this form creates needs it, and no column of the file writes it.']
    const step = probed(
      reading,
      { ok: false, status: 422, code: 'file-columns', message: 'The file’s columns cannot be given to this form’s fields.', problems },
      ORDERS,
    )
    expect(step).toMatchObject({ state: 'mapping', problems })
    expect(step.state === 'mapping' ? step.mapping.columns.map((column) => column.chosen) : null).toEqual(['', ''])
    const refused = probed(reading, { ok: false, status: 403, code: 'forbidden', message: 'You may not create records from a file.' }, ORDERS)
    expect(refused).toMatchObject({ state: 'refused', message: 'You may not create records from a file.' })
    expect(nextRequest(refused)).toBeNull()
  })
})

describe('the check', () => {
  // A page at a time, each the next lines not yet checked, at most fifty;
  // the last page's answer is the preview. A check that sent a line twice,
  // or skipped one, would preview lines nobody checked.
  test('checks every line once, a page at a time, then previews', async () => {
    let run = probedWith(await fileOf(120))
    const sent: number[][] = []
    while (run.state === 'checking') {
      const page = pageOf(run)
      sent.push(lineNumbers(page))
      run = checked(run, page, checkAnswer(page, [12]))
    }
    expect(sent.map((lines) => [lines[0], lines.length])).toEqual([
      [2, 50],
      [52, 50],
      [102, 20],
    ])
    expect(run).toMatchObject({ state: 'preview', columns: WRITTEN })
    expect(run.state === 'preview' ? run.checks.size : 0).toBe(120)
  })

  // Stop stops after the page out: the answer is kept and nothing more is
  // sent, and Continue checks the next lines not checked. A Stop that
  // dropped the page out would check it again; one that sent the next
  // page would not be a stop.
  test('Stop stops after the page out, and Continue checks the next lines', async () => {
    const first = probedWith(await fileOf(120))
    const page = pageOf(first)
    const stopping = stop(first)
    expect(stopping).toMatchObject({ state: 'checking', stopping: true, n: first.state === 'checking' ? first.n : 0 })
    expect(nextRequest(stopping)).toBeNull()
    const stopped = checked(stopping, page, checkAnswer(page))
    expect(stopped).toMatchObject({ state: 'check-stopped', refusal: null })
    expect(nextRequest(stopped)).toBeNull()
    expect(lineNumbers(pageOf(resume(stopped)))[0]).toBe(52)
  })

  // A page refused whole -- a token expired, the rate limit, a database
  // out of reach -- stops the check as Stop does, the server's sentence
  // said, and Continue sends that page again: a check writes nothing.
  test('a page refused whole stops the check, said, and Continue sends it again', async () => {
    const first = probedWith(await fileOf(120))
    const page = pageOf(first)
    const refused = checked(first, page, { ok: false, status: 503, code: 'unavailable', message: 'The database could not be reached.' })
    expect(refused).toMatchObject({ state: 'check-stopped', refusal: 'The database could not be reached.' })
    expect(lineNumbers(pageOf(resume(refused)))).toEqual(lineNumbers(page))
  })

  // The person's map refused for the file -- a field every create needs
  // given no column -- is the step again with the server's problems.
  test('a map the server refuses for the file is the step again, with its problems', async () => {
    const first = probedWith(await fileOf(3))
    const problems = ['Customer (customer): every record this form creates needs it, and no column of the file writes it.']
    const back = checked(first, pageOf(first), { ok: false, status: 422, code: 'file-columns', message: 'No.', problems })
    expect(back).toMatchObject({ state: 'mapping', problems })
  })

  // Stop pressed with nothing out -- the page's answer already dropped by
  // the person changing the columns, say -- halts at once rather than
  // waiting for an answer that will never be read.
  test('halts at once where Stop was pressed and nothing is out', async () => {
    const stopping = stop(probedWith(await fileOf(3)))
    expect(halt(stopping)).toMatchObject({ state: 'check-stopped', refusal: null })
  })
})

describe('the creates', () => {
  // Create them sends only the lines the check passed: a line it refused,
  // or one the reader refused, would only be refused again. Each page is
  // the next lines not sent.
  test('leave out every line the check or the reader refused', async () => {
    const preview = checkedAll(probedWith(await fileOf(60)), [3, 40])
    const creating = createThem(preview)
    expect(creating).toMatchObject({ state: 'creating', total: 58 })
    const page = pageOf(creating)
    expect(nextRequest(creating)?.kind).toBe('create')
    expect(lineNumbers(page)).not.toContain(3)
    expect(lineNumbers(page)).not.toContain(40)
    expect(page.map).toEqual(DEFAULT_MAP)
  })

  // Stop after the page out; Continue sends the lines not sent and
  // nothing created before, and a line the server sent no statement for
  // -- its deadline passed -- is among them.
  test('Stop after the page out, then Continue sends only the lines not sent', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(120))))
    const first = pageOf(creating)
    const stopped = created(stop(creating), first, createAnswer(first, [50, 51]))
    expect(stopped).toMatchObject({ state: 'stopped', refusal: null })
    expect(stopped.state === 'stopped' ? stopped.fates.size : 0).toBe(48)
    expect(nextRequest(stopped)).toBeNull()
    const again = pageOf(resume(stopped))
    expect(lineNumbers(again).slice(0, 3)).toEqual([50, 51, 52])
  })

  // Every request refused whole stops the run as Stop does, the server's
  // sentence said and the page's lines not sent, so Continue sends them --
  // with a write id of its own, since a new call is a new id.
  test.each([401, 403, 409, 429, 503])('a page refused %i stops the run as Stop does, its lines not sent', async (status) => {
    const creating = createThem(checkedAll(probedWith(await fileOf(60))))
    const page = pageOf(creating)
    const stopped = created(creating, page, { ok: false, status, code: `http-${String(status)}`, message: `Refused ${String(status)}.` })
    expect(stopped).toMatchObject({ state: 'stopped', refusal: `Refused ${String(status)}.` })
    expect(lineNumbers(pageOf(resume(stopped)))).toEqual(lineNumbers(page))
  })

  // A page whose server sent none of its lines -- its deadline passed
  // before the first -- stops the run rather than sending it again in a
  // loop that makes no progress.
  test('a page none of whose lines was sent stops the run', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(3))))
    const page = pageOf(creating)
    expect(created(creating, page, createAnswer(page, lineNumbers(page)))).toMatchObject({ state: 'stopped' })
  })

  // Every line answered is the end: done, nothing more to send.
  test('every line answered is done', async () => {
    let run = createThem(checkedAll(probedWith(await fileOf(120))))
    while (run.state === 'creating') run = created(run, pageOf(run), createAnswer(pageOf(run)))
    expect(run).toMatchObject({ state: 'done' })
    expect(run.state === 'done' ? run.fates.size : 0).toBe(120)
  })
})

describe('a lost answer', () => {
  // A page whose answer was lost stops the run with its lines in doubt and
  // sends nothing until Check them, which settles them through
  // `reconcileLines` with the page as sent, its write id and the tokens
  // the check named; Continue is not sent before.
  test('stops the run with its lines in doubt, and Check them asks reconcileLines for that page', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(60))))
    const page = pageOf(creating)
    const doubt = created(creating, page, lost(page))
    expect(doubt).toMatchObject({ state: 'in-doubt', reading: false })
    expect(linesWork(doubt)).toBe('create-unknown')
    expect(nextRequest(doubt)).toBeNull()
    expect(resume(doubt)).toBe(doubt)
    expect(close(doubt)).toBe(doubt)
    const reading = checkDoubt(doubt)
    const request = nextRequest(reading)
    expect(request).toMatchObject({ kind: 'reconcile-page', unknown: { writeId: 'ab12', page } })
    expect(request?.kind === 'reconcile-page' ? request.checks.map((check) => check.line) : []).toEqual(lineNumbers(page))
    // The kept answer: every line created but one the server sent no statement for, which Continue then sends.
    const settled = reconciled(
      reading,
      page.lines.map(({ line }) => ({
        line,
        reconciliation:
          line === 51
            ? {
                ok: true as const,
                state: 'kept' as const,
                outcome: { ok: false as const, status: 0 as const, code: 'not-sent' as const, message: 'Not sent.' },
              }
            : { ok: true as const, state: 'kept' as const, outcome: { ok: true as const, value: { record: `k1:${String(line)}`, version: '1', answers: {} } } },
      })),
    )
    expect(settled).toMatchObject({ state: 'stopped', refusal: null })
    expect(linesWork(settled)).toBeNull()
    expect(lineNumbers(pageOf(resume(settled))).slice(0, 2)).toEqual([51, 52])
  })

  // A line the server answered `unknown-outcome` stops the run too; Check
  // them reads that line alone as a lost create (`reconcile`), since the
  // page's answer arrived and its kept answer says no more.
  test('a line answered unknown is read alone, and a key the database numbers stays only a search’s', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(3))))
    const page = pageOf(creating)
    const answer: CreateLinesOutcome = {
      ok: true,
      value: [
        { line: 2, outcome: { ok: true, value: { record: 'k1:2', version: '1', answers: {} } } },
        {
          line: 3,
          outcome: {
            ok: false,
            status: 502,
            code: 'unknown-outcome',
            message: 'It may have been saved.',
            operation: 'create',
            record: null,
            version: null,
            origin: 'database',
          },
        },
        { line: 4, outcome: { ok: false, status: 0, code: 'not-sent', message: 'Not sent.' } },
      ],
    }
    const doubt = checkDoubt(created(creating, page, answer))
    expect(nextRequest(doubt)).toMatchObject({ kind: 'reconcile-line', line: 3, unknown: { record: null } })
    const settled = reconciled(doubt, [{ line: 3, reconciliation: { ok: true, state: 'unverifiable' } }])
    expect(settled).toMatchObject({ state: 'stopped' })
    expect(settled.state === 'stopped' ? settled.fates.get(3) : null).toEqual({ kind: 'unverifiable' })
    expect(lineNumbers(pageOf(resume(settled)))).toEqual([4])
  })

  // A page the server refused whole when it was sent -- 409, its form
  // drifted -- whose answer was then lost, is settled by the refusal the
  // server kept, which data-client's own reconcileLines hands every line
  // of the page. None of its lines was sent, so they go back among the
  // lines to send and the run stops in the server's words, as the same
  // refusal heard at once stops it, Continue sending them; read as each
  // line refused, the run would end, the lines never sent and Continue
  // never offered (watched failing that way: the run "done" where
  // "stopped" was expected).
  test('a page the server kept refused whole goes back among the lines to send, the run stopped in its words', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(3))))
    const page = pageOf(creating)
    const reading = checkDoubt(created(creating, page, lost(page)))
    const refusal = { code: 'drift', message: 'The database changed since this form was published.' }
    const found = await keptAnswer({ status: 409, body: refusal }, reading)
    const settled = reconciled(reading, found)
    expect(settled).toMatchObject({ state: 'stopped', refusal: refusal.message })
    expect(settled.state === 'stopped' ? settled.fates.size : -1).toBe(0)
    expect(linesWork(settled)).toBeNull()
    expect(lineNumbers(pageOf(resume(settled)))).toEqual(lineNumbers(page))
  })

  // The other half: lines each refused by its own create, in the very same
  // words, were sent, and stay refused -- a page answered line by line is
  // no page refused whole, however alike its refusals read (watched failing
  // with a page refused whole told by its words: the run "stopped" where
  // "done" was expected).
  test('lines each refused by its own create, in the same words, stay refused', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(2))))
    const page = pageOf(creating)
    const reading = checkDoubt(created(creating, page, lost(page)))
    const same = { code: 'conflict', message: 'A record with this key is already stored.' }
    const lines = page.lines.map(({ line }) => ({ line, sent: true, status: 409, body: same }))
    const settled = reconciled(reading, await keptAnswer({ status: 200, body: { lines } }, reading))
    expect(settled).toMatchObject({ state: 'done' })
    expect(settled.state === 'done' ? [...settled.fates.values()] : []).toEqual([
      { kind: 'refused', refusal: { code: 'conflict', message: same.message } },
      { kind: 'refused', refusal: { code: 'conflict', message: same.message } },
    ])
  })

  // A check whose read is refused leaves the line in doubt, the read's
  // sentence said, and Check them can be pressed again.
  test('a read refused leaves the line in doubt, to be checked again', async () => {
    const creating = createThem(checkedAll(probedWith(await fileOf(1))))
    const page = pageOf(creating)
    const doubt = checkDoubt(created(creating, page, lost(page)))
    const again = reconciled(doubt, [
      { line: 2, reconciliation: { ok: false, status: 503, code: 'unavailable', message: 'The database could not be reached.' } },
    ])
    expect(again).toMatchObject({ state: 'in-doubt', reading: false })
    expect(again.state === 'in-doubt' ? again.fates.get(2) : null).toEqual({
      kind: 'doubt',
      message: 'The check could not read it: The database could not be reached.',
    })
  })
})

describe('the region', () => {
  // What the guard counts: a page of creates out, and lines in doubt not
  // yet checked; a check writes nothing and counts nothing (0166).
  test('counts a page of creates out and lines in doubt as the records grid’s work, and nothing else', async () => {
    const checking = probedWith(await fileOf(3))
    expect(linesWork(checking)).toBeNull()
    const creating = createThem(checkedAll(checking))
    expect(linesWork(creating)).toBe('creating')
    expect(close(creating)).toBe(creating)
    expect(close(checking)).toBe(CLOSED)
  })

  // The way back to the columns from the check or the preview keeps the
  // map the person made, and drops the checks made with it.
  test('Change the columns goes back to the step as it was', async () => {
    const preview = checkedAll(probedWith(await fileOf(3)))
    const step = changeColumns(preview)
    expect(step).toMatchObject({ state: 'mapping', problems: [] })
    expect(step.state === 'mapping' && preview.state === 'preview' ? step.mapping : null).toBe(preview.state === 'preview' ? preview.mapping : undefined)
  })
})
