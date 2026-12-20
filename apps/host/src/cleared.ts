/*
 * An answer the form no longer holds, said cleared by an update (0193).
 *
 * A person's change of an answer a lookup's list reads clears the choice
 * made from that list by taking its key out of the form (formancy.ai
 * 0253), and an update leaves a column it is sent no answer for as it is
 * (0117): the record would keep the old choice, which the server then
 * checks under the new answer (0191) and refuses on a field the form shows
 * empty. So an update sends null for each answer the record held that the
 * form no longer holds. A create and a next version send nothing for it:
 * an answer they are not sent is no answer, which a column's default
 * fills, and a next version takes nothing from the one it follows but its
 * chain's key (0113).
 *
 * One decision, asked by a record's pane (session.ts) and by a together
 * row's forms (save-set.ts), so the two never send a cleared choice apart.
 */

/** Null for each answer `held` holds that `now` no longer does, of those `writes` says the update takes. */
export function clearedSince(
  held: Readonly<Record<string, unknown>>,
  now: Readonly<Record<string, unknown>>,
  writes: (key: string) => boolean,
): Record<string, null> {
  return Object.fromEntries(
    Object.entries(held)
      .filter(([key, value]) => value !== null && value !== undefined && !Object.hasOwn(now, key) && writes(key))
      .map(([key]) => [key, null]),
  )
}
