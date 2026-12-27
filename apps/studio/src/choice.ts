import { boundsProblem, findObject, gapCovers, isDisplayType, rowFilterColumnProblem, throughProblems, togetherPolicyProblems } from '@formancy/data-core'
import type {
  ActionChoice,
  ColumnMeta,
  CoverageGap,
  ForeignKeyMeta,
  FormBindings,
  FormPolicy,
  LookupChoice,
  MetadataSnapshot,
  ObjectMeta,
  ObjectRef,
  RowFilterRule,
  StampChoice,
} from '@formancy/data-core'
import type { ProposalRequest } from './api.js'

/**
 * What the administrator chooses before anything is generated (plan section 3,
 * step 3), and the facts each choice is offered from. Pure: the Choose step
 * renders it, and the suite checks it without rendering.
 */
export interface Choice {
  root: ObjectRef
  formId: string
  title: string
  /** Foreign keys of the root offered as lookups, each with the target columns a person recognises a row by. */
  lookups: LookupChoice[]
  /** A version column the administrator confirms, or `null` for none. */
  versionColumn: string | null
  /** A rowversion root's touch column the administrator confirms (0155), or `null` for none: never inferred, as a version column is not. */
  touchColumn: string | null
  /** The columns a version starts and ends at, where the rows are versions of one thing (0113); `null` for records of their own. */
  validity: { from: string; to: string } | null
  /** The columns the server stamps (0153), each confirmed here; a column whose name suggests one is never stamped without it. */
  stamps: StampChoice[]
  /** The routines bound as actions over the open record (0159, 0163), in the snapshot's order: none for anybody, each parameter given its source by the administrator. */
  actions: ActionChoice[]
}

/**
 * The server's rule for a form id: a configuration id, lower case so it means
 * one thing on every filesystem (0013). The server checks it again on publish;
 * `api.test.ts` puts candidates to both and fails where they disagree.
 *
 * At most 128 characters, the store's limit. The server's router once refused
 * anything past 100 before a route ran, so an id the store accepted could be
 * generated and never published; the comparison in `api.test.ts` found it,
 * and fails again the day the two limits part.
 */
export const FORM_ID_MAX = 128

export function isFormId(id: string): boolean {
  return id.length <= FORM_ID_MAX && /^[a-z0-9][a-z0-9._-]*(?<!\.)$/.test(id)
}

export function describeRef(ref: ObjectRef): string {
  return `${ref.schema}.${ref.name}`
}

export function sameRef(left: ObjectRef, right: ObjectRef): boolean {
  return left.schema === right.schema && left.name === right.name
}

/** `sales.order` becomes `sales-order`: a form id the server accepts, where the names allow one. */
export function formIdFor(ref: ObjectRef): string {
  const id = `${ref.schema}-${ref.name}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
  return id.slice(0, FORM_ID_MAX).replace(/\.+$/, '')
}

/** `order_line` becomes `Order line`, the way the generator writes a label. */
export function titleFor(ref: ObjectRef): string {
  const words = ref.name.replace(/[_-]+/g, ' ').trim()
  return words === '' ? ref.name : `${words.charAt(0).toUpperCase()}${words.slice(1)}`
}

/**
 * A fresh choice for `ref`: every foreign key the studio can offer offered
 * as a lookup, each with the column it suggests (0138) -- a lookup filters
 * and sorts by what it shows (0135, 0136), so it takes nothing from a key
 * drawn as a number, and the administrator unticks what they do not want --
 * and nothing confirmed. A key `lookupBlocker` refuses, or whose target
 * offers no column to show, is not offered.
 */
export function choiceFor(ref: ObjectRef, snapshot: MetadataSnapshot): Choice {
  const root = findObject(snapshot, ref)
  const lookups = (root?.foreignKeys ?? []).flatMap((foreignKey) => {
    if (root === undefined || lookupBlocker(snapshot, root, foreignKey) !== null || foreignKey.references === null) return []
    const target = findObject(snapshot, foreignKey.references.table)
    const display = target === undefined ? [] : suggestedDisplay(target, foreignKey.references.columns)
    return display.length === 0 ? [] : [{ foreignKey: foreignKey.name, display }]
  })
  return {
    root: { ...ref },
    formId: formIdFor(ref),
    title: titleFor(ref),
    lookups,
    versionColumn: null,
    touchColumn: null,
    validity: null,
    stamps: [],
    actions: [],
  }
}

/** The gaps about one object itself, which are what "cannot tell" is made of (0004). */
export function gapsAbout(snapshot: MetadataSnapshot, ref: ObjectRef): CoverageGap[] {
  return snapshot.gaps.filter((gap) => gap.subject.kind === 'object' && sameRef(gap.subject.object, ref))
}

/**
 * The gaps that could hide an object the snapshot does not describe: one about
 * it, or one about the objects of its schema or of the whole scope (0027).
 * Drift review asks the same question of the same gaps.
 */
export function gapsHiding(snapshot: MetadataSnapshot, ref: ObjectRef): CoverageGap[] {
  return snapshot.gaps.filter((gap) => gapCovers(gap, ref) && (gap.subject.kind === 'object' || gap.aspect === 'objects'))
}

const readable = (column: ColumnMeta): boolean => column.access.select

/**
 * Why a table or view cannot be a form's root, or `null`: the generator
 * refuses one of whose columns the account may SELECT none (0027), so the
 * studio does not offer it as if it could.
 */
export function rootBlocker(object: ObjectMeta): string | null {
  return object.columns.some(readable) ? null : 'This connection cannot read it: its account may SELECT none of its columns.'
}

/**
 * Whether a foreign key can be offered as a lookup, and why not.
 *
 * The generator refuses one whose target this connection cannot see, or
 * whose own columns on the root or target key it may not read (0027); the
 * studio says so before anybody asks, with the gap that explains it when
 * there is one, because "the target is not visible" and "there is no target"
 * are different findings. The display columns are the administrator's
 * choice, and `displayBlocker` says which of them cannot be chosen.
 */
export function lookupBlocker(snapshot: MetadataSnapshot, root: ObjectMeta, foreignKey: ForeignKeyMeta): string | null {
  const unreadable = foreignKey.columns.find((name) => root.columns.find((column) => column.name === name)?.access.select === false)
  if (unreadable !== undefined) return `${unreadable} of ${describeRef(root.ref)} cannot be read by this connection, so the lookup cannot be offered.`
  if (foreignKey.references === null) {
    return 'This connection can see that the key exists but not what it references, so it cannot be offered.'
  }
  const target = foreignKey.references.table
  const found = findObject(snapshot, target)
  if (found !== undefined) {
    const hidden = foreignKey.references.columns.find((name) => found.columns.find((column) => column.name === name)?.access.select === false)
    return hidden === undefined ? null : `${hidden} of ${describeRef(target)} cannot be read by this connection, so its rows cannot be offered.`
  }
  const gaps = gapsHiding(snapshot, target)
  if (gaps.length > 0) return `${describeRef(target)} is not visible to this connection: ${gaps.map((gap) => gap.detail).join('; ')}.`
  return `${describeRef(target)} is outside the schemas this connection discovers, so its rows cannot be offered.`
}

/**
 * Whether a lookup over `foreignKey` can make the form a section of the
 * records it references (0109): its columns are the root's key -- its
 * primary key, or without one its first unique key -- in any order, so a
 * referenced record has at most one row of the root. The generator asks
 * again, by its own rule, and refuses the request where they disagree.
 */
export function sectionCandidate(root: ObjectMeta, foreignKey: ForeignKeyMeta): boolean {
  const key = root.primaryKey ?? root.uniqueKeys[0] ?? null
  return key !== null && key.columns.length === foreignKey.columns.length && key.columns.every((name) => foreignKey.columns.includes(name))
}

/** The kinds a section is shown by (0109): those whose values have one spelling, as the generator takes them. */
const CONDITION_KINDS: ReadonlySet<string> = new Set(['text', 'integer', 'decimal', 'uuid', 'date', 'boolean'])

/** The columns of the referenced table a section can be shown by: readable, of a kind with one spelling. */
export function conditionColumns(target: ObjectMeta): ColumnMeta[] {
  return target.columns.filter((column) => column.access.select && CONDITION_KINDS.has(column.type.kind))
}

/**
 * Why a target column cannot be shown by a lookup, or `null`: the generator
 * refuses a display column the account may not read (0027), and one with no
 * text form for a label, as the server's lookup config does (0066). Asked of
 * `isDisplayType`, the rule both of those read.
 */
export function displayBlocker(column: ColumnMeta): string | null {
  if (!readable(column)) return 'This connection may not read it, so it cannot be shown.'
  return isDisplayType(column.type) ? null : `It is ${column.databaseType}, which has no text form for a label, so it cannot be shown.`
}

/**
 * A suggested display column for a lookup's target: the first text column that
 * is not part of the key it points at, else its first column. A suggestion,
 * shown checked for the administrator to confirm or change (plan section 3).
 */
export function suggestedDisplay(target: ObjectMeta, keyColumns: readonly string[]): string[] {
  // Only a column a lookup may show: a label of one the account may not read fails every search (0027), and one with no text form is refused (0066).
  const shown = target.columns.filter((column) => displayBlocker(column) === null)
  const text = shown.find((column) => column.type.kind === 'text' && !keyColumns.includes(column.name))
  const first = text ?? shown[0]
  return first === undefined ? [] : [first.name]
}

/**
 * Why a form's rows cannot be reached through the lookup `field` (0043), or
 * `null`. Asked of `throughProblems`, the function the server runs on
 * publish, so a lookup the policy step offers is one publishing accepts: a
 * key the snapshot says is text is refused there, and here it is said in
 * the same words, after "it"; so is a through by another field than the
 * one a form's rows are saved with their record through, which the bundle
 * check refuses in `togetherPolicyProblems` (0155). Whether the lookup's
 * list is filtered is the policy's question, and the step asks it.
 */
export function throughBlocker(snapshot: MetadataSnapshot, bindings: FormBindings, field: string): string | null {
  const policy: FormPolicy = { version: 1, operations: { read: [], create: [], update: [] }, fields: {}, rowFilters: [], lookups: {}, through: [field] }
  const [problem] = [...throughProblems(snapshot, bindings, policy), ...togetherPolicyProblems(bindings, policy)]
  return problem === undefined ? null : `it ${problem.slice(`through: ${field} `.length)}`
}

/**
 * Columns that could be confirmed as a version column: a non-nullable integer
 * the database does not generate, outside the key, that the account may read
 * and UPDATE (0027). The generator holds a confirmed column to the same rule
 * and refuses one that fails it.
 */
export function versionCandidates(root: ObjectMeta): ColumnMeta[] {
  const key = new Set(root.primaryKey?.columns ?? root.uniqueKeys[0]?.columns ?? [])
  return root.columns.filter(
    (column) =>
      column.type.kind === 'integer' &&
      !column.nullable &&
      column.generated === 'none' &&
      !key.has(column.name) &&
      column.access.select &&
      column.access.update,
  )
}

/** The root's rowversion column, which the database maintains and nobody confirms. */
export function rowversionOf(root: ObjectMeta): ColumnMeta | undefined {
  return root.columns.find((column) => column.type.kind === 'rowversion')
}

/**
 * Columns a policy could pin: ones the person would otherwise write, and that
 * a row filter can compare. A generated column has its value already; one the
 * account may not read would fail every read the pin filters (0027); and a
 * boolean, float, time or timestamp has no spelling both engines compare
 * alike, so the server refuses the filter at publish (0028).
 */
export function pinCandidates(root: ObjectMeta): ColumnMeta[] {
  return root.columns.filter((column) => column.generated === 'none' && rowFilterColumnProblem(root, column.name) === null)
}

/**
 * The proposal to ask for. The pinned columns are the policy's root row
 * filters -- one list, so the generator and the policy cannot disagree about
 * which column the tenant comes from (0011).
 */
export function proposalFor(connection: string, choice: Choice, rowFilters: readonly RowFilterRule[]): ProposalRequest {
  return {
    connection,
    root: { ...choice.root },
    formId: choice.formId,
    title: choice.title,
    lookups: choice.lookups.map((lookup) => ({
      foreignKey: lookup.foreignKey,
      display: [...lookup.display],
      ...(lookup.section === undefined ? {} : { section: { when: lookup.section.when === null ? null : { ...lookup.section.when } } }),
      ...(lookup.together === undefined ? {} : { together: { ...lookup.together } }),
      // Nothing here declares a condition (0189), but a regeneration taken up carries one: left out, the next version would offer every row.
      ...(lookup.onlyWhere === undefined ? {} : { onlyWhere: lookup.onlyWhere.map((condition) => ({ ...condition })) }),
      // Nor a narrowing by its record (0191): left out, the next version would offer every row whatever the record holds.
      ...(lookup.narrowedBy === undefined ? {} : { narrowedBy: lookup.narrowedBy.map((pair) => ({ ...pair })) }),
    })),
    pinned: rowFilters.map((rule) => rule.column),
    ...(choice.versionColumn === null ? {} : { versionColumn: choice.versionColumn }),
    ...(choice.touchColumn === null ? {} : { touchColumn: choice.touchColumn }),
    ...(choice.validity === null ? {} : { validity: { ...choice.validity } }),
    ...(choice.stamps.length === 0 ? {} : { stamps: choice.stamps.map((stamp) => ({ ...stamp, value: { ...stamp.value } })) }),
    // None is the property left out, as the server reads a request without them: a request naming one is discovered with the routines (0161).
    ...(choice.actions.length === 0 ? {} : { actions: choice.actions.map((action) => structuredClone(action)) }),
  }
}

/** Whether a column can hold where a version starts or ends: a date, or an instant (0113). */
function isPoint(column: ColumnMeta): boolean {
  return column.type.kind === 'date' || (column.type.kind === 'timestamp' && column.type.withTimeZone)
}

/**
 * The columns a version of `root` could start and end at (0113): a start is
 * a readable date or instant that may not be NULL and is part of a key of
 * two columns or more; an end, one that may be NULL. What the generator
 * accepts of a pair -- one kind, a key holding the start -- it says itself,
 * in its words, when the form is generated.
 */
export function validityCandidates(root: ObjectMeta): { from: ColumnMeta[]; to: ColumnMeta[] } {
  const keyed = new Set(
    [...(root.primaryKey === null ? [] : [root.primaryKey]), ...root.uniqueKeys].filter((key) => key.columns.length > 1).flatMap((key) => key.columns),
  )
  const points = root.columns.filter((column) => column.access.select && column.generated === 'none' && isPoint(column))
  return { from: points.filter((column) => !column.nullable && keyed.has(column.name)), to: points.filter((column) => column.nullable) }
}

/** Whether a column can take a person: text, as the verified context's id and attributes are (0153). */
function takesPerson(column: ColumnMeta): boolean {
  return column.type.kind === 'text'
}

/** Whether a column can take the time: an instant, a wall clock or a day (0153). */
function takesTime(column: ColumnMeta): boolean {
  return column.type.kind === 'timestamp' || column.type.kind === 'date'
}

/**
 * The columns the server could stamp (0153): of a kind a stamp fills, the
 * database does not generate, and nothing else to the form -- not the key,
 * the version column, a chosen lookup's, a pinned one, or a chain's. What
 * the generator refuses of one it says itself, in its words.
 */
export function stampCandidates(root: ObjectMeta, choice: Choice, rowFilters: readonly RowFilterRule[]): ColumnMeta[] {
  const taken = new Set([
    ...(root.primaryKey?.columns ?? root.uniqueKeys[0]?.columns ?? []),
    ...(choice.versionColumn === null ? [] : [choice.versionColumn]),
    ...choice.lookups.flatMap((lookup) => root.foreignKeys.find((foreignKey) => foreignKey.name === lookup.foreignKey)?.columns ?? []),
    ...rowFilters.map((rule) => rule.column),
    ...(choice.validity === null ? [] : [choice.validity.from, choice.validity.to]),
  ])
  return root.columns.filter((column) => column.generated === 'none' && !taken.has(column.name) && (takesPerson(column) || takesTime(column)))
}

/** An audit column's name: who or when a row was created or changed (0153), in any case. */
const AUDIT_NAME = /^(created|changed|updated|modified)_(by|at|on|date)$/i

/**
 * What a column's name suggests it is stamped with (0153), or `null`: who
 * for a `_by`, when for an `_at`, `_on` or `_date`; on create for a
 * `created_`, and on both writes for a `changed_`, `updated_` or
 * `modified_`, which a create sets as well as every update. Only where the
 * column's kind can take it: an integer `created_by` is a reference to
 * somebody, which a stamp cannot fill. A suggestion is shown, never sent:
 * the administrator ticks it, as they confirm a version column.
 */
export function stampSuggestion(column: ColumnMeta): Omit<StampChoice, 'column'> | null {
  const named = AUDIT_NAME.exec(column.name)
  if (named === null) return null
  const [, act = '', what = ''] = named
  const on = act.toLowerCase() === 'created' ? 'create' : 'both'
  if (what.toLowerCase() === 'by') return takesPerson(column) ? { value: { kind: 'actor' }, on } : null
  return takesTime(column) ? { value: { kind: 'time' }, on } : null
}

/** The stamp a column starts with when it is ticked: its suggestion, or what its kind takes, on create. */
export function startingStamp(column: ColumnMeta): StampChoice {
  const suggested = stampSuggestion(column)
  if (suggested !== null) return { column: column.name, ...suggested }
  return { column: column.name, value: takesTime(column) ? { kind: 'time' } : { kind: 'actor' }, on: 'create' }
}

/** What fills a column, as the stamp's control offers it: who for a text, when for a time. */
export function stampValues(column: ColumnMeta): Array<StampChoice['value']['kind']> {
  return takesTime(column) ? ['time'] : ['actor', 'attribute']
}

/** What is wrong with a choice before it is sent, in words; the server and the generator check again. */
export function choiceProblems(choice: Choice, rowFilters: readonly RowFilterRule[]): string[] {
  const problems: string[] = []
  if (!isFormId(choice.formId))
    problems.push(
      `The form id must start with a lower-case letter or digit and hold only those, dot, hyphen or underscore, up to ${String(FORM_ID_MAX)} characters.`,
    )
  if (choice.title.trim() === '') problems.push('The form needs a title.')
  for (const lookup of choice.lookups) {
    if (lookup.display.length === 0) problems.push(`${lookup.foreignKey} needs at least one column to show.`)
    // The server's reading of a request's bounds, in its words (0155): a box left empty is no number, and JSON has none to send.
    const bounds = lookup.together === undefined ? null : boundsProblem(lookup.together)
    if (bounds !== null) problems.push(`${lookup.foreignKey} is saved with its record, and ${bounds}.`)
  }
  for (const rule of rowFilters) {
    if (rule.attribute.trim() === '') problems.push(`Name the trusted attribute ${rule.column} is pinned to.`)
  }
  for (const stamp of choice.stamps) {
    if (stamp.value.kind === 'attribute' && stamp.value.attribute.trim() === '') problems.push(`Name the attribute ${stamp.column} is stamped with.`)
    // A pin filters every read by the column; a stamp filters nothing (0153).
    if (rowFilters.some((rule) => rule.column === stamp.column)) problems.push(`${stamp.column} is pinned and stamped: unpin it, or leave it unstamped.`)
  }
  return problems
}
