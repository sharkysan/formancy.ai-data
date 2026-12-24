import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, within } from '@testing-library/react'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { viewProblems } from '@formancy/data-core'
import type { StoredListView } from '@formancy/data-core'
import { createAdminClient } from './api.js'
import type { Bundle, ProposalRequest } from './api.js'
import { audit, chooseOrder, focusedName, generateOrder, goTo, offerOnly, paragraphs, pressEnter, signIn, unnamed, writeOrderPolicy } from './test-studio.js'
import type { User } from './test-studio.js'
import { startPlane, TOKENS } from './test-server.js'
import type { TestPlane } from './test-server.js'
import { addCondition, addSort, fill, nameView, opensTheGrid, pressSave, rows, savedViews, saveView, viewForm, viewsPanel } from './test-views.js'
import { buildableOffers } from './list-views.js'
import { draftOfView, viewOf } from './view-form.js'
import type { FilterableField } from '@formancy/data-core'

/**
 * A form's list views (0105), made in the Presentation step: named
 * conditions and an order a person picks above the form's grid, built from
 * what the form's list offers, by the fields' labels, each condition's
 * boxes the Browse step's; checked by the server's own checks before they
 * are saved, kept in the workbench beside the session, and published in
 * the presentation, where the stored version holds them -- against the
 * real server behind the fake `fetch`.
 */
let plane: TestPlane

beforeEach(async () => {
  plane = await startPlane()
})

afterEach(async () => {
  cleanup()
  await plane.close()
})

/** Signed in, the order generated as the journey generates it, and the Presentation step open. */
async function toViews(): Promise<User> {
  const user = await signIn(plane)
  await generateOrder(user)
  await goTo(user, 'Presentation')
  return user
}

/** The options of a select in `container`, as their text. */
const options = (container: HTMLElement, name: string) =>
  within(within(container).getByRole('combobox', { name }))
    .getAllByRole('option')
    .map((option) => option.textContent)

/** What the panel's live line last said. */
const said = () =>
  within(viewsPanel())
    .getAllByRole('paragraph')
    .find((paragraph) => paragraph.getAttribute('aria-live') === 'polite')?.textContent

/** The refusal under the form: its lead and each reason. */
function refusal(): string[] {
  const alert = within(viewForm()).getByRole('alert')
  return [
    ...paragraphs(alert),
    ...within(alert)
      .getAllByRole('listitem')
      .map((item) => item.textContent ?? ''),
  ]
}

/** The bindings the studio generated, proposed again with the request it sent: what the server fits a view to. */
async function bindingsSent(): Promise<Bundle['bindings']> {
  const request = plane.requests.find((entry) => entry.method === 'POST' && entry.path === '/v1/form-proposals')?.body as ProposalRequest
  const proposal = await createAdminClient({ token: TOKENS.admin, fetch: plane.fetch }).propose(request)
  if (!proposal.ok) throw new Error(proposal.message)
  return proposal.value.bindings
}

describe('making a view', () => {
  // The whole path a view takes: made by keyboard in the panel, said in
  // words, kept while the person goes on to the policy, sent with the
  // presentation, and stored in the version the runtime serves -- exactly
  // the list request a picker will send, its name trimmed as a picker shows
  // it. Watched failing with the publish sending the presentation without
  // its views: version 1 held none.
  test('a view defined by keyboard publishes, and the stored version holds it', async () => {
    const user = await toViews()
    expect(paragraphs(viewsPanel()).slice(0, 2)).toEqual([
      'Named filters and sort orders a person can pick above this form’s grid. A person is offered a view only if they may read every field it names.',
      'No view yet.',
    ])
    await nameView(user, ' Placed, newest first ')
    await addCondition(user, 'Status', 'equals', { Value: 'placed' })
    await addSort(user, 'Order date', 'Descending')
    await opensTheGrid(user, true)
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    await pressSave(user)
    expect(savedViews()).toEqual(['Placed, newest first: where Status = placed; sorted by Order date descending; opens the grid.'])
    expect(said()).toBe('Saved view 1, “Placed, newest first”.')
    // The form is emptied for the next view, and the keyboard is where it pressed.
    expect(focusedName()).toBe('Save view')
    expect(within(viewForm()).getByRole('textbox', { name: 'Name' })).toHaveProperty('value', '')
    expect(rows('Condition')).toEqual([])
    expect(rows('Sort')).toEqual([])
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])

    await writeOrderPolicy(user)
    const publish = await goTo(user, 'Publish')
    await user.click(await within(publish).findByRole('button', { name: 'Publish version 1' }))
    await within(publish).findByText('Published version 1 of sales-order.')
    const stored = (await plane.store.read('sales-order', 1)) as Bundle
    if (stored.format !== 2) throw new Error('version 1 is not a format-2 bundle')
    const placed: StoredListView = {
      name: 'Placed, newest first',
      filter: [{ field: 'status', op: 'equals', value: 'placed' }],
      sort: [{ field: 'order_date', direction: 'desc' }],
      default: true,
    }
    expect(stored.presentation.views).toEqual([placed])
    // Back on the step, the view is still there: the workbench keeps it, not the panel.
    await goTo(user, 'Presentation')
    expect(savedViews()).toEqual(['Placed, newest first: where Status = placed; sorted by Order date descending; opens the grid.'])
  })

  // A view for some roles (0124): typed into its roles, said in its words,
  // and published with them, which the server offers to those roles alone.
  // Watched failing with the roles left out of the saved view: it said no
  // one, and version 1 held none.
  test('a view offered to some roles says them, and publishes with them', async () => {
    const user = await toViews()
    await nameView(user, 'Placed')
    await addCondition(user, 'Status', 'equals', { Value: 'placed' })
    await user.type(within(viewForm()).getByRole('textbox', { name: 'Offered to roles, empty for everyone' }), 'manager, auditor')
    expect(await audit()).toEqual([])
    await pressSave(user)
    expect(savedViews()).toEqual(['Placed: where Status = placed; for manager, auditor.'])
    await writeOrderPolicy(user)
    const publish = await goTo(user, 'Publish')
    await user.click(await within(publish).findByRole('button', { name: 'Publish version 1' }))
    await within(publish).findByText('Published version 1 of sales-order.')
    const stored = (await plane.store.read('sales-order', 1)) as Bundle
    if (stored.format !== 2) throw new Error('version 1 is not a format-2 bundle')
    expect(stored.presentation.views).toEqual([
      { name: 'Placed', filter: [{ field: 'status', op: 'equals', value: 'placed' }], sort: [], roles: ['manager', 'auditor'] },
    ])
  })

  // A view relative to when and to whom it is offered (0125): a date's
  // bounds counted in days from today, and an equality with the signed-in
  // person's attribute, each a box the row offers only where the field can
  // hold it, said in words and published as the relative values the server
  // resolves for each person. Watched failing with the relative values
  // read as typed ones: -7 is no date, and nothing was saved.
  test('a view relative to today and to the person says so, and publishes the relative values', async () => {
    const user = await toViews()
    await nameView(user, 'My last week')
    const dated = await addCondition(user, 'Order date', 'is in a range')
    await user.click(within(dated).getByRole('checkbox', { name: 'Count in days from today' }))
    expect(within(dated).queryByRole('checkbox', { name: 'Equals the signed-in person’s attribute' })).toBeNull()
    await fill(user, dated, { 'From, days from today': '-7', 'To, days from today': '0' })
    const mine = await addCondition(user, 'Approved by', 'equals')
    expect(within(mine).queryByRole('checkbox', { name: 'Count in days from today' })).toBeNull()
    await user.click(within(mine).getByRole('checkbox', { name: 'Equals the signed-in person’s attribute' }))
    await fill(user, mine, { Attribute: 'employee' })
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    await pressSave(user)
    expect(savedViews()).toEqual(['My last week: where Order date from 7 days before today to today and Approved by = your employee.'])

    // Edited, each box is as it was saved.
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Edit view 1' }))
    const [again] = rows('Condition')
    if (again === undefined) throw new Error('the edited view has no condition row')
    expect(within(again).getByRole('checkbox', { name: 'Count in days from today' })).toHaveProperty('checked', true)
    expect(within(again).getByLabelText('From, days from today')).toHaveProperty('value', '-7')
    await pressSave(user)

    await writeOrderPolicy(user)
    const publish = await goTo(user, 'Publish')
    await user.click(await within(publish).findByRole('button', { name: 'Publish version 1' }))
    await within(publish).findByText('Published version 1 of sales-order.')
    const stored = (await plane.store.read('sales-order', 1)) as Bundle
    if (stored.format !== 2) throw new Error('version 1 is not a format-2 bundle')
    expect(stored.presentation.views).toEqual([
      {
        name: 'My last week',
        filter: [
          { field: 'order_date', op: 'range', from: { today: -7 }, to: { today: 0 } },
          { field: 'approved_by', op: 'equals', value: { attribute: 'employee' } },
        ],
        sort: [],
      },
    ])
  })

  // A lookup filters by the record it refers to (0135), which a person
  // picks by what the lookup shows of it; the studio has no picker for
  // one, so a lookup of one nullable column -- Employee, over approved_by --
  // is offered by whether it
  // refers to a record, with no box, and the customer, a key of two
  // columns that offers nothing more, not at all. Watched failing with
  // the list's offer taken whole: Customer was a field with an equals
  // condition and a box for a token.
  test('offers a lookup by whether it refers to a record, and a key of two columns not at all', async () => {
    const user = await signIn(plane)
    const choose = await chooseOrder(user)
    await offerOnly(user, choose, ['fk_order_customer', 'fk_order_approved_by'])
    await user.click(within(choose).getByRole('button', { name: 'Generate the form' }))
    await goTo(user, 'Presentation')
    // The generator names the lookup over approved_by for the table it refers to.
    const row = await addCondition(user, 'Employee', 'is NULL')
    expect(options(row, 'Field')).not.toContain('Customer')
    expect(options(row, 'Condition')).toEqual(['is NULL', 'is not NULL'])
    expect(within(row).queryByRole('textbox')).toBeNull()
  })

  // What a view may be built from is what the form's list offers anybody:
  // a lookup only as the test above says; each field
  // is named as the form labels it now, a label edited above included; and
  // each condition's operators, boxes and hint are the Browse step's for
  // the field's type and NULLs. A panel that named fields by key would read
  // otherwise than the form the person sees.
  test('offers what the form’s list offers, by the form’s labels, with the Browse step’s boxes', async () => {
    const user = await toViews()
    const presentation = await goTo(user, 'Presentation')
    await user.clear(within(presentation).getByLabelText('Label of status'))
    await user.type(within(presentation).getByLabelText('Label of status'), 'State')
    const first = await addCondition(user, 'Order date', 'is in a range')
    expect(options(first, 'Field')).toEqual(['Id', 'Order date', 'State', 'Amount', 'Notes', 'Group', 'Created by', 'Approved by'])
    // A date that holds no NULL: two bounds, typed as dates, both included.
    expect(options(first, 'Condition')).toEqual(['equals', 'is any of', 'is in a range'])
    expect(within(first).getByLabelText('From')).toHaveProperty('type', 'date')
    expect(within(first).getByLabelText('To')).toHaveProperty('type', 'date')
    expect(computeAccessibleDescription(within(first).getByLabelText('From'))).toBe('From and To are both included, and either may be left empty.')

    // Text that holds NULLs: equality is the whole value, and text of no characters is a value.
    const second = await addCondition(user, 'Notes', 'is NULL')
    expect(options(second, 'Field')).not.toContain('Order date')
    expect(options(second, 'Condition')).toEqual(['equals', 'is any of', 'contains', 'is NULL', 'is not NULL'])
    expect(paragraphs(second)).toContain('Text of no characters is a value, not NULL.')
    await user.selectOptions(within(second).getByRole('combobox', { name: 'Condition' }), 'equals')
    expect(paragraphs(second)).toContain('The whole value, exactly: case and spaces count.')
    const sort = await addSort(user, 'State', 'Descending')
    // A lookup sorts by what it shows (0136): Customer by its name (watched failing with no lookup offered).
    expect(options(sort, 'Sort by')).toEqual(['Id', 'Customer', 'Order date', 'State', 'Amount', 'Notes', 'Group', 'Created by', 'Approved by'])
    expect(options(sort, 'Direction')).toEqual(['Ascending', 'Descending'])
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])

    await within(first).findByLabelText('From')
    await user.type(within(first).getByLabelText('From'), '2026-01-01')
    await nameView(user, 'This year')
    await pressSave(user)
    expect(savedViews()).toEqual(['This year: where Order date from 2026-01-01 and Notes = “”; sorted by State descending.'])
  })
})

describe('a view of several values', () => {
  // Typed a line each (0206), as an administrator pastes them, said in the
  // list as the filter line writes them, and opened again as they were
  // typed. The box is named and described like every other: one drawn
  // without its label would be a field a screen reader calls nothing.
  test('takes a value on each line, says it, and opens it again', async () => {
    const user = await toViews()
    await nameView(user, 'Open')
    const row = await addCondition(user, 'Status', 'is any of')
    const values = within(row).getByRole('textbox', { name: 'Values' })
    expect(computeAccessibleDescription(values)).toBe(
      'One value on each line; a record holds one of them. Each is the whole value, exactly: case and spaces count.',
    )
    expect(await audit()).toEqual([])
    await user.type(values, 'placed{Enter}shipped{Enter}')
    await pressSave(user)
    expect(savedViews()).toEqual(['Open: where Status = placed or shipped.'])
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Edit view 1' }))
    expect(within(viewsPanel()).getByRole('textbox', { name: 'Values' })).toHaveProperty('value', 'placed\nshipped')
  })
})

describe('a view refused', () => {
  // The server fits a view to the bindings at publish (422 invalid-bundle);
  // the panel asks the same before it saves, so a view whose value its
  // column cannot hold is refused where it was typed, in the server's
  // words, with everything typed kept -- never at the last step, after the
  // person built the rest. Watched failing with the fit left out: the view
  // was saved, and only the publish refused it.
  test('a decimal the column cannot hold is refused before saving, the draft kept', async () => {
    const user = await toViews()
    await nameView(user, 'Large')
    const row = await addCondition(user, 'Amount', 'equals', { Value: '1.23456' })
    await pressSave(user)
    const large: StoredListView = { name: 'Large', filter: [{ field: 'amount', op: 'equals', value: '1.23456' }], sort: [] }
    const [problem] = viewProblems([large], await bindingsSent())
    expect(problem).toMatch(/^\/views\/0 \(“Large”\): .*amount/)
    expect(refusal()).toEqual(['The view was not saved:', problem])
    expect(savedViews()).toEqual([])
    expect(within(viewForm()).getByRole('textbox', { name: 'Name' })).toHaveProperty('value', 'Large')
    expect(within(row).getByRole('textbox', { name: 'Value' })).toHaveProperty('value', '1.23456')
    expect(focusedName()).toBe('Save view')
    expect(await audit()).toEqual([])

    // Corrected and sent by Enter in its box, it is saved, and the refusal
    // goes. The box went with the emptied form, so the keyboard goes to
    // Save view rather than to the top of the page.
    await user.clear(within(row).getByRole('textbox', { name: 'Value' }))
    await user.type(within(row).getByRole('textbox', { name: 'Value' }), '1.25{Enter}')
    expect(savedViews()).toEqual(['Large: where Amount = 1.25.'])
    expect(within(viewForm()).queryByRole('alert')).toBeNull()
    expect(focusedName()).toBe('Save view')
  })

  // Every shape a picker could not show or a request could not carry is the
  // server's refusal too, said here in its words: a name with no words, one
  // another view has but for case, a view that says nothing, and a range
  // with neither bound. Saved, each would make the publish fail.
  test('refuses what the server refuses by shape, in its words', async () => {
    const user = await toViews()
    await saveView(user, 'Large', () => addCondition(user, 'Amount', 'is in a range', { From: '1000' }))
    expect(savedViews()).toEqual(['Large: where Amount from 1000.'])

    await nameView(user, '   ')
    await addSort(user, 'Amount', 'Descending')
    await pressSave(user)
    expect(refusal()).toEqual(['The view was not saved:', '/views/1/name needs words a person can read'])
    await nameView(user, 'LARGE')
    await pressSave(user)
    expect(refusal()).toEqual(['The view was not saved:', '/views/1/name: “LARGE” is another view’s name'])
    await pressEnter(user, within(rows('Sort')[0] as HTMLElement).getByRole('button', { name: 'Remove sort 1' }))
    await nameView(user, 'Nothing')
    await pressSave(user)
    expect(refusal()).toEqual(['The view was not saved:', '/views/1: says nothing; leave the view out'])
    await addCondition(user, 'Amount', 'is in a range')
    await pressSave(user)
    expect(refusal()).toEqual(['The view was not saved:', '/views/1/filter/0: A range on amount has a from, a to or both.'])
    expect(savedViews()).toEqual(['Large: where Amount from 1000.'])
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })
})

describe('the rows of a view', () => {
  // A row added takes the keyboard to its field (addCondition holds that);
  // a row removed takes its button with it, so the keyboard goes to the
  // Remove that takes its place, and after the last to the button that adds
  // one -- never to the top of the page. Each row offers only fields no
  // other row names, since a list request names each field once, and with
  // every field taken the button is gone and the form says so.
  test('conditions and sorts are added and removed by keyboard, each field once', async () => {
    const user = await toViews()
    const first = await addCondition(user, 'Status', 'contains', { Text: 'pla' })
    await addCondition(user, 'Amount', 'is in a range', { To: '10' })
    expect(options(first, 'Field')).not.toContain('Amount')
    await pressEnter(user, within(first).getByRole('button', { name: 'Remove condition 1' }))
    expect(focusedName()).toBe('Remove condition 1')
    expect(within(rows('Condition')[0] as HTMLElement).getByRole('combobox', { name: 'Field' })).toHaveProperty('value', 'amount')
    expect(within(rows('Condition')[0] as HTMLElement).getByLabelText('To')).toHaveProperty('value', '10')
    await pressEnter(user, within(viewForm()).getByRole('button', { name: 'Remove condition 1' }))
    expect(rows('Condition')).toEqual([])
    expect(focusedName()).toBe('Add condition')

    await addSort(user, 'Order date')
    await addSort(user, 'Status', 'Descending')
    await pressEnter(user, within(viewForm()).getByRole('button', { name: 'Remove sort 2' }))
    expect(focusedName()).toBe('Add sort')
    await pressEnter(user, within(viewForm()).getByRole('button', { name: 'Remove sort 1' }))
    expect(focusedName()).toBe('Add sort')

    for (const field of ['Id', 'Order date', 'Status', 'Amount', 'Notes', 'Group', 'Created by', 'Approved by']) await addCondition(user, field, 'equals')
    expect(within(viewForm()).queryByRole('button', { name: 'Add condition' })).toBeNull()
    expect(paragraphs(viewForm())).toContain('Every field this list can be filtered by has a condition.')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })
})

describe('the views saved', () => {
  /** Three views, Placed opening the grid: the list moves, edits and removes work on. */
  async function three(user: User): Promise<void> {
    await saveView(user, 'Placed', () => addCondition(user, 'Status', 'equals', { Value: 'placed' }), true)
    await saveView(user, 'Large', () => addCondition(user, 'Amount', 'is in a range', { From: '1000' }))
    await saveView(user, 'Noted', () => addCondition(user, 'Notes', 'is not NULL'))
    expect(savedViews()).toEqual(['Placed: where Status = placed; opens the grid.', 'Large: where Amount from 1000.', 'Noted: where Notes is not NULL.'])
  }

  // A move keeps the keyboard on the view moved, as the arrangement's moves
  // keep it on the field: on the button pressed at the view's new place,
  // or on its partner where the move reached the end and disabled it. The
  // order is the picker's, so it is what is published.
  test('moves a view by keyboard, and the keyboard goes with it', async () => {
    const user = await toViews()
    await three(user)
    expect(within(viewsPanel()).getByRole('button', { name: 'Move view 1 up' })).toHaveProperty('disabled', true)
    expect(within(viewsPanel()).getByRole('button', { name: 'Move view 3 down' })).toHaveProperty('disabled', true)
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Move view 1 down' }))
    expect(savedViews().map((view) => view.split(':')[0])).toEqual(['Large', 'Placed', 'Noted'])
    expect(focusedName()).toBe('Move view 2 down')
    expect(said()).toBe('Moved view “Placed” down.')
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Move view 2 down' }))
    expect(savedViews().map((view) => view.split(':')[0])).toEqual(['Large', 'Noted', 'Placed'])
    expect(focusedName()).toBe('Move view 3 up')
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Move view 3 up' }))
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Move view 2 up' }))
    expect(savedViews().map((view) => view.split(':')[0])).toEqual(['Placed', 'Large', 'Noted'])
    expect(focusedName()).toBe('Move view 1 down')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // Edit puts a saved view back in the form, every box as it was saved, and
  // the keyboard on its name; saved, it replaces the view in its place. One
  // view opens the grid: checked on another, it moves there, and the
  // panel says from where -- two defaults would be the server's refusal.
  test('edits a view in place, and the grid opens on one view only', async () => {
    const user = await toViews()
    await three(user)
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Edit view 2' }))
    expect(within(viewsPanel()).getByRole('form', { name: 'Editing view 2, “Large”' })).toBeTruthy()
    expect(focusedName()).toBe('Name')
    const [row] = rows('Condition')
    if (row === undefined) throw new Error('the edited view has no condition row')
    expect(within(row).getByRole('combobox', { name: 'Field' })).toHaveProperty('value', 'amount')
    expect(within(row).getByRole('combobox', { name: 'Condition' })).toHaveProperty('value', 'range')
    expect(within(row).getByLabelText('From')).toHaveProperty('value', '1000')
    expect(await audit()).toEqual([])
    await user.clear(within(row).getByLabelText('From'))
    await user.type(within(row).getByLabelText('From'), '500')
    await opensTheGrid(user, true)
    await pressSave(user)
    expect(savedViews()).toEqual(['Placed: where Status = placed.', 'Large: where Amount from 500; opens the grid.', 'Noted: where Notes is not NULL.'])
    expect(said()).toBe('Saved view 2, “Large”, which opens the grid instead of “Placed”.')
    expect(within(viewsPanel()).getByRole('form', { name: 'New view' })).toBeTruthy()
    expect(focusedName()).toBe('Save view')

    // Renamed in place: its own old name is no conflict.
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Edit view 1' }))
    await nameView(user, 'PLACED')
    await pressSave(user)
    expect(savedViews()[0]).toBe('PLACED: where Status = placed.')
  })

  // A removed view takes its buttons with it: the keyboard goes to the
  // Remove that takes its place, after the last to the one before, and
  // with none left to the panel's heading. Removing the view being edited
  // empties the form, which would otherwise save it back under its name.
  test('removes a view by keyboard, and the keyboard stays in the list', async () => {
    const user = await toViews()
    await three(user)
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Edit view 1' }))
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Remove view 1' }))
    expect(savedViews().map((view) => view.split(':')[0])).toEqual(['Large', 'Noted'])
    expect(focusedName()).toBe('Remove view 1')
    expect(said()).toBe('Removed view “Placed”.')
    expect(within(viewsPanel()).getByRole('form', { name: 'New view' })).toBeTruthy()
    expect(within(viewForm()).getByRole('textbox', { name: 'Name' })).toHaveProperty('value', '')
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Remove view 2' }))
    expect(focusedName()).toBe('Remove view 1')
    await pressEnter(user, within(viewsPanel()).getByRole('button', { name: 'Remove view 1' }))
    expect(savedViews()).toEqual([])
    expect(focusedName()).toBe('List views')
    expect(paragraphs(viewsPanel())).toContain('No view yet.')
    expect(await audit()).toEqual([])

    // None left, the publish leaves the property out: `views: []` is a second spelling of none, which the server refuses.
    await writeOrderPolicy(user)
    const publish = await goTo(user, 'Publish')
    await user.click(await within(publish).findByRole('button', { name: 'Publish version 1' }))
    await within(publish).findByText('Published version 1 of sales-order.')
    const stored = (await plane.store.read('sales-order', 1)) as Bundle
    expect(stored.format === 2 && stored.presentation).not.toHaveProperty('views')
  })
})

describe('a view holding a lookup’s record', () => {
  // A view published by another client may hold a lookup's record, which
  // the studio cannot pick: opened and saved again -- renamed, say -- it
  // keeps the condition as it was, as a key of two columns does, never
  // turned into the first condition the field offers here (watched
  // failing: `= k1:2` was saved as `is NULL`, another list under the
  // view's name).
  test('keeps the record when it is saved again', () => {
    const offers: FilterableField[] = [{ field: 'employee', offered: true, operators: ['equals', 'null', 'not-null'], input: 'lookup', days: null }]
    const stored: StoredListView = { name: 'Grace’s', filter: [{ field: 'employee', op: 'equals', value: 'k1:2' }], sort: [] }
    const draft = { ...draftOfView(stored), name: 'Approved by Grace' }
    expect(viewOf(draft, buildableOffers(offers, draft)).filter).toEqual(stored.filter)
    // One of several records (0206) is kept as one is.
    const several: StoredListView = { ...stored, filter: [{ field: 'employee', op: 'any-of', values: ['k1:1', 'k1:2'] }] }
    const renamed = { ...draftOfView(several), name: 'Approved by either' }
    expect(viewOf(renamed, buildableOffers(offers, renamed)).filter).toEqual(several.filter)
    const unapproved = draftOfView({ ...stored, filter: [{ field: 'employee', op: 'null' }] })
    expect(buildableOffers(offers, unapproved)).toEqual([{ ...offers[0], operators: ['null', 'not-null'], input: null }])
  })
})
