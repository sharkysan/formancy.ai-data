import { useState } from 'react'
import type { ReactElement } from 'react'
import { offeredFor, readTogether, readTogetherReason, unsettableField } from '@formancy/data-core'
import type { FormBindings, FormPolicy } from '@formancy/data-core'
import type { FormSchema } from '@formancy/spec'
import { useFocusAfterRender } from './focus.js'
import { RoleBoxes } from './policy-bulk-roles.js'
import { withBulkUpdate } from './policy-model.js'

/** What changing chosen records together does, read with every box: the host page's confirmation says it again before each request (0176). */
export const CHANGE_NOTE =
  'A person given this changes up to a page of the records they chose in one request, each field ticked here that they tick set to one value in every one, each record on its own, as an update of it alone, at the version their page read it at: one that cannot be changed is named, and the others are changed. A set can end half changed, record by record, and nothing is undone.'

/** Why nothing is offered: the form offers no update of a record alone. */
export const NO_UPDATE = 'This form offers no update, so none of its records are changed together.'

/** Why nothing is offered yet: nobody may update with the form. */
export const NOBODY_UPDATES = 'Nobody may update with this form yet: a role given update above can then be given this too.'

/** While a role or a field, but not both, is ticked: a grant of nobody or of nothing is no grant. */
export const NOTHING_YET = 'Nothing is granted until a role and a field are both ticked.'

/** Under a role the grant names that may not update: what the server's policy check says too. */
const mayNot = (role: string): string =>
  `${role} may not update with this form, so the server refuses this grant until it is unticked or ${role} is given update above.`

interface GrantProps {
  bindings: FormBindings
  policy: FormPolicy
  /** The form as the Presentation step leaves it: what a rule of it reads is asked of it, as the bundle's check asks (0175). */
  document: FormSchema
  /** Each field's label, as the Fields list names it. */
  labels: Readonly<Record<string, string>>
  /** The policy check's id, where the keyboard goes when an untick leaves no box to go to. */
  check: string
  onPolicy: (next: FormPolicy) => void
}

/** A grant as ticked here: its roles and fields, in the order offered. */
interface Ticked {
  roles: readonly string[]
  fields: readonly string[]
}

const NONE: Ticked = { roles: [], fields: [] }

/**
 * Who may change the chosen records of a page together, and in which
 * fields (0175, 0176), as `FormPolicy.bulk.update` holds it: a box for each
 * role given update and one for each field of the form, none ticked by
 * default -- absent is nobody's -- read with a note of what it does. A
 * field no change of chosen records may set is shown unticked and not
 * offered, saying why in the words of the server's own checks: the key, a
 * field written on create only, one the database writes or the server
 * stamps, one a row filter pins, a version chain's, the field a together
 * child's rows are saved with (`unsettableField`, 0175), one a rule of the
 * form reads together with another (`readTogether`), and one a role ticked
 * may not write -- every role a grant names must write each of its fields
 * -- or, while none is, one nobody given update writes. A field or a role
 * the grant names that is refused keeps its box, ticked, described by why,
 * until it is unticked -- a field the form no longer binds among them,
 * after the form's own. Offered only where an update of one record alone
 * is, which a together child's rows have (0155); where nobody may update
 * yet, it says so.
 *
 * What it publishes is exactly `bulk.update { roles, fields }`, and none
 * while no role or no field is ticked: a box ticked alone is held here,
 * said as granting nothing yet in a live region of its own, until the
 * other is. A grant on a form that offers no update is the policy check's
 * to name, with no Remove of its own, as 0175 left it.
 *
 * The roles' boxes are a deletion's and a create's (`RoleBoxes`), so a
 * refused role unticked away leaves the keyboard where theirs does; a
 * field's box that an untick takes away or stops offering moves it the
 * same way (0187).
 */
export function BulkChangeGrant({ bindings, policy, document, labels, check, onPolicy }: GrantProps): ReactElement {
  const granted = policy.bulk?.update
  // A tick of one kind alone is the step's own until the other's; a whole grant it held that the policy no longer holds is gone.
  const [draft, setDraft] = useState<Ticked>(NONE)
  const shown: Ticked = granted ?? (draft.roles.length > 0 && draft.fields.length > 0 ? NONE : draft)
  const offered = offeredFor(bindings, 'update', null)
  const write = (next: Ticked): void => {
    setDraft(next)
    onPolicy(withBulkUpdate(policy, next.roles, next.fields))
  }
  return (
    <fieldset>
      <legend>Who may change chosen records together, and in which fields</legend>
      <p className="hint" id="bulk-change-note">
        {CHANGE_NOTE}
      </p>
      {!offered ? (
        <p className="none">{NO_UPDATE}</p>
      ) : (
        <>
          <RoleBoxes
            holders={policy.operations.update}
            granted={shown.roles}
            id="bulk-change-role"
            note="bulk-change-note"
            nobody={NOBODY_UPDATES}
            refused={mayNot}
            check={check}
            legend="Roles that may change them"
            onRoles={(roles) => write({ ...shown, roles })}
          />
          {(policy.operations.update ?? []).length === 0 && shown.roles.length === 0 ? null : (
            <ChangeFields bindings={bindings} policy={policy} document={document} labels={labels} check={check} shown={shown} onTicked={write} />
          )}
          {/* Always drawn, so the line is heard as a box ticked alone makes it, and as the other's tick takes it away. */}
          <p className="hint" role="status">
            {(shown.roles.length === 0) === (shown.fields.length === 0) ? '' : NOTHING_YET}
          </p>
        </>
      )}
    </fieldset>
  )
}

/**
 * Why no change of chosen records may set `field`, in the server's words
 * after its label, or null where one may: the bindings' and the policy's
 * own refusal (`unsettableField`), a rule's (`readTogether`), or a role
 * that may not write it -- each role ticked that may update, as the check
 * asks of every role the grant names (`bulk-fit.ts`); while none is, any
 * given update, nobody of whom writes it.
 */
function refusal(
  props: Pick<GrantProps, 'bindings' | 'policy'> & { shown: Ticked },
  together: ReadonlyMap<string, string>,
  field: string,
  label: string,
): string | null {
  const { bindings, policy, shown } = props
  const unsettable = unsettableField(policy, bindings, field)
  if (unsettable !== null) return `${label} ${unsettable}.`
  const target = together.get(field)
  if (target !== undefined) return `${label} ${readTogetherReason(target)}.`
  const writers = policy.fields[field]?.write ?? []
  const ticked = shown.roles.filter((role) => policy.operations.update.includes(role))
  if (ticked.length === 0) return policy.operations.update.some((role) => writers.includes(role)) ? null : `Nobody given update may write ${label}.`
  const not = ticked.filter((role) => !writers.includes(role))
  return not.length === 0 ? null : `${label} is not one ${not.join(' or ')} may write.`
}

/**
 * A box for each field of the form, in its order, then any the grant names
 * that the form does not bind, by its key: offered, or unticked and not
 * offered, saying why -- and kept, ticked, where the grant names it.
 *
 * An untick that takes a box away -- a field the form does not bind -- or
 * stops offering it -- a refused field's -- moves the keyboard to the next
 * box still offered, the one drawn in its place first, else to the last
 * one offered before it, else to the policy check (focus.ts), never to the
 * top of the page, where the browser drops the focus of an element that
 * leaves or turns disabled (0187). An untick changes no role, so what is
 * refused is what it was; only the box unticked is drawn otherwise.
 */
function ChangeFields(props: Omit<GrantProps, 'onPolicy'> & { shown: Ticked; onTicked: (next: Ticked) => void }): ReactElement {
  const { bindings, document, labels, check, shown, onTicked } = props
  const focusAfter = useFocusAfterRender()
  const together = readTogether(document)
  const bound = bindings.fields.map((binding) => binding.field)
  const fields = [...bound, ...shown.fields.filter((field) => !bound.includes(field))]
  const why = (field: string): string | null => refusal(props, together, field, labels[field] ?? field)
  const boxOf = (index: number): string => `bulk-change-field-${String(index)}`
  const untick = (field: string, at: number): void => {
    const next = { ...shown, fields: fields.filter((each) => each !== field && shown.fields.includes(each)) }
    onTicked(next)
    if (bound.includes(field) && why(field) === null) return
    // The boxes as the untick draws them: a field the form does not bind gone, the one after it moved up under its id.
    const drawn = [...bound, ...next.fields.filter((each) => !bound.includes(each))]
    const open = (each: string): boolean => next.fields.includes(each) || why(each) === null
    const after = drawn.findIndex((each, index) => index >= at && open(each))
    const before = drawn.findLastIndex((each, index) => index < at && open(each))
    focusAfter(after >= 0 ? boxOf(after) : before >= 0 ? boxOf(before) : check)
  }
  return (
    <fieldset className="nested">
      <legend>Fields they may set</legend>
      {fields.map((field, index) => {
        const id = boxOf(index)
        const label = labels[field] ?? field
        const refused = why(field)
        const ticked = shown.fields.includes(field)
        return (
          <div className="choice" key={field}>
            <div className="check">
              <input
                type="checkbox"
                id={id}
                checked={ticked}
                disabled={!ticked && refused !== null}
                aria-describedby={refused === null ? 'bulk-change-note' : `${id}-refused bulk-change-note`}
                onChange={(event) =>
                  event.target.checked
                    ? onTicked({ ...shown, fields: fields.filter((each) => each === field || shown.fields.includes(each)) })
                    : untick(field, index)
                }
              />
              <label htmlFor={id}>{label}</label>
            </div>
            {refused === null ? null : (
              <p className="cannot-tell" id={`${id}-refused`}>
                {refused}
              </p>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}
