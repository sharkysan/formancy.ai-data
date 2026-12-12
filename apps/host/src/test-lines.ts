import { readLinesFile } from '@formancy/data-client'
import type {
  CheckLinesOutcome,
  CreateLinesOutcome,
  LineCheck,
  LineCreate,
  LinesBody,
  LinesColumn,
  LinesFile,
  PublishedForm,
  UnknownLines,
} from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { chosen, CLOSED, checked, fileRead, nextRequest, open, probed } from './lines-flow.js'
import type { LinesRun } from './lines-flow.js'

/*
 * What the suites of a CSV file's lines on the host page share (0185): an
 * order form, files read by data-client's own reader, and the server's
 * answers as data-client reads them, so lines-flow.test.ts,
 * lines-said.test.ts and lines-run.test.ts drive one run. Test support:
 * every answer here is one a fake hands over, and the page's suites ask
 * the real server on both engines.
 */

export const FORM: FormSchema = {
  specVersion: '3',
  id: 'pg-order',
  title: 'Order',
  model: {
    fields: [
      { key: 'id', type: 'number', label: 'Id' },
      { key: 'customer', type: 'select', label: 'Customer', optionsSource: 'pg-order.customer' },
      { key: 'amount', type: 'text', label: 'Amount' },
    ],
  },
}

/** The order form as the server serves it to a clerk who may create orders from a file. */
export const ORDERS = { form: FORM, writable: { create: ['customer', 'amount'], update: null } } as unknown as Pick<PublishedForm, 'form' | 'writable'>

export const HEADERS = ['Customer (key)', 'Amount']

/** What the server says of `HEADERS`: each column written to its field. */
export const WRITTEN: LinesColumn[] = [
  { header: 'Customer (key)', target: { field: 'customer', holds: 'key' }, written: true },
  { header: 'Amount', target: { field: 'amount', holds: 'value' }, written: true },
]
export const DEFAULT_MAP = WRITTEN.map((column) => column.target)

/** A file of `n` lines under `headers`, line n's customer `k1:n` and its amount `n.50`, read by data-client's reader; `separator` between cells. */
export async function fileOf(n: number, headers = HEADERS, separator = ','): Promise<LinesFile> {
  const lines = Array.from({ length: n }, (_, index) => `k1:${String(index + 1)}${separator}${String(index + 1)}.50`)
  const read = await readLinesFile(new Blob([[headers.join(separator), ...lines].join('\r\n')]))
  if (!read.ok) throw new Error(read.message)
  return read
}

export const lineNumbers = (page: LinesBody): number[] => page.lines.map((entry) => entry.line)

/** `run`, which must be in `state`. */
export function inState<S extends LinesRun['state']>(run: LinesRun, state: S): Extract<LinesRun, { state: S }> {
  if (run.state !== state) throw new Error(`Expected ${state}, the run is ${run.state}.`)
  return run as Extract<LinesRun, { state: S }>
}

/** The page `run` sends next, which it must have. */
export function pageOf(run: LinesRun): LinesBody {
  const request = nextRequest(run)
  if (request === null || !('page' in request)) throw new Error(`Nothing to send in ${run.state}.`)
  return request.page
}

/** The check's answer to `page`: every line 200 but those `refused` names, refused as a create of it alone would be, its amount no decimal. */
export function checkAnswer(page: LinesBody, refused: readonly number[] = [], columns = WRITTEN): CheckLinesOutcome {
  const lines = page.lines.map(({ line }): LineCheck =>
    refused.includes(line)
      ? {
          line,
          status: 422,
          body: {
            code: 'invalid-values',
            message: 'Some answers cannot be saved.',
            fieldErrors: [{ field: 'amount', code: 'invalid', message: 'Send an exact decimal, such as 1234.56.' }],
          },
        }
      : { line, status: 200, record: null },
  )
  return { ok: true, value: { columns, lines } }
}

/** The create's answer to `page`: every line created as `k1:<1000 + line>`, but those `notSent` names, which the server sent no statement for. */
export function createAnswer(page: LinesBody, notSent: readonly number[] = []): CreateLinesOutcome {
  return {
    ok: true,
    value: page.lines.map(({ line }): LineCreate =>
      notSent.includes(line)
        ? { line, outcome: { ok: false, status: 0, code: 'not-sent', message: 'This line was not sent.' } }
        : { line, outcome: { ok: true, value: { record: `k1:${String(1000 + line)}`, version: '1', answers: {} } } },
    ),
  }
}

/** `page`'s answer lost between the page and the server, as data-client says it. */
export const lost = (page: LinesBody): UnknownLines => ({
  ok: false,
  status: 0,
  code: 'unknown-outcome',
  message: 'The answer to this page of lines was lost between this page and the data server. Any of its lines may have been created.',
  operation: 'create-lines',
  page,
  writeId: 'ab12',
  origin: 'transport',
})

/** The run read from `file` as orders.csv and its columns answered as `columns`: checking where they match, the step where they do not. */
export function probedWith(file: LinesFile, columns: LinesColumn[] = WRITTEN): LinesRun {
  const reading = fileRead(chosen(open(CLOSED), 'orders.csv'), file)
  return probed(reading, checkAnswer(pageOf(reading), [], columns), ORDERS)
}

/** Every page of `run`'s check answered, the lines `refused` names refused, to the preview. */
export function checkedAll(run: LinesRun, refused: readonly number[] = []): LinesRun {
  let now = run
  while (now.state === 'checking') now = checked(now, pageOf(now), checkAnswer(pageOf(now), refused))
  return now
}
