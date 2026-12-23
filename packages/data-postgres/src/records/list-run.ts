import type { StatementSignal } from '@formancy/data-core'
import type { Sql } from 'postgres'
import { canceled, runStoppable, untilAborted } from '../sql/cancel.js'
import { run } from '../sql/statement.js'
import type { TextResult } from '../sql/statement.js'
import { recordFailure, sqlState } from './errors.js'
import { untilLost } from './explain.js'
import type { Ran } from './explain.js'
import type { RecordStatement } from './sql.js'

/**
 * How a list's statement runs until its caller gives up (0198).
 *
 * PostgreSQL takes a cancel on a connection of its own, and one that arrives
 * after its statement finished stops whatever that backend runs next (0061).
 * So a list is cancelled only on a client nothing but lists uses, `lists`,
 * where a late cancel can land on another list alone, which runs once more
 * (`runStoppable`). Without one, a list runs on the records' client and is
 * never cancelled there, because what ran next could be a write, which 0015
 * never runs twice: the caller is answered at once all the same, and the
 * statement finishes for nobody.
 */
export interface ListClients {
  readonly records: Sql
  readonly lists: Sql | undefined
}

/** One page's statement: its rows, or the failure its error translates to; thrown only where the caller gave up, as exactly `signal.reason`. */
export function listRows(clients: ListClients, statement: RecordStatement, signal: StatementSignal): Promise<Ran> {
  const { records, lists } = clients
  return ranUntil(signal, () =>
    lists === undefined ? orGivenUp(run(records, statement.text, statement.params), signal) : runStoppable(lists, statement, signal),
  )
}

/**
 * The page asked again behind the table's lock, for a connection whose
 * isolation is not READ COMMITTED (0041), in one transaction: the lock, then
 * the page, neither sent once the caller gave up. Stopped while it waits for
 * the lock, or while it reads, the statement ends, its ROLLBACK follows it on
 * the connection, and the caller, answered already, waits for neither.
 *
 * On the lists' own client a 57014 nobody here asked for is another list's
 * late cancel, and the whole transaction runs once more: a statement alone
 * cannot, in a transaction its failure ended.
 */
export function lockedListRows(clients: ListClients, lock: RecordStatement, statement: RecordStatement, signal: StatementSignal): Promise<Ran> {
  const { records, lists } = clients
  const once = (): Promise<TextResult> =>
    (lists ?? records).begin(async (tx) => {
      // `untilAborted` sends nothing for a signal already aborted, which is what stops the page after a lock granted too late.
      const step = (next: RecordStatement): Promise<TextResult> =>
        untilLost(lists === undefined ? run(tx, next.text, next.params) : untilAborted(tx, next, signal))
      await step(lock)
      return step(statement)
    })
  return ranUntil(signal, async () => {
    try {
      return await orGivenUp(once(), signal)
    } catch (error) {
      if (lists === undefined || signal.aborted || !canceled(error)) throw error
      return orGivenUp(once(), signal)
    }
  })
}

/** What `send` answered, or its failure as a read's -- but the caller's own abort untouched, so a route tells it from the database's by identity. */
async function ranUntil(signal: StatementSignal, send: () => Promise<TextResult>): Promise<Ran> {
  try {
    return { ok: true, result: await send() }
  } catch (error) {
    if (signal.aborted && error === signal.reason) throw error
    return { ok: false, failure: recordFailure(error, 'read'), state: sqlState(error) }
  }
}

/** `answer`, or `signal.reason` the moment the signal aborts; what `answer` then comes to is nobody's. */
function orGivenUp<T>(answer: Promise<T>, signal: StatementSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const givenUp = (): void => reject(signal.reason)
    const settled = (): void => signal.removeEventListener('abort', givenUp)
    answer.then(
      (value) => {
        settled()
        resolve(value)
      },
      (error: unknown) => {
        settled()
        reject(error)
      },
    )
    signal.addEventListener('abort', givenUp, { once: true })
  })
}
