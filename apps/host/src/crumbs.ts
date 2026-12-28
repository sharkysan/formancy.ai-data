import type { FieldDef } from '@formancy/spec'
import type { Said } from './leave.js'
import { tSaid } from './say.js'

/*
 * What Drill down's trail calls each level (0090). Crumb 0 is the records;
 * a record's crumb is its form's title and its name, or its key when it
 * has none; a new record's is "New <title>". The name is read from what is
 * stored -- the record as it was opened or last saved -- never from typing.
 */

/** One crumb: the level it goes to, and what it says. */
export interface Crumb {
  level: number
  said: Said
}

/**
 * A record's name: the answer to the first field, in the form's order, that
 * is text with no pattern and no format, that the form requires, that is
 * neither a lookup nor a select, and that is not the field naming the
 * level above. A pattern or a format says a number, an e-mail or an id; a
 * lookup's answer is another record's token and a select's a code; and a
 * field the form does not require may hold a default that names nothing. Null when that answer is not text with
 * something in it -- or the person may not read it, and there is none.
 */
export function recordName(fields: readonly FieldDef[], answers: Readonly<Record<string, unknown>>, parentField: string | null): string | null {
  for (const field of fields) {
    if (field.type !== 'text' || field.pattern !== undefined || field.format !== undefined || field.required !== true || field.key === parentField) continue
    if (field.optionsSource !== undefined || field.options !== undefined) continue
    if (!(field.key in answers)) continue
    const answer = answers[field.key]
    return typeof answer === 'string' && answer.trim() !== '' ? answer : null
  }
  return null
}

/** The crumb of a record at `level`: by its name when it has one, else by its key (0218); `null` for a new record. */
export function crumbOf(level: number, title: string, open: { token: string; name: string | null } | null): Crumb {
  if (open === null) return { level, said: tSaid('New {title}', { title }) }
  return { level, said: tSaid('{title} {record}', { title, record: open.name ?? { record: open.token } }) }
}

/**
 * Drill down's trail, down to the level `shown`: the records; the record
 * open in the detail, by `open` -- its token and name -- or as new, for a
 * new record or the next version of one; and each level held below it, by
 * its form's title.
 */
export function trailOf(
  title: string,
  open: { token: string; name: string | null } | 'new' | null,
  path: ReadonlyArray<{ level: number; form: { menu: { title: string } }; token: string | null; name: string | null }>,
  shown: number,
): Crumb[] {
  return [
    { level: 0, said: tSaid('Records') },
    ...(open === null ? [] : [crumbOf(1, title, open === 'new' ? null : open)]),
    ...path.map((step) => crumbOf(step.level, step.form.menu.title, step.token === null ? null : { token: step.token, name: step.name })),
  ].slice(0, shown + 1)
}

/** What the trail draws: every crumb, or on a phone past three the first, how many there are, and the last two. */
export function shownCrumbs(crumbs: readonly Crumb[], compact: boolean, expanded: boolean): Array<Crumb | { more: number }> {
  if (!compact || expanded || crumbs.length <= 3) return [...crumbs]
  return [crumbs[0] as Crumb, { more: crumbs.length }, ...crumbs.slice(-2)]
}
