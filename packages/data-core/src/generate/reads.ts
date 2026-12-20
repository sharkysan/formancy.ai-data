import type { FieldDef, FormSchema } from '@formancy/spec'
import { isRecord } from '../presentation/layout.js'
import type { FieldBinding } from './types.js'
import { NARROWING_SPEC_VERSION, PLAIN_SPEC_VERSION } from './version.js'

/*
 * What a generated form tells a lookup's list (0193). A lookup narrowed
 * by its record (0191) is offered rows only where the browser's search
 * sends the answers that narrow it, and a renderer sends a list the
 * answers its field's `optionsReads` names (formancy.ai 0252), spec 7's
 * and no earlier spec's. So a form that narrows a lookup is written in
 * spec 7, its narrowed lookup's select naming the fields that narrow it,
 * and every other generated document stays in spec 5, which a renderer
 * at 0.14.0 still reads. The generator writes both from the bindings, and
 * the server holds every stored form, base and dialog to them by the same
 * functions, so the two cannot disagree about one form.
 */

/**
 * The fields a narrowing names, as spec 7's `optionsReads` lists them:
 * each field that writes a column it compares, once, in the order its
 * pairs name them -- formancy refuses an entry named twice. A generated
 * form is flat, so a field's key is its data path. `null` for a narrowing
 * in a shape no generator writes, a hand's on the store, which the
 * request's comparison refuses in words of its own (`bundle-format2.ts`).
 */
function namedBy(narrowedBy: unknown): string[] | null {
  if (!Array.isArray(narrowedBy)) return null
  const fields = (narrowedBy as unknown[]).map((pair) =>
    isRecord(pair) && isRecord(pair['by']) && typeof pair['by']['field'] === 'string' ? pair['by']['field'] : null,
  )
  return fields.every((field) => field !== null) ? [...new Set(fields)] : null
}

/** Whether `binding` is a lookup narrowed by its record (0191). */
const narrowed = (binding: FieldBinding): boolean => binding.kind === 'lookup' && binding.narrowedBy !== undefined

/** The spec version a form with these bindings is generated in: 7 where a lookup is narrowed by its record, 5 otherwise. */
export function generatedSpecVersion(fields: readonly FieldBinding[]): typeof PLAIN_SPEC_VERSION | typeof NARROWING_SPEC_VERSION {
  return fields.some(narrowed) ? NARROWING_SPEC_VERSION : PLAIN_SPEC_VERSION
}

/** The fields a lookup's list is told, or `undefined` for a field nothing narrows: what its select's `optionsReads` says. */
export function readsOf(binding: FieldBinding): string[] | undefined {
  return binding.kind === 'lookup' && binding.narrowedBy !== undefined ? (namedBy(binding.narrowedBy) ?? []) : undefined
}

/** The planned fields as the form declares them: each narrowed lookup's select told the answers that narrow it, every other field as it is. */
export function readingFields(planned: ReadonlyArray<{ field: FieldDef }>, fields: readonly FieldBinding[]): FieldDef[] {
  return planned.map(({ field: def }) => {
    const binding = fields.find((each) => each.field === def.key)
    const reads = binding === undefined ? undefined : readsOf(binding)
    return reads === undefined ? def : { ...def, optionsReads: reads }
  })
}

/** A list's reads as a sentence names them: each field quoted, or nothing. */
const said = (reads: readonly string[] | undefined): string => (reads === undefined ? 'nothing' : reads.map((entry) => JSON.stringify(entry)).join(', '))

/** Every field of `defs`, those of each group or repeater among them included. */
function everyField(defs: readonly FieldDef[]): FieldDef[] {
  return defs.flatMap((def) => [def, ...everyField(def.fields ?? [])])
}

/**
 * Why a stored `form` does not say what `fields`, its bindings, need of
 * it, or nothing: the version -- 7 exactly where a lookup is narrowed by
 * its record, never 7 where none is, so spec 5 or a version stored as
 * spec 3 before 0118 -- and on every field the reads its narrowing names
 * and no others. An action's dialog is asked with no bindings. Asked by
 * the server of every form, base and dialog it reads, since a version
 * edited by hand could serve a narrowed lookup told nothing, which offers
 * nothing while its save still checks, or put spec 7 before a renderer at
 * 0.14.0 for nothing the form uses.
 */
export function readsProblems(form: FormSchema, fields: readonly FieldBinding[]): string[] {
  const problems: string[] = []
  const version = JSON.stringify(form.specVersion)
  const narrows = fields.some(narrowed)
  if (narrows && form.specVersion !== NARROWING_SPEC_VERSION)
    problems.push(
      `is spec ${version}, and this server generates a form that narrows a lookup by its record in spec "${NARROWING_SPEC_VERSION}", whose optionsReads tells the lookup's list the answers that narrow it (0193)`,
    )
  if (!narrows && form.specVersion === NARROWING_SPEC_VERSION)
    problems.push(`is spec ${version}, which this server generates only for a form that narrows a lookup by its record, and this one narrows none (0193)`)
  const held = (def: FieldDef, expected: string[] | undefined): void => {
    if (JSON.stringify(def.optionsReads) !== JSON.stringify(expected))
      problems.push(`field ${def.key} tells its list ${said(def.optionsReads)}, where its bindings narrow it by ${said(expected)} (0193)`)
  }
  for (const def of form.model.fields) {
    const binding = fields.find((each) => each.field === def.key)
    const named = binding?.kind === 'lookup' && binding.narrowedBy !== undefined ? namedBy(binding.narrowedBy) : undefined
    // A narrowing no generator writes is the request comparison's to name; its field's reads say nothing more.
    if (named !== null) held(def, named)
    // The bindings name the form's own fields; one a hand nested in a group or a repeater is no lookup's, and tells nothing.
    for (const nested of everyField(def.fields ?? [])) held(nested, undefined)
  }
  return problems
}
