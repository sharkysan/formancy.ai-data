import type {
  FieldError,
  FilterableField,
  FilterDays,
  FilterInput,
  FilterOp,
  FormMenu,
  FormRecord,
  ListView,
  LookupResult,
  LookupRow,
  OwnViews,
  PublishedForm,
  RecordCount,
  RecordDeleted,
  RecordList,
} from '@formancy/data-core'
import type { Said } from '@formancy/data-core'
import type { Refusal } from './client.js'

/*
 * The shape each runtime route answers with, and a refusal's. Shallow on
 * purpose: enough that a captive portal's `{}` or a proxy's page is not taken
 * for the data server's answer, without restating the server's validation of
 * a document. One place, because a read and a write must agree on what a
 * record and a refusal look like (0029, 0031).
 */

export const UNEXPECTED = 'The data server did not answer in a way this client understands.'

/** Nothing answered: the client's sentence for a request no server answered at all. */
export const UNREACHABLE = 'The data server could not be reached.'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

export function isFieldError(value: unknown): value is FieldError {
  return isRecord(value) && typeof value['field'] === 'string' && typeof value['code'] === 'string' && typeof value['message'] === 'string'
}

function isRows(value: unknown): value is LookupRow[] {
  return Array.isArray(value) && value.every((row) => isRecord(row) && typeof row['token'] === 'string' && typeof row['label'] === 'string')
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
}

/**
 * Every operator and every input a filter has (0104), keyed by data-core's
 * own unions, so one added or removed there is a type error here before it
 * is a reply this client refuses or an offer it passes unread.
 */
const FILTER_OPERATORS: Readonly<Record<FilterOp, true>> = { equals: true, 'any-of': true, range: true, contains: true, null: true, 'not-null': true }
const FILTER_INPUTS: Readonly<Record<FilterInput, true>> = { text: true, integer: true, decimal: true, date: true, uuid: true, boolean: true, lookup: true }
const FILTER_DAYS: Readonly<Record<FilterDays, true>> = { utc: true, wall: true }

/**
 * One field's filter offer: a field key, the operators it offers -- at
 * least one, each one data-core names -- what a value is typed as, `null`
 * exactly when it offers only `null` and `not-null`, and whose clock a
 * timestamp's days are on, one data-core names on a date input and `null`
 * on every other; through a lookup (0139), the lookup's key and what its
 * column is called, each as text. A panel draws its inputs from this, so
 * an offer it could not draw is not the server's.
 */
function isFilterableField(value: unknown): value is FilterableField {
  if (!isRecord(value) || typeof value['field'] !== 'string' || typeof value['offered'] !== 'boolean' || !isStrings(value['operators'])) return false
  const operators = value['operators']
  if (operators.length === 0 || !operators.every((op) => Object.hasOwn(FILTER_OPERATORS, op))) return false
  const { input, days, related } = value
  const valued = operators.some((op) => op !== 'null' && op !== 'not-null')
  if (!(valued ? typeof input === 'string' && Object.hasOwn(FILTER_INPUTS, input) : input === null)) return false
  if (related !== undefined && !(isRecord(related) && typeof related['lookup'] === 'string' && typeof related['column'] === 'string')) return false
  return days === null || (input === 'date' && typeof days === 'string' && Object.hasOwn(FILTER_DAYS, days))
}

/**
 * One list view (0105): a name, conditions that each name a field and an
 * operator data-core names, an order of fields each ascending or
 * descending, and `default` absent or `true`. A picker sends what a view
 * holds as a list request, so one it could not send is not the server's.
 * Each condition's values are the server's to check, as a person's are.
 * `published` is absent or the name a view in another language is published
 * under (0242).
 */
function isListView(value: unknown): value is ListView {
  if (!isRecord(value) || typeof value['name'] !== 'string') return false
  if (Object.hasOwn(value, 'published') && typeof value['published'] !== 'string') return false
  const { filter, sort } = value
  const isCondition = (term: unknown) =>
    isRecord(term) && typeof term['field'] === 'string' && typeof term['op'] === 'string' && Object.hasOwn(FILTER_OPERATORS, term['op'])
  const isOrder = (term: unknown) => isRecord(term) && typeof term['field'] === 'string' && (term['direction'] === 'asc' || term['direction'] === 'desc')
  if (!Array.isArray(filter) || !filter.every(isCondition) || !Array.isArray(sort) || !sort.every(isOrder)) return false
  return !Object.hasOwn(value, 'default') || value['default'] === true
}

/** A person's own view (0126): a view, and never a default, which is how an administrator offers one to others. */
const isOwnView = (value: unknown): value is ListView => isListView(value) && !Object.hasOwn(value, 'default')

/**
 * What a form's list may be searched, sorted and filtered by, or `null` for
 * no list (0044): a reply without one is from no server that has lists, one
 * without `filterable` from no server that has filters (0104), whose page
 * would offer conditions the server cannot apply, one without `views`
 * from no server that has views (0105), and one without `own` from no
 * server that keeps a person's views (0126).
 */
function isListColumns(value: unknown): value is PublishedForm['list'] {
  if (value === null) return true
  return (
    isRecord(value) &&
    isStrings(value['searchable']) &&
    isStrings(value['sortable']) &&
    Array.isArray(value['filterable']) &&
    value['filterable'].every(isFilterableField) &&
    Array.isArray(value['views']) &&
    value['views'].every(isListView) &&
    Array.isArray(value['own']) &&
    value['own'].every(isOwnView)
  )
}

/** A save's or a remove's answer (0126): the person's views as the form now offers them. */
export function isOwnViews(body: unknown): body is OwnViews {
  return isRecord(body) && Array.isArray(body['own']) && body['own'].every(isOwnView)
}

/**
 * What a delete also does (0050): `null` exactly when the form offers no
 * delete, otherwise its three flags. A reply that says delete without them,
 * or them without delete -- or neither, a server older than delete -- is no
 * form this server sent, and a page that worded a confirmation from it
 * would say what nobody decided.
 */
function isDeleting(value: unknown, operations: readonly unknown[]): value is PublishedForm['deleting'] {
  if (!operations.includes('delete')) return value === null
  return isRecord(value) && typeof value['cascades'] === 'boolean' && typeof value['clears'] === 'boolean' && typeof value['restricted'] === 'boolean'
}

/**
 * What a copy of a record carries (0107): `null` exactly when the form
 * offers no create, otherwise field keys. A reply that offers create without
 * them -- a server older than copies -- or names them without create is no
 * form this server sent, and a page that copied by it would offer a copy
 * nobody decided.
 */
function isCopied(value: unknown, operations: readonly unknown[]): value is PublishedForm['copied'] {
  if (!operations.includes('create')) return value === null
  return isStrings(value)
}

/**
 * Where a version may be changed from a date (0113): `null` unless the
 * form offers both create and update, otherwise `null` or the fields a
 * version starts and ends at, and the chain's key fields (0115). A reply
 * without it -- a server older than chains -- is no form this server sent.
 */
function isVersions(value: unknown, operations: readonly unknown[]): value is PublishedForm['versions'] {
  if (value === null) return true
  return (
    operations.includes('create') &&
    operations.includes('update') &&
    isRecord(value) &&
    typeof value['from'] === 'string' &&
    typeof value['to'] === 'string' &&
    isStrings(value['key'])
  )
}

/**
 * What each write accepts from this person (0117): on create `null` exactly
 * when the form offers no create -- or, for a form whose rows are saved
 * with their record, field keys or `null` as this person creates them in
 * that save or not (0155) -- on update exactly when it offers no update,
 * otherwise field keys. A reply that breaks that, or one without it -- a
 * server older than 0117 -- is no form this server sent, and a page that
 * drew by it would offer, or withhold, an edit nobody decided.
 */
function isWritable(value: unknown, operations: readonly unknown[], together: unknown): value is PublishedForm['writable'] {
  if (!isRecord(value)) return false
  const saved = (operation: 'create' | 'update'): boolean =>
    operation === 'create' && together !== null && together !== undefined && isStrings(value[operation])
  return (['create', 'update'] as const).every((operation) =>
    operations.includes(operation) ? isStrings(value[operation]) : value[operation] === null || saved(operation),
  )
}

/**
 * The moves this person may make of the form's state field (0127): `null`,
 * or the field and each move from a state -- or from nothing, `null` -- to
 * another, every state text as the column holds it, and the labels of
 * those states an administrator gave (0129), each a state and its words. A reply without it is
 * from a server older than 0127, whose page would draw a state field the
 * person may set to anything and be refused on Save.
 */
function isMoves(value: unknown): value is PublishedForm['moves'] {
  if (value === null) return true
  if (!isRecord(value) || typeof value['field'] !== 'string' || !Array.isArray(value['moves']) || !Array.isArray(value['labels'])) return false
  return (
    value['moves'].every((move) => isRecord(move) && (move['from'] === null || typeof move['from'] === 'string') && typeof move['to'] === 'string') &&
    value['labels'].every((entry) => isRecord(entry) && typeof entry['state'] === 'string' && typeof entry['label'] === 'string')
  )
}

/**
 * The forms each lookup's record opens in (0140): a list, each a lookup
 * field and the forms, each with its id and title. A reply without it is
 * from a server older than 0140, whose page would offer no lookup's record
 * to open.
 */
function isOpens(value: unknown): value is PublishedForm['opens'] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry['field'] === 'string' &&
        Array.isArray(entry['forms']) &&
        entry['forms'].every((form) => isRecord(form) && typeof form['id'] === 'string' && typeof form['title'] === 'string'),
    )
  )
}

/** Whole numbers `min` and `max` of a together child's rows (0155). */
function isBounds(value: Record<string, unknown>): boolean {
  return Number.isSafeInteger(value['min']) && Number.isSafeInteger(value['max'])
}

/**
 * The lookup a form's rows are saved with their record through (0155):
 * `null`, or a field and the bounds. A reply without it is from a server
 * older than 0155, whose page would offer a new row of a form whose rows
 * the server creates only with their record.
 */
function isTogether(value: unknown): value is PublishedForm['together'] {
  return value === null || (isRecord(value) && typeof value['field'] === 'string' && isBounds(value))
}

/** A text a form or an action is worded in: a string, or formancy's message reference `{ $t }`. */
function isText(value: unknown): boolean {
  return typeof value === 'string' || (isRecord(value) && Object.keys(value).length === 1 && typeof value['$t'] === 'string')
}

/**
 * The actions a person may run (0161): a list, each a name, words, the
 * scope `record` -- the open record -- or `selection` -- records chosen of
 * a page (0165) -- a dialog that is a form or none, and what else to read
 * again, `list` and `children` each at most once. A reply without it is
 * from a server older than 0161, whose page would offer no action.
 */
function isActions(value: unknown): value is PublishedForm['actions'] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry['name'] === 'string' &&
        (entry['scope'] === 'record' || entry['scope'] === 'selection') &&
        isText(entry['label']) &&
        (entry['confirm'] === null || isText(entry['confirm'])) &&
        (entry['done'] === null || isText(entry['done'])) &&
        (entry['dialog'] === null || (isRecord(entry['dialog']) && isRecord(entry['dialog']['model']))) &&
        Array.isArray(entry['refresh']) &&
        entry['refresh'].every((view) => view === 'list' || view === 'children') &&
        new Set(entry['refresh']).size === entry['refresh'].length,
    )
  )
}

/**
 * What a person may do to many records together: `delete` a page's chosen
 * records, a yes or no, and a yes only where the form offers them delete
 * (0173); `update` the fields they may change them in, or `null` (0175) --
 * a list only where the form offers them update, never empty, each field
 * one `writable.update` holds, once; and `create` records from a file, a
 * yes or no, and a yes only where the form offers them create (0183) -- so
 * a page never offers a request each record or line of which is refused.
 * A reply without `bulk` is from a server older than 0173, one without
 * `bulk.update` from one older than 0175, and one without `bulk.create`
 * from one older than 0183, whose page would offer none of them.
 */
function isBulk(value: unknown, operations: readonly unknown[], writable: unknown): boolean {
  if (!isRecord(value) || typeof value['delete'] !== 'boolean' || (value['delete'] && !operations.includes('delete'))) return false
  if (typeof value['create'] !== 'boolean' || (value['create'] && !operations.includes('create'))) return false
  const fields = value['update']
  if (fields === null) return true
  const writes = isRecord(writable) && Array.isArray(writable['update']) ? (writable['update'] as unknown[]) : []
  return (
    Array.isArray(fields) &&
    fields.length > 0 &&
    operations.includes('update') &&
    new Set(fields).size === fields.length &&
    fields.every((field) => typeof field === 'string' && writes.includes(field))
  )
}

export function isPublishedForm(body: unknown): body is PublishedForm {
  return (
    isRecord(body) &&
    isRecord(body['form']) &&
    isRecord(body['form']['model']) &&
    Array.isArray(body['operations']) &&
    Array.isArray(body['readable']) &&
    isListColumns(body['list']) &&
    isDeleting(body['deleting'], body['operations'] as unknown[]) &&
    isCopied(body['copied'], body['operations'] as unknown[]) &&
    isVersions(body['versions'], body['operations'] as unknown[]) &&
    isWritable(body['writable'], body['operations'] as unknown[], body['together']) &&
    isMoves(body['moves']) &&
    isOpens(body['opens']) &&
    isTogether(body['together']) &&
    isActions(body['actions']) &&
    isBulk(body['bulk'], body['operations'] as unknown[], body['writable'])
  )
}

/** A child in a menu: the child form, and the field its list is narrowed by. */
/**
 * A section's condition (0109): `null`, or a field and the answer that shows
 * the section -- text, a number or a yes/no, as a record's answers hold it.
 */
function isSectionWhen(value: unknown): boolean {
  if (value === null) return true
  if (!isRecord(value) || typeof value['field'] !== 'string') return false
  const equals = value['equals']
  return typeof equals === 'string' || typeof equals === 'number' || typeof equals === 'boolean'
}

/**
 * What a person may do with a together child's rows in a save of its
 * record (0155): absent for any other child; otherwise its bounds and each
 * flag a yes or no, so a page never draws an Add or a Remove the server
 * did not say.
 */
function isTogetherChild(value: unknown): boolean {
  if (value === undefined) return true
  if (!isRecord(value) || !isBounds(value) || !isRecord(value['created']) || !isRecord(value['saved'])) return false
  const { created, saved } = value
  return typeof created['create'] === 'boolean' && ['create', 'update', 'delete'].every((flag) => typeof saved[flag] === 'boolean')
}

/** One child: its form and field, whether it is a section (0109), only a section with a condition, and a together child's flags (0155). */
function isMenuChild(value: unknown): boolean {
  if (!isRecord(value) || typeof value['form'] !== 'string' || typeof value['field'] !== 'string' || typeof value['one'] !== 'boolean') return false
  if (!isTogetherChild(value['together'])) return false
  return value['one'] ? isSectionWhen(value['when']) : value['when'] === null
}

/** One menu entry: a page draws a link from it under its group (0143), `null` for none, and a grid per child. */
function isMenuEntry(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    typeof value['title'] === 'string' &&
    isNullableString(value['group']) &&
    isStrings(value['operations']) &&
    Array.isArray(value['children']) &&
    value['children'].every(isMenuChild)
  )
}

/** The menu (0045): every entry in the server's shape, children included, so an entry of a server with no children is not drawn as a form with none. */
export function isFormMenu(body: unknown): body is FormMenu {
  return isRecord(body) && Array.isArray(body['forms']) && body['forms'].every(isMenuEntry)
}

/** A delete's answer (0050): the token of the row deleted, and `deleted: true`, nothing else that a 2xx could be mistaken for. */
export function isRecordDeleted(body: unknown): body is RecordDeleted {
  return isRecord(body) && typeof body['record'] === 'string' && body['deleted'] === true
}

export function isFormRecord(body: unknown): body is FormRecord {
  return isRecord(body) && isNullableString(body['record']) && isNullableString(body['version']) && isRecord(body['answers'])
}

/** A page of records (0044): every row a record, whether more follow, and the cursor the next is asked for after (0108). */
export function isRecordList(body: unknown): body is RecordList {
  if (!isRecord(body) || !Array.isArray(body['rows']) || !body['rows'].every(isFormRecord) || typeof body['hasMore'] !== 'boolean') return false
  // A cursor exactly when more follow (0108): a page from a server that pages by offset has none, and a host could never ask for the next.
  return body['hasMore'] ? typeof body['next'] === 'string' && body['next'] !== '' : body['next'] === null
}

/** A count (0236): a whole number, and whether there are more than it. */
export function isRecordCount(body: unknown): body is RecordCount {
  return isRecord(body) && Number.isInteger(body['count']) && (body['count'] as number) >= 0 && typeof body['more'] === 'boolean'
}

export function isLookupResult(body: unknown): body is LookupResult {
  return isRecord(body) && isRows(body['rows']) && typeof body['hasMore'] === 'boolean' && typeof body['omitted'] === 'number'
}

export function isResolved(body: unknown): body is { rows: LookupRow[] } {
  return isRecord(body) && isRows(body['rows'])
}

/** A non-2xx answer: the server's refusal when it carries a sentence, otherwise not the server's to have said. */
export function refusalOf(status: number, body: unknown): Refusal & { said?: Said } {
  if (!isRecord(body) || typeof body['message'] !== 'string') return { ok: false, status, code: 'unexpected', message: UNEXPECTED }
  const code = typeof body['code'] === 'string' ? body['code'] : `http-${String(status)}`
  const refusal: Refusal & { said?: Said } = { ok: false, status, code, message: body['message'] }
  // Read as what it is where the sentence is put into words, and nowhere before (words.ts).
  if (body['said'] !== undefined) refusal.said = body['said'] as Said
  if (Array.isArray(body['fieldErrors'])) refusal.fieldErrors = body['fieldErrors'].filter(isFieldError)
  return refusal
}
