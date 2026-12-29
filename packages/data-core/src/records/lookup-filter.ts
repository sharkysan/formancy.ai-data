import type { FieldBinding } from '../generate/types.js'
import { decodeKeyToken } from '../lookup/token.js'
import { isLookupKeyType } from '../lookup/values.js'
import type { ColumnMeta } from '../metadata.js'
import type { FilterCondition, FilterOffer, FilterOp } from '../runtime.js'
import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { lookupAnswer } from './answers.js'
import { notOfferedOn } from './filter.js'
import type { RecordFilter, ValueMatch } from './types.js'

/*
 * A person's conditions on a lookup field (0135): the record it refers to,
 * or whether it refers to one. A lookup holds a token, not the label a
 * person reads, so it is filtered by the record a person picked -- its
 * token, decoded through the root's foreign-key columns as a parent's is
 * (`list.ts`'s `parentEqual`) -- and each column is compared by the
 * database's own equality, as the foreign key compares it, never by the
 * exact equality a typed value gets (`refers`, not `equals`).
 *
 * Pure and isomorphic, as filter.ts is.
 */

type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>

/**
 * What a lookup offers a filter: the record it refers to, or several one
 * of which it is (0206), and, for a key
 * of one nullable column, whether it refers to one. A key of several
 * columns refers to nothing when any of them is NULL, which a page shows
 * as empty and no condition on one column says, so it offers its records
 * alone.
 */
export function lookupFilterOffer(binding: Pick<LookupBinding, 'columns' | 'nullable'>): FilterOffer {
  const nulls: FilterOp[] = binding.nullable && binding.columns.length === 1 ? ['null', 'not-null'] : []
  return { operators: ['equals', 'any-of', ...nulls], input: 'lookup', days: null }
}

/**
 * Why `condition` is not one a list could plan on the lookup `binding`, as
 * far as the binding tells -- or `null`: an operator it does not offer, or
 * a value that is no token of as many values as the key has columns.
 * Whether each value fits its column is `lookupFilter`'s, which has the
 * columns; a view's fit has the bindings alone (`viewFit`).
 */
export function lookupConditionProblem(binding: Pick<LookupBinding, 'columns' | 'nullable'>, condition: FilterCondition, label: string): Sentence | null {
  if (!lookupFilterOffer(binding).operators.includes(condition.op)) return notOfferedOn(label, condition.op)
  const tokens = condition.op === 'equals' ? [condition.value] : condition.op === 'any-of' ? condition.values : []
  const fits = (token: string): boolean => {
    const decoded = decodeKeyToken(token)
    return decoded.ok && decoded.values.length === binding.columns.length
  }
  return tokens.every(fits) ? null : unheldRecord(label)
}

const unheldRecord = (field: string): Sentence => sentence('A record given for {field} is not one it can refer to.', { field })

/**
 * `condition` on the lookup `binding`, planned for an adapter -- or why
 * not: an operator it does not offer, or a token no row it can refer to
 * could have. `columns` are the root's foreign-key columns, in the
 * binding's order; `label` what the message calls the field.
 */
export function lookupFilter(
  binding: LookupBinding,
  columns: readonly ColumnMeta[],
  condition: FilterCondition,
  label: string,
): { ok: true; filters: RecordFilter[] } | ({ ok: false } & Sentence) {
  const problem = lookupConditionProblem(binding, condition, label)
  if (problem !== null) return { ok: false, ...problem }
  // lookupFilterOffer offers null and not-null on a key of one column alone.
  if (condition.op === 'null' || condition.op === 'not-null') return { ok: true, filters: [{ op: condition.op, column: binding.columns[0] as string }] }
  // lookupFilterOffer offers equals and any-of besides those, and nothing else.
  const asked = condition as Extract<FilterCondition, { op: 'equals' | 'any-of' }>
  const records: ValueMatch[][] = []
  for (const token of asked.op === 'equals' ? [asked.value] : asked.values) {
    const record = recordMatch(binding, columns, token)
    if (record === null) return { ok: false, ...unheldRecord(label) }
    records.push(record)
  }
  // One record is its key's comparisons; one of several holds each key together, never its columns apart.
  return { ok: true, filters: records.length === 1 ? (records[0] as ValueMatch[]) : [{ op: 'any-of', values: records }] }
}

/** The record `token` names, as the comparisons of its key's columns, all of which hold; null for a token no row the lookup can refer to could have. */
function recordMatch(binding: LookupBinding, columns: readonly ColumnMeta[], token: string): ValueMatch[] | null {
  const decoded = lookupAnswer(binding, columns, token, new Map())
  if (!decoded.ok) return null
  const matches: ValueMatch[] = []
  for (const value of decoded.values) {
    if (!isLookupKeyType(value.type) || typeof value.value !== 'string') return null
    matches.push({ op: 'refers', column: value.name, type: value.type, value: value.value })
  }
  return matches
}
