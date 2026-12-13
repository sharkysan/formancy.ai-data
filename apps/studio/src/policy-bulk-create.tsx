import type { ReactElement } from 'react'
import { offeredFor, offers } from '@formancy/data-core'
import type { FormBindings, FormPolicy } from '@formancy/data-core'
import { useFocusAfterRender } from './focus.js'
import { RoleBoxes, StrayGrant } from './policy-bulk-roles.js'
import { withBulkCreateRoles } from './policy-model.js'

/** What creating records from a file does, read with every box: what the host page's Import CSV does with the grant (0183, 0185). */
export const FILE_NOTE =
  'A person given this creates records from a CSV file on the host page, a page of its lines in each request: every line is checked first, then each is created on its own, as a create of it alone, writing only the fields their create may write. A line that cannot be created is named, and the others are created. A file can end half created, line by line, and nothing is undone; a file sent twice creates its records twice where no unique key refuses them.'

/** Why nothing is offered: the form offers no create at all. */
export const NO_CREATE = 'This form offers no create, so none of its records are created from a file.'

/** Why nothing is offered: a together child's rows are created only in a save of their record (0155). */
export const CREATED_WITH = 'Rows of this form are created only with the record they are saved with, in its save, so none are created from a file.'

/** Why nothing is offered yet: nobody may create with the form. */
export const NOBODY_CREATES = 'Nobody may create with this form yet: a role given create above can then be given this too.'

/** Under a role the grant names that may not create: what the server's policy check says too. */
const mayNot = (role: string): string =>
  `${role} may not create with this form, so the server refuses this grant until it is unticked or ${role} is given create above.`

/**
 * Who may create a form's records from the lines of a file (0183, 0186),
 * as `FormPolicy.bulk.create` holds it: a box for each role given create,
 * unticked by default -- absent is nobody's -- read with a note of what it
 * does. It names no fields: each line is a create of its own, under the
 * create's own field grants. Offered only where a create of one record
 * alone is, `bulk-fit.ts`'s `createFit`: a form that offers no create, a
 * together child, whose rows are created only in a save of their record
 * (0155) though its policy grants the create that save uses, and a form
 * nobody may create with yet each say why there is nothing to tick. A role
 * the grant names that may not create keeps its box, ticked and described
 * by why the server refuses it, as the check says in its words; on a form
 * that offers none, the grant -- left from a generation that offered
 * create, or imported, naming somebody or nobody -- is listed to be
 * removed (`StrayGrant`), its Remove taking the create grant alone.
 *
 * Every edit here keeps who may delete or change chosen records together
 * as the policy holds them (`withBulkCreateRoles`), and theirs keep this.
 */
export function BulkCreateGrant({
  bindings,
  policy,
  onPolicy,
  check,
}: {
  bindings: FormBindings
  policy: FormPolicy
  onPolicy: (next: FormPolicy) => void
  /** The policy check's id, where the keyboard goes when a grant the form cannot offer is removed, or the last box is unticked away. */
  check: string
}): ReactElement {
  // Here, not in the notice: the notice goes with the grant, before the keyboard is moved.
  const focusAfter = useFocusAfterRender()
  const why = !offers(bindings, 'create') ? NO_CREATE : !offeredFor(bindings, 'create', null) ? CREATED_WITH : null
  const granted = policy.bulk?.create?.roles
  const remove = (): void => {
    onPolicy(withBulkCreateRoles(policy, []))
    focusAfter(check)
  }
  return (
    <fieldset>
      <legend>Who may create records from a file</legend>
      <p className="hint" id="bulk-create-note">
        {FILE_NOTE}
      </p>
      {why !== null ? (
        <p className="none">{why}</p>
      ) : (
        <RoleBoxes
          holders={policy.operations.create}
          granted={granted ?? []}
          id="bulk-create"
          note="bulk-create-note"
          nobody={NOBODY_CREATES}
          refused={mayNot}
          check={check}
          onRoles={(roles) => onPolicy(withBulkCreateRoles(policy, roles))}
        />
      )}
      {why === null || granted === undefined ? null : (
        <StrayGrant
          id="bulk-create-stray"
          said={
            granted.length === 0
              ? 'The policy holds a grant of creating records from a file that names nobody, which this form cannot offer.'
              : `The policy grants ${granted.join(', ')} the creation of records from a file, which this form cannot offer.`
          }
          what="the grant of creating records from a file"
          onRemove={remove}
        />
      )}
    </fieldset>
  )
}
