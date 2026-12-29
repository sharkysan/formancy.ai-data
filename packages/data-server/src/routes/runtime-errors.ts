import { sentenceOf } from '@formancy/data-core'
import type { FormBindings, PlanRefusalCode, RecordFailure, RuntimeRefusal, Sentence, UnknownOutcome } from '@formancy/data-core'

/** What a person is told whose record moved on since they read it, whether the read before the write found it or the statement's own guard. */
const STALE = 'The record changed since it was read. Reload it, review the changes, and save again.'

export interface HttpRefusal {
  status: number
  /** The body every runtime refusal has, declared once in data-core so the client reads the shape sent here. */
  body: RuntimeRefusal
}

/**
 * A planner or policy refusal as an HTTP answer, its sentence and what the
 * sentence is made of (0243) handed on together.
 *
 * Access refusals are 403 and say which rule, never which value: the policy's
 * own messages name keys, columns and attributes only (0011).
 */
export function planRefusal(refusal: { code: PlanRefusalCode } & Sentence): HttpRefusal {
  const { code } = refusal
  const said = sentenceOf(refusal)
  switch (code) {
    case 'operation-denied':
    case 'field-denied':
    case 'missing-attribute':
    case 'over-posting':
    case 'unknown-lookup':
    case 'operation-unavailable':
    case 'transition-denied':
      return { status: 403, body: { code, ...said } }
    case 'drift':
      // The bundle's snapshot no longer matches what it was published with, or
      // the database as it is now stops this operation for the form as
      // published (0041): an administrator reviews drift, a person filling in
      // a form cannot. The message is the planner's sentence, which names no
      // column; what changed is in the server's log and in drift review.
      return { status: 409, body: { code, ...said } }
    case 'invalid-context':
      // The host's token verified, and still did not produce a context the
      // policy can read: a deployment problem, not the person's.
      return { status: 403, body: { code, ...said } }
    case 'unstampable':
      // A column the server stamps cannot hold who the token says the person
      // is (0153): a deployment problem too, which no retry changes. The
      // message names the column and never the value.
      return { status: 403, body: { code, ...said } }
    case 'invalid-policy':
    case 'invalid-bindings':
      return { status: 500, body: { code, message: 'This form is published with a configuration the server cannot apply.' } }
    case 'invalid-request':
    case 'invalid-record-token':
    case 'invalid-version':
    case 'nothing-to-update':
    case 'not-sortable':
    case 'not-searchable':
    case 'not-filterable':
    case 'invalid-cursor':
      return { status: 400, body: { code, ...said } }
    case 'cursor-gone':
      // The row a page continues after is deleted, or no longer one the
      // person may read (0108): the request was sound, the data moved under
      // it, and the first page is where to start again.
      return { status: 409, body: { code, ...said } }
    case 'version-ended':
      // The version as read had ended (0113): history, which the person cannot change here.
      return { status: 409, body: { code, ...said } }
    case 'stale':
      // The record as read is at another version than the one named: nothing was sent, and the person is told what the statement's own guard tells them.
      return { status: 409, body: { code, message: STALE } }
    case 'record-not-read':
      // The update route plans with the record it read and answers a read
      // that failed itself (0040), so only a read that came back as another
      // record's token reaches this -- a key spelled otherwise than the
      // database holds it, under a collation that matched it anyway. Nothing
      // was sent, and a 500 would tell the client it may have been saved.
      return { status: 409, body: { code, message: 'This update could not be compared with the record as read. Nothing was saved.' } }
  }
}

/** The form field a column is bound to, directly or through a lookup, for a field error. */
function fieldOf(bindings: FormBindings, column: string | undefined): string | undefined {
  if (column === undefined) return undefined
  for (const binding of bindings.fields) {
    if (binding.kind === 'column' && binding.column === column) return binding.field
    if (binding.kind === 'lookup' && binding.columns.includes(column)) return binding.field
  }
  return undefined
}

/** A read that found no record inside the filters, as the port's failure, for the answers that need one. */
export const NOT_FOUND: RecordFailure = { ok: false, code: 'not-found', message: 'No such record exists inside the filters.' }

/** What `refused` says to the person after a write: the server's own words, since the database's are never passed on (0028). */
const REFUSED_SAVE = 'The database refused this request, and nothing was saved. Sending it again will be refused the same way.'
const REFUSED_DELETE = 'The database refused this request, and nothing was deleted. Sending it again will be refused the same way.'

/**
 * A database's refusal as an HTTP answer (0015).
 *
 * Constraint failures become a field error where the engine names a column the
 * form binds, so a person sees the message beside the field. `refused` is
 * 422, because sending it again will be refused the same way; `unavailable`
 * is 503, because it may not be. `declined` is 422 too, and its message is
 * the deployment's reason as its trigger worded it (0156) -- the one
 * sentence here the server did not write -- beside the field its column is
 * bound to when it names one, and about the whole record when it names an
 * unbound column or none. A `declined` with no reason is an adapter's bug,
 * answered as `refused` rather than with words nobody wrote.
 * `unknown-outcome` is not answered here: only a write has one, and the
 * write routes answer it with `unknownOutcome`, which names what was
 * addressed. A read that reported one would be an adapter's
 * bug, and is thrown -- a 500 -- rather than told to a person as "may have
 * been saved" (0031).
 */
export function recordFailure(bindings: FormBindings, failure: RecordFailure): HttpRefusal {
  const field = fieldOf(bindings, failure.column)
  const withField = (status: number, code: string, message: string): HttpRefusal => ({
    status,
    body: field === undefined ? { code, message } : { code, message, fieldErrors: [{ field, code, message }] },
  })
  switch (failure.code) {
    case 'not-found':
      return { status: 404, body: { code: 'not-found', message: 'No such record.' } }
    case 'stale':
      return { status: 409, body: { code: 'stale', message: STALE } }
    case 'version-ended':
      // An ended version is history; the open one is changed from a date instead (0113).
      return { status: 409, body: { code: 'version-ended', message: 'This version has ended, and only the open version is changed. Nothing was saved.' } }
    case 'chain-exists':
      return {
        status: 409,
        body: { code: 'chain-exists', message: 'This already has versions: change its open version from a date instead. Nothing was saved.' },
      }
    case 'unique-violation':
      return withField(422, 'unique-violation', 'Another record already has this value.')
    case 'foreign-key-violation':
      return withField(422, 'foreign-key-violation', 'This refers to a record that does not exist, or is still referred to.')
    case 'not-null-violation':
      return withField(422, 'not-null-violation', 'A value is required.')
    case 'check-violation':
      return withField(422, 'check-violation', 'The database does not accept this value.')
    case 'too-long':
      return withField(422, 'too-long', 'This value is longer than the database stores.')
    case 'out-of-range':
      return withField(422, 'out-of-range', 'This value is outside the range the database stores.')
    case 'permission-denied':
      return { status: 403, body: { code: 'permission-denied', message: 'The database connection is not allowed to do this.' } }
    case 'schema-changed':
      return { status: 409, body: { code: 'schema-changed', message: 'The database changed since this form was published.' } }
    case 'declined':
      return failure.reason === undefined ? withField(422, 'refused', REFUSED_SAVE) : withField(422, 'declined', failure.reason)
    case 'refused':
      // A trigger's own error, a write declined, an error the adapter does not
      // know: it will be refused again, so the person is not invited to retry (0028).
      return withField(422, 'refused', REFUSED_SAVE)
    case 'unavailable':
      // Unreachable, or a refusal the engine documents as passing: a deadlock, a lock timeout.
      return { status: 503, body: { code: 'unavailable', message: 'The database could not complete this now. Nothing was saved.' } }
    case 'unknown-outcome':
      throw new Error('only a write has an unknown outcome; the write routes answer it with unknownOutcome')
  }
}

/**
 * A delete's refusal by the database as an HTTP answer (0050), in a
 * delete's words: nothing was deleted, never "nothing was saved". Never a
 * field error: a delete writes no field, and the column a constraint names
 * is another table's. A key that still refers to the record is
 * `referenced`, said without the table, the key or how many rows -- the
 * route logs the key's name (runtime-deletes.ts) -- though the answer
 * itself tells the person that something refers to the record, which any
 * refusal would. A delete the deployment declined (0156) is 422 with its
 * reason, about the record whatever column it names.
 * `unknown-outcome` is the route's to answer with `unknownOutcome`, which
 * names what was addressed; here it is a bug, as for a read.
 */
export function deleteFailure(failure: RecordFailure): HttpRefusal {
  const refused: HttpRefusal = { status: 422, body: { code: 'refused', message: REFUSED_DELETE } }
  switch (failure.code) {
    case 'declined':
      return failure.reason === undefined ? refused : { status: 422, body: { code: 'declined', message: failure.reason } }
    case 'not-found':
      return { status: 404, body: { code: 'not-found', message: 'No such record.' } }
    case 'stale':
      return { status: 409, body: { code: 'stale', message: 'The record changed since it was read. Reload it and review the changes before deleting it.' } }
    case 'version-ended':
    case 'chain-exists':
      throw new Error('a delete neither ends a version nor starts a chain (0113): a form over versions offers none')
    case 'foreign-key-violation':
      return { status: 422, body: { code: 'referenced', message: 'Other records still refer to this one, so the database keeps it. Nothing was deleted.' } }
    case 'unique-violation':
    case 'not-null-violation':
    case 'check-violation':
    case 'too-long':
    case 'out-of-range':
    case 'refused':
      // A trigger's or a constraint's refusal of what the delete did: it
      // will be refused again, so the person is not invited to retry (0028).
      return refused
    case 'permission-denied':
      return { status: 403, body: { code: 'permission-denied', message: 'The database connection is not allowed to do this.' } }
    case 'schema-changed':
      return { status: 409, body: { code: 'schema-changed', message: 'The database changed since this form was published.' } }
    case 'unavailable':
      return { status: 503, body: { code: 'unavailable', message: 'The database could not complete this now. Nothing was deleted.' } }
    case 'unknown-outcome':
      throw new Error('only a write has an unknown outcome; the delete route answers it with unknownOutcome')
  }
}

/**
 * A write that was sent and whose answer was lost, as an HTTP answer (0031):
 * 502, because something between this server and the database failed, and in
 * words that say it may have been saved. Nothing here sends it again.
 *
 * The sentence never names a value (0011): what was addressed travels in
 * `record` and `version`, for the host to reconcile with. Each sentence says
 * what is safe next. An update and a delete are protected by their version
 * (0015, 0050). A create
 * whose key the insert named can be read by it. A create whose key the
 * database numbers cannot be found by anything here.
 */
export function unknownOutcome(operation: UnknownOutcome['operation'], record: string | null, version: string | null): { status: 502; body: UnknownOutcome } {
  let message: string
  if (operation === 'save' && version !== null) {
    // The record's version moves on every save of it (0155): sent again with
    // the version sent, a save that committed finds it moved. What is stored
    // is the record's and its rows' to show, and on SQL Server a trigger that
    // commits can have stored a part.
    message =
      'The connection to the database failed after the save was sent. It may have been saved. Load the record and its rows to see what they hold. Saving again with the same version is safe: it is stored at most once.'
  } else if (operation === 'save') {
    message =
      record === null
        ? 'The connection to the database failed after the record and its rows were sent. They may have been saved, and the database numbers new records, so only a search of your own can tell.'
        : 'The connection to the database failed after the record and its rows were sent. They may have been saved: read the record before entering it again.'
  } else if (operation === 'supersede') {
    // It ended the version sent, or nothing: sent again with that version, a
    // change that committed finds the version moved on (0113).
    message =
      'The connection to the database failed after the change from a date was sent. It may have been saved. Sending it again with the same version is safe: it is stored at most once, and if it was, that is answered as changed since it was read.'
  } else if (operation === 'delete') {
    // A delete is protected by its version as an update is, and a key a
    // version proves a record by is never another record's (0050).
    message =
      'The connection to the database failed after the deletion was sent. It may have been deleted. Deleting again with the same version deletes nothing else: if it was deleted, that is answered as not found.'
  } else if (operation === 'update') {
    message =
      'The connection to the database failed after the change was sent. It may have been saved. Saving again with the same version is safe: it is stored at most once.'
  } else if (record !== null) {
    message = 'The connection to the database failed after the record was sent. It may have been saved: read it before entering it again.'
  } else {
    message =
      'The connection to the database failed after the record was sent. It may have been saved, and the database numbers new records, so only a search of your own can tell.'
  }
  return { status: 502, body: { code: 'unknown-outcome', message, operation, record, version } }
}
