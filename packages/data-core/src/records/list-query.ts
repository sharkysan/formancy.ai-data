import { checkPage, checkSearch } from '../lookup/search.js'
import type { PageErrorCode, SearchErrorCode } from '../lookup/search.js'
import { askedLanguage } from '../presentation/language.js'
import { COUNT_BOUND, LIST_PAGE_SIZE } from '../runtime.js'
import type { ListSortTerm, RecordCountQuery, RecordExportQuery, RecordListQuery } from '../runtime.js'
import type { Sentence } from '../sentence.js'
import { readFilter } from './filter.js'

/*
 * A list request's body, read at the boundary (0044): what the browser sent,
 * as `unknown`, becomes a fresh `RecordListQuery` holding exactly the checked
 * properties, or the refusal that says which is wrong. Nothing here knows the
 * form: which fields may sort, search, filter or name a parent is the
 * planner's (`planList`), against the policy.
 *
 * The search and the page's size are a lookup's (`checkSearch`,
 * `checkPage`), so the same text and the same bound mean the same in a
 * select and in a grid. Where the page starts is a cursor (0108), read here
 * only as text: which key it names, and whether that is a key of this form,
 * is the planner's.
 * An export's body (0079) is a list's search, sort, parent and filter, read
 * by the same checks, so a file is of the records the grid shows; a count's
 * (0236) is those but for the sort.
 */

/** A body's refusals: a search's, a page's, and `not-filterable` for what a filter's `contains` could not find (`readFilter`). */
export type ListQueryErrorCode = SearchErrorCode | PageErrorCode | 'not-filterable'

export type ListQueryRefusal = { ok: false; code: ListQueryErrorCode } & Sentence

export type ListQueryCheck = { ok: true; query: RecordListQuery } | ListQueryRefusal

export type ExportQueryRefusal = { ok: false; code: SearchErrorCode | 'not-filterable' } & Sentence

/** An export's own refusal beside those it shares with a count: `invalid-request` for a language that is no tag (0242), in the words every route refuses one in. */
export type ExportQueryCheck = { ok: true; query: RecordExportQuery } | ExportQueryRefusal | { ok: false; code: 'invalid-request'; message: string }

export type CountQueryCheck = { ok: true; query: RecordCountQuery } | ExportQueryRefusal

const LIST_PROPERTIES = new Set(['search', 'sort', 'parent', 'filter', 'after', 'skip', 'limit'])
const EXPORT_PROPERTIES = new Set(['search', 'sort', 'parent', 'filter', 'language'])
const COUNT_PROPERTIES = new Set(['search', 'parent', 'filter'])
const DIRECTIONS: ReadonlySet<unknown> = new Set(['asc', 'desc'])

type Malformed = { ok: false; code: 'malformed'; message: string }

function malformed(message: string): Malformed {
  return { ok: false, code: 'malformed', message }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Whether a record has exactly these keys, so a term carrying anything else is refused rather than half-read. */
function hasExactly(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const present = Object.keys(record)
  return present.length === keys.length && keys.every((key) => Object.hasOwn(record, key))
}

/**
 * The requested order: a list of `{ field, direction }`, each field once. A
 * field twice would order by its first mention and say nothing with the
 * second. A list's body and an export's are read by it, and so is a list
 * view's sort (0105), so a view's order is one a request may carry.
 */
export function readSort(sort: unknown): { ok: true; sort: ListSortTerm[] } | Malformed {
  if (sort === undefined) return { ok: true, sort: [] }
  if (!Array.isArray(sort)) return malformed('The sort is a list of { field, direction }.')
  const terms: ListSortTerm[] = []
  const seen = new Set<string>()
  for (const entry of sort as unknown[]) {
    if (!isRecord(entry) || !hasExactly(entry, ['field', 'direction'])) return malformed('Each sort term is { field, direction } and nothing else.')
    const { field, direction } = entry
    if (typeof field !== 'string' || field === '') return malformed('A sort term names a field by its key.')
    if (!DIRECTIONS.has(direction)) return malformed(`${field} sorts asc or desc.`)
    if (seen.has(field)) return malformed(`${field} is named twice in the sort.`)
    seen.add(field)
    terms.push({ field, direction: direction as ListSortTerm['direction'] })
  }
  return { ok: true, sort: terms }
}

/** The parent: absent or `null` for none, otherwise exactly a field key and a record token, both text, or the token `null` for the rows referencing none (0110). */
function parentOf(parent: unknown): { ok: true; parent: RecordListQuery['parent'] } | Malformed {
  if (parent === undefined || parent === null) return { ok: true, parent: null }
  if (!isRecord(parent) || !hasExactly(parent, ['field', 'record'])) return malformed('The parent is { field, record } and nothing else, or null.')
  const { field, record } = parent
  if (typeof field !== 'string' || field === '' || (typeof record !== 'string' && record !== null))
    return malformed("The parent names a lookup field by its key and the parent's record token, or null for none.")
  return { ok: true, parent: { field, record } }
}

/** What a list and an export both read from a body: the search, the order, the parent and the filter, each checked as `validateListQuery` says. */
function selection(query: Record<string, unknown>): ({ ok: true } & RecordExportQuery) | ExportQueryRefusal {
  const search = checkSearch(query['search'] === undefined ? '' : query['search'])
  if (!search.ok) return search
  const sort = readSort(query['sort'])
  if (!sort.ok) return sort
  const parent = parentOf(query['parent'])
  if (!parent.ok) return parent
  const filter = readFilter(query['filter'], 'field')
  if (!filter.ok) return filter
  return { ok: true, search: search.search, sort: sort.sort, parent: parent.parent, filter: filter.filter }
}

/** The properties of `query` outside `allowed`. */
const others = (query: Record<string, unknown>, allowed: ReadonlySet<string>): string[] => Object.keys(query).filter((key) => !allowed.has(key))

/** The cursor: absent or `null` for the first page, otherwise text, whose key the planner reads (`decodeListCursor`). */
function afterOf(after: unknown): { ok: true; after: string | null } | Malformed {
  if (after === undefined || after === null) return { ok: true, after: null }
  if (typeof after !== 'string') return malformed("The cursor is the text a page's next gave, or null.")
  return { ok: true, after }
}

/** The place a page is asked for at (0236): absent or 0 for none, otherwise how many rows of the order come before it, `COUNT_BOUND` at most, and no cursor beside it. */
function skipOf(skip: unknown, after: string | null): { ok: true; skip: number } | Malformed {
  if (skip === undefined || skip === 0) return { ok: true, skip: 0 }
  if (typeof skip !== 'number' || !Number.isInteger(skip) || skip < 0 || skip > COUNT_BOUND)
    return malformed(`A page starts after 0 to ${String(COUNT_BOUND)} rows; to reach past them, narrow the list.`)
  if (after !== null) return malformed('A page continues after a cursor or starts after a number of rows, and not both.')
  return { ok: true, skip }
}

/**
 * The list query an adapter may be planned from, from a request's body.
 *
 * Every property may be left out -- `search` is then `''`, `sort` `[]`,
 * `parent` `null`, `filter` `[]`, `after` `null`, `skip` none and `limit`
 * `LIST_PAGE_SIZE` -- and any other is refused: a property ignored today is
 * one somebody reads tomorrow. An `offset` among them, which a list took
 * before it paged by cursor (0108): a client that still sends one is told,
 * rather than shown the first page again. A filter is `readFilter`'s, by
 * field (0104).
 */
export function validateListQuery(query: unknown): ListQueryCheck {
  if (!isRecord(query)) return malformed('A list query is an object.')
  if (others(query, LIST_PROPERTIES).length > 0)
    return malformed(
      'A list query has a search, a sort, a parent, a filter, a cursor to continue after or a number of rows to skip, and a limit, and nothing else.',
    )
  const selected = selection(query)
  if (!selected.ok) return selected
  const after = afterOf(query['after'])
  if (!after.ok) return after
  const skip = skipOf(query['skip'], after.after)
  if (!skip.ok) return skip
  const page = checkPage(0, query['limit'] === undefined ? LIST_PAGE_SIZE : query['limit'], LIST_PAGE_SIZE)
  if (!page.ok) return page
  return {
    ok: true,
    query: {
      search: selected.search,
      sort: selected.sort,
      parent: selected.parent,
      filter: selected.filter,
      after: after.after,
      ...(skip.skip === 0 ? {} : { skip: skip.skip }),
      limit: page.limit,
    },
  }
}

/**
 * The query an export pages the list by (0079), from a request's body: a
 * list's search, sort, parent and filter, each left out as a list's may
 * be, and the language its header is in (0242), and nothing else. A cursor
 * or a limit is refused with the rest: the server reads every page, from
 * the first record to the last.
 */
export function validateExportQuery(query: unknown): ExportQueryCheck {
  if (!isRecord(query)) return malformed('An export query is an object.')
  if (others(query, EXPORT_PROPERTIES).length > 0)
    return malformed('An export query has a search, a sort, a parent, a filter and a language, and nothing else: the file holds every page.')
  const selected = selection(query)
  if (!selected.ok) return selected
  const asked = askedLanguage(query['language'])
  if (!asked.ok) return asked
  return {
    ok: true,
    query: {
      search: selected.search,
      sort: selected.sort,
      parent: selected.parent,
      filter: selected.filter,
      ...(asked.language === undefined ? {} : { language: asked.language }),
    },
  }
}

/** The query a count is made for (0236), from a request's body: a list's search, parent and filter, each left out as a list's may be, and nothing else. */
export function validateCountQuery(query: unknown): CountQueryCheck {
  if (!isRecord(query)) return malformed('A count query is an object.')
  if (others(query, COUNT_PROPERTIES).length > 0) return malformed('A count query has a search, a parent and a filter, and nothing else.')
  const selected = selection(query)
  if (!selected.ok) return selected
  return { ok: true, query: { search: selected.search, parent: selected.parent, filter: selected.filter } }
}
