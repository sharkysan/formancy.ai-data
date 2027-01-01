import { canonicalize } from '@formancy/spec'
import { offeredFor } from '../generate/offers.js'
import type { FieldBinding, FormBindings, SectionBinding } from '../generate/types.js'
import type { MetadataSnapshot } from '../metadata.js'
import { deleteProblems } from '../policy/cascades.js'
import { authorizeOperation, readableFields } from '../policy/evaluate.js'
import { byCodepoint, OPERATIONS } from '../policy/inputs.js'
import { formGroup } from '../presentation/group.js'
import type { FormPolicy, PolicyContext, PolicyOperation } from '../policy/types.js'
import type { FormMenu, FormMenuChild, LookupOpen } from '../runtime.js'
import { formValue } from './answers.js'
import { childLookups, parentKey, referencingFields } from './children.js'
import type { ChildLookup, ParentKey, PublishedTable } from './children.js'
import { listable } from './list.js'
import { menuSaves, menuTogether, togetherChildren } from './together.js'
import type { MenuSaves, MenuTogether } from './together.js'

/*
 * The forms a person's menu names, and the children under each (0045):
 * decided from the published bundles and the policy alone, asking no
 * database, so a menu over many forms is no statement at all. What the
 * database as it is now still allows is decided when a form is opened
 * (`GET /v1/forms/:id`, 0041), and on every request after.
 *
 * Pure and isomorphic, as the planners are.
 */

/**
 * The operations this person may use on the form as published, in read,
 * create, update, delete order: those the policy grants them -- an
 * operation it cannot scope for their context is not granted
 * (`authorizeOperation`) -- of those the bindings offer for a write alone,
 * by `offeredFor`, which reads an absent flag as not offered: every form
 * published before 0050 says nothing of delete, and offers none (0050);
 * and a together child offers no create or delete alone, its rows being
 * added and removed with their record (0155). `GET /v1/forms/:id` narrows
 * this by the database as it is now; the menu says it as it is. One
 * function, so the two cannot disagree about the policy. Both narrow it
 * once more, alike: a record a together child requires rows of is offered
 * no create where the person could not make the save that creates it with
 * them (`formMenu`, whose answer the form route reads too). Delete is not
 * offered where `deleteProblems` finds a reason, so a stored form whose
 * delete the snapshot cannot vouch for still lists read, create and update
 * (0256).
 */
export function grantedOperations(bindings: FormBindings, policy: FormPolicy, context: PolicyContext, snapshot: MetadataSnapshot): PolicyOperation[] {
  const offered = OPERATIONS.filter(
    (operation) => (operation === 'read' || offeredFor(bindings, operation, null)) && authorizeOperation(policy, context, operation).ok,
  )
  return offered.includes('delete') && deleteProblems(snapshot, bindings, policy).length > 0 ? offered.filter((operation) => operation !== 'delete') : offered
}

/** One published form as the menu reads it: its id, its title, what its presentation says of its group, and what deciding its entry needs. */
export interface MenuBundle extends PublishedTable {
  id: string
  title: string
  /** The presentation's `group` (0143): left out where it says nothing, or the bundle has no presentation. */
  group?: string | null
  policy: FormPolicy
}

/**
 * One published form as one person's menu reads it, from its bundle alone:
 * the group it is listed under, the operations the policy grants them, the
 * fields they may narrow its list by (`listable`, which the list route
 * asks; `null` when they are offered no list of it), and what its records
 * offer a child and what its lookups reference (`parentKey`,
 * `childLookups`). Empty but for its names, its operations and its
 * together lookup when they may not read it: nothing more of it is
 * needed.
 */
export interface MenuForm {
  id: string
  title: string
  /** The group it is listed under (`formGroup`, 0143). */
  group: string | null
  operations: PolicyOperation[]
  listedBy: string[] | null
  key: ParentKey | null
  lookups: ChildLookup[]
  /** The column fields this person may read, each with the column it is bound to: what a section's condition is read from (0109). */
  readable: ColumnBinding[]
  /** Its together lookup (0155), read whether or not this person may read the form, since a bound applies to everyone; `null` where it has none. */
  together: MenuTogether | null
  /** What its records need of the form itself to carry a save of their rows (`menuSaves`), `null` where they cannot or this person may not read it. */
  saves: MenuSaves | null
}

type ColumnBinding = Extract<FieldBinding, { kind: 'column' }>

/**
 * `bundle`'s `MenuForm` for this person. Everything the menu reads of a
 * bundle is read here, so bindings a hand edit left in a shape its check
 * does not read throw here, for this form alone, and the caller leaves it
 * out; `formMenu` only compares what this read.
 */
export function menuForm(bundle: MenuBundle, context: PolicyContext): MenuForm {
  const operations = grantedOperations(bundle.bindings, bundle.policy, context, bundle.snapshot)
  const named = { id: bundle.id, title: bundle.title, group: formGroup(bundle.group, bundle.bindings.root, bundle.snapshot.kind) }
  const together = menuTogether(bundle, context)
  if (!operations.includes('read')) return { ...named, operations, listedBy: null, key: null, lookups: [], readable: [], together, saves: null }
  const listed = listable(bundle.snapshot, bundle.bindings, bundle.policy, context)
  const fields = readableFields(bundle.policy, context, bundle.bindings)
  const read = new Set(fields.ok ? fields.fields : [])
  const readable = bundle.bindings.fields.filter((binding): binding is ColumnBinding => binding.kind === 'column' && read.has(binding.field))
  return {
    ...named,
    operations,
    listedBy: listed.ok ? [...listed.fields] : null,
    key: parentKey(bundle),
    lookups: childLookups(bundle),
    readable,
    together,
    saves: menuSaves(bundle),
  }
}

/**
 * Where a section's child shows under `parent`'s records (0109): the
 * parent's field this person may read that is bound to the condition's
 * column, as the same type, and the condition's value as that field's
 * answer holds it -- or `null`, which shows the section always: no
 * condition, or one on a column the parent does not show this person.
 */
function sectionWhen(parent: MenuForm, section: SectionBinding): FormMenuChild['when'] {
  const when = section.when
  if (when === null) return null
  const binding = parent.readable.find((candidate) => candidate.column === when.column && canonicalize(candidate.type) === canonicalize(when.type))
  if (binding === undefined) return null
  return { field: binding.field, equals: formValue(binding, when.type.kind === 'boolean' ? when.value === 'true' : when.value) }
}

/**
 * The menu of `forms` for the person they were read for: every form the
 * policy lets them read, in codepoint order of its id, and nothing about
 * any other. A form they may only create with is not named either: the
 * menu opens grids, and a grid reads.
 *
 * Under each form, the children a page may show below one of its records:
 * another form named in this menu -- a form can be its own child -- whose
 * rows reference that record through a lookup field (`referencingFields`,
 * as `childFields` decides it), whose list this person is offered, and
 * whose field they may read, which a list's `parent` must be. So a child is
 * named only where a page asking its list with that parent would be served
 * by the policy; the database as it is now, which can still refuse a page
 * as drift, is asked when the child form is opened.
 *
 * A child whose rows are saved with the record (0155) carries its
 * `TogetherChild`: its bounds and what this person may do with its rows in
 * a save of the record. A form whose records a together child requires
 * rows of is not offered `create` where this person could not make that
 * save: the child is not one of its children here, or its `TogetherChild`
 * gives them no create of the child's rows with the record -- every such
 * child of every form, read or not, since a bound applies to everyone. The
 * create route refuses a plain create of such a record whoever asks
 * (0155): it is created with its rows, in a save.
 */

export function formMenu(forms: readonly MenuForm[]): FormMenu {
  const named = forms.filter((form) => form.operations.includes('read')).sort((left, right) => byCodepoint(left.id, right.id))
  return {
    forms: named.map((parent) => {
      const saved = togetherChildren(parent, forms)
      const children: FormMenuChild[] = []
      for (const child of named) {
        if (child.listedBy === null) continue
        for (const field of referencingFields(parent.key, child.lookups)) {
          if (!child.listedBy.includes(field)) continue
          const section = child.lookups.find((lookup) => lookup.field === field)?.section ?? null
          const together = saved.find((entry) => entry.form.id === child.id && entry.field === field)?.together
          children.push({
            form: child.id,
            field,
            one: section !== null,
            when: section === null ? null : sectionWhen(parent, section),
            ...(together === undefined ? {} : { together }),
          })
        }
      }
      const shown = (id: string, field: string): boolean => children.some((child) => child.form === id && child.field === field)
      const unsaved = saved.some((entry) => entry.required && !(shown(entry.form.id, entry.field) && entry.together.created.create))
      const operations = unsaved ? parent.operations.filter((operation) => operation !== 'create') : [...parent.operations]
      return { id: parent.id, title: parent.title, group: parent.group, operations, children }
    }),
  }
}

/**
 * Each lookup of `open` this person may read, with the forms of `forms` they
 * may read its record in (0140): `formMenu`'s rule for a child read the
 * other way, a form whose key is what the lookup references
 * (`referencingFields`). A lookup no such form is over is not named. No list
 * is asked of: the record opens by its token, as a read.
 */
export function lookupOpens(open: MenuBundle, context: PolicyContext, forms: readonly MenuForm[]): LookupOpen[] {
  const fields = readableFields(open.policy, context, open.bindings)
  if (!fields.ok) return []
  const readable = new Set(fields.fields)
  const named = forms.filter((form) => form.operations.includes('read')).sort((left, right) => byCodepoint(left.id, right.id))
  return childLookups(open)
    .filter((lookup) => readable.has(lookup.field))
    .flatMap((lookup) => {
      const into = named.filter((form) => referencingFields(form.key, [lookup]).length > 0)
      return into.length === 0 ? [] : [{ field: lookup.field, forms: into.map(({ id, title }) => ({ id, title })) }]
    })
}
