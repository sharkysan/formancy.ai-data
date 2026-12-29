import type { FormRecord, PublishedForm } from '@formancy/data-core'
import type { FormSchema } from '@formancy/spec'

/*
 * What a published form is filled in with and what is sent of it, for a page
 * of any framework (0246): the form as this person may write it, and the
 * answers a create or an update takes. The renderer draws the document and
 * hands back what was typed; which of it a write accepts is `writable`'s to
 * say (0117, 0122), and three things follow from it that a page which sent
 * the answers as they come would find out one refusal, or one lost change,
 * at a time.
 *
 * - **A field the write does not accept is drawn disabled**, or a person
 *   changes it and the change is refused, or left out without a word.
 * - **Nothing else is sent**: a create refuses a value for a column the
 *   database writes.
 * - **An answer the form has taken out is sent as null** (0193): an update
 *   leaves a column it is sent no answer for as it is, so a choice cleared
 *   since the answer narrowing its list changed (formancy.ai 0253), or an
 *   answer a rule hid, would come back with the record. A box a person
 *   empties holds an answer still, an empty text or null, and goes as such.
 *
 * Presentation and courtesy: the server decides what is written.
 */

/**
 * `form` with `keys` drawn disabled: a `disabled` rule for each, as the
 * generator writes one for a field nothing may write. Every renderer still
 * submits a disabled field (0029). A field already disabled by its own rule
 * keeps it; the published form is left as it was.
 */
export function disableFields(form: FormSchema, keys: readonly string[]): FormSchema {
  const rules = form.logic?.rules ?? []
  const already = new Set(rules.filter((rule) => rule.kind === 'disabled' && rule.cel === 'true').map((rule) => rule.target))
  const added = keys.filter((key) => !already.has(key)).map((key) => ({ target: key, kind: 'disabled' as const, cel: 'true' }))
  if (added.length === 0) return form
  return { ...form, logic: { ...form.logic, rules: [...rules, ...added] } }
}

/**
 * Null for each answer `held` holds that `now` no longer does, of those
 * `writes` says the update takes. For an update alone: to a create and a
 * next version an answer they are not sent is no answer, which a column's
 * default fills, and a next version takes nothing from the one it follows
 * but its chain's key (0113).
 */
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

/** The form to draw for one write: every field this person may not give on it disabled, and all of them where `published` does not offer them the write. */
export function formToWrite(published: Pick<PublishedForm, 'form' | 'writable'>, operation: 'create' | 'update'): FormSchema {
  const accepted = new Set(published.writable[operation] ?? [])
  return disableFields(
    published.form,
    published.form.model.fields.map((field) => field.key).filter((key) => !accepted.has(key)),
  )
}

/**
 * The answers to send of `submitted`, what the form handed back: for
 * `create`, or for `update` over `held`, the record as it was read. Each
 * this person may give on that write, and in an update null for each the
 * record held and the form no longer does.
 */
export function answersToWrite(
  published: Pick<PublishedForm, 'writable'>,
  submitted: Readonly<Record<string, unknown>>,
  held?: Pick<FormRecord, 'answers'>,
): Record<string, unknown> {
  const accepted = new Set(published.writable[held === undefined ? 'create' : 'update'] ?? [])
  return {
    ...Object.fromEntries(Object.entries(submitted).filter(([key]) => accepted.has(key))),
    ...(held === undefined ? {} : clearedSince(held.answers, submitted, (key) => accepted.has(key))),
  }
}
