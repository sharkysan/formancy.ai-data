import type { Said } from './leave.js'
import type { ChildRows, HeldRow } from './save-set.js'
import { listed, t, tCount, tSaid } from './say.js'
import type { Text } from './say.js'

/*
 * What a together child's rows are said as (0155) -- in the grid's column
 * of each row's change, on the tab's line, in the guard's notice, after a
 * save and for a bound a save would break -- derived from the rows the
 * page holds (save-set.ts), never typed per state.
 */

/** What this person may do with a child's rows here: in a save that creates the record, or one over it as saved. */
export function mayOf(child: ChildRows): { create: boolean; update: boolean; delete: boolean; over: boolean } {
  const { together } = child.form.child
  const listedRows = child.rows.filter((row) => row.ref === null).length
  // A record already holding more rows than the form allows shows them read only (0155).
  const over = child.listing.kind === 'listed' && listedRows > together.max
  if (over) return { create: false, update: false, delete: false, over }
  return child.parent === 'new' ? { create: together.created.create, update: false, delete: false, over } : { ...together.saved, over }
}

/** The changes a child's rows hold now. */
export function countsOf(child: ChildRows): { held: number; added: number; changed: number; deleted: number } {
  let held = 0
  let added = 0
  let changed = 0
  let deleted = 0
  for (const row of child.rows) {
    if (row.removed) deleted += row.stored === null ? 0 : 1
    else if (row.moved !== 'gone') held += 1
    if (row.removed) continue
    if (row.ref !== null) added += 1
    else if (row.drafts?.[0]?.changed() === true) changed += 1
  }
  return { held, added, changed, deleted }
}

/** A row's change, in words: what the grid's column says. */
export function markOf(row: HeldRow): string {
  if (row.removed) return t('To be deleted')
  if (row.ref !== null) return t('New')
  if (row.moved !== null) return t('Changed by someone else')
  return row.drafts?.[0]?.changed() === true ? t('Changed') : ''
}

/**
 * "2 Order line rows added, 1 changed and 1 to be deleted": a child's
 * changes, or null where it holds none. `stored`: a save has made them, so
 * what was to be deleted is said as deleted.
 */
function changesSaid(title: string, { added, changed, deleted }: ReturnType<typeof countsOf>, stored = false): string | null {
  const said: string[] = []
  // The first of them names the rows; what comes after it is counted alone.
  if (added > 0) said.push(tCount(added, '{n} {title} row added', '{n} {title} rows added', { title }))
  if (changed > 0) {
    said.push(said.length > 0 ? t('{n} changed', { n: changed }) : tCount(changed, '{n} {title} row changed', '{n} {title} rows changed', { title }))
  }
  if (deleted > 0 && said.length > 0) said.push(stored ? t('{n} deleted', { n: deleted }) : t('{n} to be deleted', { n: deleted }))
  else if (deleted > 0) {
    said.push(
      stored
        ? tCount(deleted, '{n} {title} row deleted', '{n} {title} rows deleted', { title })
        : tCount(deleted, '{n} {title} row to be deleted', '{n} {title} rows to be deleted', { title }),
    )
  }
  return said.length === 0 ? null : listed(said)
}

/** What a save stored of one child's rows. */
export interface StoredRows {
  title: string
  counts: ReturnType<typeof countsOf>
}

/** What a save of the record and its rows says once it is stored: "Saved the Order: 2 Order line rows added and 1 changed." */
export function savedSaid(parentNoun: string, stored: readonly StoredRows[]): string {
  const changes = stored.flatMap(({ title, counts }) => changesSaid(title, counts, true) ?? [])
  return changes.length === 0
    ? t('Saved the {parent}.', { parent: parentNoun })
    : t('Saved the {parent}: {changes}.', { parent: parentNoun, changes: listed(changes) })
}

/**
 * What a save that created the record with its rows says, which are all new:
 * "Created record 7 with 2 Order line rows." `record` is the record's key,
 * or null where no token addresses it.
 */
export function createdSaid(record: string | null, stored: readonly StoredRows[]): string {
  const made = stored.filter(({ counts }) => counts.added > 0)
  if (made.length === 0) return record === null ? t('Created.') : t('Created record {record}.', { record })
  const rows = listed(made.map(({ title, counts }) => tCount(counts.added, '{n} {title} row', '{n} {title} rows', { title })))
  return record === null ? t('Created with {rows}.', { rows }) : t('Created record {record} with {rows}.', { record, rows })
}

/** What the guard calls the record while its rows hold changes: "Order 7 with 2 Order line rows added and 1 to be deleted" (0047). */
export function pendingName(heading: Said, child: ChildRows): Said {
  const changes = changesSaid(child.form.menu.title, countsOf(child))
  return changes === null ? heading : tSaid('{record} with {changes}', { record: heading, changes })
}

/** How many rows a record holds, and what that keeps a person from here, by the controls that are not there for it. */
const HOLDS = {
  '': 'each {parent} holds {amount}.',
  '+add': 'each {parent} holds {amount}, so none can be added.',
  '+remove': 'each {parent} holds {amount}, so none can be removed.',
  '+restore': 'each {parent} holds {amount}, so none can be restored.',
  '+add+remove': 'each {parent} holds {amount}, so none can be added or removed.',
  '+add+restore': 'each {parent} holds {amount}, so none can be added or restored.',
  '+remove+restore': 'each {parent} holds {amount}, so none can be removed or restored.',
  '+add+remove+restore': 'each {parent} holds {amount}, so none can be added or removed or restored.',
} as const satisfies Readonly<Record<string, Text>>

/** What this person may not do with the rows of a child here, or null where they may do all of it. */
function deniedSaid(may: ReturnType<typeof mayOf>, removesSaved: boolean): string | null {
  if (!may.create && !may.update && !may.delete) return t('You may only read them here.')
  if (!may.create) return removesSaved ? t('You may not add them here.') : t('You may not add or remove them here.')
  return removesSaved ? null : t('You may not remove saved rows here.')
}

/**
 * The tab's line: how many rows, the bound, why a control is not there,
 * the changes held and where they are saved. "3 Order line rows; each
 * Order holds 1 to 3, so none can be added. 1 changed. Saved with the
 * Order." Why a Remove is not there is said by the rule that draws it
 * (together.tsx): a new row is taken off the page by whoever may add one,
 * a saved one deleted by whoever may delete, Undo remove is absent at the
 * maximum, and a row in the save still out is removed once it is answered
 * (`sending`).
 */
export function tabLine(child: ChildRows, parentNoun: string, sending: (row: HeldRow) => boolean = () => false): string {
  const title = child.form.menu.title
  if (child.listing.kind === 'asking') return t('Loading {title} rows.', { title })
  if (child.listing.kind === 'refused') return child.listing.message
  const { min, max } = child.form.child.together
  const counts = countsOf(child)
  const { held } = counts
  const may = mayOf(child)
  if (may.over) {
    return tCount(
      held,
      '{n} {title} row: more than each {parent} holds through this form, at most {max}, so they are read only here.',
      '{n} {title} rows: more than each {parent} holds through this form, at most {max}, so they are read only here.',
      { title, parent: parentNoun, max },
    )
  }
  // A new row is taken off the page by whoever may add one; a saved one is deleted by whoever may delete -- a new record has none.
  const removesSaved = child.parent === 'new' || may.delete
  const removes = (row: HeldRow): boolean => (row.ref !== null ? may.create : may.delete)
  const full = held >= max
  const least = held <= min && held > 0
  const add = may.create && full ? '+add' : ''
  const remove = (child.parent === 'new' ? may.create : may.delete) && least ? '+remove' : ''
  const restore = may.delete && full && child.rows.some((row) => row.removed) ? '+restore' : ''
  const kept = `${add}${remove}${restore}` as const
  const amount = min === max ? t('exactly {n}', { n: min }) : min === 0 ? t('at most {n}', { n: max }) : t('{min} to {max}', { min, max })
  const holds = t(HOLDS[kept], { parent: parentNoun, amount })
  const denied = deniedSaid(may, removesSaved)
  const out = child.rows.some((row) => sending(row) && removes(row))
  const changes = changesSaid(title, counts)
  return [
    tCount(held, '{n} {title} row; {holds}', '{n} {title} rows; {holds}', { title, holds }),
    ...(denied === null ? [] : [denied]),
    ...(out ? [t('The rows in the save still out can be removed once it is answered.')] : []),
    ...(changes === null ? [] : [t('{changes}. Saved with the {parent}.', { changes, parent: parentNoun })]),
    ...(child.note === null ? [] : [child.note]),
  ].join(' ')
}

/** The page's words for a bound a save would break, from the server's numbers: "Each Order holds at least 1 Order line row; this save would leave it 0." */
export function boundSaid(parentNoun: string, title: string, { min, max, held }: { min: number; max: number; held: number }): string {
  const values = { parent: parentNoun, title, held }
  return held < min
    ? tCount(
        min,
        'Each {parent} holds at least {n} {title} row; this save would leave it {held}.',
        'Each {parent} holds at least {n} {title} rows; this save would leave it {held}.',
        values,
      )
    : tCount(
        max,
        'Each {parent} holds at most {n} {title} row; this save would leave it {held}.',
        'Each {parent} holds at most {n} {title} rows; this save would leave it {held}.',
        values,
      )
}
