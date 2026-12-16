import { offers } from '../generate/offers.js'
import type { FormBindings } from '../generate/types.js'
import { bindingsVersionProblem } from '../generate/version.js'
import type { ColumnAccess, MetadataSnapshot, ObjectMeta, ObjectRef } from '../metadata.js'
import { grantsDelete } from '../policy/cascades.js'
import type { FormPolicy } from '../policy/types.js'
import type { DescribedTable } from '../records/types.js'
import { findObject } from '../snapshot.js'
import { absence, gapChanges, unseen } from './access.js'
import { columnChanges } from './columns.js'
import { listedChanges } from './listed.js'
import {
  allFields,
  byCodepoint,
  type Comparison,
  describe,
  type Draft,
  type DriftPolicy,
  foreignKeyIn,
  identityKeyIn,
  objectIn,
  type Operation,
  refKey,
  stopped,
  WRITES,
  withNarrowed,
} from './context.js'
import { accountChanges, privilegeChanges } from './privileges.js'
import { referrerChanges } from './referrers.js'
import { checkChanges, lookupTargetChanges, rootRelationshipChanges } from './relationships.js'
import { rootActionStops, routineChanges, runtimeRoutineStops } from './routines.js'
import { serverChanges } from './server.js'
import type { DriftChange, DriftReport, DriftSeverity, DriftSubject, DriftVerdict } from './types.js'

/** The root as a request describes it, before an adapter's definition is attached (0041). */
export type DescribedRoot = Omit<DescribedTable, 'definition'>

/**
 * The families that compare the root's own definition -- its kind, its
 * columns, its keys and foreign keys -- and nothing else: what a request's
 * description of the root holds, and so all the runtime compares (0041).
 * `diffSnapshots` runs them first and `diffRootDefinition` runs only them, so
 * a rule added to one of them reaches review and the runtime alike.
 */
export const ROOT_DEFINITION: ReadonlyArray<(comparison: Comparison) => Draft[]> = [rootKindChanges, columnChanges, rootRelationshipChanges]

/** What the form offers, by `offers()`: an absent flag -- delete, before 0050 -- is not offered. */
type Offered = DriftVerdict['writable']

/** What the form offered, and its root in `base`: the checks every comparison makes on entry. */
function entered(base: MetadataSnapshot, bindings: FormBindings): { before: ObjectMeta; offered: Offered } {
  // First: a version-1 file says one write flag for both operations, and
  // every verdict below about which writes a change stops would be a guess.
  const version = bindingsVersionProblem(bindings.version)
  if (version !== null) throw new Error(version)
  if (bindings.snapshotFingerprint !== base.fingerprint) {
    throw new Error(`the bindings were generated from snapshot ${bindings.snapshotFingerprint}, not from the base snapshot ${base.fingerprint}`)
  }
  // Checked before the fast path, not after it: a fingerprint match says the
  // database did not change, and nothing about whether these bindings could
  // ever have come from it. Found in review: doctored bindings were accepted
  // whenever the two snapshots happened to be equal.
  const before = assertBindingsMatch(base, bindings)
  return { before, offered: { create: offers(bindings, 'create'), update: offers(bindings, 'update'), delete: offers(bindings, 'delete') } }
}

/** What a missing root leaves the runtime: nothing, because a request finds no table to describe and is refused. */
const NOTHING_LEFT: DriftVerdict = { readable: false, writable: { create: false, update: false, delete: false } }

/** The verdict's actions (0159): those the bindings bind that `keep` keeps, in their order -- absent where they bind none. */
function actionsOf(bindings: FormBindings, keep: (name: string) => boolean): Pick<DriftVerdict, 'actions'> {
  return bindings.actions === undefined ? {} : { actions: bindings.actions.map((action) => action.name).filter(keep) }
}

/** What `finish` reads to decide the actions a change stops: the bindings, and the root as it is now, where there is one. */
interface ActionLens {
  bindings: FormBindings
  after: ObjectMeta | undefined
}

/**
 * The writes a stop of which is `blocking` (0050): what the form offers,
 * delete only where the policy lets somebody delete. The generator offers
 * delete on every table it can be made against, most of which nobody may
 * delete from; a DELETE grant revoked there must not mark the form
 * `blocking`. Whether delete is still `writable` is decided either way.
 */
function counted(offered: Offered, policy: Pick<FormPolicy, 'operations'>): Offered {
  return { ...offered, delete: offered.delete && grantsDelete(policy) }
}

/**
 * What changed between the snapshot a form was generated from and the
 * database as it is now, classified by what it means for that form.
 *
 * Only what the form touches is compared: its root, and the targets of its
 * lookups — on a target, what the lookup reads, including the columns the
 * policy's lookup filters compare (0028), which is why the policy is given. A change elsewhere in scope is not this form's business and is left
 * out, so an empty report means nothing this form rests on changed, not that
 * nothing changed. Equal fingerprints are the fast path: `createSnapshot`
 * promises they describe the same thing, so nothing is walked. The server
 * the current snapshot was read from is outside the fingerprint, and is
 * said on every path when this release was not tested on it (0068).
 *
 * Fails closed. A change the form cannot be sure is harmless stops the writes
 * it puts in doubt, and something that vanished behind a gap is an access
 * problem, never a deletion (0004). It throws, rather than guessing, when the
 * bindings were not generated from `base` or the two snapshots are of
 * different engines.
 *
 * `runtime` is what a request decides against this database (0041): the
 * root-definition families over the root as `current` describes it, which is
 * never stricter than review and looser by what only review compares.
 */
export function diffSnapshots(base: MetadataSnapshot, current: MetadataSnapshot, bindings: FormBindings, policy: DriftPolicy): DriftReport {
  const { before, offered } = entered(base, bindings)
  // The runtime takes the same shortcut, before anything is described: equal
  // fingerprints are one database, whatever the objects passed in say. Not
  // one server: an in-place upgrade keeps the fingerprint (0068).
  if (current.fingerprint === base.fingerprint)
    return {
      ...finish(serverChanges(current), offered, policy, { bindings, after: before }),
      runtime: { readable: true, writable: { ...offered }, ...actionsOf(bindings, () => true) },
    }
  if (current.kind !== base.kind) {
    throw new Error(`a ${base.kind} snapshot cannot be compared with a ${current.kind} one: a form's bindings belong to one engine`)
  }

  const after = findObject(current, bindings.root)
  // The account is said beside a missing root: under another principal it may be missing for that principal only.
  if (after === undefined) {
    return {
      ...finish([rootMissing(current, bindings), ...accountChanges(base, current, bindings), ...serverChanges(current)], offered, policy, { bindings, after }),
      runtime: { ...NOTHING_LEFT, ...actionsOf(bindings, () => false) },
    }
  }

  const comparison: Comparison = { base, current, bindings, policy, before, after, cited: new Set() }
  const report = finish(
    [
      ...ROOT_DEFINITION.flatMap((family) => family(comparison)),
      ...lookupTargetChanges(comparison),
      ...checkChanges(comparison),
      // A select of listed values against its check: review's, as every check is (0152).
      ...listedChanges(comparison),
      ...privilegeChanges(comparison),
      // What refers to the root is review's, never in a request's description (0050).
      ...referrerChanges(comparison),
      // Whether this release was tested on the server is review's alone, never a request's (0068).
      ...serverChanges(current),
      // The routines the actions bind, and the others in scope (0159).
      ...routineChanges(comparison),
      // Last: a gap is reported on its own only when no change above gave it as its reason.
      ...gapChanges(comparison),
    ],
    offered,
    policy,
    { bindings, after },
  )
  // A request compares the routine it runs as well as the root (0159).
  const runtime = verdictOf(rootDefinition(base, before, describedOf(current, bindings.root) as DescribedRoot, bindings, policy, offered))
  const routines = runtimeRoutineStops(base, current, bindings)
  return { ...report, runtime: { ...runtime, ...actionsOf(bindings, (name) => runtime.actions?.includes(name) === true && !routines.has(name)) } }
}

/**
 * The root as `snapshot` describes it, as a request's `describe` would: its
 * kind, its columns without access or comment, its keys and foreign keys.
 * `undefined` when the snapshot does not have it.
 */
export function describedOf(snapshot: MetadataSnapshot, ref: ObjectRef): DescribedRoot | undefined {
  const found = findObject(snapshot, ref)
  if (found === undefined) return undefined
  return {
    kind: found.kind,
    columns: found.columns.map(({ access: _access, comment: _comment, ...column }) => column),
    primaryKey: found.primaryKey,
    uniqueKeys: found.uniqueKeys,
    foreignKeys: found.foreignKeys,
  }
}

/**
 * The report a request decides by (0041): the form's root as `described`, a
 * description read from the catalog in that request, against `base`, by the
 * root-definition families alone -- the ones `diffSnapshots` runs first --
 * and the same `finish`. Its `runtime` is its own verdict.
 *
 * Everything else is the base's: the gaps, so a column vanished behind a gap
 * the base had is out of sight here as in review; lookup targets, which are
 * not described, so nothing about them is compared; checks, row security, the
 * object's comment. A column the base has keeps its access and comment by
 * name; one it lacks is given nothing permitted and no comment, because
 * nothing is assumed of a column discovery never saw. No snapshot is made
 * (0004): nothing is hashed and nothing runs `assertConsistent`.
 */
export function diffRootDefinition(base: MetadataSnapshot, described: DescribedRoot, bindings: FormBindings, policy: DriftPolicy): DriftReport {
  const { before, offered } = entered(base, bindings)
  const report = rootDefinition(base, before, described, bindings, policy, offered)
  return { ...report, runtime: verdictOf(report) }
}

const NOTHING_PERMITTED: ColumnAccess = { select: false, insert: false, update: false }

function rootDefinition(
  base: MetadataSnapshot,
  before: ObjectMeta,
  described: DescribedRoot,
  bindings: FormBindings,
  policy: DriftPolicy,
  offered: Offered,
): Omit<DriftReport, 'runtime'> {
  const known = new Map(before.columns.map((column) => [column.name, column]))
  const after: ObjectMeta = {
    ...before,
    kind: described.kind,
    columns: described.columns.map((column) => ({
      ...column,
      comment: known.get(column.name)?.comment ?? null,
      access: { ...(known.get(column.name)?.access ?? NOTHING_PERMITTED) },
    })),
    primaryKey: described.primaryKey,
    uniqueKeys: described.uniqueKeys,
    foreignKeys: described.foreignKeys,
  }
  const comparison: Comparison = { base, current: base, bindings, policy, before, after, cited: new Set() }
  return finish(
    ROOT_DEFINITION.flatMap((family) => family(comparison)),
    offered,
    policy,
    { bindings, after },
  )
}

function verdictOf(report: DriftVerdict): DriftVerdict {
  return { readable: report.readable, writable: { ...report.writable }, ...(report.actions === undefined ? {} : { actions: [...report.actions] }) }
}

/**
 * The root in `base`, after checking that everything the bindings name is
 * there. Bindings edited by hand to name a column the base never had would
 * otherwise be compared with nothing, and a change to it never reported.
 */
function assertBindingsMatch(base: MetadataSnapshot, bindings: FormBindings): ObjectMeta {
  const root = objectIn(base, bindings.root)
  const column = (name: string) => {
    if (!root.columns.some((candidate) => candidate.name === name)) {
      throw new Error(`the bindings name column ${name} of ${describe(root.ref)}, which the base snapshot does not have`)
    }
  }

  for (const binding of bindings.fields) {
    if (binding.kind === 'column') {
      column(binding.column)
    } else {
      foreignKeyIn(root, binding.foreignKey)
      objectIn(base, binding.target.table)
    }
  }
  if (bindings.concurrency !== null) column(bindings.concurrency.column)
  if (bindings.identity !== null) identityKeyIn(root, bindings.identity)
  // An action's routine, its move and every column it passes (0159).
  for (const action of bindings.actions ?? []) {
    const { schema, name, signature } = action.routine
    if (!(base.routines ?? []).some((routine) => routine.ref.schema === schema && routine.ref.name === name && routine.ref.signature === signature))
      throw new Error(`the bindings name routine ${schema}.${name}(${signature}), which the base snapshot does not have`)
    column(action.move.column)
    for (const parameter of action.parameters) if (parameter.from.kind === 'field' || parameter.from.kind === 'key') column(parameter.from.column)
  }
  return root
}

/** The root is not in the current snapshot: blocked whatever the reason, and the reason named. */
function rootMissing(current: MetadataSnapshot, bindings: FormBindings): Draft {
  const ref = bindings.root
  const missing = {
    subject: { kind: 'object', object: ref } as const,
    affects: allFields(bindings),
    stops: [],
    breaksReads: true,
    otherwise: 'review' as const,
  }
  const absent = absence(current, ref)
  if (absent.why === 'scope') {
    return {
      ...missing,
      kind: 'scope-narrowed',
      message: `${describe(ref)} is outside the discovery scope: ${ref.schema} is no longer a schema discovery is approved for, so this snapshot cannot say whether the table still exists. The form is blocked until the scope is restored or the form is reviewed.`,
    }
  }
  if (absent.why === 'access') return { ...missing, kind: 'access-narrowed', message: unseen(describe(ref), absent.gaps) }
  return {
    ...missing,
    kind: 'root-dropped',
    message: `${describe(ref)} is gone: the database no longer has it, and no gap says this connection lost sight of it. Nothing this form does can work until it is reviewed.`,
  }
}

/** A view has no write path in this release (0009), so a table that became one stops every write. */
function rootKindChanges({ before, after, bindings }: Comparison): Draft[] {
  if (before.kind === after.kind) return []
  const toView = after.kind === 'view'
  return [
    {
      kind: 'root-kind-changed',
      subject: { kind: 'object', object: after.ref },
      affects: allFields(bindings),
      stops: toView ? WRITES : [],
      breaksReads: false,
      otherwise: 'review',
      message: toView
        ? `${describe(after.ref)} is a view where it was a table. A view is read-only in this release, so writes are blocked until the form is reviewed.`
        : `${describe(after.ref)} is a table where it was a view. Regenerating could offer writes; the published form stays read-only.`,
    },
  ]
}

const RANK: Record<DriftSeverity, number> = { blocking: 0, review: 1, info: 2 }

/** The scope first; a schema just before its own objects; then objects and what is in them. */
function subjectKey(subject: DriftSubject): string {
  if (subject.kind === 'scope') return ''
  if (subject.kind === 'schema') return subject.schema
  // A routine sorts in its schema, after the tables and views of its name.
  if (subject.kind === 'routine') return `${refKey(subject.routine)}\u0000routine\u0000${subject.routine.signature}`
  return subject.kind === 'object' ? refKey(subject.object) : `${refKey(subject.object)}\u0000${subject.kind}\u0000${subject.name}`
}

/**
 * Severity, order and what is still writable, decided once for every change.
 *
 * Blocking when the change breaks what the form shows, or stops a write the
 * form offers -- a delete, only where the policy lets somebody delete
 * (`counted`); otherwise the change's own lesser severity. The same dropped
 * column is blocking for a form that binds it and a note for one that does not.
 */
function finish(drafts: readonly Draft[], offered: Offered, policy: Pick<FormPolicy, 'operations'>, lens: ActionLens): Omit<DriftReport, 'runtime'> {
  const stops = new Set<Operation>(drafts.flatMap(stopped))
  const blocks = counted(offered, policy)
  // An action is offered by being bound (0159), so a change that stops one blocks.
  const halted = drafts.map((draft) => rootActionStops(lens.bindings, lens.after, draft))
  const changes: DriftChange[] = drafts.map((draft, index) => ({
    kind: draft.kind,
    severity: draft.breaksReads || draft.stops.some((operation) => blocks[operation]) || (halted[index] ?? []).length > 0 ? 'blocking' : draft.otherwise,
    subject: draft.subject,
    // A lookup a field narrows reads that field's value (0191): what affects the field affects it.
    affects: withNarrowed(lens.bindings, draft.affects),
    message: draft.message,
  }))
  changes.sort(
    (a, b) =>
      RANK[a.severity] - RANK[b.severity] ||
      byCodepoint(subjectKey(a.subject), subjectKey(b.subject)) ||
      byCodepoint(a.kind, b.kind) ||
      byCodepoint(a.message, b.message),
  )
  return {
    changes,
    blocking: changes.some((change) => change.severity === 'blocking'),
    readable: !drafts.some((draft) => draft.breaksReads),
    writable: {
      create: offered.create && !stops.has('create'),
      update: offered.update && !stops.has('update'),
      delete: offered.delete && !stops.has('delete'),
    },
    ...actionsOf(lens.bindings, (name) => !halted.some((names) => names.includes(name))),
  }
}
