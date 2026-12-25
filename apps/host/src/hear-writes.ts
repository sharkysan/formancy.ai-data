import { isUnknownAction, isUnknownChosen, isUnknownLines, isUnknownWrite } from '@formancy/data-client'
import type { DataClient } from '@formancy/data-client'

/*
 * Every write the page sends, heard in one place (0217): the client that a
 * form's parts are given is this one, so that whichever of them saves,
 * creates, deletes, changes or runs something, the Undo offered for the
 * save before it is no longer offered -- without each of them having to
 * say so, or the next one built having to know.
 */

/** The client's calls that write a record. A view of the person's own (0126) is none: it changes no record, and ends no Undo. */
export const WRITES = [
  'create',
  'update',
  'supersede',
  'save',
  'delete',
  'deleteChosen',
  'updateChosen',
  'runAction',
  'createLines',
] as const satisfies ReadonlyArray<keyof DataClient>

export interface Hears {
  /** A write goes out. */
  sent(): void
  /** It is answered: `done` where the server did it, or where nobody can say whether it did (0031); a refusal did nothing. */
  answered(done: boolean): void
}

type Write = (...given: unknown[]) => Promise<{ ok: boolean }>

const mayBeDone = (outcome: { ok: boolean }): boolean =>
  outcome.ok || isUnknownWrite(outcome) || isUnknownAction(outcome) || isUnknownChosen(outcome) || isUnknownLines(outcome)

/** `client`, which `hears` is told of each write through: the request and its answer are the client's own. */
export function hearWrites(client: DataClient, hears: Hears): DataClient {
  const through =
    (name: (typeof WRITES)[number]): Write =>
    async (...given) => {
      hears.sent()
      let done = false
      try {
        const outcome = await (client[name] as unknown as Write)(...given)
        done = mayBeDone(outcome)
        return outcome
      } finally {
        hears.answered(done)
      }
    }
  return { ...client, ...Object.fromEntries(WRITES.map((name) => [name, through(name)])) }
}
