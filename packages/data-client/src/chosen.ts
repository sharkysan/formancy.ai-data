import type { ChosenAnswer, FormRecord } from '@formancy/data-core'
import type { Outcome, Refusal } from './client.js'
import { reconcile } from './reconcile.js'
import type { Reconciliation } from './reconcile.js'
import { isRecord } from './shapes.js'
import { heard, writeOutcome } from './writes.js'
import type { DeleteOutcome, WriteAnswer, WriteOutcome } from './writes.js'

/*
 * The chosen records of a page deleted (0173) or changed (0175) together,
 * as the client reads the answer: each record by the rules every write's
 * answer is read by (`writeOutcome`, 0031), exactly as a delete or an
 * update of it alone would be -- done, refused, or a write nobody here can
 * say happened -- or not sent. The request as a whole is read by the same
 * rules (`heard`): a refusal of it is nothing written, and an answer lost
 * on the way is a write of every record nobody here can say happened,
 * which `reconcileChosen` reads record by record. Nothing is sent again.
 * The calls are made here too, by `chosenRoutes`, over the transport
 * `client.ts` keeps and hands them, which sends each.
 */

/** What a request over chosen records addressed, as the call knows it: each record with the version its person read, in the order sent. */
export interface ChosenIntent {
  records: Array<{ record: string; version: string }>
}

/**
 * A chosen record the server sent no statement for (0173): the request's
 * deadline passed before it, or a record before it left the connection in
 * doubt. Nothing was done to it; deleting or changing it is a new request.
 */
export interface NotSent {
  ok: false
  status: 0
  code: 'not-sent'
  message: string
  record: string
  version: string
}

/** One chosen record's outcome in a delete: what a delete of it alone would resolve to, or not sent. */
export type ChosenRecordOutcome = DeleteOutcome | NotSent

/** One chosen record's outcome in a change (0175): what an update of it alone would resolve to -- the record as stored among them -- or not sent. */
export type ChangedRecordOutcome = WriteOutcome | NotSent

/**
 * A request over chosen records that was sent and whose outcome nobody
 * here can know (0031): its answer was lost, so any of its records may
 * have been deleted, or changed. Each is named with the version sent, for
 * `reconcileChosen`; nothing here sends it again.
 */
export interface UnknownChosen {
  /** False, so a host that only checks `ok` treats it as not done, and fails closed. */
  ok: false
  /** The status that answered, or 0 when nothing did. */
  status: number
  code: 'unknown-outcome'
  /** The client's own sentence, or the server's where one came. */
  message: string
  /** `delete-chosen` (0173) or `update-chosen` (0175). */
  operation: 'delete-chosen' | 'update-chosen'
  /** Each record the request addressed, with the version sent, as the call named them. */
  records: Array<{ record: string; version: string }>
  /** `database`: the data server said so (a 502). `transport`: the answer was lost between page and server. */
  origin: 'database' | 'transport'
}

/**
 * A request over chosen records the server refused as a whole, nothing
 * written: its refusal, and for `duplicate-record` the token it names, one
 * the call addressed.
 */
export type ChosenRefusal = Refusal & { records?: string[] }

/** What `deleteChosen` resolves to: each record's outcome in the order sent; a refusal of the request; or a request nobody here can say happened. */
export type DeleteChosenOutcome = { ok: true; value: ChosenRecordOutcome[] } | ChosenRefusal | UnknownChosen

/** What `updateChosen` resolves to (0175): each record's outcome in the order sent; a refusal of the request; or a request nobody here can say happened. */
export type UpdateChosenOutcome = { ok: true; value: ChangedRecordOutcome[] } | ChosenRefusal | UnknownChosen

/** Each operation's sentences: the request's answer lost on the way, and a record not sent. */
const WORDS = {
  'delete-chosen': {
    lost: 'The answer to this deletion of chosen records was lost between this page and the data server. Any of them may have been deleted.',
    unsent: 'This record was not sent, so it was not deleted: the request stopped before it.',
  },
  'update-chosen': {
    lost: 'The answer to this change of chosen records was lost between this page and the data server. Any of them may have been changed.',
    unsent: 'This record was not sent, so it was not changed: the request stopped before it.',
  },
} as const

/** Whether an outcome is an unknown request over chosen records, rather than a success or a refusal. */
export function isUnknownChosen(outcome: { ok: boolean }): outcome is UnknownChosen {
  if (outcome.ok) return false
  const candidate = outcome as Partial<UnknownChosen>
  return (
    candidate.code === 'unknown-outcome' &&
    (candidate.operation === 'delete-chosen' || candidate.operation === 'update-chosen') &&
    (candidate.origin === 'database' || candidate.origin === 'transport')
  )
}

/** One record's entry as the server answers it: not sent, or a status and a body. */
function isEntry(value: unknown): boolean {
  if (!isRecord(value)) return false
  return value['sent'] === false || (value['sent'] === true && typeof value['status'] === 'number' && 'body' in value)
}

/** A 2xx that is the server's: an entry for every record addressed, and nothing else is the server saying what it did. */
function doneFor(intent: ChosenIntent): (body: unknown) => boolean {
  return (body) => isRecord(body) && Array.isArray(body['records']) && body['records'].length === intent.records.length && body['records'].every(isEntry)
}

/**
 * The outcome of a request over chosen records, from what arrived: 0031's
 * rules for the request -- a 2xx counting only with an entry for every
 * record addressed, a 4xx or a 503 `unavailable` a refusal, anything else
 * lost -- and, for each record the server sent, `each`, which reads it by
 * 0031's rules for a write of it alone. An unknown request names every
 * record with its version, from the call's own arguments, which the
 * transport cannot lose.
 */
function chosenOutcome<T>(
  answer: WriteAnswer,
  intent: ChosenIntent,
  operation: UnknownChosen['operation'],
  each: (entry: { status: number; body: unknown }, sent: { record: string; version: string }) => T,
): { ok: true; value: Array<T | NotSent> } | ChosenRefusal | UnknownChosen {
  const outcome = heard<ChosenAnswer<unknown>, UnknownChosen>(answer, doneFor(intent), (status, said) => ({
    ok: false,
    status,
    code: 'unknown-outcome',
    message: said?.message ?? WORDS[operation].lost,
    operation,
    records: intent.records.map(({ record, version }) => ({ record, version })),
    origin: said === undefined ? 'transport' : 'database',
  }))
  if (isUnknownChosen(outcome)) return outcome
  if (!outcome.ok) {
    const named = answer.answered && isRecord(answer.body) ? answer.body['records'] : undefined
    if (!Array.isArray(named)) return outcome
    const addressed = new Set(intent.records.map(({ record }) => record))
    return { ...outcome, records: named.filter((record): record is string => typeof record === 'string' && addressed.has(record)) }
  }
  return {
    ok: true,
    value: outcome.value.records.map((entry, index): T | NotSent => {
      const sent = intent.records[index] as ChosenIntent['records'][number]
      if (!entry.sent) return { ok: false, status: 0, code: 'not-sent', message: WORDS[operation].unsent, ...sent }
      return each({ status: entry.status, body: entry.body }, sent)
    }),
  }
}

/** A delete of chosen records' outcome (0173): each record read as a delete of it alone (`writeOutcome`). */
export function deleteChosenOutcome(answer: WriteAnswer, intent: ChosenIntent): DeleteChosenOutcome {
  return chosenOutcome(answer, intent, 'delete-chosen', (entry, { record, version }) =>
    writeOutcome({ answered: true, ...entry }, { operation: 'delete', record, version }),
  )
}

/** A change of chosen records' outcome (0175): each record read as an update of it alone (`writeOutcome`), the record as stored where it was. */
export function updateChosenOutcome(answer: WriteAnswer, intent: ChosenIntent): UpdateChosenOutcome {
  return chosenOutcome(answer, intent, 'update-chosen', (entry, { record, version }) =>
    writeOutcome({ answered: true, ...entry }, { operation: 'update', record, version }),
  )
}

/**
 * What one read of each record says about a request over chosen records
 * whose answer was lost (0031), in the order sent: each read as a write of
 * it alone whose answer was lost is (`reconcile`) -- a delete's or an
 * update's -- `unchanged`, still at the version sent, so not deleted or
 * changed; `changed`, moved on, by this request or by somebody; for a
 * delete `absent`, gone, deleted by this request or another; or the read's
 * own refusal, which for an update's record gone is its `not-found`, as a
 * single update's reconciliation answers it -- deleted since, by somebody,
 * since a change deletes nothing. One read at a time, so a page of them
 * asks the server no harder than a page of single reads. Never a resend: a
 * person decides, with this in front of them.
 */
export async function reconcileChosen(
  read: (formId: string, record: string) => Promise<Outcome<FormRecord>>,
  formId: string,
  unknown: UnknownChosen,
): Promise<Array<{ record: string; reconciliation: Reconciliation }>> {
  const found: Array<{ record: string; reconciliation: Reconciliation }> = []
  for (const { record, version } of unknown.records) {
    const one = {
      ok: false,
      status: unknown.status,
      code: 'unknown-outcome',
      message: unknown.message,
      operation: unknown.operation === 'delete-chosen' ? 'delete' : 'update',
      record,
      version,
      origin: unknown.origin,
    } as const
    found.push({ record, reconciliation: await reconcile(read, formId, one) })
  }
  return found
}

/** How the client sends chosen records to one of their two routes, with a write id of its own: its transport's answer, or the refusal of a form id that is no path segment, nothing sent. */
export type SendChosen = (formId: string, route: 'delete-chosen' | 'update-chosen', body: Record<string, unknown>) => Promise<WriteAnswer | Refusal>

/** The two routes of chosen records (0173, 0175) and their reconciliation, over the client's transport (`send`) and its `read` of a record. */
export function chosenRoutes(send: SendChosen, read: (formId: string, record: string) => Promise<Outcome<FormRecord>>) {
  return {
    /**
     * `POST …/records/delete-chosen` (0173): the chosen records of a page,
     * one to `LIST_PAGE_SIZE`, each at the version its person read, each
     * deleted on its own as `delete` deletes one, in the order sent. The
     * answer is each record's outcome in that order, read as `delete`'s
     * would be, or `not-sent` for one the server sent nothing for; a
     * refusal is of the request, nothing deleted; an `UnknownChosen` when
     * nobody can say what became of any, which `reconcileChosen` reads.
     * Exactly the route's key is sent, with a write id of its own.
     */
    deleteChosen: async (formId: string, chosen: { records: ReadonlyArray<{ record: string; version: string }> }): Promise<DeleteChosenOutcome> => {
      const records = chosen.records.map(({ record, version }) => ({ record, version }))
      const sent = await send(formId, 'delete-chosen', { records })
      return 'ok' in sent ? sent : deleteChosenOutcome(sent, { records })
    },

    /**
     * `POST …/records/update-chosen` (0175): the chosen records of a page,
     * one to `LIST_PAGE_SIZE`, each at the version its person read, each
     * changed on its own to the same answers, as `update` changes one, in
     * the order sent -- the fields `bulk.update` of the form names, `null`
     * clearing one. The answer is each record's outcome in that order, read
     * as `update`'s would be -- the record as stored, a refusal, or an
     * `UnknownWrite` -- or `not-sent`; a refusal is of the request,
     * nothing changed; an `UnknownChosen` when nobody can say what became
     * of any, which `reconcileChosen` reads. Exactly the route's keys are
     * sent, with a write id of its own.
     */
    updateChosen: async (
      formId: string,
      chosen: { records: ReadonlyArray<{ record: string; version: string }>; answers: Readonly<Record<string, unknown>> },
    ): Promise<UpdateChosenOutcome> => {
      const records = chosen.records.map(({ record, version }) => ({ record, version }))
      const sent = await send(formId, 'update-chosen', { records, answers: chosen.answers })
      return 'ok' in sent ? sent : updateChosenOutcome(sent, { records })
    },

    /** Reads each record an unknown delete or change of chosen records addressed, one at a time, and says what each shows; never sends it again (0031, 0173, 0175). */
    reconcileChosen: (formId: string, unknown: UnknownChosen) => reconcileChosen(read, formId, unknown),
  }
}
