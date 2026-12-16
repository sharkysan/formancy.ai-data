import type { FieldBinding } from '../generate/types.js'
import type { RowFilterTerm, RowFilters } from './types.js'

/*
 * What a lookup offers a person to pick (0189): the rows the actor's
 * filters admit, narrowed by the lookup's condition, which its bindings
 * keep. A search made to pick, a selection a write makes and a file's
 * label are asked under these; resolve, a list's and an export's labels,
 * and a search a read makes are not, so a value already stored outside
 * the condition keeps its label everywhere it is shown.
 */

/** The terms of `binding`'s condition, in the order the bindings keep them: none for a lookup that offers every row. Fresh. */
export function pickTerms(binding: Extract<FieldBinding, { kind: 'lookup' }>): RowFilterTerm[] {
  return (binding.onlyWhere ?? []).map((condition): RowFilterTerm =>
    'empty' in condition ? { column: condition.column, empty: true } : { column: condition.column, type: condition.type, value: condition.value },
  )
}

/**
 * The actor's filters with `extra` appended. It only ever appends, so what
 * it admits is a part of what the actor's filters admit, whatever `extra`
 * holds: `unrestricted` becomes `extra` alone, never every row. With no
 * terms to append, the actor's filters as they are, so a lookup with no
 * condition is checked and vouched for as it always was.
 */
export function pickFilters(actor: RowFilters, extra: readonly RowFilterTerm[]): RowFilters {
  const [first, ...rest] = [...(actor.kind === 'restricted' ? actor.equal : []), ...extra]
  if (extra.length === 0 || first === undefined) return actor
  return { kind: 'restricted', equal: [first, ...rest] }
}
