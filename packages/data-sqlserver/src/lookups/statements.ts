import { LABEL_IGNORED } from '@formancy/data-core'
import type { LabelQuery, LookupConfig, LookupDisplayType, LookupQuery, RowFilterTerm } from '@formancy/data-core'
import mssql from 'mssql'
import { orderBy } from '../sql/order.js'
import { quoteName, quoteTable } from '../sql/quote.js'
import { searchPredicate } from '../sql/search.js'
import { Parameters } from '../sql/statement.js'
import type { Statement } from '../sql/statement.js'
import { filterPredicate } from '../sql/filters.js'
import { bindValue, canonicalText } from '../sql/values.js'

/**
 * The parameters one statement may bind. SQL Server's message says "a maximum
 * of 2100 parameters", and a request with 2099 is refused with 8003: the
 * driver sends every parameterised statement through `sp_executesql`, whose
 * own `@stmt` and `@params` are two of the 2100. Measured against SQL Server
 * 2022 through `tedious` on 2026-10-09; the lookup suite holds the edge.
 */
export const PARAMETER_LIMIT = 2098

/** The table, under one alias every column is qualified with, so a column called `v` or `k0` cannot be mistaken for the key list's. */
const TARGET = '[target]'

function column(name: string): string {
  return `${TARGET}.${quoteName(name)}`
}

/** The key, each column as the canonical text a token is made of: `[k0]`, `[k1]`, … */
function keySelect(config: LookupConfig): string[] {
  return config.targetColumns.map((key, index) => `${canonicalText(key.type, column(key.name))} as [k${String(index)}]`)
}

/**
 * The display columns, `[d0]`, `[d1]`, …, read as a record read reads them:
 * the canonical text of each, by the type the configuration carries, which
 * `fromCanonicalText` decodes and `displayText` spells (0028). Not SQL
 * Server's own style 126, which spelled a bit `1`, a uuid in upper case, a
 * float in scientific notation and an instant in its stored offset (C6).
 */
function displaySelect(config: LookupConfig): string[] {
  return config.display.map((display, index) => `${canonicalText(display.type, column(display.name))} as [d${String(index)}]`)
}

/** A row whose key holds a NULL cannot be referenced by any foreign key value, so it is never offered. */
function keysPresent(config: LookupConfig): string[] {
  return config.targetColumns.map((key) => `${column(key.name)} is not null`)
}

/**
 * The actor's trusted filters, in the same WHERE as everything else: a row
 * outside them does not exist for this call. Each compares exactly (0028).
 */
function filtered(parameters: Parameters, terms: readonly RowFilterTerm[]): string[] {
  return terms.map((term) => filterPredicate(parameters, column(term.column), term))
}

/**
 * One page: up to `limit + 1` rows, so `lookupPage` can tell whether there is
 * more without a COUNT. The search is one parameter, matched against each
 * search column with LIKE.
 */
export function pageStatement(config: LookupConfig, query: LookupQuery, terms: readonly RowFilterTerm[]): Statement {
  const parameters = new Parameters()
  const where = [...keysPresent(config), ...filtered(parameters, terms)]
  // Matched as a record list matches (sql/search.ts), and ordered as one is ordered (sql/order.ts).
  if (query.search !== '') {
    if (config.search.length === 0) throw new Error(`${config.source} has no searchable column`)
    where.push(searchPredicate(parameters, TARGET, config.search, query.search))
  }
  const offset = parameters.add(mssql.BigInt, query.offset)
  const fetch = parameters.add(mssql.Int, query.limit + 1)
  return parameters.statement(
    `select ${[...keySelect(config), ...displaySelect(config)].join(', ')} from ${quoteTable(config.target)} as ${TARGET}
    where ${where.join(' and ')}
    order by ${orderBy(TARGET, config.sort)}
    offset ${offset} rows fetch next ${fetch} rows only`,
  )
}

/**
 * The rows, under the filters, whose key is one of `keys`. The keys travel as
 * a table value constructor joined by EXISTS, so a composite key is compared
 * column by column, each value converted to its key column's type, and a row
 * is returned at most once however many keys the database finds equal to it.
 */
export function keysStatement(config: LookupConfig, keys: readonly (readonly string[])[], terms: readonly RowFilterTerm[], withDisplay: boolean): Statement {
  const parameters = new Parameters()
  const where = filtered(parameters, terms)
  const rows = keys.map((key) => `(${config.targetColumns.map((target, index) => bindValue(parameters, target.type, key[index] ?? null)).join(', ')})`)
  const names = config.targetColumns.map((_, index) => `[k${String(index)}]`)
  const matches = config.targetColumns.map((target, index) => `${column(target.name)} = [v].[k${String(index)}]`)
  where.push(`exists (select 1 from (values ${rows.join(', ')}) as [v] (${names.join(', ')}) where ${matches.join(' and ')})`)
  const select = withDisplay ? [...keySelect(config), ...displaySelect(config)] : keySelect(config)
  return parameters.statement(`select ${select.join(', ')} from ${quoteTable(config.target)} as ${TARGET} where ${where.join(' and ')}`)
}

/**
 * The keys in groups that each fit one statement: every key binds one
 * parameter per key column, and the filters bind theirs in every group.
 * Splitting makes resolve and rejects several reads rather than one, so a row
 * changed between two of them is seen as it was when its own group ran.
 */
export function keyGroups(config: LookupConfig, keys: readonly (readonly string[])[], filterCount: number): (readonly string[])[][] {
  const size = Math.floor((PARAMETER_LIMIT - filterCount) / config.targetColumns.length)
  if (size < 1) throw new Error(`${config.source}: ${String(filterCount)} filters leave no parameter for a key`)
  const groups: (readonly string[])[][] = []
  for (let start = 0; start < keys.length; start += size) groups.push(keys.slice(start, start + size))
  return groups
}

/** Kinds whose canonical text never holds a character of LABEL_IGNORED: digits, signs, points, hex and dashes. */
const PLAIN_KINDS: ReadonlySet<LookupDisplayType['kind']> = new Set(['integer', 'decimal', 'uuid', 'date'])

/**
 * The most UTF-16 code units a column's canonical text holds (`canonicalText`),
 * or Infinity where its type sets no bound. A text's length bounds its code
 * units in each unit SQL Server counts: nvarchar's are code units, and a
 * varchar's byte is at most one.
 */
function widthOf(type: LookupDisplayType): number {
  switch (type.kind) {
    case 'text':
      return type.maxLength ?? Infinity
    case 'integer':
      return 20
    case 'decimal':
      return 50
    case 'uuid':
      return 36
    case 'date':
      return 10
    default:
      return Infinity
  }
}

/**
 * The characters of LABEL_IGNORED but the space and the separator's dot,
 * the ones a value seldom holds, as a LIKE pattern for any of them: a
 * bracket of code point ranges, which LIKE matched under a binary
 * collation in a quarter of the time it took over the characters one by
 * one (0184 says how that was measured).
 */
const RARE: string = (() => {
  const points = [...LABEL_IGNORED].map((character) => character.codePointAt(0) as number).filter((point) => point !== 0x20 && point !== 0xb7)
  const ranges: string[] = []
  for (let first = 0; first < points.length;) {
    let last = first
    while (last + 1 < points.length && (points[last + 1] as number) === (points[last] as number) + 1) last += 1
    const from = String.fromCodePoint(points[first] as number)
    ranges.push(last === first ? from : `${from}-${String.fromCodePoint(points[last] as number)}`)
    first = last + 1
  }
  return `%[${ranges.join('')}]%`
})()

/**
 * A row's skeleton of `columns` (0184): their values as canonical text,
 * NULL as nothing, run together, every character of `ignored` turned into
 * a space by TRANSLATE and every space then taken out -- TRANSLATE replaces
 * a character with another and never drops one, as PostgreSQL's
 * translate() does -- or, where they hold none of RARE, the space and the
 * dot taken out by REPLACE: on 100,000 rows, the two together took under
 * half as long as TRANSLATE alone. Columns that hold no such character
 * are only run together. Each value as nvarchar under a binary collation, so the
 * skeleton compares as code points whatever a column's collation, as
 * data-core's does: under `Latin1_General_100_CI_AI`, `Müller` and
 * `MULLER` are one. As nvarchar(4000) where the values cannot be longer
 * together, since TRANSLATE over nvarchar(max) took half as long again on
 * 100,000 rows (0184 says how that was measured); cast first, so a
 * varchar's code page is read as the column's collation says before the
 * collation changes; `N''` first, since CONCAT takes no fewer than two
 * values.
 *
 * PostgreSQL's statement makes the same choice with a regular expression
 * of the rarer characters, which SQL Server 2019 and 2022 do not have.
 */
function skeletonSql(
  columns: ReadonlyArray<{ readonly name: string; readonly type: LookupDisplayType }>,
  ignored: () => readonly [string, string, string],
): string {
  const width = columns.reduce((sum, entry) => sum + widthOf(entry.type), 0) <= 4000 ? '4000' : 'max'
  const values = columns.map((entry) => `cast(${canonicalText(entry.type, column(entry.name))} as nvarchar(${width})) collate Latin1_General_100_BIN2`)
  const joined = `concat(N'', ${values.join(', ')})`
  if (columns.every((entry) => PLAIN_KINDS.has(entry.type.kind))) return joined
  const [characters, spaces, rare] = ignored()
  return `(case when ${joined} like ${rare} then replace(translate(${joined}, ${characters}, ${spaces}), N' ', N'') else replace(replace(${joined}, N' ', N''), nchar(183), N'') end)`
}

/**
 * The rows under the filters, keys present, that could bear one of
 * `query`'s labels: those whose display values' skeleton, or whose key's,
 * is one asked (0184). A superset of the rows bearing them, and data-core
 * decides which one does.
 *
 * Each row's two skeletons are made once, by CROSS APPLY, and joined to
 * the skeletons asked: compared with an IN list instead, SQL Server made
 * a row's skeleton again for every skeleton in the list, and fifty labels
 * over 100,000 rows took 25 to 44 seconds (0184 says how that was
 * measured). DISTINCT, since a row both of whose
 * skeletons are asked is joined twice. Each skeleton is bound once, and
 * `labelQuery` asks for none past what PARAMETER_LIMIT leaves beside the
 * filters, the three sets of characters and the TOP: then nothing narrows, and
 * the statement reads the rows under the filters. At most one row past the
 * query's limit, in no order: a statement that read past it decides
 * nothing by which rows it read.
 */
export function labelStatement(config: LookupConfig, query: LabelQuery, terms: readonly RowFilterTerm[]): Statement {
  const parameters = new Parameters()
  const where = [...keysPresent(config), ...filtered(parameters, terms)]
  const select = [...keySelect(config), ...displaySelect(config)].join(', ')
  let from = `${quoteTable(config.target)} as ${TARGET}`
  if (query.skeletons !== null) {
    let bound: readonly [string, string, string] | undefined
    const ignored = (): readonly [string, string, string] =>
      (bound ??= [
        parameters.add(mssql.NVarChar(mssql.MAX), LABEL_IGNORED),
        parameters.add(mssql.NVarChar(mssql.MAX), ' '.repeat(LABEL_IGNORED.length)),
        parameters.add(mssql.NVarChar(mssql.MAX), RARE),
      ])
    const skeletons = [skeletonSql(config.display, ignored), skeletonSql(config.targetColumns, ignored)]
    const asked = query.skeletons.map((skeleton) => `(${parameters.add(mssql.NVarChar(mssql.MAX), skeleton)})`).join(', ')
    from += ` cross apply (values ${skeletons.map((skeleton) => `(${skeleton})`).join(', ')}) as [skeleton] ([text])`
    from += ` inner join (values ${asked}) as [asked] ([text]) on [asked].[text] = [skeleton].[text] collate Latin1_General_100_BIN2`
  }
  const top = parameters.add(mssql.Int, query.limit + 1)
  const distinct = query.skeletons === null ? '' : 'distinct '
  return parameters.statement(`select ${distinct}top (${top}) ${select} from ${from} where ${where.join(' and ')}`)
}
