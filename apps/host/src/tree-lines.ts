import type { PublishedForm } from '@formancy/data-client'
import { headingOf } from './heading.js'
import { t } from './say.js'

/**
 * What a tree of a form's records (0110) says of a level that holds no
 * records: the roots, with `under` null, or the records naming `under`.
 * Each names the field through which the records name their parent, by the
 * heading the field has everywhere else (a `{ $t }` label is its key).
 */
export function emptyLevelLine(definition: PublishedForm, field: string, under: string | null): string {
  const heading = headingOf(definition, field)
  if (under === null) return t('No records have no {field}.', { field: heading })
  return t('No records name {record} as their {field}.', { record: under, field: heading })
}
