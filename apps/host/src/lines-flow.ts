import { isUnknownLines, isUnknownWrite, LIST_PAGE_SIZE, linesPages } from '@formancy/data-client'
import type {
  CheckLinesOutcome,
  CreateLinesOutcome,
  CsvCell,
  CsvLine,
  CsvSeparator,
  FieldError,
  LineCheck,
  LineReconciliation,
  LinesBody,
  LinesColumn,
  LinesFile,
  LinesFileRefusal,
  LinesMap,
  PublishedForm,
  UnknownLines,
  UnknownWrite,
  UnsentLine,
} from '@formancy/data-client'
import type { Work } from './leave.js'
import { columnsMatched, mapOf, mappingOf, pick, twice } from './lines-mapping.js'
import type { LinesMapping } from './lines-mapping.js'
import { t, tSentence } from './say.js'

/*
 * One run of a CSV file's lines on the host page (0185), decided here and
 * only shown by the page: a form's records created from a file, each line
 * a create of its own on the server (0183). Pure: what is sent next is
 * `nextRequest`'s, from the state alone, and lines-run.ts sends it.
 *
 *   closed → choosing → reading → (mapping) → checking → preview → creating → done
 *   reading → choosing, the file refused; → refused, its columns refused whole
 *   checking → check-stopped (Stop, a page refused whole) → checking (Continue)
 *   creating → stopped (Stop, a page refused whole) → creating (Continue)
 *   creating → in doubt (an answer lost) → stopped | done (Check them)
 *
 * - **Reading** reads the file in the browser (data-client's
 *   `readLinesFile`), then asks the server what its columns fill with the
 *   first line alone and no map, so the answer is the server's default map
 *   for these headers. Every column matched by its header -- a file
 *   Download CSV made -- and the check starts at once; otherwise the
 *   mapping step (lines-mapping.ts), each column at the server's default.
 * - **The check** sends the lines a page at a time (`check-lines`, which
 *   writes nothing), each page the next lines not checked, every page
 *   carrying the run's map, and ends at the preview.
 * - **The creates** send only the lines the check passed, a page at a time
 *   (`create-lines`), each a call of its own and so a write id of its own,
 *   each the next lines not sent: a line the server sent no statement
 *   for, its deadline passed, stays among them.
 * - **One request out at a time**: `nextRequest` names at most one, and a
 *   state with a request out names none until its answer has moved it.
 * - **Stop** stops after the page out: its answer is kept, and nothing
 *   more is sent. A page refused whole -- 401, 403, 409, 429, 503 -- stops
 *   the run in the same state, the server's sentence said, its lines not
 *   sent; **Continue** sends the lines not sent, and only those.
 * - **A lost answer** -- a page's, or a line's `unknown-outcome` -- stops
 *   the run with those lines in doubt, and nothing is sent until **Check
 *   them** settles them without sending anything again: a page through
 *   data-client's `reconcileLines` -- the answer the server kept, a read
 *   by the key the check named, else only a person's search; a page it
 *   kept refused whole stopped as that refusal heard at once stops it --
 *   and a line alone as a lost create (`reconcile`).
 *
 * `n` counts the states that take the keyboard, to their heading: each is
 * a new step to focus, even when it looks like the last one.
 */

/** A line as a request carries it: its number, as a spreadsheet numbers its row, and its cells. */
export interface LineCells {
  line: number
  cells: CsvCell[]
}

/** The file a run reads, as the reader read it, under the name the person's browser gave it. */
export interface LinesSource {
  name: string
  separator: CsvSeparator
  headers: readonly string[]
  /** Every line under the header, read or refused by the reader. */
  lines: readonly CsvLine[]
}

/** What the run sends once each column is given its field: the step, its map, and which lines go and which never can. */
export interface LinesPlan {
  file: LinesSource
  mapping: LinesMapping
  /** The map every request of the run carries. */
  map: LinesMap
  /** Whether the server matched every column by its header, so the step was not shown. */
  matched: boolean
  /** Every line a request can carry, in the file's order. */
  sendable: readonly LineCells[]
  /** Every line no request carries, by its number and why: the reader refused it, or it is too large to send. */
  unsent: readonly UnsentLine[]
}

/** A create's refusal of one line, or a check's: its code, the server's sentence, and every field's error at once. */
export interface LineRefusal {
  code: string
  message: string
  fieldErrors?: FieldError[]
}

/** What became of one line sent to be created, as far as this page knows. */
export type LineFate =
  /** Created: the record as stored, by its token where it has one. */
  | { kind: 'created'; record: string | null }
  /** Refused by its create, in the server's words. */
  | { kind: 'refused'; refusal: LineRefusal }
  /** Its answer lost, not yet checked: it may have been created. */
  | { kind: 'doubt'; message: string }
  /** A check found a record with its key: this line's, or one stored before. */
  | { kind: 'found' }
  /** A check found no record with its key: not created. */
  | { kind: 'absent' }
  /** A check could not tell: the database numbers its key, and the server kept no answer. Only a person's search can. */
  | { kind: 'unverifiable' }

/** The lines in doubt and how a check settles them: a lost page through the answer the server kept, or one line alone. */
export type Doubt = { kind: 'page'; unknown: UnknownLines } | { kind: 'line'; line: number; unknown: UnknownWrite }

/** The check's progress: each line's check by its number, the columns as the server read them, the lines not checked yet, and how many there were when it last started. */
interface Checks extends LinesPlan {
  checks: ReadonlyMap<number, LineCheck>
  columns: readonly LinesColumn[] | null
  remaining: readonly LineCells[]
  /** The lines left when the check started, or went on after a stop: what the live region says, which no page changes. */
  from: number
  n: number
}

/** The creates' progress: how many lines the run creates, what became of each sent, the lines not sent yet, and how many there were when it last started. */
interface Creates extends LinesPlan {
  checks: ReadonlyMap<number, LineCheck>
  columns: readonly LinesColumn[] | null
  total: number
  fates: ReadonlyMap<number, LineFate>
  remaining: readonly LineCells[]
  /** The lines left when the creates started, or went on after a stop: what the live region says, which no page changes. */
  from: number
  n: number
}

/** A file the page cannot send: why, and each line the reader refused where that is why. */
export interface FileRefused {
  message: string
  lines: readonly UnsentLine[]
}

export type LinesRun =
  | { state: 'closed' }
  /** The region open, its file input, and a file refused at it: the keyboard stays on the input. */
  | { state: 'choosing'; refusal: FileRefused | null; n: number }
  /** The file being read, then its columns asked with `probe`, its first line. */
  | { state: 'reading'; name: string; file: LinesSource | null; probe: LineCells | null; n: number }
  /** The columns refused whole, in the server's words: nothing checked or written. */
  | { state: 'refused'; name: string; message: string; n: number }
  /** The mapping step; `problems`, the server's, where it refused the file's columns. */
  | { state: 'mapping'; file: LinesSource; mapping: LinesMapping; problems: readonly string[]; n: number }
  | (Checks & { state: 'checking'; stopping: boolean })
  /** `refusal`: the server's sentence where a page was refused whole, null after Stop. */
  | (Checks & { state: 'check-stopped'; refusal: string | null })
  | (Checks & { state: 'preview' })
  | (Creates & { state: 'creating'; stopping: boolean })
  | (Creates & { state: 'stopped'; refusal: string | null })
  | (Creates & { state: 'done' })
  /** `reading`: Check them out, so a second press sends nothing. */
  | (Creates & { state: 'in-doubt'; doubt: Doubt; reading: boolean })

/** A run past its columns, its checks kept: checking, stopped checking, the preview, and every state of the creates. */
export type LinesChecks = Extract<LinesRun, { checks: unknown }>

/** A run of creates: out, stopped, done or in doubt, what became of each line sent kept. */
export type LinesCreates = Extract<LinesRun, { fates: unknown }>

/** What the run sends next: at most one request, and only where none is out. */
export type LinesRequest =
  | { kind: 'probe'; page: LinesBody }
  | { kind: 'check'; page: LinesBody }
  | { kind: 'create'; page: LinesBody }
  | { kind: 'reconcile-page'; unknown: UnknownLines; checks: LineCheck[] }
  | { kind: 'reconcile-line'; line: number; unknown: UnknownWrite }

export const CLOSED: LinesRun = { state: 'closed' }

/** Where nothing of a file can be sent: every line the reader refused, or too large. */
export const NOTHING_SENDABLE = 'No line of this file can be sent: each is said below. Mend them and choose the file again.'
/** A page whose server sent none of its lines: its deadline passed before the first. */
export const NONE_SENT = 'The data server stopped before the first line of this page: its time for one request ran out. Continue sends the lines not sent.'
/** Where Check them could not read a line, with the read's own refusal. */
export const CHECK_UNREAD = 'The check could not read it: {reason}'

const numbered = (now: LinesRun): number => (now.state === 'closed' ? 0 : now.n) + 1

const PLAN_KEYS = ['file', 'mapping', 'map', 'matched', 'sendable', 'unsent'] as const
const planOf = (now: LinesPlan): LinesPlan => Object.fromEntries(PLAN_KEYS.map((key) => [key, now[key]])) as unknown as LinesPlan

/** Import CSV: the region open, its file input first. Pressed again while open, the region is focused again as it is. */
export function open(now: LinesRun): LinesRun {
  return now.state === 'closed' ? { state: 'choosing', refusal: null, n: 1 } : { ...now, n: numbered(now) }
}

/**
 * A file chosen: read, nothing sent; the keyboard stays on the input until
 * the file is read. Chosen while another is read, or its columns asked, it
 * starts again with this one: the input is still there, and what the
 * person chose last is the file.
 */
export function chosen(now: LinesRun, name: string): LinesRun {
  return now.state === 'choosing' || now.state === 'reading' ? { state: 'reading', name, file: null, probe: null, n: now.n } : now
}

/** The lines no request carries, each with its why as the page says it (0243): the reader's sentence, or data-client's of its size. */
const unsentSaid = (lines: readonly UnsentLine[]): UnsentLine[] => lines.map(({ line, ...why }) => ({ line, message: tSentence(why) }))

/** The file as data-client read it: refused at the input, or its first line ready to ask the columns with. */
export function fileRead(now: LinesRun, read: LinesFile | LinesFileRefusal): LinesRun {
  if (now.state !== 'reading' || now.file !== null) return now
  if (!read.ok) return { state: 'choosing', refusal: { message: tSentence(read), lines: [] }, n: now.n }
  const probe = read.pages[0]?.lines[0]
  if (probe === undefined) return { state: 'choosing', refusal: { message: t(NOTHING_SENDABLE), lines: unsentSaid(read.refused) }, n: now.n }
  const file: LinesSource = { name: now.name, separator: read.separator, headers: read.headers, lines: read.lines }
  return { ...now, file, probe }
}

/** What the run sends once each column has its field: the plan, and the check from its first line; nothing to send, straight to the preview. */
function planned(file: LinesSource, mapping: LinesMapping, matched: boolean, n: number): LinesRun {
  const map = mapOf(mapping)
  const cut = linesPages(file.headers, file.lines, map)
  const sendable = cut.pages.flatMap((page) => page.lines)
  const plan: LinesPlan = { file, mapping, map, matched, sendable, unsent: unsentSaid(cut.refused) }
  const checks = { ...plan, checks: new Map<number, LineCheck>(), columns: null, remaining: sendable, from: sendable.length, n }
  return sendable.length === 0 ? { ...checks, state: 'preview' } : { ...checks, state: 'checking', stopping: false }
}

/**
 * The server's answer to the columns: matched by their headers, the check
 * at once with its default as the map; otherwise the step, at its
 * default; `file-columns`, the step with every column at Not written and
 * the server's problems; any other refusal said whole.
 */
export function probed(now: LinesRun, outcome: CheckLinesOutcome, definition: Pick<PublishedForm, 'form' | 'writable'>): LinesRun {
  if (now.state !== 'reading' || now.file === null) return now
  const { file } = now
  const n = numbered(now)
  if (!outcome.ok) {
    if (outcome.code !== 'file-columns') return { state: 'refused', name: file.name, message: outcome.message, n }
    return { state: 'mapping', file, mapping: mappingOf(definition, file.headers, null), problems: outcome.problems ?? [outcome.message], n }
  }
  const { columns } = outcome.value
  const mapping = mappingOf(definition, file.headers, columns)
  return columnsMatched(columns) ? planned(file, mapping, true, n) : { state: 'mapping', file, mapping, problems: [], n }
}

/** A column given a choice in the step: the step as it is, the keyboard where it is. */
export function pickColumn(now: LinesRun, index: number, id: string): LinesRun {
  return now.state === 'mapping' ? { ...now, mapping: pick(now.mapping, index, id) } : now
}

/** Check the lines: the step's map, unless a field is given two columns, which the step says and nothing is sent. */
export function mapped(now: LinesRun): LinesRun {
  if (now.state !== 'mapping' || twice(now.mapping).size > 0) return now
  return planned(now.file, now.mapping, false, numbered(now))
}

/** Change the columns: the step again, as the person left it or as the server matched it; the checks made with the old map are dropped. */
export function changeColumns(now: LinesRun): LinesRun {
  if (now.state !== 'checking' && now.state !== 'check-stopped' && now.state !== 'preview') return now
  return { state: 'mapping', file: now.file, mapping: now.mapping, problems: [], n: numbered(now) }
}

/** Choose another file, after the columns were refused whole. */
export function chooseAgain(now: LinesRun): LinesRun {
  return now.state === 'refused' ? { state: 'choosing', refusal: null, n: numbered(now) } : now
}

/** The lines of `remaining` the next request carries: the first page `linesPages` cuts of them, with the run's map. */
function nextPage(plan: LinesPlan, remaining: readonly LineCells[]): LinesBody | null {
  const front = remaining.slice(0, LIST_PAGE_SIZE).map(({ line, cells }): CsvLine => ({ line, ok: true, cells }))
  return linesPages(plan.file.headers, front, plan.map).pages[0] ?? null
}

const without = (remaining: readonly LineCells[], answered: ReadonlySet<number>): LineCells[] => remaining.filter(({ line }) => !answered.has(line))

/**
 * A page's check: each line's kept, the columns as the server read them;
 * the last page the preview, and after Stop the check stopped. A page
 * refused whole stops the check with the server's sentence, its lines
 * still to check; the map refused for the file is the step again.
 */
export function checked(now: LinesRun, page: LinesBody, outcome: CheckLinesOutcome): LinesRun {
  if (now.state !== 'checking') return now
  if (!outcome.ok) {
    if (outcome.code === 'file-columns')
      return { state: 'mapping', file: now.file, mapping: now.mapping, problems: outcome.problems ?? [outcome.message], n: numbered(now) }
    return { ...now, state: 'check-stopped', refusal: outcome.message, n: numbered(now) }
  }
  const checks = new Map(now.checks)
  for (const check of outcome.value.lines) checks.set(check.line, check)
  const remaining = without(now.remaining, new Set(page.lines.map(({ line }) => line)))
  const next = { ...now, checks, columns: now.columns ?? outcome.value.columns, remaining }
  if (remaining.length === 0) return { ...planOf(next), checks, columns: next.columns, remaining, from: now.from, state: 'preview', n: numbered(now) }
  return now.stopping ? { ...next, state: 'check-stopped', refusal: null, n: numbered(now) } : next
}

/** Stop: after the page out, nothing more is sent. */
export function stop(now: LinesRun): LinesRun {
  return (now.state === 'checking' || now.state === 'creating') && !now.stopping ? { ...now, stopping: true } : now
}

/** A Stop with nothing out: stopped at once. */
export function halt(now: LinesRun): LinesRun {
  if (now.state === 'checking' && now.stopping) return { ...now, state: 'check-stopped', refusal: null, n: numbered(now) }
  if (now.state === 'creating' && now.stopping) return { ...now, state: 'stopped', refusal: null, n: numbered(now) }
  return now
}

/** Continue: the check, or the creates, go on with the lines not yet sent, and only those. */
export function resume(now: LinesRun): LinesRun {
  if (now.state === 'check-stopped') return { ...now, state: 'checking', stopping: false, from: now.remaining.length, n: numbered(now) }
  if (now.state === 'stopped' && now.remaining.length > 0) return { ...now, state: 'creating', stopping: false, from: now.remaining.length, n: numbered(now) }
  return now
}

/** The lines the check passed, in the file's order: the ones Create them sends. */
export function creatableOf(now: LinesPlan & { checks: ReadonlyMap<number, LineCheck> }): LineCells[] {
  return now.sendable.filter(({ line }) => now.checks.get(line)?.status === 200)
}

/** Create them: every line the check passed, none it or the reader refused. */
export function createThem(now: LinesRun): LinesRun {
  if (now.state !== 'preview') return now
  const creatable = creatableOf(now)
  if (creatable.length === 0) return now
  const { checks, columns } = now
  const total = creatable.length
  return { ...planOf(now), checks, columns, total, fates: new Map(), remaining: creatable, from: total, state: 'creating', stopping: false, n: numbered(now) }
}

const refusalOf = (outcome: { code: string; message: string; fieldErrors?: FieldError[] }): LineRefusal =>
  outcome.fieldErrors === undefined
    ? { code: outcome.code, message: outcome.message }
    : { code: outcome.code, message: outcome.message, fieldErrors: outcome.fieldErrors }

/** Where the creates go once a page is answered: in doubt, stopped, done, or on. */
function settle(
  now: Creates & { state: 'creating'; stopping: boolean },
  fates: Map<number, LineFate>,
  remaining: LineCells[],
  doubt: Doubt | null,
  progressed: boolean,
): LinesRun {
  const n = numbered(now)
  const next = { ...now, fates, remaining }
  if (doubt !== null) return { ...next, state: 'in-doubt', doubt, reading: false, n }
  if (!progressed) return { ...next, state: 'stopped', refusal: t(NONE_SENT), n }
  if (remaining.length === 0) return { ...next, state: 'done', n }
  return now.stopping ? { ...next, state: 'stopped', refusal: null, n } : next
}

/**
 * A page's creates: each line created, refused, or not sent -- which
 * stays to be sent -- and the first whose answer was lost in doubt; a page
 * lost whole, every line of it in doubt; a page refused whole, the run
 * stopped with the server's sentence and its lines not sent.
 */
export function created(now: LinesRun, page: LinesBody, outcome: CreateLinesOutcome): LinesRun {
  if (now.state !== 'creating') return now
  const sent = new Set(page.lines.map(({ line }) => line))
  if (isUnknownLines(outcome)) {
    const fates = new Map(now.fates)
    for (const line of sent) fates.set(line, { kind: 'doubt', message: outcome.message })
    return settle(now, fates, without(now.remaining, sent), { kind: 'page', unknown: outcome }, true)
  }
  if (!outcome.ok) return { ...now, state: 'stopped', refusal: outcome.message, n: numbered(now) }
  const fates = new Map(now.fates)
  const answered = new Set<number>()
  let doubt: Doubt | null = null
  for (const { line, outcome: one } of outcome.value) {
    if (!one.ok && one.code === 'not-sent') continue
    answered.add(line)
    if (one.ok) fates.set(line, { kind: 'created', record: one.value.record })
    else if (isUnknownWrite(one)) {
      fates.set(line, { kind: 'doubt', message: one.message })
      doubt ??= { kind: 'line', line, unknown: one }
    } else fates.set(line, { kind: 'refused', refusal: refusalOf(one) })
  }
  return settle(now, fates, without(now.remaining, answered), doubt, answered.size > 0)
}

/** Check them: the lines in doubt read, once; a second press while they are read sends nothing. */
export function checkDoubt(now: LinesRun): LinesRun {
  return now.state === 'in-doubt' && !now.reading ? { ...now, reading: true } : now
}

/** One line's fate from what Check them found of it; `null` where it was not sent after all, and goes back among the lines to send. */
function fateFound(found: LineReconciliation): LineFate | null {
  if (!found.ok) return { kind: 'doubt', message: t(CHECK_UNREAD, { reason: found.message }) }
  switch (found.state) {
    case 'kept':
      if (found.outcome.ok) return { kind: 'created', record: found.outcome.value.record }
      return found.outcome.code === 'not-sent' ? null : { kind: 'refused', refusal: refusalOf(found.outcome) }
    case 'present':
      return { kind: 'found' }
    case 'absent':
      return { kind: 'absent' }
    case 'unverifiable':
      return { kind: 'unverifiable' }
    // A create is never read as unchanged or changed: those are an update's and a deletion's.
    case 'unchanged':
    case 'changed':
      return { kind: 'found' }
  }
}

type Found = ReadonlyArray<{ line: number; reconciliation: LineReconciliation }>

/**
 * The refusal of a lost page the server refused whole when it was sent,
 * else null: data-client's `reconcileLines` hands every line of such a
 * page the one refusal the server kept, the same outcome, since none of
 * them was sent. Lines each refused by its own create carry an outcome
 * each, however alike their words.
 */
function refusedWhole(doubt: Doubt, found: Found): string | null {
  const first = found[0]?.reconciliation
  if (doubt.kind !== 'page' || first?.ok !== true || first.state !== 'kept' || first.outcome.ok) return null
  const one = first.outcome
  const all =
    found.length === doubt.unknown.page.lines.length && found.every(({ reconciliation: each }) => each.ok && each.state === 'kept' && each.outcome === one)
  return all ? one.message : null
}

/**
 * What Check them found, each line by its number: a line still in doubt
 * -- its read refused -- keeps the run in doubt, to be checked again; once
 * none is, the run is stopped where lines are left to send, else done. A
 * page the server refused whole was never sent: its lines go back among
 * those to send, and the run stops in the server's words, as the refusal
 * heard at once stops it (`created`).
 */
export function reconciled(now: LinesRun, found: Found): LinesRun {
  if (now.state !== 'in-doubt' || !now.reading) return now
  const whole = refusedWhole(now.doubt, found)
  const fates = new Map(now.fates)
  const back: LineCells[] = []
  const lines = new Map(now.sendable.map((entry) => [entry.line, entry]))
  for (const { line, reconciliation } of found) {
    if (fates.get(line)?.kind !== 'doubt') continue
    const fate = whole === null ? fateFound(reconciliation) : null
    if (fate !== null) fates.set(line, fate)
    else {
      fates.delete(line)
      const entry = lines.get(line)
      if (entry !== undefined) back.push(entry)
    }
  }
  const remaining = [...now.remaining, ...back].sort((a, b) => a.line - b.line)
  const n = numbered(now)
  if ([...fates.values()].some((fate) => fate.kind === 'doubt')) return { ...now, fates, remaining, reading: false, n }
  const creates: Creates = { ...planOf(now), checks: now.checks, columns: now.columns, total: now.total, fates, remaining, from: now.from, n }
  return remaining.length > 0 ? { ...creates, state: 'stopped', refusal: whole } : { ...creates, state: 'done' }
}

/** What the run sends next, where nothing is out: the columns, a page to check or to create, or the lines in doubt read; nothing while stopping. */
export function nextRequest(now: LinesRun): LinesRequest | null {
  switch (now.state) {
    case 'reading':
      return now.file === null || now.probe === null ? null : { kind: 'probe', page: { headers: [...now.file.headers], lines: [now.probe] } }
    case 'checking':
    case 'creating': {
      if (now.stopping) return null
      const page = nextPage(now, now.remaining)
      return page === null ? null : { kind: now.state === 'checking' ? 'check' : 'create', page }
    }
    case 'in-doubt': {
      if (!now.reading) return null
      const { doubt } = now
      if (doubt.kind === 'line') return { kind: 'reconcile-line', line: doubt.line, unknown: doubt.unknown }
      const checks = doubt.unknown.page.lines.flatMap(({ line }) => {
        const check = now.checks.get(line)
        return check === undefined ? [] : [check]
      })
      return { kind: 'reconcile-page', unknown: doubt.unknown, checks }
    }
    default:
      return null
  }
}

/** What the guard counts (0166): a page of creates out, and lines in doubt not yet checked; a check writes nothing and counts nothing. */
export function linesWork(now: LinesRun): Work | null {
  if (now.state === 'creating') return 'creating'
  if (now.state === 'in-doubt') return 'create-unknown'
  return null
}

/** Do not import, Escape, or Close: the region closed, nothing more sent -- but not over what the guard counts. */
export function close(now: LinesRun): LinesRun {
  return linesWork(now) === null ? CLOSED : now
}
