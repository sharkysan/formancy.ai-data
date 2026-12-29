import { fieldHeading } from '@formancy/data-client'
import type { LineCheck, LinesColumn, PublishedForm } from '@formancy/data-client'
import { creatableOf } from './lines-flow.js'
import type { LineFate, LineRefusal, LinesChecks, LinesCreates, LinesRun } from './lines-flow.js'
import { grouped, listed, t, tCount } from './say.js'
import { DECLINED_BY } from './words.js'

/*
 * Every sentence the region of a CSV file's lines says (0185), derived
 * from the run (lines-flow.ts) and the server's words, never typed per
 * state. Only Import CSV and Do not import say "import": everything else
 * says lines and records, since "import" names a published version moved
 * between deployments here (0062).
 *
 * - A count is grouped as the page's language groups it, 1,190; a line keeps the
 *   number a spreadsheet gives its row, the header's 1, as the reader and
 *   the server name it, so the person finds it where they mend it.
 * - A field is said by its heading, the export's own word for it (0079);
 *   a refusal and a column's fate in the server's own sentence.
 * - The live region speaks when a run starts, stops and ends, and never
 *   for a page (`spoken`).
 * - The constants are the English a text is said by (say.ts), put into
 *   words by whoever draws them.
 */

export const IMPORT_CSV = 'Import CSV'
export const DO_NOT_IMPORT = 'Do not import'
export const FILE_LABEL = 'CSV file'
/** The file input's one hint, its budget the export's own (`EXPORT_MAX_BYTES`, which lines-said.test.ts holds it to), so every file the export makes is one it takes. */
export const FILE_HINT =
  'A file this form’s Download CSV made, or any other CSV file, whose columns you then give their fields: UTF-8, a comma or a semicolon between cells, at most 16 MB.'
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

/** Each field's heading, by its key: what a field error and a column's fate name it by. */
export function headingsOf(definition: Pick<PublishedForm, 'form'>): ReadonlyMap<string, string> {
  return new Map(definition.form.model.fields.map((field) => [field.key, fieldHeading(field)]))
}

/** "7", "2 to 5, 9, 12 and 13": the numbers in order, a run of three or more as a range. */
function numbersSaid(lines: readonly number[]): string {
  const sorted = [...new Set(lines)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let at = 0; at < sorted.length;) {
    let end = at
    while (end + 1 < sorted.length && (sorted[end + 1] as number) === (sorted[end] as number) + 1) end += 1
    if (end - at >= 2) parts.push(t('{first} to {last}', { first: String(sorted[at]), last: String(sorted[end]) }))
    else for (let one = at; one <= end; one += 1) parts.push(String(sorted[one]))
    at = end + 1
  }
  return listed(parts)
}

/** "line 7", "lines 2 to 5, 9, 12 and 13", where the lines stand alone; inside a sentence, the sentence counts them itself. */
export const linesSaid = (lines: readonly number[]): string => tCount(new Set(lines).size, 'line {lines}', 'lines {lines}', { lines: numbersSaid(lines) })

/** Why a line is refused, in the server's words: each field by its heading, every error at once, or the refusal's sentence -- a trigger's reason said as the database's own (0156). */
export function refusalSaid(refusal: LineRefusal, headings: ReadonlyMap<string, string>): string {
  if (refusal.fieldErrors !== undefined && refusal.fieldErrors.length > 0)
    return refusal.fieldErrors.map((error) => t('{field}: {reason}', { field: headings.get(error.field) ?? error.field, reason: error.message })).join(' ')
  return refusal.code === 'declined' ? `${refusal.message} ${t(DECLINED_BY)}` : refusal.message
}

const checkRefusal = (check: LineCheck | undefined): LineRefusal | null => (check === undefined || !('body' in check) ? null : check.body)

/** Each step's heading, which the keyboard is taken to: the form by its title, no plural of it guessed (0174). */
export function headingOf(run: LinesRun, noun: string): string {
  switch (run.state) {
    case 'closed':
    case 'choosing':
    case 'reading':
    case 'refused':
      return t('Create {title} records from a CSV file', { title: noun })
    case 'mapping':
      return t('Give each column of {file} its field', { file: run.file.name })
    case 'checking':
    case 'check-stopped':
      return t('Check the lines of {file}', { file: run.file.name })
    case 'preview': {
      const creatable = creatableOf(run).length
      if (creatable === 0) return t('No line of {file} can be created', { file: run.file.name })
      return tCount(creatable, 'Create {count} {title} record?', 'Create {count} {title} records?', { count: grouped(creatable), title: noun })
    }
    default:
      return tCount(run.total, 'Create {count} {title} record', 'Create {count} {title} records', { count: grouped(run.total), title: noun })
  }
}

/** "6 lines read from orders.csv: 4 can be created, 2 are refused.": what `lines` says was read or checked, and what became of it, each clause by its own number. */
const talliedSaid = (lines: string, creatable: number, refused: number): string =>
  t('{lines}: {creatable}, {refused}.', {
    lines,
    creatable: tCount(creatable, '{count} can be created|one', '{count} can be created', { count: grouped(creatable) }),
    refused: tCount(refused, '{count} is refused', '{count} are refused', { count: grouped(refused) }),
  })

/** The preview's lead: what was read, what can be created and what is refused, and that nothing is written yet. */
export function previewSaid(run: LinesChecks): string {
  const read = run.file.lines.length
  const creatable = creatableOf(run).length
  const lines = tCount(read, '{count} line read from {file}', '{count} lines read from {file}', { count: grouped(read), file: run.file.name })
  return [
    talliedSaid(lines, creatable, read - creatable),
    ...(run.file.separator === ';' ? [t(SEMICOLONS)] : []),
    t('Nothing has been written yet.'),
    t(EACH_ON_ITS_OWN),
  ].join(' ')
}

/** "The columns of orders.csv were matched to this form’s fields by their headers.": said where the step was not shown, beside Change the columns. */
export const matchedSaid = (name: string): string => t('The columns of {file} were matched to this form’s fields by their headers.', { file: name })

/** What each column of the file does, by the name the step gives it: written to a field by its heading, or not written, in the server's sentence. */
export function columnsSaid(columns: readonly LinesColumn[], names: readonly string[], headings: ReadonlyMap<string, string>): string[] {
  return columns.map((column, index) => {
    const name = names[index] ?? column.header
    if (!column.written) return t('{column}: not written. {reason}', { column: name, reason: column.message })
    const said = { column: name, field: headings.get(column.target.field) ?? column.target.field }
    if (column.target.holds === 'key') return t('{column}: written to {field}, by its key.', said)
    if (column.target.holds === 'label') return t('{column}: written to {field}, as the one option bearing its label.', said)
    return t('{column}: written to {field}.', said)
  })
}

/** "Line 12 — Amount: …": what one line is said to be, after its number. */
const lineSaid = (line: number, reason: string): string => t('Line {line} — {reason}', { line, reason })

/** The lines the check or the reader refused, in the file's order: "Line 12 — Amount: …", or the reader's sentence, which names its line. */
export function refusedSaid(run: LinesChecks, headings: ReadonlyMap<string, string>): Array<{ line: number; said: string }> {
  const refused = [
    ...run.unsent.map(({ line, message }) => ({ line, said: message })),
    ...run.sendable.flatMap(({ line }) => {
      const refusal = checkRefusal(run.checks.get(line))
      return refusal === null ? [] : [{ line, said: lineSaid(line, refusalSaid(refusal, headings)) }]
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
      if (reader !== undefined) return [line, t('refused: {reason}', { reason: reader })]
      const refusal = checkRefusal(run.checks.get(line))
      return [line, refusal === null ? t('created|of a line') : t('refused: {reason}', { reason: refusalSaid(refusal, headings) })]
    }),
  )
}

/** What one line not created says after its number, or null where it is said with others. */
function fateSaid(fate: LineFate, headings: ReadonlyMap<string, string>): string | null {
  switch (fate.kind) {
    case 'refused':
      return refusalSaid(fate.refusal, headings)
    case 'found':
      return t('A record with its key is there: this line created it, or it was stored before.')
    case 'absent':
      return t('Not created: no record has its key.')
    default:
      return null
  }
}

/** Created so far, of the lines the run creates: "Created 1,180 of 1,190 lines." */
export function createdSaid(run: LinesCreates): string {
  const done = [...run.fates.values()].filter((fate) => fate.kind === 'created').length
  return tCount(run.total, 'Created {done} of {count} line.', 'Created {done} of {count} lines.', { done: grouped(done), count: grouped(run.total) })
}

/** Checked so far, of the lines the run sends: "Checked 50 of 60 lines." */
export const checkedSaid = (done: number, of: number): string =>
  tCount(of, 'Checked {done} of {count} line.', 'Checked {done} of {count} lines.', { done: grouped(done), count: grouped(of) })

/** Answered so far, of the lines the run creates, while the creates are out: "Answered 50 of 60 lines." */
export const answeredSaid = (done: number, of: number): string =>
  tCount(of, 'Answered {done} of {count} line.', 'Answered {done} of {count} lines.', { done: grouped(done), count: grouped(of) })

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
    if (said !== null) lines.push({ line, said: lineSaid(line, said) })
  }
  const groups = [...doubts].map(([reason, numbers]) =>
    numbers.length === 1 ? lineSaid(numbers[0] ?? 0, reason) : t('Lines {lines} — {reason}', { lines: numbersSaid(numbers), reason }),
  )
  if (unverifiable.length > 0)
    groups.push(
      tCount(
        unverifiable.length,
        'Line {lines} may have been created: only a search of yours can tell. Search for it before choosing this line again.',
        'Lines {lines} may have been created: only a search of yours can tell. Search for them before choosing these lines again.',
        { lines: numbersSaid(unverifiable) },
      ),
    )
  if (run.remaining.length > 0) groups.push(t('Not sent, so not created: {lines}.', { lines: linesSaid(run.remaining.map(({ line }) => line)) }))
  return { lines, groups }
}

/** The line under each step's heading, which describes the region. */
export function statusSaid(run: LinesRun): string {
  switch (run.state) {
    case 'closed':
    case 'choosing':
      return ''
    case 'reading':
      return t('Reading {file}…', { file: run.name })
    case 'refused':
      return `${run.message} ${t(NOTHING_WRITTEN)}`
    case 'mapping':
      return run.file.separator === ';' ? `${t(MAPPING_LEAD)} ${t(SEMICOLONS)}` : t(MAPPING_LEAD)
    case 'checking':
      return run.matched ? `${matchedSaid(run.file.name)} ${t(CHECKING_WRITES_NOTHING)}` : t(CHECKING_WRITES_NOTHING)
    case 'check-stopped': {
      const checked = `${checkedSaid(run.sendable.length - run.remaining.length, run.sendable.length)} ${t(NOTHING_WRITTEN)}`
      return run.refusal === null ? checked : `${run.refusal} ${checked}`
    }
    case 'preview':
      return previewSaid(run)
    case 'creating':
      return t(EACH_ON_ITS_OWN)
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
      return tCount(run.from, 'Checking {count} line of {file}.', 'Checking {count} lines of {file}.', { count: grouped(run.from), file: run.file.name })
    case 'check-stopped': {
      const total = run.sendable.length
      const after = tCount(total, 'Stopped checking after {done} of {count} line.', 'Stopped checking after {done} of {count} lines.', {
        done: grouped(total - run.remaining.length),
        count: grouped(total),
      })
      return run.refusal === null ? after : `${after} ${run.refusal}`
    }
    case 'preview': {
      const read = run.file.lines.length
      const creatable = creatableOf(run).length
      return talliedSaid(tCount(read, 'Checked {count} line', 'Checked {count} lines', { count: grouped(read) }), creatable, read - creatable)
    }
    case 'creating':
      return tCount(run.from, 'Creating {count} {title} record.', 'Creating {count} {title} records.', { count: grouped(run.from), title: noun })
    case 'stopped':
      return [t('Stopped.'), createdSaid(run), ...(run.refusal === null ? [] : [run.refusal])].join(' ')
    case 'done':
      return createdSaid(run)
    case 'in-doubt': {
      const doubt = [...run.fates].flatMap(([line, fate]) => (fate.kind === 'doubt' ? [line] : []))
      return tCount(doubt.length, 'Stopped: what became of line {lines} is not known.', 'Stopped: what became of lines {lines} is not known.', {
        lines: numbersSaid(doubt),
      })
    }
    default:
      return ''
  }
}

/** The progress bar while a check or the creates are out: its name, the lines answered and how many there are; none otherwise. */
export function progressOf(run: LinesRun): { name: string; value: number; max: number } | null {
  if (run.state === 'checking') return { name: t(CHECKING_LINES), value: run.sendable.length - run.remaining.length, max: run.sendable.length }
  if (run.state === 'creating') return { name: t(CREATING_RECORDS), value: run.total - run.remaining.length, max: run.total }
  return null
}

/** "Lines 7 and 9 could not be read, so the file leaves them out: mend them in orders.csv.", where a file of lines not created leaves out lines whose cells nobody knows. */
export function leftOutSaid(left: readonly number[], name: string): string | null {
  if (left.length === 0) return null
  return tCount(
    left.length,
    'Line {lines} could not be read, so the file leaves it out: mend it in {file}.',
    'Lines {lines} could not be read, so the file leaves them out: mend them in {file}.',
    { lines: numbersSaid(left), file: name },
  )
}
