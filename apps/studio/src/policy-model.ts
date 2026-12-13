import { deleteProblems, togetherPolicyProblems, validatePolicy } from '@formancy/data-core'
import type { CascadeRule, FieldBinding, FormBindings, FormPolicy, MetadataSnapshot, PolicyOperation, RowFilterRule, TransitionRule } from '@formancy/data-core'

/**
 * The policy the studio edits, as plain data, and the few things it derives
 * from the bindings. Whether a policy FITS the form is not decided here: that
 * is `validatePolicy` and `deleteProblems` from data-core, which the server
 * runs on publish (0019), called live by the editor (`policyCheck`).
 */

/** Deny by default, everywhere: no role may do anything, no field is anybody's, no lookup decided. */
export const EMPTY_POLICY: FormPolicy = { version: 1, operations: { read: [], create: [], update: [] }, fields: {}, rowFilters: [], lookups: {} }

export type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>

export function lookupBindings(bindings: FormBindings): LookupBinding[] {
  return bindings.fields.filter((binding): binding is LookupBinding => binding.kind === 'lookup')
}

/** Roles as a person types them: separated by commas, blanks and repeats dropped, order kept. */
export function parseRoles(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((role) => role.trim())
        .filter((role) => role !== ''),
    ),
  ]
}

export function formatRoles(roles: readonly string[]): string {
  return roles.join(', ')
}

function union(...lists: ReadonlyArray<readonly string[]>): string[] {
  return [...new Set(lists.flat())]
}

/**
 * The root columns a row filter may name: the ones this form is bound to.
 * `validatePolicy` refuses any other, and the editor offers only these.
 */
export function boundColumns(bindings: FormBindings): string[] {
  const columns = new Set<string>(bindings.identity ?? [])
  if (bindings.concurrency !== null) columns.add(bindings.concurrency.column)
  for (const binding of bindings.fields) {
    for (const column of binding.kind === 'lookup' ? binding.columns : [binding.column]) columns.add(column)
  }
  return [...columns]
}

/**
 * Whether the policy pins different root columns from the ones the form was
 * generated with. The generator makes a pinned column's field read-only
 * (0011), so a form generated with other pins shows a field the policy will
 * refuse every value for -- or hides one it would accept.
 */
export function pinsDiffer(generatedWith: readonly string[], rowFilters: readonly RowFilterRule[]): boolean {
  const now = new Set(rowFilters.map((rule) => rule.column))
  return generatedWith.length !== now.size || generatedWith.some((column) => !now.has(column))
}

/**
 * The lookup filters the root's pins make necessary, added where the policy
 * has not decided a lookup yet.
 *
 * A lookup that sets a pinned root column must pin the paired target column to
 * the same attribute, or a row of another tenant could be chosen and its
 * tenant written into this one -- `validatePolicy` refuses the policy until it
 * does. That rule has one answer, so it is filled in; whether a lookup with no
 * pinned column offers every row is a decision, and is left for a person.
 */
export function withRequiredLookupPins(policy: FormPolicy, bindings: FormBindings): FormPolicy {
  const pinned = new Map(policy.rowFilters.map((rule) => [rule.column, rule.attribute]))
  const lookups = { ...policy.lookups }
  for (const binding of lookupBindings(bindings)) {
    if (Object.hasOwn(lookups, binding.field)) continue
    const rules: RowFilterRule[] = []
    binding.columns.forEach((column, index) => {
      const attribute = pinned.get(column)
      const paired = binding.target.columns[index]
      if (attribute !== undefined && paired !== undefined) rules.push({ column: paired, attribute })
    })
    if (rules.length > 0) lookups[binding.field] = rules
  }
  return { ...policy, lookups }
}

/**
 * Every field given the operations' roles: read to whoever may read, write to
 * whoever may create or update -- where the form writes the field at all and
 * no row filter pins its column. A starting point a person then narrows.
 */
export function fillFromOperations(policy: FormPolicy, bindings: FormBindings): FormPolicy {
  const pinned = new Set(policy.rowFilters.map((rule) => rule.column))
  const writers = union(policy.operations.create, policy.operations.update)
  const fields: FormPolicy['fields'] = {}
  for (const binding of bindings.fields) {
    const pinnedColumn = binding.kind === 'column' && pinned.has(binding.column)
    // Written on either operation is written (0027): a create-only field still takes a write grant.
    const written = binding.writes.create || binding.writes.update
    fields[binding.field] = { read: [...policy.operations.read], write: written && !pinnedColumn ? [...writers] : [] }
  }
  return { ...policy, fields }
}

/** Field entries for keys the form does not have: left from an earlier generation, and refused until removed. */
export function orphanFields(policy: FormPolicy, bindings: FormBindings): string[] {
  const keys = new Set(bindings.fields.map((binding) => binding.field))
  return Object.keys(policy.fields).filter((key) => !keys.has(key))
}

/**
 * Lookup entries for keys that are not lookup fields of this form: a filter's,
 * then a through's that has no filter entry (0043), each once.
 */
export function orphanLookups(policy: FormPolicy, bindings: FormBindings): string[] {
  const keys = new Set(lookupBindings(bindings).map((binding) => binding.field))
  const filtered = Object.keys(policy.lookups).filter((key) => !keys.has(key))
  return [...filtered, ...(policy.through ?? []).filter((key) => !keys.has(key) && !filtered.includes(key))]
}

/** One field's roles, with an entry that grants nothing removed rather than kept empty. */
export function withFieldRoles(policy: FormPolicy, key: string, read: string[], write: string[]): FormPolicy {
  const fields = { ...policy.fields }
  if (read.length === 0 && write.length === 0) delete fields[key]
  else fields[key] = { read, write }
  return { ...policy, fields }
}

/**
 * The policy with `through` set (0043), the property left out when it names
 * nothing: absent means none, and a policy that never uses it stays one a
 * server older than it still reads.
 */
export function withThrough(policy: FormPolicy, through: readonly string[]): FormPolicy {
  const { through: _, ...rest } = policy
  return through.length === 0 ? rest : { ...rest, through: [...through] }
}

/** The policy with every entry for `key` in its lookups and its through removed: what a lookup's grants take with them. */
export function withoutLookup(policy: FormPolicy, key: string): FormPolicy {
  const lookups = { ...policy.lookups }
  delete lookups[key]
  return withThrough(
    { ...policy, lookups },
    (policy.through ?? []).filter((entry) => entry !== key),
  )
}

/**
 * What the server refuses this policy for, in its words, of what it checks
 * at publish: what does not fit the bindings (`validatePolicy`), what a
 * delete it grants would also do to other tables, as the form's snapshot
 * shows them (`deleteProblems`, 0050, 0051), and where the form's rows are
 * saved with their record, a policy that narrows them by anything but that
 * record, or one pinning the touch column (`togetherPolicyProblems`, 0155).
 * The Policy step lists them and the Publish step waits on them, so the two
 * cannot disagree (0052). Not every refusal of the server's
 * `policyProblems`: a row filter over a column the snapshot says it cannot
 * compare, and a through the snapshot does not admit, are not among them.
 */
export function policyCheck(policy: FormPolicy, bindings: FormBindings, snapshot: MetadataSnapshot): string[] {
  const fitted = validatePolicy(policy, bindings)
  return [...(fitted.ok ? [] : fitted.problems), ...deleteProblems(snapshot, bindings, policy), ...togetherPolicyProblems(bindings, policy)]
}

/**
 * The policy with `operation` granted to `roles`. Delete is left out when it
 * names nobody: absent means nobody (0050), and a policy that grants no
 * delete stays one a server older than 0050 still reads.
 */
export function withOperationRoles(policy: FormPolicy, operation: PolicyOperation, roles: readonly string[]): FormPolicy {
  const { delete: _, ...operations } = policy.operations
  if (operation !== 'delete') return { ...policy, operations: { ...policy.operations, [operation]: [...roles] } }
  return { ...policy, operations: roles.length === 0 ? operations : { ...operations, delete: [...roles] } }
}

/** Whether two acceptances name the same key with the same action. */
function sameRule(left: CascadeRule, right: CascadeRule): boolean {
  return (
    left.table.schema === right.table.schema && left.table.name === right.table.name && left.foreignKey === right.foreignKey && left.onDelete === right.onDelete
  )
}

/** The policy with `cascades` set (0051), the property left out when it names nothing, as `through` is. */
function withCascades(policy: FormPolicy, cascades: readonly CascadeRule[]): FormPolicy {
  const { cascades: _, ...rest } = policy
  return cascades.length === 0 ? rest : { ...rest, cascades: [...cascades] }
}

/**
 * The policy accepting `rule`, after what it accepted already: a box ticked.
 * A box is unticked only while no entry names its key with its action
 * (`unaccepted`), so the rule is never there already.
 */
export function withCascade(policy: FormPolicy, rule: CascadeRule): FormPolicy {
  return withCascades(policy, [...(policy.cascades ?? []), { table: { ...rule.table }, foreignKey: rule.foreignKey, onDelete: rule.onDelete }])
}

/** The policy no longer accepting `rule`, with that action: a box unticked. */
export function withoutCascade(policy: FormPolicy, rule: CascadeRule): FormPolicy {
  return withCascades(
    policy,
    (policy.cascades ?? []).filter((entry) => !sameRule(entry, rule)),
  )
}

/** The policy without its `cascades` entry at `index`: an acceptance removed by its place, as the publish check names it. */
export function withoutCascadeAt(policy: FormPolicy, index: number): FormPolicy {
  return withCascades(
    policy,
    (policy.cascades ?? []).filter((_, at) => at !== index),
  )
}

/** The kinds a state is spelled in, as `validatePolicy` accepts: text, a whole number, or an enum's label (0170). */
const STATE_KINDS: ReadonlySet<string> = new Set(['text', 'integer', 'enum'])

/**
 * The fields a policy may hold to moves (0112): a column field of a kind
 * in `STATE_KINDS` -- and one the form writes, or nothing could move it.
 */
export function stateFields(bindings: FormBindings): string[] {
  return bindings.fields
    .filter((binding) => binding.kind === 'column' && STATE_KINDS.has(binding.type.kind) && (binding.writes.create || binding.writes.update))
    .map((binding) => binding.field)
}

/** The policy with `transitions` set (0112), the property left out when there is no state field, as `through` is. */
export function withTransitions(policy: FormPolicy, rule: TransitionRule | null): FormPolicy {
  const { transitions: _, ...rest } = policy
  return rule === null ? rest : { ...rest, transitions: { field: rule.field, moves: rule.moves.map((move) => ({ ...move, roles: [...move.roles] })) } }
}

/**
 * The policy with `name` run by `roles` (0159): the action's entry left
 * out when it names nobody, and `actions` left out when no action is
 * anybody's -- absent is nobody's, and a policy that grants no action stays
 * one a server older than 0159 still reads.
 */
export function withActionRoles(policy: FormPolicy, name: string, roles: readonly string[]): FormPolicy {
  const { actions: _, ...rest } = policy
  const actions = Object.fromEntries(Object.entries(policy.actions ?? {}).filter(([action]) => action !== name))
  if (roles.length > 0) actions[name] = { roles: [...roles] }
  return Object.keys(actions).length === 0 ? rest : { ...rest, actions }
}

/** Whether a `bulk` names no grant: no delete, no change and no create from a file (0173, 0175, 0183). */
function grantsNone(bulk: NonNullable<FormPolicy['bulk']>): boolean {
  return bulk.delete === undefined && bulk.update === undefined && bulk.create === undefined
}

/**
 * The policy with who may delete the chosen records of a page together
 * (0173) set to `roles`, and who may change them (0175) kept as the policy
 * holds it, which `withBulkUpdate` sets, as is who may create records from
 * a file (0183), which `withBulkCreateRoles` sets (0186).
 * `bulk.delete` is left out when it names nobody, and `bulk` when it then
 * names no grant -- absent is nobody's, and a policy that grants none stays
 * one a server older than 0173 still reads.
 */
export function withBulkDeleteRoles(policy: FormPolicy, roles: readonly string[]): FormPolicy {
  const { bulk, ...rest } = policy
  const { delete: _, ...kept } = bulk ?? {}
  const next: NonNullable<FormPolicy['bulk']> = roles.length === 0 ? kept : { ...kept, delete: { roles: [...roles] } }
  return grantsNone(next) ? rest : { ...rest, bulk: next }
}

/**
 * The policy with who may change the chosen records of a page together,
 * and in which fields (0175, 0176), set to `roles` and `fields`, and who
 * may delete them, or create records from a file (0183), kept as the
 * policy holds it. Exactly `bulk.update { roles, fields }`, left out when
 * it names no role or no field -- a grant of nobody, or of nothing, which
 * the server would refuse -- and `bulk` when it then names no grant.
 */
export function withBulkUpdate(policy: FormPolicy, roles: readonly string[], fields: readonly string[]): FormPolicy {
  const { bulk, ...rest } = policy
  const { update: _, ...kept } = bulk ?? {}
  const next: NonNullable<FormPolicy['bulk']> =
    roles.length === 0 || fields.length === 0 ? kept : { ...kept, update: { roles: [...roles], fields: [...fields] } }
  return grantsNone(next) ? rest : { ...rest, bulk: next }
}

/**
 * The policy with who may create records from a file's lines (0183, 0186)
 * set to `roles`, and who may delete or change the chosen records of a
 * page together kept as the policy holds them. Exactly `bulk.create
 * { roles }`: it names no fields, since each line is a create of its own
 * under the create's own field grants. Left out when it names nobody, and
 * `bulk` when it then names no grant, as `withBulkDeleteRoles` leaves a
 * delete out.
 */
export function withBulkCreateRoles(policy: FormPolicy, roles: readonly string[]): FormPolicy {
  const { bulk, ...rest } = policy
  const { create: _, ...kept } = bulk ?? {}
  const next: NonNullable<FormPolicy['bulk']> = roles.length === 0 ? kept : { ...kept, create: { roles: [...roles] } }
  return grantsNone(next) ? rest : { ...rest, bulk: next }
}

/** Action grants for names the form does not bind: left from an earlier generation, and refused until removed (`validatePolicy`). */
export function orphanActions(policy: FormPolicy, bindings: FormBindings): string[] {
  const bound = new Set((bindings.actions ?? []).map((action) => action.name))
  return Object.keys(policy.actions ?? {}).filter((name) => !bound.has(name))
}
