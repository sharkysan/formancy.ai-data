import { seen } from './leave.js'
import type { Said } from './leave.js'
import { t, tSaid } from './say.js'

/*
 * What the line over a child row's forms says once they hold another one, in
 * a section (0045, 0109) and a level down in Drill down (0090) alike: that it
 * was opened, or that a new one was begun and for what, after what was
 * discarded for it.
 */

const afterDiscard = (said: Said): Said => [`${t('Discarded the unsaved changes.')} `, ...said]

/** "Opened 4711.": with nothing discarded for it, only what whoever sees the row sees (`seen`). */
export function openedSaid(token: string, discarded: boolean): Said {
  const said = tSaid('Opened {record}.', { record: { record: token } })
  return discarded ? afterDiscard(said) : seen(said)
}

/** "A new Order line, for Order 4711.": a row begun under the record `parent`. */
export function startedSaid(title: string, parentNoun: string, parent: string, discarded: boolean): Said {
  const said = tSaid('A new {title}, for {parent} {record}.', { title, parent: parentNoun, record: { record: parent } })
  return discarded ? afterDiscard(said) : said
}
