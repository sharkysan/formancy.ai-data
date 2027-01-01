import { offers } from '../generate/offers.js'
import { isKeyValue } from '../lookup/values.js'
import type { FieldBinding, FormBindings } from '../generate/types.js'
import { bulkFitProblems } from './bulk-fit.js'
import { byCodepoint, type ParsedPolicy, readPolicy } from './inputs.js'
import { narrowedFitProblems } from './narrowed-fit.js'
import { unscopedLookups } from './through.js'
import type { FormPolicy, PolicyValidation } from './types.js'

/**
 * The root columns this form is bound to: its fields' columns, its identity
 * and its concurrency token. A row filter may name only these, because a
 * column outside them is an identifier nobody approved for this form.
 */
function boundColumns(bindings: FormBindings): Set<string> {
  const columns = new Set<string>(bindings.identity ?? [])
  if (bindings.concurrency !== null) columns.add(bindings.concurrency.column)
  for (const binding of bindings.fields) {
    for (const column of binding.kind === 'lookup' ? binding.columns : [binding.column]) columns.add(column)
  }
  return columns
}

/**
 * A lookup that sets a pinned root column must pin the paired target column —
 * paired by the foreign key's order — to the same attribute.
 *
 * The order form's customer lookup sets tenant_id. A selection is checked on
 * save against the lookup's row filter; unless that filter pins the
 * customer's tenant_id to the same tenant, a customer of another tenant
 * passes, and its tenant_id is written into this tenant's order.
 */
function lookupProblems(binding: Extract<FieldBinding, { kind: 'lookup' }>, policy: ParsedPolicy, pinned: ReadonlyMap<string, string>): string[] {
  const target = `${binding.target.table.schema}.${binding.target.table.name}`
  const rules = policy.lookups.get(binding.field)
  if (rules === undefined) return [`lookups has no entry for ${binding.field}: say which rows of ${target} it may offer, or [] for every row`]
  const problems: string[] = []
  for (const [index, column] of binding.columns.entries()) {
    const attribute = pinned.get(column)
    if (attribute === undefined) continue
    const paired = binding.target.columns[index]
    if (!rules.some((rule) => rule.column === paired && rule.attribute === attribute)) {
      problems.push(
        `lookups.${binding.field} must pin ${target}.${String(paired)} to ${attribute}, because ${binding.field} sets ${column}, which a row filter pins to ${attribute}`,
      )
    }
  }
  return problems
}

/** Everything in a well-formed policy that does not fit this form. `write` is publish: a stored form is fitted without 0255's update grant (0257). */
function fitProblems(policy: ParsedPolicy, bindings: FormBindings, write: boolean): string[] {
  const problems: string[] = []
  const byField = new Map(bindings.fields.map((binding) => [binding.field, binding]))
  const pinned = new Map(policy.rowFilters.map((rule) => [rule.column, rule.attribute]))

  // A grant nothing can honour is a policy that says something untrue.
  for (const operation of ['create', 'update', 'delete'] as const) {
    if (policy.operations[operation].size > 0 && !offers(bindings, operation)) {
      problems.push(`operations.${operation} grants roles, and this form does not offer ${operation}`)
    }
  }
  if (write) problems.push(...updateGrantProblems(policy))
  problems.push(...deleteGrantProblems(policy, bindings))

  for (const [key, entry] of policy.fields) {
    const binding = byField.get(key)
    if (binding === undefined) {
      problems.push(`fields.${key}: the form has no field ${key}`)
      continue
    }
    if (entry.write.size === 0) continue
    // Written on one operation is written: a grant on a create-only field means something on create (0027).
    if (!binding.writes.create && !binding.writes.update) problems.push(`fields.${key} grants write, and the form never writes ${key}`)
    else if (binding.kind === 'column' && pinned.has(binding.column)) {
      problems.push(`fields.${key} grants write, and ${binding.column} is pinned by a row filter: its value comes from the context`)
    }
  }

  const bound = boundColumns(bindings)
  const stamped = new Set((bindings.stamps ?? []).map((stamp) => stamp.column))
  for (const rule of policy.rowFilters) {
    if (!bound.has(rule.column)) problems.push(`rowFilters: ${rule.column} is not a column this form is bound to`)
    // A filter on who created a row would hide every row from everybody else (0153).
    else if (stamped.has(rule.column))
      problems.push(`rowFilters: ${rule.column} is stamped by the server, and a stamp filters nothing: a person sees the records others wrote`)
  }

  for (const key of policy.lookups.keys()) {
    if (byField.get(key)?.kind !== 'lookup') problems.push(`lookups.${key}: ${key} is not a lookup field of this form`)
  }
  for (const binding of bindings.fields) {
    if (binding.kind === 'lookup') problems.push(...lookupProblems(binding, policy, pinned))
  }
  problems.push(...throughFitProblems(policy, byField))
  // Who writes a lookup narrowed by its record, and the field narrowing it, reads the other (0191).
  problems.push(...narrowedFitProblems(policy, bindings, write))
  problems.push(...transitionFitProblems(policy, byField))
  problems.push(...actionFitProblems(policy, bindings))
  // Who may delete or change chosen records together (0173, 0175): bulk-fit.ts.
  problems.push(...bulkFitProblems(policy, bindings))
  return problems
}

/**
 * Who may run each action (0159), fitted to the form. Refused: an action
 * the bindings do not bind; a role that may not read, since a run names the
 * version its person read; a role that may not read a field the action
 * passes to its routine, which would hand the routine a value its person
 * is kept from (0011); an attribute the action passes that no row filter
 * or through of the form compares with, which a context need not carry
 * and every run would then be refused for; and, where somebody may run
 * one, a form whose records nothing scopes while a lookup's options are
 * filtered -- the delete's rule (`deleteGrantProblems`), for a run is no
 * more taken back than a delete is. A role needs no update: an action is
 * an operation of its own.
 */
function actionFitProblems(policy: ParsedPolicy, bindings: FormBindings): string[] {
  const problems: string[] = []
  const established = new Set([
    ...policy.rowFilters.map((rule) => rule.attribute),
    ...policy.through.flatMap((field) => (policy.lookups.get(field) ?? []).map((rule) => rule.attribute)),
  ])
  let running = false
  for (const [name, roles] of policy.actions) {
    const action = (bindings.actions ?? []).find((candidate) => candidate.name === name)
    if (action === undefined) {
      problems.push(`actions.${name}: the form binds no action ${name}`)
      continue
    }
    running ||= roles.size > 0
    for (const role of [...roles].sort(byCodepoint)) {
      if (!policy.operations.read.has(role)) {
        problems.push(`actions.${name} grants ${role}, who may not read with this form: a run names the version its person read`)
        continue
      }
      for (const parameter of action.parameters) {
        const from = parameter.from
        if (from.kind === 'field' && policy.fields.get(from.field)?.read.has(role) !== true)
          problems.push(`actions.${name} grants ${role}, who may not read ${from.field}, which the action passes to its routine`)
      }
    }
    for (const parameter of action.parameters) {
      const from = parameter.from
      if (from.kind === 'attribute' && !established.has(from.attribute))
        problems.push(
          `actions.${name} passes the context's ${from.attribute}, which no row filter or through of this form compares with, so a context need not carry it`,
        )
    }
  }
  if (running) {
    const unscoped = unscopedLookups(bindings, {
      rowFilters: [...policy.rowFilters],
      through: [...policy.through],
      lookups: Object.fromEntries([...policy.lookups].map(([key, rules]) => [key, [...rules]])),
    })
    if (unscoped.length > 0)
      problems.push(
        `actions grants roles, and nothing scopes the records of this form though the options of ${unscoped.join(' and ')} are filtered, so a run could reach a record of any tenant by its token: scope them with a row filter or a through`,
      )
  }
  return problems
}

/**
 * A state field's moves (0112) must be about this form: a column field of
 * text, a whole number or a PostgreSQL enum (0170), whose states have one
 * spelling each, every state spelled as its column holds it -- an enum's
 * one of its labels; one spelled otherwise names no value a record can
 * hold -- and every role of a move one that may make it: write
 * the field, read it, as the move is checked against the record as read,
 * and the operation, `create` for a move from nothing, `update` otherwise.
 * A role a move names that could make no change of the field anyway is a
 * rule that says something untrue.
 */
function transitionFitProblems(policy: ParsedPolicy, byField: ReadonlyMap<string, FieldBinding>): string[] {
  const rule = policy.transitions
  if (rule === null) return []
  const binding = byField.get(rule.field)
  if (binding === undefined || binding.kind !== 'column') return [`transitions: ${rule.field} is not a column field of this form`]
  const { type } = binding
  if (type.kind !== 'text' && type.kind !== 'integer' && type.kind !== 'enum')
    return [`transitions: ${rule.field} is ${type.kind}; a state field is text, a whole number or an enum`]
  const grant = policy.fields.get(rule.field)
  const problems: string[] = []
  for (const [index, move] of rule.moves.entries()) {
    const at = `transitions.moves[${String(index)}]`
    for (const [which, value] of [
      ['from', move.from],
      ['to', move.to],
    ] as const) {
      if (value !== null && !isKeyValue(type, value)) problems.push(`${at}.${which} is not spelled as ${binding.column} holds its values`)
    }
    const operation = move.from === null ? 'create' : 'update'
    for (const role of [...move.roles].sort(byCodepoint)) {
      if (!policy.operations[operation].has(role)) problems.push(`${at} grants ${role}, who may not ${operation} with this form`)
      else if (grant?.write.has(role) !== true || !grant.read.has(role)) problems.push(`${at} grants ${role}, who may not read and write ${rule.field}`)
    }
  }
  return problems
}

/**
 * Every role that may update may read (0255). An update names the version
 * its person read. Asked at publish; a stored form is fitted without it,
 * and update is then refused of a person who may not read (0257).
 * Roles match as exact strings. Delete already asked the same (0050).
 */
function updateGrantProblems(policy: ParsedPolicy): string[] {
  return [...policy.operations.update]
    .filter((role) => !policy.operations.read.has(role))
    .sort(byCodepoint)
    .map(
      (role) =>
        `operations.update grants ${role}, who may not read with this form: an update names the version its person read, so grant read to every role that may update`,
    )
}

/**
 * What a delete grant asks of the rest of the policy (0050), beyond the form
 * offering one.
 *
 * Every role that may delete may read. A delete is refused unless it names
 * the version its person read; a role that cannot read has no version but a
 * guess, and a version column's are small integers that can be tried one
 * after another. Roles match as exact strings, so this is every actor.
 *
 * And something scopes the rows a delete reaches while a lookup's options
 * are filtered (`unscopedLookups`): a child form published before 0043 has
 * no row filter and no through, and there a guessed token and version
 * would delete another tenant's row. A list of such a form is refused for
 * the same shape (0044). The policy may mean every row is shared; a delete
 * cannot be taken back, so it says so with a row filter or a through first.
 *
 * What a delete also does to other tables is `deleteProblems`', which needs
 * the snapshot.
 */
function deleteGrantProblems(policy: ParsedPolicy, bindings: FormBindings): string[] {
  const deleting = policy.operations.delete
  // What a delete may act through says something only where somebody may
  // delete (0051); which keys it names is `deleteProblems`' question.
  if (deleting.size === 0) return policy.cascades.length > 0 ? ['cascades accepts what a delete does, and nobody may delete with this form'] : []
  const problems = [...deleting]
    .filter((role) => !policy.operations.read.has(role))
    .sort(byCodepoint)
    .map(
      (role) =>
        `operations.delete grants ${role}, who may not read with this form: a delete names the version its person read, so grant read to every role that may delete`,
    )
  const unscoped = unscopedLookups(bindings, {
    rowFilters: [...policy.rowFilters],
    through: [...policy.through],
    lookups: Object.fromEntries([...policy.lookups].map(([key, rules]) => [key, [...rules]])),
  })
  if (unscoped.length > 0) {
    problems.push(
      `operations.delete grants roles, and nothing scopes the records of this form though the options of ${unscoped.join(' and ')} are filtered, so a delete could reach a record of any tenant by its token: scope them with a row filter or a through`,
    )
  }
  return problems
}

/**
 * A through scopes the root by a lookup's own filter on its target (0043), so
 * it must name a lookup of this form whose filter says something. Over `[]`
 * -- every row of the target -- it would scope nothing, and a rule nothing
 * enforces is refused (0011). A lookup with no entry at all is already
 * refused above. What the snapshot says of the lookup's key is
 * `throughProblems`' question, which needs it.
 */
function throughFitProblems(policy: ParsedPolicy, byField: ReadonlyMap<string, FieldBinding>): string[] {
  const problems: string[] = []
  for (const key of policy.through) {
    const binding = byField.get(key)
    if (binding === undefined) problems.push(`through: ${key} is not a field of this form`)
    else if (binding.kind !== 'lookup') problems.push(`through: ${key} is not a lookup field of this form`)
    else if (policy.lookups.get(key)?.length === 0) {
      problems.push(`through: ${key} scopes nothing, because lookups.${key} is [], every row of ${binding.target.table.schema}.${binding.target.table.name}`)
    }
  }
  return problems
}

/** The policy, read and fitted to the form, or every reason it cannot be applied to it. A stored form may still grant update without read (0257). */
export function fitPolicy(policy: FormPolicy, bindings: FormBindings): { parsed: ParsedPolicy; problems: [] } | { parsed: null; problems: string[] } {
  const read = readPolicy(policy)
  if (read.parsed === null) return read
  const problems = fitProblems(read.parsed, bindings, false)
  return problems.length === 0 ? read : { parsed: null, problems }
}

/**
 * A grant of update to a role that may not read, as publish refuses it
 * (0255). A stored form with it is still served; the server logs it, and
 * update is refused of a person who may not read (0257).
 */
export function updateWithoutReadProblems(policy: FormPolicy, bindings: FormBindings): string[] {
  const read = readPolicy(policy)
  if (read.parsed === null) return []
  return [
    ...updateGrantProblems(read.parsed),
    ...narrowedFitProblems(read.parsed, bindings).filter((problem) => problem.includes('may not read with this form')),
  ]
}

/**
 * Whether a policy can be published with a form: well formed, and about this
 * form's fields, operations, columns and lookups.
 *
 * Refused, not repaired. A policy that names a field the form does not have
 * was written for another form, or for this one before a regeneration renamed
 * something, and nothing else in it can be trusted to mean what its author
 * meant. A field the policy does NOT name is not a problem: it is readable and
 * writable by nobody, which is what deny by default means.
 *
 * The target table of a lookup is not in the bindings, so a lookup filter on a
 * column the target lacks is not caught here; the adapter refuses an
 * identifier that is not in approved metadata when it builds the query.
 */
export function validatePolicy(policy: FormPolicy, bindings: FormBindings): PolicyValidation {
  const read = readPolicy(policy)
  if (read.parsed === null) return { ok: false, code: 'invalid-policy', message: read.problems.join('; '), problems: read.problems }
  const problems = fitProblems(read.parsed, bindings, true)
  return problems.length === 0 ? { ok: true } : { ok: false, code: 'invalid-policy', message: problems.join('; '), problems }
}
