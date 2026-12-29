import type { IDatasource, IGetRowsParams, SortModelItem } from 'ag-grid-community'
import type { DataClient, FilterableField, FormRecord, ListFilterTerm, ListSortTerm, PublishedForm, RecordListQuery } from '@formancy/data-client'
import { sameSort } from './views.js'
import { regional } from './region.js'
import type { Written } from './region.js'
import { COUNT_BOUND, fieldHeading, recordKey } from '@formancy/data-client'
import { grouped, listed, t, tCount } from './say.js'
import type { Total } from './use-list-total.js'

/*
 * What a record grid asks the runtime plane for, and what it says about the
 * answer (0044, 0047). AG Grid Community's infinite row model asks for rows
 * `startRow` to `endRow` with its sort model; that becomes one
 * `records/list` request -- a POST, so the search is in no URL -- and one
 * `lookups/:source/resolve` per lookup column on the page, so a lookup's
 * cell shows its label. The status line's sentences are derived from the
 * page's numbers, never typed per state.
 *
 * AG Grid's own words are few: its overlays are off and its loading cells
 * are empty (grid-options.tsx), and the status line speaks. What it says of a
 * header that sorts is put into the page's language there.
 */

/** One column of a record grid: a field the person may read. */
export interface GridColumn {
  key: string
  label: string
  sortable: boolean
  /** The lookup's option source when the field is a lookup, whose cells show labels. */
  source: string | null
  /** What the form calls the values the field is chosen from, each by the value, where that is another word than the value: a form in a further language (0242). */
  choices?: ReadonlyMap<string, string>
  /** What the column holds, where a region has a way of its own to write it (0245). */
  written?: Written
}

/** One row as a grid holds it: the record, its id in the grid, and the labels of its lookup answers. */
export interface GridRow {
  /** The record's token, or `row-<n>` for a row whose key does not fit a token: never null, so AG Grid can find it. */
  id: string
  record: string | null
  version: string | null
  answers: Readonly<Record<string, unknown>>
  labels: Readonly<Record<string, string>>
}

/** What a press on a row with no token says. */
export const CANNOT_OPEN = 'This row cannot be opened: its key does not fit in a record token.'

/**
 * What the line adds under the server's sentence when it refuses a filter
 * (`not-filterable`, 0104): asking again would be refused again, so the
 * recovery is the condition, which its chip and its box still hold.
 */
export const REFUSED_FILTER_HELP = 'Change the condition in Filter and press Enter, or remove it.'

/**
 * What the line adds when a new list -- a search, a filter, a view, a sort
 * -- is refused and the last list's rows stay on screen (0146): its pages
 * wait for the list asked for, which they would not page.
 */
export const STANDING_HELP = 'The rows shown are the list before this one, and stay until Ask again lists the new one.'

/** What a column the filter has this offer for holds, by the server's word: whose clock a time is on, a day, or an exact amount. */
export function writtenOf(offer: Pick<FilterableField, 'input' | 'days'> | undefined): Written | null {
  if (offer === undefined) return null
  return offer.days ?? (offer.input === 'date' || offer.input === 'decimal' ? offer.input : null)
}

/** The readable fields of `definition`, in the form's order, without the parent's field in a child grid. */
export function columnsOf(definition: PublishedForm, parentField: string | null): GridColumn[] {
  const readable = new Set(definition.readable)
  const sortable = new Set(definition.list?.sortable ?? [])
  const offers = new Map((definition.list?.filterable ?? []).map((offer) => [offer.field, offer]))
  return definition.form.model.fields
    .filter((field) => readable.has(field.key) && field.key !== parentField)
    .map((field) => {
      const source = (field as { optionsSource?: unknown }).optionsSource
      const choices = new Map(
        (field.options ?? []).flatMap(({ value, label }) => (typeof label === 'string' && label !== value ? [[value, label] as const] : [])),
      )
      const written = writtenOf(offers.get(field.key))
      return {
        key: field.key,
        label: fieldHeading(field),
        sortable: sortable.has(field.key),
        source: typeof source === 'string' ? source : null,
        ...(choices.size === 0 ? {} : { choices }),
        ...(written === null ? {} : { written }),
      }
    })
}

/** AG Grid's sort model as a list request's sort: its columns in their order, each one way. */
export function sortOfModel(sortModel: readonly SortModelItem[]): ListSortTerm[] {
  return sortModel.map((item) => ({ field: item.colId, direction: item.sort }))
}

/** The list request for one block: the applied search, the section's sort (0105), the parent, the applied filter (0104), and the block as the cursor it continues after (0108), or as its place where no answer gave it one (0236), and its size. */
export function listQuery({
  search,
  sort,
  parent,
  filter,
  after,
  skip,
  size,
}: {
  search: string
  sort: readonly ListSortTerm[]
  parent: RecordListQuery['parent']
  filter: readonly ListFilterTerm[]
  after: string | null
  /** How many rows come before the block, in the place of `after`. */
  skip?: number
  size: number
}): RecordListQuery {
  return {
    search,
    sort: [...sort],
    parent,
    filter: [...filter],
    after,
    ...(skip === undefined ? {} : { skip }),
    limit: size,
  }
}

/** A page's records as grid rows, each with an id; labels are filled in afterwards. */
export function rowsOf(records: readonly FormRecord[], start: number): GridRow[] {
  return records.map((row, index) => ({
    id: row.record ?? `row-${String(start + index)}`,
    record: row.record,
    version: row.version,
    answers: row.answers,
    labels: {},
  }))
}

/** What a cell shows: a lookup's label where the server gave one, its record's key where it gave none (0218), a value the field is chosen from by the form's word for it (0244), a day, a time and an amount as the person's region writes them (0245), otherwise the answer as the form holds it. */
export function cellText(row: GridRow | undefined, column: GridColumn): string {
  if (row === undefined) return ''
  const label = row.labels[column.key]
  if (label !== undefined) return label
  const value = row.answers[column.key]
  if (column.source !== null && typeof value === 'string') return recordKey(value)
  const chosen = column.choices?.get(String(value))
  if (chosen !== undefined) return chosen
  if (column.written !== undefined && typeof value === 'string') return regional(value, column.written)
  return value === null || value === undefined
    ? ''
    : typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint'
      ? String(value)
      : JSON.stringify(value)
}

/** What the line says while a block is asked for. */
export function loading(start: number, size: number, noun?: string): string {
  const rows = { from: grouped(start + 1), to: grouped(start + size) }
  return noun === undefined ? t('Loading rows {from}–{to}.', rows) : t('Loading {title} rows {from}–{to}.', { title: noun, ...rows })
}

/** What the line says of an answer, the help under it, and whether Clear search is the way out. */
interface Answered {
  text: string
  help: string | null
  clear: boolean
}

/** What the line says of a list with no rows: what narrowed it -- the search, trimmed, and the filter on the fields of these labels -- or else what makes its first row. */
function nothing(search: string, filtered: readonly string[], canCreate: boolean, title: string | undefined): Answered {
  const fields = filtered.length === 0 ? null : listed(filtered)
  if (search !== '') return { text: unmatched(search, fields, title), help: null, clear: true }
  if (title === undefined) {
    if (fields !== null) return { text: t('No records match the filter on {fields}.', { fields }), help: null, clear: false }
    return { text: t('No records.'), help: canCreate ? t('New record starts the first one.') : null, clear: false }
  }
  if (fields !== null) return { text: t('No {title} rows match the filter on {fields}.', { title, fields }), help: null, clear: false }
  return { text: t('No {title} rows.', { title }), help: canCreate ? t('New {title} starts the first one.', { title }) : null, clear: false }
}

/** What it says where a search narrowed it, alone or with a filter. */
function unmatched(search: string, fields: string | null, title: string | undefined): string {
  if (title === undefined) {
    if (fields === null) return t('No records match “{search}”.', { search })
    return t('No records match “{search}” and the filter on {fields}.', { search, fields })
  }
  if (fields === null) return t('No {title} rows match “{search}”.', { title, search })
  return t('No {title} rows match “{search}” and the filter on {fields}.', { title, search, fields })
}

/** Which rows a page shows, and of how many where `total` says, or that more follow. */
function shownRows(from: number, to: number, hasMore: boolean, total: Total | null, title: string | undefined): string {
  const rows = { from: grouped(from), to: grouped(to) }
  if (title === undefined) {
    if (total === null) return t(hasMore ? 'Rows {from}–{to}; more follow.' : 'Rows {from}–{to}.', rows)
    return t(total.more ? 'Rows {from}–{to} of more than {total}.' : 'Rows {from}–{to} of {total}.', { ...rows, total: grouped(total.count) })
  }
  const titled = { title, ...rows }
  if (total === null) return t(hasMore ? '{title} rows {from}–{to}; more follow.' : '{title} rows {from}–{to}.', titled)
  return t(total.more ? '{title} rows {from}–{to} of more than {total}.' : '{title} rows {from}–{to} of {total}.', { ...titled, total: grouped(total.count) })
}

/**
 * What the line says once a block has answered: the range, of how many
 * where that is known and the block is not all of them (0237), or that more
 * follow, the fields its filter is on (0104), and the help and recovery that
 * belong to it. A list nothing matches says what narrowed it -- the search,
 * the filter or both -- so "No records." never reads as an empty table when
 * it is an empty search or an empty filter.
 */
export function answered({
  start,
  count,
  hasMore,
  total = null,
  search,
  filtered = [],
  untokened,
  canCreate,
  noun,
}: {
  start: number
  count: number
  hasMore: boolean
  /** How many rows the list holds, where that is known. */
  total?: Total | null
  search: string
  /** The labels of the fields the block's filter has a condition on, in its order. */
  filtered?: readonly string[]
  untokened: number
  canCreate: boolean
  noun?: string
}): Answered {
  if (count === 0 && start === 0) return nothing(search.trim(), filtered, canCreate, noun)
  // All of them on one page need no number beside the last row's, and a page past what was counted has none.
  const of = total === null || (start === 0 && !hasMore) || start + count > total.count ? null : total
  const text = [
    shownRows(start + 1, start + count, hasMore, of, noun),
    ...(filtered.length === 0 ? [] : [t('Filtered by {fields}.', { fields: listed(filtered) })]),
    ...(untokened > 0 ? [tCount(untokened, '{n} of these rows cannot be opened.|one', '{n} of these rows cannot be opened.')] : []),
  ].join(' ')
  return { text, help: null, clear: false }
}

/** What the line says before a page asked for by its place, since the row it was to come after is gone (0237): the rows after that one moved up, one of them onto the page before. */
export const MOVED_UP = 'The record before these rows is gone, so the rows after it have moved up.'

/** What the line says before the first page, once a page had nowhere to start (0108): past the rows a page can be asked for by its place in. */
export const STARTED_AGAIN = 'The record those rows came after is gone, so the list starts again at its first page.'

/**
 * What the datasource tells the grid component as it goes, each with the
 * list it comes from: the list shown and a list asked for share these, and
 * the grid hears only those two (use-held-rows.ts, 0146).
 */
export interface DatasourceHooks {
  /** A block asked for; `ahead`, asked before the grid is shown it, while the rows on screen stay (0146). */
  loading(start: number, end: number, ahead: boolean, from: GridSource): void
  /** A block answered, for the filter it was asked with: the line names the fields that filter is on. */
  answered(start: number, rows: readonly GridRow[], hasMore: boolean, filter: readonly ListFilterTerm[], from: GridSource): void
  /** A block refused, in the server's sentence, and its code: a filter the server cannot apply is not one to ask for again (0104). `ahead` as `loading` has it. */
  refused(message: string, code: string, ahead: boolean, from: GridSource): void
  /** A block asked for by its place, the row it was to come after gone (0237): said before its sentence. */
  moved?(from: GridSource): void
  /** A block with nowhere to start: the row it comes after is gone (0108), too far in to be asked for by its place, and the first page is where the list starts again. */
  restart(from: GridSource): void
  /** Whether AG Grid shows the page that starts at `start`, read as a block is asked for: every block is, where this is not given. */
  shows?(start: number): boolean
}

/** What a datasource asks the runtime plane: a page of records, the labels of a page's lookups, and how many the list holds -- which a set the page itself holds never needs. */
export type ListClient = Pick<DataClient, 'list' | 'resolve'> & Partial<Pick<DataClient, 'count'>>

/** How a page asked first ended: kept for the grid, refused and said, or dropped -- abandoned for a newer ask, or nowhere to start. */
export type AskedFirst = 'ready' | 'refused' | 'dropped'

/** A grid's datasource: AG Grid's, with the page's own two calls. */
export interface GridSource extends IDatasource {
  /**
   * The block from `start` asked for before AG Grid is shown it (0146): the
   * rows on screen stay while it is asked, and AG Grid, asking for that
   * block next, is answered from what came, asking nothing again.
   */
  askFirst(start: number, end: number): Promise<AskedFirst>
  /** What the list is narrowed by, as one text: two lists of one narrowing hold the same rows, whatever their order. */
  readonly narrowing: string
  /** How many rows the list holds (0236), or null where the server does not say; the page on its way is asked for all the same. */
  count(signal: AbortSignal): Promise<Total | null>
  /** What was asked first and not taken dropped: AG Grid was not moved to it, and the block it asks for there later asks the server. */
  drop(): void
  abort(): void
}

/**
 * The infinite row model's datasource over `records/list` for one search,
 * one parent, one filter and one sort: a new one is made when any of them
 * changes, and AG Grid starts again from the first page. Every block carries
 * the same filter, in the request's body, so its values are in no URL
 * (0104), and the same sort, the section's (0105). One request at a time,
 * the grid's own `maxConcurrentDatasourceRequests`; a block AG Grid no
 * longer wants is answered as failed and says nothing. A block it gave up
 * before asking for it -- the cache purged in between -- is asked for all
 * the same, with no newer ask to fail it, and answered: AG Grid sets its
 * rows aside, and the grid says nothing of it (record-grid.tsx).
 *
 * A block is asked for after the row the block before it ended with (0108):
 * each answered block's `next` is kept by the row the block after it
 * starts at, the first block's by row 0 as none, and every answer of a block
 * -- asked again after a save, a delete or Ask again -- keeps it anew.
 * A block whose start no answer gave -- a page turned to by its number, or
 * a page before one -- is asked for by how many rows come before it (0236),
 * and so is one whose row the server found gone (`cursor-gone`), the grid
 * told that the rows moved up (`moved`, 0237). Past `COUNT_BOUND` rows a
 * block has no such place: it is answered as failed and the grid starts
 * again at the first page.
 *
 * A page the person turns to, and the first page of a new list, are asked
 * for first (`askFirst`, 0146), so AG Grid, which draws a block's rows empty
 * until it is answered, is only shown the block once the answer is there:
 * what was asked first answers that block once, and a block asked for again
 * asks the server.
 *
 * A block AG Grid asks for under another order than this list's asks the
 * server nothing: the grid's headers have not caught up with the section's
 * sort yet (use-grid-sort.ts), or a press on one has not reached the section,
 * whose new list then asks. The block asked for once they agree is the one
 * that is sent, so a view picked -- a new filter and a new sort at once --
 * is one first page, never one in the old order first. Until then it is
 * answered with the rows on screen, which stay, dimmed, while the new list
 * is asked for (0146); with none on screen yet, as failed.
 *
 * A block of a page AG Grid does not show (`shows`) is answered as failed,
 * asking the server nothing, saying nothing and leaving the page's own ask
 * on its way. AG Grid makes one where it looks a row pinned under the page
 * up by its index alone, as a row of the page (0180) -- on every focus of
 * a pinned cell, in AG Grid Community 37.0.0's `EditService.onCellFocused`,
 * and in its moves -- which past page 1 is a row of page 1, whose block
 * the page turn purged. Asked for, page 1 came back as the page read again:
 * the line and the pager on rows 1-50 over the page drawn, the records
 * created under it no longer pinned, a choice made on it cleared, and a
 * page turn's own ask aborted. The block it leaves in the cache is asked
 * for again when the page moves to it (use-held-rows.ts).
 */
export function createDatasource({
  client,
  formId,
  columns,
  search,
  parent,
  filter,
  sort,
  hooks,
}: {
  client: ListClient
  formId: string
  columns: readonly GridColumn[]
  search: string
  parent: RecordListQuery['parent']
  filter: readonly ListFilterTerm[]
  sort: readonly ListSortTerm[]
  hooks: DatasourceHooks
}): GridSource {
  let current: AbortController | undefined
  const lookups = columns.filter((column) => column.source !== null)
  /** The cursor each block is asked for after, by the row it starts at. */
  const cursors = new Map<number, string | null>([[0, null]])
  /** A block asked first, until AG Grid takes it. */
  let kept: { start: number; rows: GridRow[]; hasMore: boolean } | null = null
  /** The rows the grid was last given, and whether more followed them: on screen, until it is given others. */
  let onScreen: { rows: GridRow[]; more: boolean } | null = null

  async function rowsFor(
    start: number,
    query: RecordListQuery,
    signal: AbortSignal,
  ): Promise<{ rows: GridRow[]; hasMore: boolean; next: string | null } | { refused: string; code: string }> {
    let page = await client.list(formId, query, signal)
    if (!page.ok && page.code === 'cursor-gone' && start <= COUNT_BOUND) {
      page = await client.list(formId, { ...query, after: null, skip: start }, signal)
      if (page.ok) hooks.moved?.(self)
    }
    if (!page.ok) return { refused: page.message, code: page.code }
    const rows = rowsOf(page.value.rows, start)
    // One resolve per lookup column for the whole page, all of them at once
    // (0233), since no row is drawn before the last is here; a label it does
    // not give is shown as the stored token.
    await Promise.all(
      lookups.map(async (column) => {
        const tokens = [...new Set(rows.map((row) => row.answers[column.key]).filter((value): value is string => typeof value === 'string' && value !== ''))]
        if (tokens.length === 0) return
        const named = await client.resolve(formId, column.source as string, { operation: 'read', tokens }, signal)
        if (!named.ok) return
        const labels = new Map(named.value.map((row) => [row.token, row.label]))
        for (const row of rows) {
          const label = labels.get(String(row.answers[column.key]))
          if (label !== undefined) row.labels = { ...row.labels, [column.key]: label }
        }
      }),
    )
    return { rows, hasMore: page.value.hasMore, next: page.value.next }
  }

  /** The block from `start` asked for, after its cursor; `ahead` as the hooks have it. */
  function ask(
    start: number,
    end: number,
    ahead: boolean,
  ): { controller: AbortController; answer: Promise<Awaited<ReturnType<typeof rowsFor>> | 'aborted'> } | null {
    current?.abort()
    const after = cursors.get(start)
    if (after === undefined && start > COUNT_BOUND) return null
    const controller = new AbortController()
    current = controller
    const at = after === undefined ? { after: null, skip: start } : { after }
    const query = listQuery({ search, sort, parent, filter, ...at, size: end - start })
    hooks.loading(start, end, ahead, self)
    const answer = rowsFor(start, query, controller.signal).then(
      (answered) => {
        if (controller.signal.aborted) return 'aborted' as const
        if (!('refused' in answered) && answered.next !== null) cursors.set(start + answered.rows.length, answered.next)
        return answered
      },
      () => 'aborted' as const,
    )
    return { controller, answer }
  }

  /** `rows` given to AG Grid for the block from `start`: the last row where no more follow. */
  function give(params: IGetRowsParams, rows: GridRow[], hasMore: boolean): void {
    onScreen = { rows, more: hasMore }
    params.successCallback(rows, hasMore ? undefined : params.startRow + rows.length)
    hooks.answered(params.startRow, rows, hasMore, filter, self)
  }

  const self: GridSource = {
    narrowing: JSON.stringify([search, parent, filter]),
    async count(signal) {
      try {
        const counted = await client.count?.(formId, { search, parent, filter: [...filter] }, signal)
        return counted?.ok === true ? counted.value : null
      } catch {
        // Given up on: nobody's number.
        return null
      }
    },
    getRows(params) {
      // A block of a page AG Grid does not show: of its own lookups, never the page's (above).
      if (hooks.shows?.(params.startRow) === false) {
        params.failCallback()
        return
      }
      if (!sameSort(sortOfModel(params.sortModel), sort)) {
        current?.abort()
        // With more after them where they had more: counted as the last, AG Grid would clamp a page turned to back to this one.
        if (onScreen === null) params.failCallback()
        else params.successCallback(onScreen.rows, onScreen.more ? undefined : params.startRow + onScreen.rows.length)
        return
      }
      const ready = kept
      kept = null
      if (ready !== null && ready.start === params.startRow) {
        give(params, ready.rows, ready.hasMore)
        return
      }
      const asked = ask(params.startRow, params.endRow, false)
      if (asked === null) {
        params.failCallback()
        hooks.restart(self)
        return
      }
      void asked.answer.then((answer) => {
        if (answer === 'aborted') return params.failCallback()
        if ('refused' in answer) {
          params.failCallback()
          if (answer.code === 'cursor-gone') hooks.restart(self)
          else hooks.refused(answer.refused, answer.code, false, self)
          return
        }
        give(params, answer.rows, answer.hasMore)
      })
    },
    async askFirst(start, end) {
      kept = null
      const asked = ask(start, end, true)
      if (asked === null) {
        hooks.restart(self)
        return 'dropped'
      }
      const answer = await asked.answer
      if (answer === 'aborted') return 'dropped'
      if ('refused' in answer) {
        if (answer.code === 'cursor-gone') {
          hooks.restart(self)
          return 'dropped'
        }
        hooks.refused(answer.refused, answer.code, true, self)
        return 'refused'
      }
      kept = { start, rows: answer.rows, hasMore: answer.hasMore }
      return 'ready'
    },
    drop() {
      kept = null
    },
    abort() {
      current?.abort()
    },
  }
  return self
}
