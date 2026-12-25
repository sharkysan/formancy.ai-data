import type { SaveBody, SaveChange } from '@formancy/data-client'
import type { ChildRows, HeldRow } from './save-set.js'
import { answersBack } from './take-back.js'
import type { Stored, TakenChange, TakenRows } from './with-rows.js'

/*
 * The rows saved with a record (0155) when that save is taken back (0217):
 * what an Undo sends for them, and what its answer does to the rows the
 * page holds. A row changed goes back as a record does (take-back.ts), in
 * the same one save; a row added or deleted cannot, since a row deleted is
 * a new row when it is created again, and then nothing of the save does.
 * Kept out of save-set.ts, whose rows these are, as what changes when what
 * can be taken back does.
 */

const rowIn = (child: ChildRows | undefined, key: string): HeldRow | undefined => child?.rows.find((row) => row.key === key)

/** A row's update that puts it back. */
type UpdateBack = Extract<SaveChange, { update: unknown }>

/** Each child's changes as a save stored them, in the order sent. */
const changesIn = (stored: Stored, { form, field }: { form: string; field: string }): Stored['rows'][number]['changes'] =>
  stored.rows.find((each) => each.form === form && each.field === field)?.changes ?? []

/** The update that puts one row back, or null: it was added or deleted, something of it cannot go back, or it was typed into while the save was out and is a draft since. */
function rowBack(
  child: ChildRows,
  was: TakenChange['was'],
  row: HeldRow | undefined,
  stored: Stored['rows'][number]['changes'][number] | undefined,
): UpdateBack | null {
  if (was === undefined || was === null || row === undefined || row.drafts !== null || stored === undefined || !('row' in stored)) return null
  const { record, version, answers } = stored.row
  // No list of what an update of the row takes is no answer to what may go back.
  if (record === null || version === null || child.form.definition.writable.update === null) return null
  const back = answersBack(child.form.definition, was.answers, answers)
  return typeof back === 'string' ? null : { update: { record, version, answers: back } }
}

/** What puts back the rows `stored` holds of what was `taken`, by child, none for a row stored as it was: null where one of them cannot go back. */
export function rowsBack(children: ReadonlyMap<string, ChildRows>, taken: TakenRows, stored: Stored): SaveBody['rows'] | null {
  const back: SaveBody['rows'] = []
  for (const { child: key, changes } of taken.sent) {
    const child = children.get(key)
    if (child === undefined) return null
    const { form, field } = child.form.child
    const answered = changesIn(stored, { form, field })
    const updates = changes.map((change, index) => rowBack(child, change.was, rowIn(child, change.row), answered[index]))
    if (updates.includes(null)) return null
    const moved = updates.filter((each) => each !== null && Object.keys(each.update.answers).length > 0) as UpdateBack[]
    if (moved.length > 0) back.push({ form, field, changes: moved })
  }
  return back
}

/**
 * The rows an Undo `sent`, as it `stored` them, taken into the rows the page
 * holds: each still at the version it was sent at, and no other -- another
 * record's rows, or rows listed again since, are not these. A row being
 * typed into takes them by the rule a form does (session.ts), its typing
 * and its mark staying.
 */
export function rowsRestored(children: ReadonlyMap<string, ChildRows>, sent: SaveBody['rows'], stored: Stored): void {
  for (const { form, field, changes } of sent) {
    const child = [...children.values()].find((each) => each.form.child.form === form && each.form.child.field === field)
    const answered = changesIn(stored, { form, field })
    changes.forEach((change, index) => {
      const answer = answered[index]
      if (!('update' in change) || answer === undefined || !('row' in answer)) return
      const row = rowIn(child, change.update.record)
      if (row === undefined || row.version !== change.update.version) return
      row.stored = answer.row
      row.version = answer.row.version
      if (row.drafts?.[0]?.changed() === true) for (const draft of row.drafts) draft.restored(answer.row)
      else row.drafts = null
    })
  }
}
