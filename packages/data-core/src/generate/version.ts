/**
 * The bindings version this release writes and reads.
 *
 * 2 since 0027, which replaced a field's one `writable` flag with what it
 * writes on each operation. A version-1 file says nothing about which
 * operation a field is written on, so it cannot be read as version 2 by
 * guessing; it is refused, and the form republished.
 */
export const BINDINGS_VERSION = 2

/**
 * The spec version of every generated document that narrows no lookup by
 * its record: every form but those, and every action's dialog.
 *
 * Spec 5 since 0118, for a field's help text from its column's comment,
 * which spec 5 brought: a host page whose renderer is older than
 * `@formancy/*` 0.8.0 refuses such a document outright, which the record
 * names as the move's cost. Spec 3 before it (0042). A field's `default`,
 * its column's constant one, is spec 5's too (0149). Spec 6 adds only a
 * time's or an instant's `precision`, which no generated field carries.
 * Kept where spec 7 is written for a narrowing form, so a renderer at
 * 0.14.0 still opens every form that uses nothing of 7 (0193).
 */
export const PLAIN_SPEC_VERSION = '5'

/**
 * The spec version of a generated form that narrows a lookup by its record
 * (0191, 0193): spec 7 brought a sourced select's `optionsReads`
 * (formancy.ai 0252), which tells the lookup's list the answers that
 * narrow it, and which no earlier spec holds. A renderer at 0.14.0 or
 * earlier refuses the whole form, which 0193 names as its cost.
 * `generatedSpecVersion` (`reads.ts`) says which of the two a form is.
 */
export const NARROWING_SPEC_VERSION = '7'

/**
 * The spec versions the data server serves a stored version in: the two
 * the generator writes, and spec 3, which every release before 0118 wrote,
 * so a version stored before the move is still served rather than refused
 * as corrupt. Never spec 4 or spec 6, which no release generated, though
 * the validator accepts both: a stored document that says either was
 * edited by hand. Which of 3, 5 and 7 a stored document may say is its
 * bindings' to decide (`readsProblems`, 0193).
 */
export const SERVED_SPEC_VERSIONS: readonly string[] = ['3', PLAIN_SPEC_VERSION, NARROWING_SPEC_VERSION]

/**
 * Why bindings of this version cannot be read, or `null`.
 *
 * One function for every reader — the planner, the lookup configuration,
 * drift review and the server's bundle check — so none of them can accept a
 * version another refuses.
 */
export function bindingsVersionProblem(version: unknown): string | null {
  if (version === BINDINGS_VERSION) return null
  if (version === 1) return 'bindings version 1 were published before 0027 (per-operation writes); republish the form'
  return `Bindings version ${String(version)} is not one this release reads`
}
