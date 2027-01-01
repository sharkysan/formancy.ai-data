import type { FieldBinding, FormBindings, NarrowingBinding } from '../generate/types.js'
import { byCodepoint, type ParsedPolicy } from './inputs.js'

/*
 * Who may write a lookup narrowed by its record, and the field that
 * narrows it (0191), fitted to the form: the two are one pair, so a role
 * that may write either must see the other, and one that may update
 * either must read with the form. Asked by `validatePolicy` at publish,
 * in words the studio shows beside the grant. A stored form is fitted
 * without the "may not read with this form" sentences (0257).
 */

/** Whether `role` writes `binding` on `operation`: the policy grants both the operation and the field's write, and the form writes it then (0027). */
function writesOn(policy: ParsedPolicy, binding: FieldBinding, role: string, operation: 'create' | 'update'): boolean {
  return binding.writes[operation] && policy.operations[operation].has(role) && policy.fields.get(binding.field)?.write.has(role) === true
}

const reads = (policy: ParsedPolicy, field: string, role: string): boolean => policy.fields.get(field)?.read.has(role) === true

/**
 * The pairs that narrow `binding` by its record (0191), as a policy is
 * fitted to them: a policy is fitted on every read, before the bundle
 * check compares the bindings with their request, so a pair a hand left
 * in another shape is passed over here -- the bundle check refuses it --
 * rather than thrown on.
 */
export function narrowingsOf(binding: FieldBinding): NarrowingBinding[] {
  if (binding.kind !== 'lookup' || !Array.isArray(binding.narrowedBy)) return []
  return binding.narrowedBy.filter((pair) => typeof pair === 'object' && pair !== null && typeof pair.by === 'object' && pair.by !== null)
}

/**
 * Everything the policy grants over a narrowed lookup that nobody could
 * use as granted: a role that may write the lookup, on create or update,
 * and may not read a field narrowing it, whose form does not hold that
 * answer, so the lookup's list is told nothing and offers nothing; a role
 * that may update a field narrowing it and may not read the lookup, whose
 * every update of that field is refused, since the planner cannot read
 * the token the record keeps to recheck it (`record-not-read`); and a role
 * that may update either and may not read with this form at all, whose
 * update the planner is given no record as read for, so one of either
 * field without the other is refused the same way. And a narrowing by a
 * column a row filter pins, which the create writes from the context and
 * its form never holds: the lookup's own filter by that attribute says
 * the same, alike for a search and a save.
 */
export function narrowedFitProblems(policy: ParsedPolicy, bindings: FormBindings, write = true): string[] {
  const problems = new Set<string>()
  const byField = new Map(bindings.fields.map((binding) => [binding.field, binding]))
  for (const lookup of bindings.fields) {
    if (lookup.kind !== 'lookup') continue
    for (const pair of narrowingsOf(lookup)) {
      const pin = policy.rowFilters.find((rule) => rule.column === pair.by.column)
      if (pin !== undefined)
        problems.add(
          `lookups.${lookup.field}: ${lookup.field} is narrowed by ${pair.by.column}, which a row filter pins to ${pin.attribute}, so a new record's list is told nothing while its save is checked against the context's value: pin ${lookup.target.table.schema}.${lookup.target.table.name}.${pair.column} to ${pin.attribute} in lookups.${lookup.field} instead`,
        )
      const by = byField.get(pair.by.field)
      if (by === undefined) continue
      const writers = [...(policy.fields.get(lookup.field)?.write ?? [])].sort(byCodepoint)
      for (const role of writers) {
        const updates = writesOn(policy, lookup, role, 'update')
        if ((writesOn(policy, lookup, role, 'create') || updates) && !reads(policy, by.field, role))
          problems.add(
            `fields.${by.field}: ${role} may write ${lookup.field}, which ${by.field} narrows, and may not read ${by.field}, so the list of ${lookup.field} is told nothing and offers nothing`,
          )
        else if (write && updates && !policy.operations.read.has(role))
          problems.add(
            `operations.read: ${role} may update ${lookup.field}, which ${by.field} narrows, and may not read with this form, so an update of ${lookup.field} without ${by.field} cannot know the ${by.field} the record holds`,
          )
      }
      const updaters = [...(policy.fields.get(by.field)?.write ?? [])].sort(byCodepoint)
      for (const role of updaters) {
        if (!writesOn(policy, by, role, 'update')) continue
        if (!reads(policy, lookup.field, role))
          problems.add(
            `fields.${lookup.field}: ${role} may update ${by.field}, which narrows ${lookup.field}, and may not read ${lookup.field}, so no update of ${by.field} can recheck the ${lookup.field} the record keeps`,
          )
        else if (write && !policy.operations.read.has(role))
          problems.add(
            `operations.read: ${role} may update ${by.field}, which narrows ${lookup.field}, and may not read with this form, so an update of ${by.field} without ${lookup.field} cannot recheck the ${lookup.field} the record keeps`,
          )
      }
    }
  }
  return [...problems]
}
