/*
 * What a save stored, taken into a form somebody may have typed into since
 * (0029, 0217): each answer still as it was sent is what is stored now, in
 * the stored spelling, and one changed since stays. One rule, asked of a
 * save's own answer and of an Undo's (session.ts), so that neither ever
 * writes over what a person is typing.
 */

type Answers = Readonly<Record<string, unknown>>

/** Whether two answers are the same value: answers are JSON, so their JSON is. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export interface Taken {
  /** What the record now holds, as the form would show it: what was sent, in the stored spelling where the server says one. */
  held: Record<string, unknown>
  /**
   * What the form is to hold, every answer of it, or null where it holds
   * that already: written in one write, since a write of an answer a
   * lookup's list reads clears the choice it narrows unless the same write
   * holds that choice too (formancy.ai 0253) -- so the region in its stored
   * spelling written alone would clear the town the record holds (0193).
   */
  write: Record<string, unknown> | null
  /** Whether an answer was changed since it was sent, and stays. */
  newer: boolean
}

/** `stored` taken into a form that holds `now` and was sent as `sent`, of the fields it has. */
export function storedInto(now: Answers, sent: Answers, stored: Answers, has: (key: string) => boolean): Taken {
  const answered = Object.entries(stored).filter(([key]) => has(key))
  const fresh = answered.filter(([key]) => same(now[key], sent[key]))
  return {
    held: { ...sent, ...Object.fromEntries(answered) },
    write: fresh.some(([key, value]) => !same(now[key], value)) ? { ...now, ...Object.fromEntries(fresh) } : null,
    newer: fresh.length < answered.length,
  }
}
