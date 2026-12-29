import { EXPORT_MAX_BYTES, LIST_PAGE_SIZE, readCsv, REQUEST_BODY_MAX_BYTES, sentence, sentenceOf } from '@formancy/data-core'
import type {
  CsvLine,
  CsvSeparator,
  FormRecord,
  LineCheck,
  LineOutcome,
  LinesBody,
  LinesChecked,
  LinesCreated,
  LinesKept,
  LinesMap,
  Said,
  Sentence,
} from '@formancy/data-core'
import type { Outcome, Refusal } from './client.js'
import { reconcile } from './reconcile.js'
import type { Reconciliation } from './reconcile.js'
import { isNullableString, isRecord, refusalOf, UNEXPECTED, UNREACHABLE } from './shapes.js'
import { checkedInWords, handingOn } from './words.js'
import type { Say } from './words.js'
import { heard, isUnknownWrite, newWriteId, writeOutcome } from './writes.js'
import type { UnknownWrite, WriteAnswer, WriteOutcome } from './writes.js'

/*
 * A form's records created from a CSV file (0183), the browser's half: the
 * file read, cut into pages each request carries, each page checked and
 * then created, and a page whose answer was lost settled without sending
 * it again.
 *
 * - **The file** is the bytes a person chose, refused past the export's
 *   own budget before any is read, decoded as UTF-8 and nothing else --
 *   no code page is guessed -- and read by data-core's reader, the one
 *   the server's tests and the export's inverse hold (0182).
 * - **A page** is what the server takes: at most `LIST_PAGE_SIZE` lines,
 *   and a body of at most `REQUEST_BODY_MAX_BYTES` as sent, counted in
 *   UTF-8 with the person's map in it. A line no request can carry is
 *   named and never sent.
 * - **Cells, never answers.** A page carries each line's cells as the
 *   reader made them; the reading of a line into a create's answers is the
 *   server's, so the page cannot send answers it would not make.
 * - **Each line is read as a create of it alone** (`writeOutcome`, 0031),
 *   and the page as a whole as every write is (`heard`): refused, nothing
 *   created; or lost, an `UnknownLines` naming the page as sent and its
 *   write id, which `reconcileLines` settles -- from the answer the server
 *   kept for that sending, else by a read of each line whose key the file
 *   gives, else `unverifiable`. Nothing is sent again.
 */

/** Why a file cannot be read at all: by the line the reader stopped at, or `null` where the bytes are refused; in a sentence the page says in its language (`Say`, 0243). */
export interface LinesFileRefusal extends Sentence {
  ok: false
  /** `too-large` past `EXPORT_MAX_BYTES`; `unreadable`, its read failed; `not-utf-8`; `empty` or `malformed`, the reader's; `no-lines`, a header and nothing under it. */
  code: 'too-large' | 'unreadable' | 'not-utf-8' | 'empty' | 'malformed' | 'no-lines'
  line: number | null
}

/** A line of the file that is never sent, by its number, and why, in a sentence as a file's refusal is: the reader refused it, or no request can carry it. */
export interface UnsentLine extends Sentence {
  line: number
}

/** A file's lines as requests carry them: each page a request's whole body, in the file's order, and every line no page holds. */
export interface LinesPages {
  pages: LinesBody[]
  refused: UnsentLine[]
}

/** A file read: its separator and headers, every line as the reader read it, and those lines in pages. */
export interface LinesFile extends LinesPages {
  ok: true
  separator: CsvSeparator
  headers: string[]
  /** Every line under the header, read or refused, for a page to show, and to cut again with `linesPages` once the columns are given a map. */
  lines: CsvLine[]
}

const MEGABYTES = EXPORT_MAX_BYTES / (1024 * 1024)
const TOO_LARGE = sentence('The file is larger than {max} MB, the most a file of records can be. Choose a smaller file.', { max: MEGABYTES })
const UNREADABLE = 'The file could not be read. Choose it again.'
const NOT_UTF8 = 'The file is not UTF-8 text. Save it as CSV UTF-8 and choose it again.'
const NO_LINES = 'The file has a header and no line under it, so there is nothing to create.'

/**
 * The file `file` holds, read: refused past `EXPORT_MAX_BYTES` by the size
 * it says it is, before a byte is read -- every file the export makes can
 * be read back, and none larger; decoded as UTF-8, refused where it is not;
 * read by data-core's `readCsv`, which takes one byte-order mark off; and
 * refused where no line is under the header. The lines are cut into pages
 * by `linesPages`, with `map` in each where the person gave one.
 */
export async function readLinesFile(file: Blob, map?: LinesMap): Promise<LinesFile | LinesFileRefusal> {
  if (file.size > EXPORT_MAX_BYTES) return { ok: false, code: 'too-large', line: null, ...TOO_LARGE }
  let bytes: ArrayBuffer
  try {
    bytes = await file.arrayBuffer()
  } catch {
    return { ok: false, code: 'unreadable', line: null, message: UNREADABLE }
  }
  let text: string
  try {
    // The reader takes the mark off, once: a decoder that took it too would hand the reader a file that it shortens again.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    return { ok: false, code: 'not-utf-8', line: null, message: NOT_UTF8 }
  }
  const read = readCsv(text)
  if (!read.ok) return { ok: false, code: read.code, line: read.line, ...sentenceOf(read) }
  if (read.lines.length === 0) return { ok: false, code: 'no-lines', line: null, message: NO_LINES }
  return { ok: true, separator: read.separator, headers: read.headers, lines: read.lines, ...linesPages(read.headers, read.lines, map) }
}

/** A page's body with exactly the route's keys, in the order they are counted and sent: the headers, the map where there is one, and each line's number and cells. */
function linesBody(headers: readonly string[], map: LinesMap | undefined, lines: LinesBody['lines']): LinesBody {
  return {
    headers: [...headers],
    ...(map === undefined ? {} : { map: map.map((target) => (target === null ? null : { field: target.field, holds: target.holds })) }),
    lines: lines.map(({ line, cells }) => ({ line, cells: [...cells] })),
  }
}

const tooLarge = (line: number): Sentence =>
  sentence('Line {line} is too large to send: a request to the data server carries at most {max} bytes.', { line, max: REQUEST_BODY_MAX_BYTES })

/**
 * `lines` cut into pages, in their order: each at most `LIST_PAGE_SIZE`
 * lines, and a body of at most `REQUEST_BODY_MAX_BYTES` as JSON sends it,
 * in UTF-8, the headers and `map` counted in every page -- the bounds the
 * server refuses a request past (0165, 0173, 0183). A line the reader
 * refused, or whose own body would pass the limit, is in no page and named
 * in `refused`. The size of a body is its parts' -- the page without lines,
 * each line, and a comma between two -- since that is how JSON writes it.
 */
export function linesPages(headers: readonly string[], lines: readonly CsvLine[], map?: LinesMap): LinesPages {
  const encoder = new TextEncoder()
  const size = (value: unknown): number => encoder.encode(JSON.stringify(value)).byteLength
  const empty = size(linesBody(headers, map, []))
  const pages: LinesBody[] = []
  const refused: UnsentLine[] = []
  let page: LinesBody['lines'] = []
  let bytes = empty
  for (const read of lines) {
    if (!read.ok) {
      refused.push({ line: read.line, ...sentenceOf(read) })
      continue
    }
    const entry = { line: read.line, cells: read.cells }
    const own = size(entry)
    if (empty + own > REQUEST_BODY_MAX_BYTES) {
      refused.push({ line: read.line, ...tooLarge(read.line) })
      continue
    }
    if (page.length === LIST_PAGE_SIZE || bytes + 1 + own > REQUEST_BODY_MAX_BYTES) {
      if (page.length > 0) pages.push(linesBody(headers, map, page))
      page = []
      bytes = empty
    }
    bytes += (page.length === 0 ? 0 : 1) + own
    page.push(entry)
  }
  if (page.length > 0) pages.push(linesBody(headers, map, page))
  return { pages, refused }
}

/**
 * A line of a page the server sent no statement for (0183): the request's
 * deadline passed before it, or a line before it left the connection in
 * doubt. No record was created from it; creating it is a new request.
 */
export interface LineNotSent {
  ok: false
  status: 0
  code: 'not-sent'
  message: string
}

/** What became of one line of a page: what `create` would resolve to for it alone -- the record as stored, a refusal, or an `UnknownWrite` -- or not sent. */
export interface LineCreate {
  line: number
  outcome: WriteOutcome | LineNotSent
}

/** A refusal of a whole page, nothing written: `file-columns` carries every problem of the file's columns the server named. */
export type LinesRefused = Refusal & { problems?: string[] }

/**
 * A page of lines that was sent and whose outcome nobody here can know
 * (0031): its answer was lost, so any of its lines may have been created.
 * It names the page exactly as it was sent and the write id it was sent
 * with, which is what the server's kept answer is asked for by
 * (`linesAnswer`); nothing here sends it again.
 */
export interface UnknownLines {
  /** False, so a host that only checks `ok` treats it as not done, and fails closed. */
  ok: false
  /** The status that answered, or 0 when nothing did. */
  status: number
  code: 'unknown-outcome'
  /** The client's own sentence, or the server's where one came. */
  message: string
  operation: 'create-lines'
  /** The page's body as it was sent. */
  page: LinesBody
  /** The write id it was sent with. */
  writeId: string
  /** `database`: the data server said so (a 502). `transport`: the answer was lost between page and server. */
  origin: 'database' | 'transport'
}

/** What `checkLines` resolves to: each column's field or why not and each line's check, or a refusal of the page. */
export type CheckLinesOutcome = { ok: true; value: LinesChecked } | LinesRefused

/** What `createLines` resolves to: each line's create in the order sent; a refusal of the page; or a page nobody here can say what became of. */
export type CreateLinesOutcome = { ok: true; value: LineCreate[] } | LinesRefused | UnknownLines

/**
 * What `linesAnswer` resolves to: what `createLines` would have resolved
 * to had the kept answer arrived -- each line's create, the page refused
 * whole, or a page nobody can say what became of -- or a refusal of the
 * question itself, `not-kept` where the server keeps no answer.
 */
export type LinesAnswerOutcome = { ok: true; value: CreateLinesOutcome } | LinesRefused

const LOST = 'The answer to this page of lines was lost between this page and the data server. Any of its lines may have been created.'
const UNSENT = 'This line was not sent, so no record was created from it: the request stopped before it.'
/** A line's create as the call knows it: a create's key the database numbers is not known before its answer. */
const CREATE = { operation: 'create', record: null, version: null } as const

/** Whether an outcome is a page of lines nobody here can say what became of, rather than a success or a refusal. */
export function isUnknownLines(outcome: { ok: boolean }): outcome is UnknownLines {
  if (outcome.ok) return false
  const candidate = outcome as Partial<UnknownLines>
  return (
    candidate.code === 'unknown-outcome' &&
    candidate.operation === 'create-lines' &&
    typeof candidate.writeId === 'string' &&
    (candidate.origin === 'database' || candidate.origin === 'transport')
  )
}

/** Whether `entries` are one per line of `page`, each naming the line sent at its place: an answer about these lines and no others. */
function perLine(entries: unknown, page: LinesBody, entry: (value: Record<string, unknown>) => boolean): entries is unknown[] {
  return (
    Array.isArray(entries) &&
    entries.length === page.lines.length &&
    entries.every((value, index) => isRecord(value) && value['line'] === page.lines[index]?.line && entry(value))
  )
}

/** One line's create as the server answers it: not sent, or a status and a body. */
const isLineOutcome = (value: Record<string, unknown>): boolean =>
  value['sent'] === false || (value['sent'] === true && typeof value['status'] === 'number' && 'body' in value)

/** One line's check: 200 with the token its create would make or `null`, or a refusal's status and body. */
const isLineCheck = (value: Record<string, unknown>): boolean =>
  value['status'] === 200
    ? isNullableString(value['record'])
    : typeof value['status'] === 'number' && isRecord(value['body']) && typeof value['body']['message'] === 'string'

/** 200 to `create-lines` or `create-lines-answer` for `page`: an outcome for every line sent, in the order sent. */
const isLinesCreated =
  (page: LinesBody) =>
  (body: unknown): boolean =>
    isRecord(body) && perLine(body['lines'], page, isLineOutcome)

/** 200 to `create-lines-answer`: the status and body the lost sending was given, wrapped, so a page refused whole is not the route's own refusal. */
const isLinesKept = (body: unknown): body is LinesKept =>
  isRecord(body) && typeof body['status'] === 'number' && Number.isInteger(body['status']) && 'body' in body

/** 200 to `check-lines` for `page`: a column per header, each with its header, and a check for every line sent, in the order sent. */
function isLinesChecked(body: unknown, page: LinesBody): body is LinesChecked {
  if (!isRecord(body) || !Array.isArray(body['columns']) || body['columns'].length !== page.headers.length) return false
  const columns = body['columns'] as unknown[]
  return (
    columns.every((column) => isRecord(column) && typeof column['header'] === 'string' && typeof column['written'] === 'boolean') &&
    perLine(body['lines'], page, isLineCheck)
  )
}

/** Each line of a 2xx as `create` would resolve to it alone (`writeOutcome`), named by its line, or not sent. */
function linesRead(lines: readonly LineOutcome[]): LineCreate[] {
  return lines.map((entry): LineCreate => ({
    line: entry.line,
    outcome: entry.sent
      ? writeOutcome({ answered: true, status: entry.status, body: entry.body }, CREATE)
      : { ok: false, status: 0, code: 'not-sent', message: UNSENT },
  }))
}

/** The refusal of a page, with the problems the server listed where it listed them as sentences, and what each is made of (0243). */
function refusedWith(refusal: Refusal, answer: WriteAnswer): LinesRefused & { problemsSaid?: Array<Said | null> } {
  const { problems, problemsSaid } = answer.answered && isRecord(answer.body) ? answer.body : {}
  if (!Array.isArray(problems) || !problems.every((problem) => typeof problem === 'string')) return refusal
  return { ...refusal, problems, ...(Array.isArray(problemsSaid) ? { problemsSaid: problemsSaid as Array<Said | null> } : {}) }
}

/** A read's answer -- `check-lines`, `create-lines-answer` -- by 0029's rules: nothing answered `unreachable`, a refusal the server's, a 2xx counted only in the shape `read` holds. */
function readOutcome<T>(answer: WriteAnswer, read: (body: unknown) => T | undefined): { ok: true; value: T } | LinesRefused {
  if (!answer.answered) return { ok: false, status: 0, code: 'unreachable', message: UNREACHABLE }
  if (answer.status < 200 || answer.status > 299) return refusedWith(refusalOf(answer.status, answer.body), answer)
  const value = read(answer.body)
  return value === undefined ? { ok: false, status: answer.status, code: 'unexpected', message: UNEXPECTED } : { ok: true, value }
}

/**
 * The outcome of `create-lines` for `page`, sent with `writeId`, by 0031's
 * rules for the page -- a 2xx counting only with an outcome for every line
 * sent, a 4xx or a 503 `unavailable` a refusal, anything else lost -- and
 * each line by 0031's rules for a create of it alone. A lost page names
 * the page and the write id, from the call's own arguments, which the
 * transport cannot lose.
 */
export function createLinesOutcome(answer: WriteAnswer, page: LinesBody, writeId: string): CreateLinesOutcome {
  const outcome = heard<LinesCreated, UnknownLines>(answer, isLinesCreated(page), (status, said) => ({
    ok: false,
    status,
    code: 'unknown-outcome',
    message: said?.message ?? LOST,
    operation: 'create-lines',
    page,
    writeId,
    origin: said === undefined ? 'transport' : 'database',
  }))
  if (isUnknownLines(outcome)) return outcome
  if (!outcome.ok) return refusedWith(outcome, answer)
  return { ok: true, value: linesRead(outcome.value.lines) }
}

/** What one line of a page whose answer was lost shows: what the server kept of its create, or what a read of it says (`Reconciliation`). */
export type LineReconciliation = { ok: true; state: 'kept'; outcome: Outcome<FormRecord> | LineNotSent } | Reconciliation

/**
 * What can be known of each line of a page whose answer was lost (0031,
 * 0183), in the order sent, sending nothing again:
 *
 * 1. the answer the server kept for that sending (`linesAnswer`): each
 *    line it says was created, refused or not sent is `kept`, with that
 *    outcome; and where it refused the page whole, every line is `kept`
 *    with that refusal, since nothing of it was created;
 * 2. every other line -- all of them where the server kept no answer, ten
 *    minutes on, after a restart or on another replica -- read as a lost
 *    create of it alone (`reconcile`), by the token the server named for
 *    it, else the token its check named (`checks`): `present` or
 *    `absent`, or the read's own refusal;
 * 3. and with neither, `unverifiable`, with no request: a key the database
 *    numbers is found only by a person's search.
 *
 * One read at a time, so a page of them asks no harder than single reads.
 */
export async function reconcileLines(
  read: (formId: string, record: string) => Promise<Outcome<FormRecord>>,
  answer: (formId: string, unknown: UnknownLines) => Promise<LinesAnswerOutcome>,
  formId: string,
  unknown: UnknownLines,
  checks: readonly LineCheck[] = [],
): Promise<Array<{ line: number; reconciliation: LineReconciliation }>> {
  const asked = await answer(formId, unknown)
  const kept = asked.ok ? asked.value : undefined
  if (kept !== undefined && !kept.ok && !isUnknownLines(kept))
    return unknown.page.lines.map(({ line }) => ({ line, reconciliation: { ok: true, state: 'kept', outcome: kept } }))
  const checked = new Map(checks.flatMap((check) => ('record' in check && check.record !== null ? [[check.line, check.record] as const] : [])))
  const found: Array<{ line: number; reconciliation: LineReconciliation }> = []
  for (const [index, { line }] of unknown.page.lines.entries()) {
    const outcome = kept?.ok === true ? kept.value[index]?.outcome : undefined
    if (outcome !== undefined && !isUnknownWrite(outcome)) {
      found.push({ line, reconciliation: { ok: true, state: 'kept', outcome } })
      continue
    }
    const lost: UnknownWrite = {
      ok: false,
      status: outcome?.status ?? unknown.status,
      code: 'unknown-outcome',
      message: outcome?.message ?? unknown.message,
      ...CREATE,
      record: outcome?.record ?? checked.get(line) ?? null,
      origin: outcome?.origin ?? unknown.origin,
    }
    found.push({ line, reconciliation: await reconcile(read, formId, lost) })
  }
  return found
}

/** How the client sends a page to one of the three routes: its transport's answer, or the refusal of a form id that is no path segment, nothing sent. */
export type SendLines = (
  formId: string,
  route: 'check-lines' | 'create-lines' | 'create-lines-answer',
  page: LinesBody,
  writeId?: string,
) => Promise<WriteAnswer | Refusal>

/**
 * The three routes of a file's lines (0183), over the client's transport
 * (`send`) and its `read` of a record. Each sends exactly the page's keys
 * -- the headers, the map where there is one, and each line's number and
 * cells -- whatever else the caller's objects carry. Each outcome is handed
 * on in the words `say` has (0243), a page's and each of its lines'.
 */
export function linesRoutes(send: SendLines, read: (formId: string, record: string) => Promise<Outcome<FormRecord>>, say: Say) {
  const handed = handingOn(say)
  const created = (outcome: CreateLinesOutcome): CreateLinesOutcome =>
    outcome.ok ? { ok: true, value: outcome.value.map(({ line, outcome: one }) => ({ line, outcome: handed(one) })) } : handed(outcome)
  const linesAnswer = async (formId: string, unknown: UnknownLines): Promise<LinesAnswerOutcome> => {
    const sent = await send(formId, 'create-lines-answer', unknown.page, unknown.writeId)
    if ('ok' in sent) return handed(sent)
    // The kept status and body read by `createLines`' own rules, as the lost answer would have been.
    const kept = readOutcome(sent, (body) =>
      isLinesKept(body) ? createLinesOutcome({ answered: true, status: body.status, body: body.body }, unknown.page, unknown.writeId) : undefined,
    )
    return kept.ok ? { ok: true, value: created(kept.value) } : handed(kept)
  }
  return {
    /**
     * `POST …/records/check-lines` (0183): which field each column of a
     * page of a file's lines fills, or why not, and what each line's
     * create would do -- the token its key makes, `null` where the
     * database numbers it, or its refusal -- nothing written and no write
     * id sent. A refusal of the page is `file-columns` with its
     * `problems`, or one a create would be refused with.
     */
    checkLines: async (formId: string, page: LinesBody): Promise<CheckLinesOutcome> => {
      const body = linesBody(page.headers, page.map, page.lines)
      const sent = await send(formId, 'check-lines', body)
      const checked = 'ok' in sent ? sent : readOutcome(sent, (answer) => (isLinesChecked(answer, body) ? answer : undefined))
      return checked.ok ? { ok: true, value: checkedInWords(checked.value, say) } : handed(checked)
    },

    /**
     * `POST …/records/create-lines` (0183): each line of a page created on
     * its own, as `create` creates one, in its own transaction, in the
     * order sent, with a write id of its own. The answer is each line's
     * create, read as `create`'s would be, or `not-sent`; a refusal is of
     * the page, nothing created; an `UnknownLines` when nobody can say
     * what became of it, which `reconcileLines` settles.
     */
    createLines: async (formId: string, page: LinesBody): Promise<CreateLinesOutcome> => {
      const body = linesBody(page.headers, page.map, page.lines)
      // New for every call, as every write's is (0031): one id on two pages would answer the second with the first's lines.
      const writeId = newWriteId()
      const sent = await send(formId, 'create-lines', body, writeId)
      return created('ok' in sent ? sent : createLinesOutcome(sent, body, writeId))
    },

    /**
     * `POST …/records/create-lines-answer` (0183): the answer the server
     * kept for a page whose answer was lost, asked for by the page as sent
     * and its write id, and read as that answer would have been; refused
     * `not-kept` where the server keeps none. It never sends the page.
     */
    linesAnswer,

    /** Settles each line of a page whose answer was lost, from the kept answer, then a read by its key, then `unverifiable` (`reconcileLines`); never sends it again. */
    reconcileLines: (formId: string, unknown: UnknownLines, checks?: readonly LineCheck[]) => reconcileLines(read, linesAnswer, formId, unknown, checks),
  }
}
