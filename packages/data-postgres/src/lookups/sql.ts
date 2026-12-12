import { LABEL_IGNORED } from '@formancy/data-core'
import type { LabelQuery, LookupConfig, LookupDisplayType, LookupKeyColumn, LookupQuery, RowFilterTerm } from '@formancy/data-core'
import { op } from '../sql/catalog.js'
import { filterSql } from '../sql/filters.js'
import { quoteIdentifier, quoteTable } from '../sql/identifiers.js'
import { orderBy } from '../sql/order.js'
import { searchSql } from '../sql/search.js'
import { Statement } from '../sql/statement.js'
import type { Param } from '../sql/statement.js'
import { sqlTypeOf } from '../sql/types.js'
import { canonicalText } from '../sql/values.js'

/** A statement ready to run: its text, and the parameters its placeholders name. */
export interface LookupStatement {
  text: string
  params: readonly Param[]
}

/** The alias of the target table in every lookup query. */
const ROW = '"r"'

function column(name: string): string {
  return `${ROW}.${quoteIdentifier(name)}`
}

/**
 * The key columns as canonical text, in key order, then the display columns.
 * The key is read exactly as `rejectedTokens` and `lookupPage` re-encode it:
 * as the row holds it, never as the token spelled it. A display column is
 * read by the record reader too, by its type, and `displayText` in the core
 * spells the label (0028): no session setting reaches it. `to_jsonb`, which
 * this used before, wrote an instant in the session's TimeZone and a float
 * by `extra_float_digits` (C6-pg).
 */
function selectList(config: LookupConfig, withDisplay: boolean): string {
  const keys = config.targetColumns.map((key) => canonicalText(key.type, column(key.name)))
  const display = withDisplay ? config.display.map((entry) => canonicalText(entry.type, column(entry.name))) : []
  return [...keys, ...display].join(', ')
}

/** A lookup query. `where` is never empty: a search excludes NULL keys, and a key query has its keys. */
function assemble(config: LookupConfig, select: string, where: readonly string[], tail = ''): string {
  return [`select ${select}`, `from ${quoteTable(config.target)} as ${ROW}`, `where ${where.join(' and ')}`, tail].filter((part) => part !== '').join('\n')
}

/**
 * One page of a search: the rows inside the filters whose key has no NULL
 * and whose search columns contain the text, in the configured total order,
 * with one row more than the page so `lookupPage` can tell whether there is more.
 */
export function searchStatement(config: LookupConfig, query: LookupQuery, terms: readonly RowFilterTerm[]): LookupStatement {
  const statement = new Statement()
  // No foreign key value can reference a key that holds a NULL.
  const where = [...filterSql(statement, ROW, terms), ...config.targetColumns.map((key) => `${column(key.name)} is not null`)]
  // Matched as a record list matches (sql/search.ts), and ordered as one is ordered (sql/order.ts).
  if (query.search !== '') where.push(searchSql(statement, ROW, config.search, query.search))
  const limit = statement.as(String(query.limit + 1), 'pg_catalog.int8')
  const offset = statement.as(String(query.offset), 'pg_catalog.int8')
  const text = assemble(config, selectList(config, true), where, `order by ${orderBy(ROW, config.sort)}\nlimit ${limit} offset ${offset}`)
  return { text, params: statement.params }
}

/**
 * One key as a row of values, each converted from text to its column's own
 * type, so the comparison can use the key's index. `lookupKeys` has checked
 * that every key has one value per column; a missing one would bind NULL,
 * which matches nothing.
 */
function keyTuple(statement: Statement, columns: readonly LookupKeyColumn[], key: readonly string[]): string {
  return `(${columns.map((keyColumn, index) => statement.as(key[index] ?? null, sqlTypeOf(keyColumn.type))).join(', ')})`
}

/**
 * The rows inside the filters whose key is one of `keys`, which `lookupKeys`
 * has already checked and which therefore has at least one entry: an empty
 * VALUES is a syntax error. With the display columns for `resolve`, without
 * for `rejects`.
 *
 * `= any (values …)` rather than `in (…)`: IN names its `=` without a
 * schema, and this one is pg_catalog's (`sql/catalog.ts`). A row compared
 * with a named `=` is compared column by column with it, and the planner
 * makes the whole a semi-join that probes the key's index once per distinct
 * key (EXPLAIN on PostgreSQL 17). A one-column key is a parenthesised
 * one-column row, which PostgreSQL reads as the value itself, so one
 * spelling serves every key.
 */
export function keysStatement(
  config: LookupConfig,
  keys: readonly (readonly string[])[],
  terms: readonly RowFilterTerm[],
  withDisplay: boolean,
): LookupStatement {
  const statement = new Statement()
  const filters = filterSql(statement, ROW, terms)
  const target = `(${config.targetColumns.map((key) => column(key.name)).join(', ')})`
  const tuples = keys.map((key) => keyTuple(statement, config.targetColumns, key))
  const text = assemble(config, selectList(config, withDisplay), [...filters, `${target} ${op('=')} any (values ${tuples.join(', ')})`])
  return { text, params: statement.params }
}

/**
 * The parameters one statement may bind: what postgres.js sends. A Bind
 * message counts them in a 16-bit integer, up to 65,535, but the driver
 * (3.4.9, `connection.js`'s `toBuffer`) refuses 65,534 or more before it
 * sends anything, so 65,533. A label statement binds each skeleton once,
 * beside the filters, the characters a skeleton leaves out, the rarer of
 * them and its limit (0184).
 */
export const PARAMETER_LIMIT = 65_533

/**
 * The database's encoding, fixed when it was created: a label statement
 * narrows by characters only where it is UTF8 (`createPostgresLookups`).
 */
export const ENCODING_STATEMENT: LookupStatement = { text: `select pg_catalog.current_setting('server_encoding')`, params: [] }

/**
 * LABEL_IGNORED as PostgreSQL can bind it: without U+0000, which no
 * PostgreSQL text holds and no parameter may carry. SQL Server's text may
 * hold it, and its statement leaves it out of a skeleton too.
 */
const IGNORED = LABEL_IGNORED.replace(String.fromCodePoint(0), '')
/** What a value seldom holds of IGNORED, as a regular expression's bracket: every character but the space and the separator's dot. */
const RARE = `[${[...IGNORED].filter((character) => character !== ' ' && character !== String.fromCodePoint(0xb7)).join('')}]`

/**
 * Kinds whose canonical text never holds a character of LABEL_IGNORED:
 * digits, signs, points, hex and dashes. Not a date: outside years 1 to
 * 9999 PostgreSQL's is spelled with its era after a space (`sql/values.ts`),
 * `0044-03-15 BC`, which SQL Server's dates never are.
 */
const PLAIN_KINDS: ReadonlySet<LookupDisplayType['kind']> = new Set(['integer', 'decimal', 'uuid'])

/**
 * Whether a row's skeleton of `columns` is one of `asked` (0184): their
 * values as canonical text, NULL as nothing, run together, with every
 * character of IGNORED taken out by translate(), which drops a character
 * with no counterpart. Under "C", byte for byte, so it compares as code
 * points whatever a column's collation, as data-core does: a
 * nondeterministic collation blind to case and accents is one `Müller`
 * and `MULLER`. Columns that hold no such character are only run
 * together. Otherwise translate() is asked for the space and the dot
 * alone, unless the values hold a rarer one: on 100,000 rows, a
 * translate() of all of IGNORED took about eight times as long as of the
 * two (0184 says how that was measured). Each `= any` reads its expression
 * once.
 *
 * Asked in a UTF8 database alone, where text is code points: a database
 * of another encoding refuses a parameter holding a character it has no
 * byte for (22P05), and SQL_ASCII's reads each byte as a character, so
 * translate() and the bracket would take bytes out of one
 * (`createPostgresLookups`).
 */
function skeletonIn(statement: Statement, columns: ReadonlyArray<{ readonly name: string; readonly type: LookupDisplayType }>, asked: string): string {
  const joined = `pg_catalog.concat(${columns.map((entry) => `(${canonicalText(entry.type, column(entry.name))} collate pg_catalog."C")`).join(', ')})`
  if (columns.every((entry) => PLAIN_KINDS.has(entry.type.kind))) return `(${joined} collate pg_catalog."C") ${op('=')} ${asked}`
  const without = (characters: string): string => `(pg_catalog.translate(${joined}, ${characters}, '') collate pg_catalog."C") ${op('=')} ${asked}`
  return `(${without(statement.text(` ${String.fromCodePoint(0xb7)}`))} or (${joined} ${op('~')} ${statement.text(RARE)} and ${without(statement.text(IGNORED))}))`
}

/**
 * The rows inside the filters, keys present, that could bear one of
 * `query`'s labels: those whose display values' skeleton, or whose key's,
 * is one asked (0184). A superset of the rows bearing them, and data-core
 * decides which one does. Where nothing narrows, every row inside the
 * filters, up to the limit. At most one row past the query's limit, so
 * `labelMatches` can tell it read past; no order, since which rows a
 * statement past its limit read decides nothing.
 */
export function labelStatement(config: LookupConfig, query: LabelQuery, terms: readonly RowFilterTerm[]): LookupStatement {
  const statement = new Statement()
  const where = [...filterSql(statement, ROW, terms), ...config.targetColumns.map((key) => `${column(key.name)} is not null`)]
  if (query.skeletons !== null) {
    const asked = `any (array[${query.skeletons.map((skeleton) => statement.text(skeleton)).join(', ')}])`
    where.push(`(${skeletonIn(statement, config.display, asked)} or ${skeletonIn(statement, config.targetColumns, asked)})`)
  }
  const limit = statement.as(String(query.limit + 1), 'pg_catalog.int8')
  return { text: assemble(config, selectList(config, true), where, `limit ${limit}`), params: statement.params }
}
