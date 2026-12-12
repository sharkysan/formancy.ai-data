import { EXPORT_MAX_BYTES, fieldHeading } from '@formancy/data-client'
import type { LineCheck, LinesColumn, PublishedForm } from '@formancy/data-client'
import { listed } from './grid-datasource.js'
import { creatableOf } from './lines-flow.js'
import type { LineFate, LineRefusal, LinesChecks, LinesCreates, LinesRun } from './lines-flow.js'
import { DECLINED_BY } from './words.js'

/*
 * Every sentence the region of a CSV file's lines says (0185), derived
 * from the run (lines-flow.ts) and the server's words, never typed per
 * state. Only Import CSV and Do not import say "import": everything else
 * says lines and records, since "import" names a published version moved
 * between deployments here (0062).
 *
 * - A count is grouped as a person reads it, 1,190; a line keeps the
 *   number a spreadsheet gives its row, the header's 1, as the reader and
 *   the server name it, so the person finds it where they mend it.
 * - A field is said by its heading, the export's own word for it (0079);
 *   a refusal and a column's fate in the server's own sentence.
 * - The live region speaks when a run starts, stops and ends, and never
 *   for a page (`spoken`).
 */

export const IMPORT_CSV = 'Import CSV'
export const DO_NOT_IMPORT = 'Do not import'
export const FILE_LABEL = 'CSV file'
/** The file input's one hint, its budget the export's own (`EXPORT_MAX_BYTES`), so every file the export makes is one it takes. */
export const FILE_HINT = `A file this form’s Download CSV made, or any other CSV file, whose columns you then give their fields: UTF-8, a comma or a semicolon between cells, at most ${String(EXPORT_MAX_BYTES / (1024 * 1024))} MB.`
export const CHECK_LINES = 'Check the lines'
export const CHANGE_COLUMNS = 'Change the columns'
export const CHOOSE_ANOTHER = 'Choose another file'
export const STOP = 'Stop'
export const CONTINUE = 'Continue'
export const CREATE_THEM = 'Create them'
export const CHECK_THEM = 'Check them'
export const CLOSE = 'Close'
export const DOWNLOAD_REFUSED = 'Download the refused lines'
export const DOWNLOAD_NOT_CREATED = 'Download the lines not created'
/** The preview grid's segmented control, and its first and last columns. */
export const ALL_LINES = 'All lines'
export const REFUSED_LINES = 'Refused lines'
export const LINE_COLUMN = 'Line'
export const WILL_BE_COLUMN = 'Will be'
/** The progress bar's name while the lines are checked, and while they are created. */
export const CHECKING_LINES = 'Checking the lines'
export const CREATING_RECORDS = 'Creating records'
/** Under the mapping step's heading. */
export const MAPPING_LEAD =
  'Give each column the field it fills, or Not written. A lookup’s column holds its key, as Download CSV heads it “(key)”, or the label its options show, which fills it where exactly one option bears that label.'
export const SEMICOLONS = 'Read as separated by semicolons.'
export const NOTHING_WRITTEN = 'Nothing has been written.'
export const CHECKING_WRITES_NOTHING = 'Nothing is written while the lines are checked.'
export const EACH_ON_ITS_OWN = 'Each line is created on its own: one the database refuses then is named, and the others are created. Nothing is undone.'

/** 1190 as a person reads it: 1,190. */
export const count = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** "1,204 lines", "1 line". */
export const linesOf = (n: number): string => `${count(n)} ${n === 1 ? 'line' : 'lines'}`

/** "1,190 Order records", "1 Order record": the form's title, no plural guessed (0174). */
export const recordsOf = (n: number, noun: string): string => `${count(n)} ${noun} ${n === 1 ? 'record' : 'records'}`

/** Each field's heading, by its key: what a field error and a column's fate name it by. */
export function headingsOf(definition: Pick<PublishedForm, 'form'>): ReadonlyMap<string, string> {
  return new Map(definition.form.model.fields.map((field) => [field.key, fieldHeading(field)]))
}

/** "line 7", "lines 2 to 5, 9, 12 and 13": the numbers in order, a run of three or more as a range. */
export function linesSaid(lines: readonly number[]): string {
  const sorted = [...new Set(lines)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let at = 0; at < sorted.length;) {
    let end = at
    while (end + 1 < sorted.length && (sorted[end + 1] as number) === (sorted[end] as number) + 1) end += 1
    if (end - at >= 2) parts.push(`${String(sorted[at])} to ${String(sorted[end])}`)
    else for (let one = at; one <= end; one += 1) parts.push(String(sorted[one]))
    at = end + 1
  }
  return `${sorted.length === 1 ? 'line' : 'lines'} ${listed(parts)}`
}

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** Why a line is refused, in the server's words: each field by its heading, every error at once, or the refusal's sentence -- a trigger's reason said as the database's own (0156). */
export function refusalSaid(refusal: LineRefusal, headings: ReadonlyMap<string, string>): string {
  if (refusal.fieldErrors !== undefined && refusal.fieldErrors.length > 0)
    return refusal.fieldErrors.map((error) => `${headings.get(error.field) ?? error.field}: ${error.message}`).join(' ')
  return refusal.code === 'declined' ? `${refusal.message} ${DECLINED_BY}` : refusal.message
}

const checkRefusal = (check: LineCheck | undefined): LineRefusal | null => (check === undefined || !('body' in check) ? null : check.body)

/** Each step's heading, which the keyboard is taken to. */
export function headingOf(run: LinesRun, noun: string): string {
  switch (run.state) {
    case 'closed':
    case 'choosing':
    case 'reading':
    case 'refused':
      return `Create ${noun} records from a CSV file`
    case 'mapping':
      return `Give each column of ${run.file.name} its field`
    case 'checking':
    case 'check-stopped':
      return `Check the lines of ${run.file.name}`
    case 'preview': {
      const creatable = creatableOf(run).length
      return creatable === 0 ? `No line of ${run.file.name} can be created` : `Create ${recordsOf(creatable, noun)}?`
    }
    default:
      return `Create ${recordsOf(run.total, noun)}`
  }
}

/** The preview's lead: what was read, what can be created and what is refused, and that nothing is written yet. */
export function previewSaid(run: LinesChecks): string {
  const read = run.file.lines.length
  const creatable = creatableOf(run).length
  const refused = read - creatable
  return [
    `${linesOf(read)} read from ${run.file.name}: ${count(creatable)} can be created, ${count(refused)} ${refused === 1 ? 'is' : 'are'} refused.`,
    ...(run.file.separator === ';' ? [SEMICOLONS] : []),
    'Nothing has been written yet.',
    EACH_ON_ITS_OWN,
  ].join(' ')
}

/** "The columns of orders.csv were matched to this form’s fields by their headers.": said where the step was not shown, beside Change the columns. */
export const matchedSaid = (name: string): string => `The columns of ${name} were matched to this form’s fields by their headers.`

/** What each column of the file does, by the name the step gives it: written to a field by its heading, or not written, in the server's sentence. */
export function columnsSaid(columns: readonly LinesColumn[], names: readonly string[], headings: ReadonlyMap<string, string>): string[] {
  return columns.map((column, index) => {
    const name = names[index] ?? column.header
    if (!column.written) return `${name}: not written. ${column.message}`
    const heading = headings.get(column.target.field) ?? column.target.field
    if (column.target.holds === 'key') return `${name}: written to ${heading}, by its key.`
    if (column.target.holds === 'label') return `${name}: written to ${heading}, as the one option bearing its label.`
    return `${name}: written to ${heading}.`
  })
}

/** The lines the check or the reader refused, in the file's order: "Line 12 — Amount: …", or the reader's sentence, which names its line. */
export function refusedSaid(run: LinesChecks, headings: ReadonlyMap<string, string>): Array<{ line: number; said: string }> {
  const refused = [
    ...run.unsent.map(({ line, message }) => ({ line, said: message })),
    ...run.sendable.flatMap(({ line }) => {
      const refusal = checkRefusal(run.checks.get(line))
      return refusal === null ? [] : [{ line, said: `Line ${String(line)} — ${refusalSaid(refusal, headings)}` }]
    }),
  ]
  return refused.sort((a, b) => a.line - b.line)
}

/** The preview grid's last column for every line the file read: "created", or "refused: " and why. */
export function willBe(run: LinesChecks, headings: ReadonlyMap<string, string>): ReadonlyMap<number, string> {
  const unsent = new Map(run.unsent.map(({ line, message }) => [line, message]))
  return new Map(
    run.file.lines.map(({ line }) => {
      const reader = unsent.get(line)
      if (reader !== undefined) return [line, `refused: ${reader}`]
      const refusal = checkRefusal(run.checks.get(line))
      return [line, refusal === null ? 'created' : `refused: ${refusalSaid(refusal, headings)}`]
    }),
  )
}

/** What one line not created says after its number, or null where it is said with others. */
function fateSaid(fate: LineFate, headings: ReadonlyMap<string, string>): string | null {
  switch (fate.kind) {
    case 'refused':
      return refusalSaid(fate.refusal, headings)
    case 'found':
      return 'A record with its key is there: this line created it, or it was stored before.'
    case 'absent':
      return 'Not created: no record has its key.'
    default:
      return null
  }
}

/** Created so far, of the lines the run creates: "Created 1,180 of 1,190 lines." */
export function createdSaid(run: LinesCreates): string {
  const done = [...run.fates.values()].filter((fate) => fate.kind === 'created').length
  return `Created ${count(done)} of ${linesOf(run.total)}.`
}

/**
 * What became of each line not created: by its number in the server's
 * words, in the file's order (`lines`); and said together (`groups`) the
 * lines in doubt by the sentence that put them there, those only a search
 * can settle, and those not sent, which Continue sends.
 */
export function outcomeSaid(run: LinesCreates, headings: ReadonlyMap<string, string>): { lines: Array<{ line: number; said: string }>; groups: string[] } {
  const lines: Array<{ line: number; said: string }> = []
  const doubts = new Map<string, number[]>()
  const unverifiable: number[] = []
  for (const [line, fate] of [...run.fates].sort(([a], [b]) => a - b)) {
    if (fate.kind === 'doubt') doubts.set(fate.message, [...(doubts.get(fate.message) ?? []), line])
    if (fate.kind === 'unverifiable') unverifiable.push(line)
    const said = fateSaid(fate, headings)
    if (said !== null) lines.push({ line, said: `Line ${String(line)} — ${said}` })
  }
  const groups = [...doubts].map(([message, numbers]) => `${capital(linesSaid(numbers))} — ${message}`)
  if (unverifiable.length > 0) {
    const one = unverifiable.length === 1
    groups.push(
      `${capital(linesSaid(unverifiable))} may have been created: only a search of yours can tell. Search for ${one ? 'it' : 'them'} before choosing ${one ? 'this line' : 'these lines'} again.`,
    )
  }
  if (run.remaining.length > 0) groups.push(`Not sent, so not created: ${linesSaid(run.remaining.map(({ line }) => line))}.`)
  return { lines, groups }
}

/** The line under each step's heading, which describes the region. */
export function statusSaid(run: LinesRun): string {
  switch (run.state) {
    case 'closed':
    case 'choosing':
      return ''
    case 'reading':
      return `Reading ${run.name}…`
    case 'refused':
      return `${run.message} ${NOTHING_WRITTEN}`
    case 'mapping':
      return run.file.separator === ';' ? `${MAPPING_LEAD} ${SEMICOLONS}` : MAPPING_LEAD
    case 'checking':
      return run.matched ? `${matchedSaid(run.file.name)} ${CHECKING_WRITES_NOTHING}` : CHECKING_WRITES_NOTHING
    case 'check-stopped': {
      const checked = `Checked ${count(run.sendable.length - run.remaining.length)} of ${linesOf(run.sendable.length)}. ${NOTHING_WRITTEN}`
      return run.refusal === null ? checked : `${run.refusal} ${checked}`
    }
    case 'preview':
      return previewSaid(run)
    case 'creating':
      return EACH_ON_ITS_OWN
    case 'stopped':
      return run.refusal === null ? createdSaid(run) : `${run.refusal} ${createdSaid(run)}`
    case 'done':
    case 'in-doubt':
      return createdSaid(run)
  }
}

/**
 * What the polite live region holds: the same text through every page of
 * a check or of the creates, so it speaks only when one starts, stops or
 * ends; nothing while the file is chosen, read or mapped, where the
 * keyboard is taken to the step's heading instead.
 */
export function spoken(run: LinesRun, noun: string): string {
  switch (run.state) {
    case 'checking':
      return `Checking ${linesOf(run.from)} of ${run.file.name}.`
    case 'check-stopped': {
      const after = `Stopped checking after ${count(run.sendable.length - run.remaining.length)} of ${linesOf(run.sendable.length)}.`
      return run.refusal === null ? after : `${after} ${run.refusal}`
    }
    case 'preview': {
      const creatable = creatableOf(run).length
      const refused = run.file.lines.length - creatable
      return `Checked ${linesOf(run.file.lines.length)}: ${count(creatable)} can be created, ${count(refused)} ${refused === 1 ? 'is' : 'are'} refused.`
    }
    case 'creating':
      return `Creating ${recordsOf(run.from, noun)}.`
    case 'stopped':
      return run.refusal === null ? `Stopped. ${createdSaid(run)}` : `Stopped. ${createdSaid(run)} ${run.refusal}`
    case 'done':
      return createdSaid(run)
    case 'in-doubt': {
      const doubt = [...run.fates].flatMap(([line, fate]) => (fate.kind === 'doubt' ? [line] : []))
      return `Stopped: what became of ${linesSaid(doubt)} is not known.`
    }
    default:
      return ''
  }
}

/** The progress bar while a check or the creates are out: its name, the lines answered and how many there are; none otherwise. */
export function progressOf(run: LinesRun): { name: string; value: number; max: number } | null {
  if (run.state === 'checking') return { name: CHECKING_LINES, value: run.sendable.length - run.remaining.length, max: run.sendable.length }
  if (run.state === 'creating') return { name: CREATING_RECORDS, value: run.total - run.remaining.length, max: run.total }
  return null
}

/** "Lines 7 and 9 could not be read, so the file leaves them out: mend them in orders.csv.", where a file of lines not created leaves out lines whose cells nobody knows. */
export function leftOutSaid(left: readonly number[], name: string): string | null {
  if (left.length === 0) return null
  const one = left.length === 1
  return `${capital(linesSaid(left))} could not be read, so the file leaves ${one ? 'it' : 'them'} out: mend ${one ? 'it' : 'them'} in ${name}.`
}
