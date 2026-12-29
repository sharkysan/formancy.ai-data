import { csvHeader, csvRecord } from '@formancy/data-client'
import type { CsvCell } from '@formancy/data-client'
import { creatableOf } from './lines-flow.js'
import type { LinesRun, LinesSource } from './lines-flow.js'
import { NOT_CREATED_HEADER } from './lines-mapping.js'
import { refusalSaid } from './lines-said.js'
import { t, tSentence } from './say.js'

/*
 * The file of a CSV file's lines a run did not create (0185), for Download
 * the refused lines and Download the lines not created: the header, those
 * lines as the file held them, in its order, and a last column
 * `(not created)` holding why -- so a person mends that file and chooses it
 * again. Written by the export's own writer (data-core's csv.ts, 0079),
 * which data-core's reader is the exact inverse of (0182), so every cell
 * comes back as the file held it: NULL apart from the empty text, a
 * formula behind its apostrophe, a line break inside quotes. It is a comma
 * file whatever the file chosen was, as every file the export writes is.
 *
 * - The page's own column is never a field's: the step offers it none and
 *   a file headed so asks for no step (lines-mapping.ts); a file of lines
 *   not created chosen again, and not created again, keeps one such
 *   column, the newest why.
 * - A line the reader could not read has no cells anybody knows, and is
 *   left out, named for the page to say (`leftOutSaid`): written as empty
 *   cells, it would be read back as a line of NULLs and created as one.
 */

/** Why a line is not created, as the file's last column says it. */
export const NOT_SENT = 'Not sent, so not created.'
export const NO_RECORD = 'Not created: no record has its key.'
export const SEARCH_FIRST = 'It may have been created: only a search of yours can tell. Search for it before choosing it again.'

/** "orders.csv" as "orders-not-created.csv", the suffix once, and the same in every language, so a file made in one keeps one suffix in another. */
export function notCreatedName(name: string): string {
  const stem = name.replace(/\.csv$/i, '').replace(/-not-created$/, '')
  return `${stem}-not-created.csv`
}

/**
 * Every line of the file the run has not created, by its number, and why:
 * in the preview, the lines refused -- by the check, each field by its
 * heading, by the reader, or for their size; after the creates, those
 * and every line the run sent and did not create, those not sent, and
 * those whose answer was lost, said in the sentence that says so. Never a
 * line created, or one a check found by its key.
 */
export function notCreatedOf(run: LinesRun, headings: ReadonlyMap<string, string>): ReadonlyMap<number, string> {
  if (!('checks' in run)) return new Map()
  const why = new Map<number, string>(run.unsent.map(({ line, message }) => [line, message]))
  const creatable = new Set(creatableOf(run).map(({ line }) => line))
  for (const [line, check] of run.checks) if ('body' in check && !creatable.has(line)) why.set(line, refusalSaid(check.body, headings))
  if ('fates' in run) {
    for (const [line, fate] of run.fates) {
      if (fate.kind === 'refused') why.set(line, refusalSaid(fate.refusal, headings))
      if (fate.kind === 'absent') why.set(line, t(NO_RECORD))
      if (fate.kind === 'unverifiable') why.set(line, t(SEARCH_FIRST))
      if (fate.kind === 'doubt') why.set(line, fate.message)
    }
    for (const { line } of run.remaining) why.set(line, t(NOT_SENT))
  }
  return new Map([...why].sort(([a], [b]) => a - b))
}

/**
 * The file of `file`'s lines `why` names, through the export's writer:
 * its headers but the page's own column, then that column; each line as
 * the file held it with its why, in the file's order. `left`: the lines
 * named whose cells the reader could not read, which it leaves out. A
 * header the writer refuses -- one holding a NUL or an unpaired surrogate,
 * which the reader refuses first -- refuses the file.
 */
export function notCreatedFile(
  file: LinesSource,
  why: ReadonlyMap<number, string>,
): { ok: true; file: Blob; name: string; left: number[] } | { ok: false; message: string } {
  const kept = file.headers.flatMap((header, index) => (header === NOT_CREATED_HEADER ? [] : [index]))
  const headers = [...kept.map((index) => file.headers[index] as string), NOT_CREATED_HEADER]
  const header = csvHeader(headers)
  if (!header.ok) return { ok: false, message: tSentence(header) }
  const parts = [header.text]
  const left: number[] = []
  for (const line of file.lines) {
    const reason = why.get(line.line)
    if (reason === undefined) continue
    if (!line.ok) {
      left.push(line.line)
      continue
    }
    const record = csvRecord(headers, [...kept.map((index): CsvCell => line.cells[index] ?? null), reason])
    if (!record.ok) return { ok: false, message: tSentence(record) }
    parts.push(record.text)
  }
  return { ok: true, file: new Blob(parts, { type: 'text/csv;charset=utf-8' }), name: notCreatedName(file.name), left }
}
