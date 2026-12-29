import { exportFileName, WRITE_ID_HEADER } from '@formancy/data-core'
import type {
  ActionRunBody,
  FieldError,
  FormMenu,
  FormRecord,
  ListView,
  LookupResult,
  LookupRow,
  OwnViews,
  PublishedForm,
  RecordCount,
  RecordCountQuery,
  RecordExportQuery,
  RecordList,
  RecordListQuery,
  SaveBody,
} from '@formancy/data-core'
import { actionOutcome } from './actions.js'
import type { ActionOutcome } from './actions.js'
import { chosenRoutes } from './chosen.js'
import type { SendChosen } from './chosen.js'
import { linesRoutes } from './lines.js'
import type { SendLines } from './lines.js'
import { reconcile } from './reconcile.js'
import type { Reconciliation } from './reconcile.js'
import { bodyOf, INVALID_NAME, languageQuery, pathSegment, withoutTrailingSlashes } from './request.js'
import type { Request } from './request.js'
import { saveOutcome } from './saves.js'
import type { SaveOutcome } from './saves.js'
import {
  isFormMenu,
  isFormRecord,
  isLookupResult,
  isOwnViews,
  isPublishedForm,
  isRecordCount,
  isRecordList,
  isResolved,
  refusalOf,
  UNEXPECTED,
  UNREACHABLE,
} from './shapes.js'
import { handingOn } from './words.js'
import type { Say } from './words.js'
import { newWriteId, writeOutcome } from './writes.js'
import type { DeleteOutcome, UnknownWrite, WriteAnswer, WriteIntent, WriteOutcome } from './writes.js'

/*
 * One function per runtime route (0029), and the decisions every host would
 * otherwise make again: where the token goes, how a name becomes a path, what
 * an answer that is not a success says, and what a write's lost answer is.
 *
 * - **The token** is asked of the host once per request and sent in the
 *   Authorization header and nowhere else: never a query string, which is in
 *   every proxy's log, never a body, which is in every request dump.
 * - **A name** -- a form id, a source -- is one encoded path segment. `.` and
 *   `..` survive `encodeURIComponent` and are resolved away by `fetch`, so they
 *   are refused before anything is sent: `form('..')` would be `GET /v1/`.
 * - **A refusal** is the server's code and sentence, verbatim. The client adds
 *   words only when the server said none: nothing answered (`unreachable`), or
 *   what answered was not the data server's shape (`unexpected`). A page in
 *   another language gives the client the function that says a sentence in
 *   it, and every sentence is handed on in its words (`say`, 0243).
 * - **A write** is known only when the data server says what happened to it.
 *   Its answer lost -- by the database, said in the server's 502, or between
 *   the page and the server -- it is an `UnknownWrite`, not a refusal, and
 *   `reconcile` reads what it addressed (0031). Each write carries a new
 *   write id, so a copy the browser itself sends again -- Chromium does, on a
 *   reused connection that closed before any answer -- is answered by the
 *   server with the first one's answer instead of being applied twice.
 *
 * Nothing is cached and nothing is retried. The server asks the policy on
 * every request (0022), and a write whose outcome is unknown is the host's to
 * reconcile, never the client's to send again (0015, 0031).
 */

export interface DataClientOptions {
  /** Called once per request. The host's session owns it; it is never stored, and never in a URL or a body. */
  token: () => string | Promise<string>
  /**
   * Prefixed to every route. Default `''`: the page's own origin. Another
   * origin is answered only when the server's operator lists the page's
   * origin in `FORMANCY_DATA_CORS_ORIGINS`; otherwise every call is a refused
   * preflight, a network error to the page: a read is `unreachable`, a write
   * unknown though nothing was sent (0060).
   */
  base?: string
  /** Default the global `fetch`, bound. */
  fetch?: typeof fetch
  /**
   * The language the page is in, as a language tag -- `de`, `de-CH` --
   * asked once per request, as `token` is, and sent with the three that
   * answer in a form's own names: `forms`, `form` and `exportRecords`
   * (0242). Each name is then in that language where the form has it, and as
   * published otherwise. Left out, or `undefined`, all are as published:
   * the client reads no language of the browser's, since only the page
   * knows which it speaks. One that is no language tag is refused,
   * `invalid-request`. A form asked for before the page changed its
   * language stays in the one it was asked for in, until it is asked for
   * again.
   */
  language?: () => string | undefined
  /**
   * Says a sentence in the page's language (0243): its answer is the
   * `message` of every sentence the client hands on, the server's and its
   * own, field errors included. A sentence is found by its English,
   * `message`, or by `said.text` where it has gaps, filled from
   * `said.values`; one it has no words for it answers with `message`, as
   * the client does without `say`. Never asked of a `declined` write
   * (0156), whose reason is worded in the database.
   */
  say?: Say
}

/**
 * Why a call did not succeed. `status` is the HTTP status, or 0 when nothing
 * answered or nothing was sent. `code` and `message` are the server's when it
 * gave them, each sentence in the words of `say` where the client was given
 * it (0243); `fieldErrors` is present when the refusal concerns fields. On
 * `declined` (0156) the message is the deployment's reason for refusing a
 * write, in its own words, which a host shows the person as theirs.
 */
export type Refusal = { ok: false; status: number; code: string; message: string; fieldErrors?: FieldError[] }
export type Outcome<T> = { ok: true; value: T } | Refusal

/** The operation a form is open for, which decides the policy's lookup filter. Never the document's to say. */
export type LookupOperation = 'read' | 'create' | 'update'

/** What one request came to: a name that is no segment (nothing sent), nothing answered, or a status and its JSON body. */
type Exchange = { sent: false } | WriteAnswer

/** What one request came to before its body is read: nothing sent, nothing answered, or the response. */
type Dispatched = { sent: false } | { answered: false } | { answered: true; response: Response }

/** A CSV file's media type, whatever its parameters: what the export route answers with (0079). */
const CSV = /^text\/csv\s*(?:;|$)/i

const INCOMPLETE = 'The file did not arrive whole, so it was not kept. Try again.'

/** A file of a form's records (0079): its bytes, and the name to save it under, `<form id>.csv`. */
export interface RecordFile {
  file: Blob
  name: string
}

/**
 * A client of one data server's runtime plane. Every function resolves to an
 * outcome and never rejects for an answer -- only for an abort the caller
 * asked for, which reaches it as the AbortError it raised.
 */
export function createDataClient(options: DataClientOptions) {
  const base = withoutTrailingSlashes(options.base ?? '')
  const send = options.fetch ?? globalThis.fetch.bind(globalThis)
  const say: Say = options.say ?? (({ message }) => message)
  /** What each function below resolves to: its outcome, in the page's words. */
  const handed = handingOn(say)

  /** The request sent once, and the response it came to, its body unread. `accept` is JSON's unless the caller asks for a file. */
  async function dispatch(request: Request, accept = 'application/json'): Promise<Dispatched> {
    const segments = request.names.map(pathSegment)
    if (segments.some((segment) => segment === undefined)) return { sent: false }
    const headers: Record<string, string> = { ...request.headers, authorization: `Bearer ${await options.token()}`, accept }
    if (request.body !== undefined) headers['content-type'] = 'application/json'
    try {
      const response = await send(`${base}${request.route(segments as string[])}`, {
        method: request.method,
        headers,
        // The runtime plane never redirects; following one would carry the token to another route, or another host.
        redirect: 'manual',
        ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
        ...(request.signal === undefined ? {} : { signal: request.signal }),
      })
      return { answered: true, response }
    } catch (error) {
      if (request.signal?.aborted === true) throw error
      return { answered: false }
    }
  }

  /** The transport: the request sent once, and what came back, its body read as JSON. Classifying it is the caller's. */
  async function exchange(request: Request): Promise<Exchange> {
    const answer = await dispatch(request)
    if ('sent' in answer || !answer.answered) return answer
    return { answered: true, status: answer.response.status, body: await bodyOf(answer.response, request.signal) }
  }

  /** The language asked for now, or none. */
  const language = (): string | undefined => options.language?.()

  const invalidName: Refusal = { ok: false, status: 0, code: 'invalid-name', message: INVALID_NAME }

  /**
   * A file (0079): the transport's other branch, for an answer that is
   * bytes. A refusal is read as `call` reads one. A 2xx is the file only
   * when it says it is CSV, and only when its body arrived whole: a read
   * that fails -- the connection cut, fewer bytes than the length the
   * server announced, which `fetch` itself refuses -- is `incomplete`,
   * never a shorter file a person would take for every record. The length
   * is not compared here: where a proxy compresses, `content-length`
   * counts the compressed bytes.
   */
  async function downloaded(request: Request): Promise<Outcome<Blob>> {
    const answer = await dispatch(request, 'text/csv, application/json')
    if ('sent' in answer) return invalidName
    if (!answer.answered) return { ok: false, status: 0, code: 'unreachable', message: UNREACHABLE }
    const { response } = answer
    if (response.status < 200 || response.status > 299) return refusalOf(response.status, await bodyOf(response, request.signal))
    if (!CSV.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel().catch(() => undefined)
      return { ok: false, status: response.status, code: 'unexpected', message: UNEXPECTED }
    }
    try {
      return { ok: true, value: await response.blob() }
    } catch (error) {
      if (request.signal?.aborted === true) throw error
      return { ok: false, status: response.status, code: 'incomplete', message: INCOMPLETE }
    }
  }

  /** A read: changes nothing, so an answer that went wrong is a refusal, and asking again is safe (0029). */
  const call = async <T>(request: Request & { read: (body: unknown) => T | undefined }): Promise<Outcome<T>> => handed(await answered(request))

  async function answered<T>(request: Request & { read: (body: unknown) => T | undefined }): Promise<Outcome<T>> {
    const answer = await exchange(request)
    if ('sent' in answer) return invalidName
    if (!answer.answered) return { ok: false, status: 0, code: 'unreachable', message: UNREACHABLE }
    if (answer.status < 200 || answer.status > 299) return refusalOf(answer.status, answer.body)
    const value = request.read(answer.body)
    return value === undefined ? { ok: false, status: answer.status, code: 'unexpected', message: UNEXPECTED } : { ok: true, value }
  }

  /** A write: known only when the data server says what happened; otherwise unknown, and never sent again (0031). */
  async function sendWrite(formId: string, intent: WriteIntent, body: Record<string, unknown>): Promise<Exchange> {
    return exchange({
      method: 'POST',
      names: [formId],
      route: ([form]) => `/v1/forms/${String(form)}/records/${intent.operation}`,
      body,
      // New for every call: one id on two saves would answer the second with the first's answer.
      headers: { [WRITE_ID_HEADER]: newWriteId() },
    })
  }

  async function write(
    formId: string,
    intent: WriteIntent & { operation: 'create' | 'update' | 'supersede' },
    body: Record<string, unknown>,
  ): Promise<WriteOutcome> {
    const answer = await sendWrite(formId, intent, body)
    // Nothing was sent: a refusal like any other.
    return handed('sent' in answer ? invalidName : writeOutcome(answer, intent))
  }

  const read = (formId: string, record: string): Promise<Outcome<FormRecord>> =>
    call({
      method: 'POST',
      names: [formId],
      route: ([form]) => `/v1/forms/${String(form)}/records/read`,
      body: { record },
      read: (body) => (isFormRecord(body) ? body : undefined),
    })
  const lookups = <T>(
    formId: string,
    source: string,
    action: 'query' | 'resolve',
    body: Record<string, unknown>,
    read: (body: unknown) => T | undefined,
    signal?: AbortSignal,
  ) =>
    call({
      method: 'POST',
      names: [formId, source],
      route: ([form, name]) => `/v1/forms/${String(form)}/lookups/${String(name)}/${action}`,
      body,
      read,
      signal,
    })
  /** A page of a file's lines to one of its routes (0183), its body as `lines.ts` made it, with its write id where it has one. */
  const sendLines: SendLines = async (formId, route, page, id) => {
    const answer = await exchange({
      method: 'POST',
      names: [formId],
      route: ([form]) => `/v1/forms/${String(form)}/records/${route}`,
      body: { ...page },
      ...(id === undefined ? {} : { headers: { [WRITE_ID_HEADER]: id } }),
    })
    return 'sent' in answer ? invalidName : answer
  }
  // A file's lines are checked, created and settled by lines.ts, which reads their answers, over this transport.
  const lines = linesRoutes(sendLines, read, say)
  /** Chosen records to one of their routes (0173, 0175), the body as `chosen.ts` made it, with a write id of its own. */
  const sendChosen: SendChosen = async (formId, route, body) => {
    const answer = await exchange({
      method: 'POST',
      names: [formId],
      route: ([form]) => `/v1/forms/${String(form)}/records/${route}`,
      body,
      // New for every call, as every write's is (0031).
      headers: { [WRITE_ID_HEADER]: newWriteId() },
    })
    return 'sent' in answer ? invalidName : answer
  }
  // The chosen records of a page are deleted, changed and reconciled by chosen.ts, which reads their answers, over this transport.
  const chosen = chosenRoutes(sendChosen, read, say)

  return {
    /**
     * `GET /v1/forms` (0045): the published forms this person may read, each
     * with its title, the operations the policy grants them and the children
     * a page may list under one of its records -- and nothing about any other
     * form. Opening one with `form` says what the database allows now.
     * Titles and groups are in the client's `language` (0242).
     */
    forms: (signal?: AbortSignal): Promise<Outcome<FormMenu>> =>
      call({ method: 'GET', names: [], route: () => `/v1/forms${languageQuery(language())}`, read: (body) => (isFormMenu(body) ? body : undefined), signal }),

    /** `GET /v1/forms/:id`: the published document, the operations this person may use, and the fields they may read, its names in the client's `language` (0242). */
    form: (formId: string): Promise<Outcome<PublishedForm>> =>
      call({
        method: 'GET',
        names: [formId],
        route: ([form]) => `/v1/forms/${String(form)}${languageQuery(language())}`,
        read: (body) => (isPublishedForm(body) ? body : undefined),
      }),

    /** `POST …/records/read`: one record by its token, with the version an update sends back. */
    read,

    /**
     * `POST …/records/list` (0044): one page of the records this person may
     * read, each what `read` returns for its token, and whether more follow.
     * A property left out is the server's default -- no search, the key's
     * order, no parent, no filter, the first page, the largest page -- and
     * exactly the route's keys are sent, whatever else the object carries.
     * The page after this one is asked for with `after` set to this page's
     * `next` (0108), or with `skip`, how many rows come before it (0236),
     * and never both; a page after a row that is gone is refused
     * `cursor-gone`, and is asked for by its place, or from the first page.
     * `filter` is the person's conditions on the fields the form's
     * `list.filterable` offers them on (0104), refused `not-filterable`
     * otherwise. A POST, so the search and a filter's values are never in a
     * URL.
     */
    list: (formId: string, query: Partial<RecordListQuery> = {}, signal?: AbortSignal): Promise<Outcome<RecordList>> =>
      call({
        method: 'POST',
        names: [formId],
        route: ([form]) => `/v1/forms/${String(form)}/records/list`,
        body: { search: query.search, sort: query.sort, parent: query.parent, filter: query.filter, after: query.after, skip: query.skip, limit: query.limit },
        read: (body) => (isRecordList(body) ? body : undefined),
        signal,
      }),

    /**
     * `POST …/records/count` (0236): how many records `list` would page
     * through for the same search, parent and filter: exact up to
     * `COUNT_BOUND`, and there with `more` where there are more. Refused
     * `count-timeout` past the server's deadline, which leaves the pages
     * as they are.
     */
    count: (formId: string, query: Partial<RecordCountQuery> = {}, signal?: AbortSignal): Promise<Outcome<RecordCount>> =>
      call({
        method: 'POST',
        names: [formId],
        route: ([form]) => `/v1/forms/${String(form)}/records/count`,
        body: { search: query.search, parent: query.parent, filter: query.filter },
        read: (body) => (isRecordCount(body) ? body : undefined),
        signal,
      }),

    /**
     * `POST …/records/export` (0079): one CSV file of every record `list`
     * would page through for the same search, sort, parent and filter
     * (0104), made whole by the server or refused -- `export-too-large`,
     * `export-timeout`, `export-busy`, `moved`, `unencodable` among the
     * server's codes -- and the name to save it under, `<form id>.csv`,
     * from the form's id and not from a header another origin cannot read
     * (0060). Exactly the four keys are sent, and the client's `language`
     * where it has one, which the header is in (0242), in a POST body, so
     * the search and a filter's values are in no URL. A
     * 200 that is not CSV is `unexpected`; a body that did not arrive
     * whole is `incomplete`, never a file.
     */
    exportRecords: async (formId: string, query: Partial<Omit<RecordExportQuery, 'language'>> = {}, signal?: AbortSignal): Promise<Outcome<RecordFile>> => {
      const file = handed(
        await downloaded({
          method: 'POST',
          names: [formId],
          route: ([form]) => `/v1/forms/${String(form)}/records/export`,
          body: { search: query.search, sort: query.sort, parent: query.parent, filter: query.filter, language: language() },
          signal,
        }),
      )
      return file.ok ? { ok: true, value: { file: file.value, name: exportFileName(formId) } } : file
    },

    /**
     * `POST …/records/create`: a new record from the answers; the reply is what
     * was stored, in the stored spelling -- or an `UnknownWrite` when nobody
     * can say whether it was stored.
     */
    create: (formId: string, answers: Readonly<Record<string, unknown>>): Promise<WriteOutcome> =>
      write(formId, { operation: 'create', record: null, version: null }, { answers }),

    /**
     * `POST …/records/update`: saved only if the record is still at `version`,
     * otherwise 409 `stale`; an `UnknownWrite` when nobody can say whether it
     * was saved. Exactly the route's keys are sent, whatever else the object
     * passed carries.
     */
    update: (formId: string, change: { record: string; version: string; answers: Readonly<Record<string, unknown>> }): Promise<WriteOutcome> =>
      write(
        formId,
        { operation: 'update', record: change.record, version: change.version },
        { record: change.record, version: change.version, answers: change.answers },
      ),

    /**
     * `POST …/records/supersede` (0113): the open version of a chain, ended
     * where the answers start the next one, only if it is still at
     * `version` -- otherwise 409 `stale`, or `version-ended` for a version
     * that had ended -- and the next version inserted. The answer is the
     * next version, with its own token and version; an `UnknownWrite` when
     * nobody can say whether it was saved, and sending it again with the
     * same version is stored at most once. Exactly the route's keys are
     * sent.
     */
    supersede: (formId: string, change: { record: string; version: string; answers: Readonly<Record<string, unknown>> }): Promise<WriteOutcome> =>
      write(
        formId,
        { operation: 'supersede', record: change.record, version: change.version },
        { record: change.record, version: change.version, answers: change.answers },
      ),

    /**
     * `POST …/records/delete` (0050): the record, only if it is still at
     * `version`, otherwise 409 `stale`; the answer is the deleted row's
     * token and `deleted: true`, and nothing else is done. An `UnknownWrite`
     * when nobody can say whether it was deleted -- deleting again with the
     * same version then deletes nothing else. Exactly the route's keys are
     * sent, with a write id of its own.
     */
    delete: async (formId: string, removal: { record: string; version: string }): Promise<DeleteOutcome> => {
      const intent = { operation: 'delete', record: removal.record, version: removal.version } as const
      const answer = await sendWrite(formId, intent, { record: removal.record, version: removal.version })
      return handed('sent' in answer ? invalidName : writeOutcome(answer, intent))
    },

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
    deleteChosen: chosen.deleteChosen,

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
    updateChosen: chosen.updateChosen,

    /**
     * `POST …/records/save` (0155): a record -- created, or updated only if
     * it is still at `version`, an update that may change nothing -- and
     * the rows of its together children, created, updated and deleted, in
     * one transaction. The answer is the record and every change as
     * stored, in the order sent; a refusal names the part it is about
     * (`SaveRefused`); an `UnknownWrite` when nobody can say whether it was
     * saved, reconciled by the record alone -- a save over a saved record
     * moved its version, so saving again with the same version is stored
     * at most once. Exactly the route's two keys are sent, with a write id
     * of its own.
     */
    save: async (formId: string, body: SaveBody): Promise<SaveOutcome> => {
      const { record } = body
      const intent = {
        operation: 'save',
        ...('update' in record ? { record: record.update.record, version: record.update.version } : { record: null, version: null }),
      } as const
      const answer = await sendWrite(formId, intent, { record, rows: body.rows })
      return handed('sent' in answer ? invalidName : saveOutcome(answer, intent))
    },

    /**
     * `POST …/actions/:action/run` (0161): the action `name` over the
     * records it addresses, each at the version its person read --
     * exactly one, the open record, for a `record` action; one to a page of
     * them, `LIST_PAGE_SIZE`, for a `selection` (0165) -- with the answers
     * to its dialog by field key. The answer is each record's token as the
     * database holds its key, never a version: the run moved it, and the
     * routine may have moved it again, so a host reads the records again.
     * A refusal is the server's, nothing done, and names which of the
     * records it is about where the server did (`ActionRefusal`); an
     * `UnknownAction` when nobody can say whether it ran, named by what the
     * call addressed -- running it again from the versions sent is refused
     * as changed if it did. Exactly the route's two keys are sent, with a
     * write id of its own, and nothing is sent again.
     */
    runAction: async (formId: string, name: string, run: ActionRunBody): Promise<ActionOutcome> => {
      const records = run.records.map(({ record, version }) => ({ record, version }))
      const answer = await exchange({
        method: 'POST',
        names: [formId, name],
        route: ([form, action]) => `/v1/forms/${String(form)}/actions/${String(action)}/run`,
        body: { records, answers: run.answers },
        // New for every call, as every write's is (0031).
        headers: { [WRITE_ID_HEADER]: newWriteId() },
      })
      return handed('sent' in answer ? invalidName : actionOutcome(answer, { action: name, records }))
    },

    /**
     * `POST …/views/save` (0126): a view of the person's own, kept by the
     * server for them alone, in place of theirs of the same name, case
     * aside; the answer is their views as the form now offers them, as
     * `list.own` says them. Refused `invalid-view` with a sentence for the
     * person -- a view their list could not run, one the form already
     * offers, one past the limit -- or as a list would be. Exactly the
     * three keys are sent, in a POST body, so no condition is in a URL.
     */
    saveView: (formId: string, view: Pick<ListView, 'name' | 'filter' | 'sort'>): Promise<Outcome<OwnViews>> =>
      call({
        method: 'POST',
        names: [formId],
        route: ([form]) => `/v1/forms/${String(form)}/views/save`,
        body: { name: view.name, filter: view.filter, sort: view.sort },
        read: (body) => (isOwnViews(body) ? body : undefined),
      }),

    /** `POST …/views/remove` (0126): the person's view of that name, case aside, no longer kept; their views as the form now offers them, the same where none was. */
    removeView: (formId: string, name: string): Promise<Outcome<OwnViews>> =>
      call({
        method: 'POST',
        names: [formId],
        route: ([form]) => `/v1/forms/${String(form)}/views/remove`,
        body: { name },
        read: (body) => (isOwnViews(body) ? body : undefined),
      }),

    /** Reads what an unknown write addressed and says what that shows; never sends the write again (0031). */
    reconcile: (formId: string, unknown: UnknownWrite): Promise<Reconciliation> => reconcile(read, formId, unknown),

    /** Reads each record an unknown delete or change of chosen records addressed, one at a time, and says what each shows; never sends it again (0031, 0173, 0175). */
    reconcileChosen: chosen.reconcileChosen,

    checkLines: lines.checkLines,
    createLines: lines.createLines,
    linesAnswer: lines.linesAnswer,
    reconcileLines: lines.reconcileLines,

    /**
     * `POST …/lookups/:source/query`: one page of the options this person may pick for this operation, narrowed by
     * `answers`, the form's answers a narrowed lookup's list is told (0191, 0193), which only ever take rows away.
     */
    query: (
      formId: string,
      source: string,
      q: { operation: LookupOperation; search: string; offset?: number; limit?: number; answers?: Readonly<Record<string, unknown>> },
      signal?: AbortSignal,
    ): Promise<Outcome<LookupResult>> =>
      lookups(
        formId,
        source,
        'query',
        { operation: q.operation, search: q.search, offset: q.offset, limit: q.limit, answers: q.answers },
        (body) => (isLookupResult(body) ? body : undefined),
        signal,
      ),

    /** `POST …/lookups/:source/resolve`: the labels of the tokens this person may see; any other is absent, not an error. */
    resolve: (
      formId: string,
      source: string,
      r: { operation: LookupOperation; tokens: readonly string[] },
      signal?: AbortSignal,
    ): Promise<Outcome<LookupRow[]>> =>
      lookups(formId, source, 'resolve', { operation: r.operation, tokens: r.tokens }, (body) => (isResolved(body) ? body.rows : undefined), signal),
  }
}

/** A client of one data server's runtime plane: what `createDataClient` returns. */
export type DataClient = ReturnType<typeof createDataClient>
