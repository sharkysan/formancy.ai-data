import { optionsStatus } from '@formancy/core/words'
import type { FormText } from '@formancy/core/words'
import type { RemoteCompleteness, RemoteOption } from '@formancy/spec'
import type { EditKey } from './cell-editors.js'
import { t } from './say.js'

/*
 * A lookup edited in its cell of the Records grid (0181), decided once
 * here and asked by the cell's combobox (lookup-editor.tsx): the form's
 * typeahead, as @formancy/react 0.14.0 draws it, applied to a cell, with
 * 0179's keys for leaving it. Framework-neutral, so a test reads the whole
 * decision without a grid or a server.
 *
 * - **The list is the form's.** The same source (the session's
 *   `lookupSources`), the same page with "more" and the rows withheld, said
 *   in the same words (formancy's `optionsStatus`), the stored answer listed
 *   first where the page does not hold it.
 * - **The keys.** The arrows open the list on the stored answer and move the
 *   active option; Home, End, Page Up and Page Down are the list's while it
 *   shows options and the box's caret keys while it does not; Enter picks
 *   the active option and keeps the edit, as the form's typeahead keeps its
 *   field, or, with no list shown, is the row's Enter (0179); Escape closes
 *   the list and drops what was typed first, and then is the row's; Tab and
 *   Shift+Tab are always the row's, taking the option the person moved to.
 * - **Only an option picked is an answer**, as in the form's typeahead:
 *   leaving a box emptied clears it, and text that names no option is never
 *   written -- the cell keeps its answer and the grid's line says why, in
 *   the form's words.
 */

/** What a lookup's cell holds of a person's typing: the query typed since the list last closed -- null where the box shows the stored answer's label -- whether the list was asked open, and the option moved to with the keys. */
export interface Typing {
  query: string | null
  open: boolean
  active: string | null
}

/** Nothing typed, the list closed: the cell as its edit begins, and after a pick. */
export const AT_REST: Typing = { query: null, open: false, active: null }

/** Text typed into the box: the list opened over it, nothing active, as the form's typeahead does. */
export const typed = (query: string): Typing => ({ query, open: true, active: null })

/** What leaving the cell writes into the record's engine: the option picked, nothing, no answer, or nothing and the line saying why. */
export type Leaving = { kind: 'pick'; value: string } | { kind: 'keep' } | { kind: 'clear' } | { kind: 'refused' }

/** What a key in a lookup's cell does: the list's (`typing` its state after), the box's own, a pick that keeps the edit, or a key handed to the page (use-grid-edit.ts) and what leaving writes first. */
export type Keyed =
  { kind: 'list'; typing: Typing } | { kind: 'input' } | { kind: 'pick'; value: string; typing: Typing } | { kind: 'hand'; key: EditKey; leaving: Leaving }

/** How far Page Up and Page Down move the active option. */
const PAGE = 10

/** Whether the list is drawn: asked open, with an option to show. */
const expanded = (typing: Typing, values: readonly string[]): boolean => typing.open && values.length > 0

/** What leaving writes: the option moved to where the list shows it, else nothing typed kept, a box emptied cleared, and other text refused. */
export function leavingWith(typing: Typing, values: readonly string[]): Leaving {
  if (expanded(typing, values) && typing.active !== null && values.includes(typing.active)) return { kind: 'pick', value: typing.active }
  if (typing.query === null) return { kind: 'keep' }
  return typing.query.trim() === '' ? { kind: 'clear' } : { kind: 'refused' }
}

/** The active option moved `by` within `values`, from none where nothing is active: never past either end. */
function moved(typing: Typing, values: readonly string[], by: number): Typing {
  const at = typing.active === null ? -1 : values.indexOf(typing.active)
  const from = at === -1 ? (by > 0 ? -1 : values.length) : at
  return { ...typing, active: values[Math.min(Math.max(from + by, 0), values.length - 1)] ?? null }
}

/** What `key` does in a lookup's cell holding `typing`, over the options shown `values`, the stored answer being `chosen`. */
export function keyed(typing: Typing, { key, shift = false }: { key: string; shift?: boolean }, values: readonly string[], chosen: string | null): Keyed {
  const shown = expanded(typing, values)
  switch (key) {
    case 'ArrowDown':
    case 'ArrowUp': {
      const down = key === 'ArrowDown'
      if (!typing.open) {
        const from = chosen !== null && values.includes(chosen) ? chosen : ((down ? values[0] : values.at(-1)) ?? null)
        return { kind: 'list', typing: { ...typing, open: true, active: from } }
      }
      return { kind: 'list', typing: moved(typing, values, down ? 1 : -1) }
    }
    case 'Home':
    case 'End':
      return shown ? { kind: 'list', typing: { ...typing, active: (key === 'Home' ? values[0] : values.at(-1)) ?? null } } : { kind: 'input' }
    case 'PageDown':
    case 'PageUp':
      return shown ? { kind: 'list', typing: moved(typing, values, key === 'PageDown' ? PAGE : -PAGE) } : { kind: 'input' }
    case 'Enter':
      if (shown && typing.active !== null && values.includes(typing.active)) return { kind: 'pick', value: typing.active, typing: AT_REST }
      if (shown) return { kind: 'list', typing: { ...typing, open: false, active: null } }
      return { kind: 'hand', key: 'end', leaving: leavingWith(typing, values) }
    case 'Escape':
      if (typing.open || typing.query !== null) return { kind: 'list', typing: AT_REST }
      return { kind: 'hand', key: 'cancel', leaving: { kind: 'keep' } }
    case 'Tab':
      return { kind: 'hand', key: shift ? 'back' : 'next', leaving: leavingWith(typing, values) }
    default:
      return { kind: 'input' }
  }
}

/** The options a cell's list shows: the stored answer first where the page does not hold it, then the page -- as the form's typeahead lists them. */
export function shownOptions(stored: RemoteOption | null, rows: readonly RemoteOption[]): RemoteOption[] {
  return stored === null || rows.some((row) => row.value === stored.value) ? [...rows] : [stored, ...rows]
}

/** What the list's status says: the form's typeahead's sentence, or that nothing matches -- and nothing of a failure, which the grid's line says once. */
export function statusOf(
  text: FormText,
  {
    open,
    busy,
    failed,
    query,
    shown,
    completeness,
  }: { open: boolean; busy: boolean; failed: boolean; query: string; shown: number; completeness: RemoteCompleteness },
): string {
  if (failed) return ''
  const said = optionsStatus(text, { control: 'typeahead', open, disabled: false, failed: false, busy, needs: 0, query, completeness })
  if (said !== '') return said
  return open && shown === 0 && !busy ? text('options.noMatch') : ''
}

/** What the grid's line says of text that names no option, left in the cell: the answer kept, in the form's words for it. */
export const refusedSaid = (label: string, text: FormText): string => `${t('{field} keeps its answer.', { field: label })} ${text('error.option')}`

/** What the grid's line says of a search that could not be answered -- refused, past its deadline, or lost on the way: the form's words. */
export const failedSaid = (label: string, text: FormText): string => t('{field}: {said}', { field: label, said: text('options.failed') })

/**
 * Which side of its cell the list hangs on, and how tall it may be: below
 * where the list it wants fits there or below has the more room, above
 * otherwise, never taller than the room on its side. `below` and `above`
 * are the room between the cell and the edge of what the page shows of it.
 */
export function sideOf({ below, above, wanted }: { below: number; above: number; wanted: number }): { side: 'below' | 'above'; room: number } {
  if (below >= wanted || below >= above) return { side: 'below', room: Math.min(wanted, below) }
  return { side: 'above', room: Math.min(wanted, above) }
}
