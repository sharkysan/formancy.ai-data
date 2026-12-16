import type { NormalizedType, ObjectRef } from '../metadata.js'

/**
 * The kinds a lookup's key may have: those whose values have one spelling,
 * which `lookupKeys` can check before anything is bound. A boolean, a time or
 * a timestamp has no settled one, and a float is not equal to its own
 * decimal spelling, so `buildLookupConfig` refuses a key of any other kind.
 * An enum's value is one of its labels, exactly (0170).
 */
export type LookupKeyType = Extract<NormalizedType, { kind: 'text' | 'integer' | 'decimal' | 'uuid' | 'date' | 'enum' }>

/** The kinds a row filter compares: those with one settled spelling (0012). A boolean, float, time or timestamp filter is refused (0028). */
export type RowFilterType = LookupKeyType

/**
 * The kinds a lookup's condition compares with a value (0189): a row
 * filter's, and a yes/no, spelled `true` or `false` as a section's
 * condition is (0109). A policy still cannot pin a yes/no.
 */
export type PickConditionType = RowFilterType | { kind: 'boolean' }

/** What a label can show: every kind with a canonical value. Binary, rowversion and unsupported columns have none. */
export type LookupDisplayType = Exclude<NormalizedType, { kind: 'binary' | 'rowversion' | 'unsupported' }>

/** One column a label is made of, with the type its value is read and spelled by. */
export interface LookupDisplayColumn {
  readonly name: string
  readonly type: LookupDisplayType
}

/** What a typed search may match: the kinds both engines spell alike as text, and PostgreSQL's enum, matched as its label (0170). */
export type LookupSearchType = Extract<NormalizedType, { kind: 'text' | 'integer' | 'enum' }>

/** One column a search matches, with its type: text as itself, an integer as its canonical text (0028). */
export interface LookupSearchColumn {
  readonly name: string
  readonly type: LookupSearchType
}

/** One column of the referenced key. */
export interface LookupKeyColumn {
  name: string
  type: LookupKeyType
}

/** One column of the order rows are offered in. */
export interface LookupSort {
  column: string
  direction: 'asc' | 'desc'
  /**
   * Where a NULL goes, whichever the direction. Stated rather than left to the
   * engine, because PostgreSQL puts NULLs last in an ascending order and SQL
   * Server puts them first. PostgreSQL spells it `NULLS FIRST` or `NULLS LAST`;
   * SQL Server has no such clause, so it orders by
   * `CASE WHEN column IS NULL THEN … END` before the column.
   */
  nulls: 'first' | 'last'
}

/**
 * Everything an adapter needs to answer for one lookup, and nothing it may
 * take from a request.
 *
 * Built by `buildLookupConfig` from a form's bindings and the snapshot they
 * were generated from, so every identifier in it is approved metadata. An
 * adapter quotes these names; it never receives one from the browser.
 */
export interface LookupConfig {
  /** The option-source name the form document carries, which the deployment resolves to this. */
  source: string
  /** The root's foreign key this lookup stands for, and whose target the snapshot confirms. */
  foreignKey: string
  /** The table the foreign key references. */
  target: ObjectRef
  /**
   * The columns the foreign key references — a primary or unique key of the
   * target, which the database itself requires — with their types, in the
   * foreign key's order: the order of a token's values.
   */
  targetColumns: readonly LookupKeyColumn[]
  /**
   * The columns a label is made of, in order, with the snapshot's types: an
   * adapter reads each with its record reader, and `displayText` spells it.
   */
  display: readonly LookupDisplayColumn[]
  /** Display columns a typed search may match, with their types. Empty: the lookup lists but cannot be searched. */
  search: readonly LookupSearchColumn[]
  /**
   * A total order: the key columns always end it, so paging never repeats or
   * skips a row, and every column says where its NULLs go.
   */
  sort: readonly LookupSort[]
  maxPageSize: number
}

/** A search, as `validateLookupQuery` returns it: trimmed, bounded and checked. */
export interface LookupQuery {
  /** Literal text; empty lists every row. */
  search: string
  offset: number
  limit: number
}

/** One option: the token a select stores, and the plain-text label a person reads. */
export interface LookupRow {
  token: string
  label: string
}

export interface LookupResult {
  rows: LookupRow[]
  /** Whether rows exist past this page. The next page starts at `offset + limit`, not at `offset + rows.length`. */
  hasMore: boolean
  /**
   * Rows on this page that matched and cannot be offered, because their key
   * does not fit in a token formancy can store. Counted rather than dropped
   * silently, so an operator can tell "not there" from "not representable".
   */
  omitted: number
}

/**
 * One equality from trusted context: the column's canonical value (0008) —
 * what a record read returns for it — is exactly `value`, UTF-16 unit for
 * unit. For text, case, accents and trailing spaces all count, and the
 * column's collation is not consulted. A fixed-length column's canonical
 * value has no trailing spaces (both engines pad it and ignore the padding),
 * so a value ending in one is refused. `type` is the column's, from the
 * snapshot, so an adapter binds the value as that type and no engine converts
 * it (0028). Made by `scopeRowFilters`.
 *
 * Or a term of a lookup's condition (0189), which only `pickFilters`
 * appends and no policy makes: an equality whose `type` may also be a
 * yes/no, `value` `true` or `false`; or `empty`, true where the column is
 * NULL, whatever its kind, which both engines compare alike.
 */
export type RowFilterTerm =
  { readonly column: string; readonly type: PickConditionType; readonly value: string } | { readonly column: string; readonly empty: true }

/**
 * What a label names among a lookup's options, under the actor's filters
 * (0184): the token of the one option whose label it is, exactly as
 * `formatLabel` makes it; `none`; `several`, which only a key tells apart;
 * or `too-many`, where more rows have its skeleton than one statement reads
 * and it cannot be told. Made by `labelMatches`.
 */
export type LabelMatch =
  { readonly label: string; readonly found: 'one'; readonly token: string } | { readonly label: string; readonly found: 'none' | 'several' | 'too-many' }

/**
 * Which rows of the target table this actor may see, from trusted context —
 * the actor's tenant, a record policy — and never from a token or a request.
 * A token names a row; these decide whether this actor may name it. For a
 * pick (0189), the lookup's condition, from its bindings, is appended to
 * them, and for a lookup narrowed by its record (0191) the record's values:
 * a search's from the answers its request carries, a save's from the record
 * it writes. Either only ever removes rows, so what a request carries can
 * narrow what this actor sees and never widen it.
 *
 * `restricted` holds one or more terms, all required. `unrestricted` is
 * the only way to say "every row", and somebody has to write it: an empty
 * list is what `policy?.filters ?? []` produces when there is no policy, so
 * it cannot also be the spelling of "no restriction". An adapter reads these
 * with `rowFilterTerms`, which refuses every other shape at run time, where a
 * caller in JavaScript or a policy read from JSON is not held to this type.
 *
 * Structural on purpose: the policy that produces these is defined elsewhere,
 * and this port depends on its shape, not its type.
 */
export type RowFilters = { readonly kind: 'unrestricted' } | { readonly kind: 'restricted'; readonly equal: readonly [RowFilterTerm, ...RowFilterTerm[]] }

/**
 * The caller's AbortSignal, as much of it as an adapter reads. Spelled out
 * because data-core is built with no DOM and no Node types (formancy.ai
 * 0008); the platform's `AbortSignal` is assignable to it, and that is
 * what the server passes (0061).
 */
export interface LookupSignal {
  readonly aborted: boolean
  /** What the caller aborted with: a lookup that stopped rejects with exactly this. */
  readonly reason: unknown
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void
  removeEventListener(type: 'abort', listener: () => void): void
}

/**
 * The lookup half of the database port, which both adapters implement and one
 * conformance suite holds them to.
 *
 * Every method takes the trusted filters, reads them with `rowFilterTerms`, and
 * applies them as part of the same query: a row outside them does not exist
 * for this call. Each term compares the column's canonical value exactly, as
 * `RowFilterTerm` says, whatever the column's collation (0028). Display
 * columns are read with the adapter's record reader, and the label spelled by
 * `displayText`. A row whose key holds a NULL is never offered, because no
 * foreign key value can reference it. Where NULLs sort is the config's, and
 * each adapter spells it. The order of text — and of UUIDs on SQL Server — is
 * each engine's own; that is a real difference between the engines and the
 * adapters say so rather than hide it.
 *
 * Every method takes the caller's `signal`, last and required, so the type
 * checker finds every caller (0061). The server aborts it when the browser
 * abandons the request or the lookup deadline passes. The contract:
 *
 * - Already aborted: reject with `signal.reason` and send nothing.
 * - Aborted before the answer is read: ask the driver to stop the statement
 *   (PostgreSQL's cancel request, SQL Server's attention) and reject with
 *   `signal.reason` at once, without waiting for the database. The
 *   connection returns to the pool when the driver settles the statement.
 * - An answer read before the abort is returned unchanged: a limit never
 *   changes what a completed lookup answers (0012, 0028).
 * - The reason is never translated or wrapped, so a caller tells its own
 *   abort from a database failure by `error === signal.reason`.
 * - No statement but the lookup's own is ever stopped by its cancel.
 */
export interface LookupAdapter {
  /**
   * One page of rows whose search columns contain `query.search`, taken as a
   * literal: `%`, `_` and `[` match themselves. How case and accents compare is
   * each engine's collation, written down in the adapter. Built with `lookupPage`.
   */
  search(config: LookupConfig, query: LookupQuery, filters: RowFilters, signal: LookupSignal): Promise<LookupResult>

  /**
   * Labels for tokens a form already holds and the current page does not show.
   * A token that names no row this actor may see is left out, not an error:
   * formancy then shows the stored value. Built with `lookupKeys` and `resolvedRows`.
   */
  resolve(config: LookupConfig, tokens: readonly string[], filters: RowFilters, signal: LookupSignal): Promise<LookupRow[]>

  /**
   * The tokens that are NOT members: invented, malformed, another tenant's, or
   * spelled differently from the row the database matched. The shape formancy's
   * server-side `members` port asks for, so an adapter answers from an `IN`
   * clause. Built with `lookupKeys` and `rejectedTokens`. Throws when the
   * database cannot answer, which formancy turns into a refused submission.
   */
  rejects(config: LookupConfig, tokens: readonly string[], filters: RowFilters, signal: LookupSignal): Promise<string[]>

  /**
   * What each label names among the rows this actor may see (0184): one
   * statement, which reads the rows whose skeleton is a label's -- their
   * display values or their key run together, LABEL_IGNORED taken out --
   * up to a bound, and `labelMatches` decides each exactly, code point for
   * code point, whatever the columns' collation. Built with `labelQuery`
   * and `labelMatches`: the engine says how many skeletons it may bind,
   * and makes a row's skeleton with its own string functions. Asks nothing
   * where no label can be one. Throws when the database cannot answer,
   * which refuses the request that asked.
   */
  byLabel(config: LookupConfig, labels: readonly string[], filters: RowFilters, signal: LookupSignal): Promise<LabelMatch[]>
}

export type LookupSearch = LookupAdapter['search']
export type LookupResolve = LookupAdapter['resolve']
export type LookupMembership = LookupAdapter['rejects']
export type LookupByLabel = LookupAdapter['byLabel']
