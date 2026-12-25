import { isUnknownWrite } from '@formancy/data-client'
import type { FormRecord, SaveBody, SaveOutcome, SaveRecordChange, WriteOutcome } from '@formancy/data-client'
import type { SaveResult } from './session.js'

/*
 * Where a record's session meets the rows saved with it (0155): what the
 * session asks of them when its record is saved, and the save's answer as
 * the record's own write would have had it. The session decides the
 * record's part, as for a save alone (session.ts); the rows' set decides
 * theirs (save-set.ts).
 */

/** One row's change as a save takes it; `was`, the row as stored before, of a row changed (0217). */
export interface TakenChange {
  row: string
  kind: 'create' | 'update' | 'delete'
  answers: Record<string, unknown> | null
  was?: FormRecord | null
}

/** The rows' changes one save takes, as they were when Save was pressed. */
export interface TakenRows {
  body: SaveBody['rows']
  sent: Array<{ child: string; changes: TakenChange[] }>
}

/** What a save's 2xx holds: the record, and each row as stored, in the order sent. */
export type Stored = Extract<SaveOutcome, { ok: true }>['value']

/** What a press of the record's Save says while another pane's save of the same rows holds them: still out, or lost where it created the record. */
export type RowsHeld = 'busy' | 'held' | null

/**
 * What a record's save carries besides its own answers (0155): the rows of
 * its together children, which the page holds until the record's Save --
 * one set for every pane of the record, so one pane's save of them out, or
 * lost where it created the record, holds a press in any pane of it.
 */
export interface WithRows {
  /** Whether the record's next save goes with its rows: a row changed, or a new record a together child requires rows of. */
  carries(record: string | undefined): boolean
  /** Told of every change of the rows, which `carries` may answer otherwise after (0213). */
  subscribe(listener: () => void): () => void
  /** Whether a save of the record's rows from any pane holds them now: what the pane that sent it said it holds, asked as the press is made. */
  held(record: string | undefined): RowsHeld
  /** A pane's save of the record's rows sent: `holds` says, each time it is asked, whether that save holds them still. */
  holding(record: string | undefined, holds: () => RowsHeld): void
  /** The guard's owners of the record's rows (0047): what a request that drops them names, or spares. */
  owners(record: string | undefined): string[]
  /** A save created `record`: every row held for a new record is its own now, whether or not that save carried it. */
  created(record: string): void
  /** Each new or changed row's form submitted, and the rows' changes taken as they are; null where a row's form refused, which is opened. */
  take(record: string | undefined): TakenRows | null
  send(record: SaveRecordChange, taken: TakenRows): Promise<SaveOutcome>
  /** The answer applied to the rows as they were taken, and the record's result said with them. */
  settle(outcome: SaveOutcome, taken: TakenRows, result: SaveResult): SaveResult
  /** What puts back the rows a save stored (0217), asked once `settle` has applied it: each changed row's update at the version it has now, or null where one of them cannot go back. */
  back(taken: TakenRows, stored: Stored): SaveBody['rows'] | null
  /** The rows an Undo of that save put back, as stored: each still at the version it was sent at takes it, what was typed into it since staying. */
  restored(sent: SaveBody['rows'], stored: Stored): void
  /** Every row's draft dropped and the rows listed again: the record as stored, loaded. */
  reload(record: string | null): void
  /** The rows listed again, each change kept at the version it was read at: Keep my line changes. */
  keep(record: string): Promise<void>
}

/** A save's answer as the record's write alone would have had it: the record, or a refusal with the record's own field errors. */
export function recordOutcome(outcome: SaveOutcome): WriteOutcome {
  if (outcome.ok) return { ok: true, value: outcome.value.record }
  if (isUnknownWrite(outcome)) return outcome
  const own = outcome.parts?.find((part) => 'record' in part.at && part.at.record === true)?.fieldErrors
  return { ok: false, status: outcome.status, code: outcome.code, message: outcome.message, ...(own === undefined ? {} : { fieldErrors: own }) }
}
