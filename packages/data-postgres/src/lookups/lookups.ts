import { labelMatches, labelQuery, lookupKeys, lookupPage, rejectedTokens, resolvedRows, rowFilterTerms } from '@formancy/data-core'
import type { FoundRow, LookupAdapter, LookupConfig, LookupSignal } from '@formancy/data-core'
import type { Sql } from 'postgres'
import { runStoppable, stopIfAborted } from '../sql/cancel.js'
import type { TextRow } from '../sql/statement.js'
import { decodeCanonical } from '../sql/values.js'
import { ENCODING_STATEMENT, keysStatement, labelStatement, PARAMETER_LIMIT, searchStatement } from './sql.js'

/**
 * The rows a lookup query returned: the key as canonical text, and each
 * display value decoded by its column's type, as a record read decodes it,
 * for `displayText` to spell (0028).
 *
 * A key column is never NULL here — searches exclude such rows, and an `IN`
 * never matches one — but a NULL that arrived anyway is kept as one, and
 * `lookupPage` counts it as a row that cannot be offered rather than this
 * inventing a value for it.
 */
function foundRows(config: LookupConfig, rows: readonly TextRow[]): FoundRow[] {
  const width = config.targetColumns.length
  return rows.map((row) => ({
    key: row.slice(0, width) as string[],
    display: config.display.map((column, index) => decodeCanonical(column.type, row[width + index] ?? null)),
  }))
}

/**
 * The lookup half of the operations port on PostgreSQL (0012, 0016).
 *
 * Each method reads the actor's filters with `rowFilterTerms` before
 * anything else, so filters that say nothing throw before the database is
 * asked, and applies them in the same statement as everything else. Which
 * tokens are asked about, how a page knows there is more, how a label is
 * spelled and membership are the core's helpers, so this adapter decides
 * none of them.
 *
 * A database error is thrown, not answered: formancy refuses a submission
 * whose membership check throws (formancy.ai 0022), and a search that throws
 * shows the person an error rather than an empty list.
 *
 * Each statement stops when the caller's signal aborts (0061,
 * `sql/cancel.ts`): the method rejects with the signal's reason at once, and
 * PostgreSQL is sent a cancel request for the statement. So `sql` must be a client no record
 * statement uses. PostgreSQL stops whatever a backend runs when a cancel
 * arrives, and one that arrives after its own statement finished stops the
 * next statement there: on the lookups' own client that is another lookup,
 * which runs once more, and never a record read or write, which 0015 never
 * runs twice. The server opens that client in its `drivers.ts`.
 *
 * `byLabel` narrows by characters in a UTF8 database alone (0184): in
 * one of another encoding (0026) it reads the rows under the filters, up
 * to its bound, and data-core decides among them. The encoding is read
 * once, by the first label statement that would narrow, under its
 * signal: it is fixed when the database is created, and `sql` is one
 * database's client.
 */
export function createPostgresLookups(sql: Sql): LookupAdapter {
  let unicode: boolean | undefined
  const isUnicode = async (signal: LookupSignal): Promise<boolean> =>
    (unicode ??= (await runStoppable(sql, ENCODING_STATEMENT, signal)).rows[0]?.[0] === 'UTF8')
  return {
    async search(config, query, filters, signal) {
      stopIfAborted(signal)
      const statement = searchStatement(config, query, rowFilterTerms(filters))
      const result = await runStoppable(sql, statement, signal)
      return lookupPage(config, foundRows(config, result.rows), query.limit)
    },

    async resolve(config, tokens, filters, signal) {
      stopIfAborted(signal)
      const terms = rowFilterTerms(filters)
      const keys = lookupKeys(config, tokens)
      if (keys.length === 0) return []
      const statement = keysStatement(config, keys, terms, true)
      const result = await runStoppable(sql, statement, signal)
      return resolvedRows(config, tokens, foundRows(config, result.rows))
    },

    async rejects(config, tokens, filters, signal) {
      stopIfAborted(signal)
      const terms = rowFilterTerms(filters)
      const keys = lookupKeys(config, tokens)
      if (keys.length === 0) return rejectedTokens(tokens, [])
      const statement = keysStatement(config, keys, terms, false)
      const result = await runStoppable(sql, statement, signal)
      return rejectedTokens(
        tokens,
        foundRows(config, result.rows).map((row) => row.key),
      )
    },

    async byLabel(config, labels, filters, signal) {
      stopIfAborted(signal)
      const terms = rowFilterTerms(filters)
      // Each skeleton bound once, beside the filters, the limit and at most three sets of characters for each of the display and the key.
      const asked = labelQuery(config, labels, PARAMETER_LIMIT - terms.length - 7)
      if (asked.labels.length === 0) return labelMatches(config, labels, asked, [])
      const query = asked.skeletons === null || (await isUnicode(signal)) ? asked : { ...asked, skeletons: null }
      const result = await runStoppable(sql, labelStatement(config, query, terms), signal)
      return labelMatches(config, labels, query, foundRows(config, result.rows))
    },
  }
}
