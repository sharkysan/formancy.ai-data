import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { createDataClient } from '@formancy/data-client'
import type { ListFilterTerm, ListSortTerm, ListView, PublishedForm, RecordExportQuery, RecordListQuery } from '@formancy/data-client'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { applied, applyCondition, listsApplied, listsSent } from './test-filter.js'
import { DELIVERY_VIEWS, ORDER_VIEWS, VIEWED } from './test-forms.js'
import {
  answeredOnce,
  chooseForm,
  dataRows,
  exportButton,
  exportLine,
  gridSection,
  gridStatus,
  keeping,
  load,
  mount,
  pickView,
  showChild,
  shownView,
  signIn,
  stamp,
  viewButtons,
} from './test-host.js'
import type { User } from './test-host.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Sent } from './test-fetch.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * A form's list views on the host page (0105, 0196), on both engines,
 * against the real server: a row of view buttons above a grid, offering the
 * views the server offered this person and nothing when it offered none;
 * the grid opening on the default, or on every record when the default is
 * not offered; the row one Tab stop, on the button pressed, whose arrow
 * keys send nothing; a view pressed asking for exactly one first page,
 * carrying both its filter and its sort, which the chips list and the
 * headers show, and a press on the button already pressed asking nothing;
 * "Your own filter and sort" pressed for anything else, at once, and the
 * view again once the conditions are the view's; "All records" clearing
 * both; a file of the view's records; a child section's views of its own;
 * and no view in the address. Every state is held to axe at WCAG 2.2 AA
 * and to a name on every control.
 *
 * Found by role and accessible name (formancy.ai 0034): the row is a
 * toolbar named Views, each view a button, the one the grid lists the one
 * pressed (test-host.tsx's viewButtons, shownView and pickView), and a view
 * of the person's own named "Your view" and its name. The keys are pressed
 * as a person presses them: the row's arrows are the page's own, not a
 * browser's control.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ children: true, deliveries: true, views: true })
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

const ARRIVES = { timeout: 15_000 }
const [NEWEST, LARGE] = ORDER_VIEWS as [ListView, ListView]
const [SHIPPED, UNSHIPPED] = DELIVERY_VIEWS as [ListView, ListView]
const OWN = 'Your own filter and sort'
/** The name of the button of a view of the person's own. */
const yours = (name: string): string => `Your view ${name}`

/** The state's name, and what axe and the name check found in it: both empty, or the state says which failed. */
async function floor(state: string): Promise<{ state: string; axe: string[]; unnamed: string[] }> {
  return { state, axe: await audit(), unnamed: unnamed() }
}
const CLEAN = (state: string) => ({ state, axe: [], unnamed: [] })

/** Tab from Search in the grid `heading` names, as a person reaches its views: the keyboard on the row's one stop. */
async function tabFromSearch(user: User, heading: string): Promise<void> {
  within(gridSection(heading)).getByRole('textbox', { name: 'Search' }).focus()
  await user.tab()
}

/** What a header of the grid `heading` names says of its sort: `aria-sort`, or null for a column that is not sorted. A sorted header's name holds its sort's number too, so it is found by how it starts. */
function sortOf(heading: string, label: string): string | null {
  const grid = within(gridSection(heading)).getByRole('grid', { name: heading })
  const sort = within(grid)
    .getByRole('columnheader', { name: new RegExp(`^${label}`) })
    .getAttribute('aria-sort')
  return sort === 'none' ? null : sort
}

/** The first cell of every data row of the grid `heading` names: a record's key, as the grid shows it. */
function firstCells(heading: string): string[] {
  const grid = within(gridSection(heading)).getByRole('grid', { name: heading })
  return dataRows(grid)
    .flatMap((row) => within(row).getAllByRole('gridcell').slice(0, 1))
    .map((cell) => cell.textContent ?? '')
}

/** What the server lists for `query`, asked by tenant 1's clerk beside the page: each record's key, as the grid's first cell shows it. */
async function serverLists(formId: string, query: Partial<RecordListQuery>): Promise<string[]> {
  const page = await plane.clerk.list(formId, query)
  if (!page.ok) throw new Error(`the server refused the list: ${page.message}`)
  return page.value.rows.map((row) => String(row.answers['id']))
}

/** The filter and sort of each list request in `sent` for `formId`, with the cursor it continues after and its parent: what a page was asked for with. */
const asked = (sent: readonly Sent[], formId: string): Array<Pick<RecordListQuery, 'filter' | 'sort' | 'after' | 'parent'>> =>
  listsSent(sent, formId).map(({ body }) => ({ filter: body.filter, sort: body.sort, after: body.after, parent: body.parent }))

/** A first page asked with `view`'s filter and sort, under `parent`. */
const firstPage = (view: { filter: ListFilterTerm[]; sort: ListSortTerm[] }, parent: RecordListQuery['parent'] = null) => ({
  filter: view.filter,
  sort: view.sort,
  after: null,
  parent,
})

async function definitionOf(formId: string): Promise<PublishedForm> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  return definition.value
}

/** Fresh orders of tenant 1's, one per amount, each noted `notes`, made beside the page: their ids, as the grid's first column shows them. */
async function freshOrders(engine: Engine, notes: string, amounts: readonly string[]): Promise<string[]> {
  const definition = await definitionOf(engine.formId)
  const source = definition.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(engine.formId, source, { operation: 'create', search: 'Muster' })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error('no customer to order for')
  const ids: string[] = []
  for (const amount of amounts) {
    const created = await plane.clerk.create(engine.formId, {
      customer: found.value.rows[0].token,
      order_date: EDGES.orderDate,
      status: 'placed',
      amount,
      notes,
    })
    if (!created.ok || created.value.record === null) throw new Error('the order was not created')
    ids.push(created.value.record.slice('k1:'.length))
  }
  return ids
}

/** The page, signed in as tenant 1's clerk, with `formId` chosen and its grid answered. */
async function workspace(formId: string, save = keeping().save): Promise<User> {
  const user = mount(plane.fetch, { save })
  await signIn(user, TOKENS.clerk)
  await chooseForm(user, formId)
  return user
}

/** Wait until the grid `heading` names lists what the server lists for `query`, and says `line`. */
async function lists(heading: string, formId: string, query: Partial<RecordListQuery>, line: string): Promise<void> {
  const expected = await serverLists(formId, query)
  await waitFor(() => expect({ rows: firstCells(heading), line: gridStatus(heading)?.textContent }).toEqual({ rows: expected, line }), ARRIVES)
}

describe.each(ENGINES)("a form's list views on $engine", (engine) => {
  // The grid opens on the view the server offered as the default, with one
  // first page asked for in its filter and its sort -- never a page of
  // every record before it -- its button pressed, a chip saying its
  // condition and the Id header sorted descending; and the row of views
  // sits between Search and Filter in the keyboard's order, Columns after
  // it (0106) (watched failing with
  // the grid opening on nothing: every record listed, by key ascending; with
  // the datasource asking for whatever block AG Grid asks for: two first
  // pages, one asked before the headers showed the view's sort; and with
  // the views after the filter: Tab from Search reached Filter; and
  // with Columns after the filter: Tab from the views reached Filter).
  // Against the select and Show view it fails on the first read of the
  // row: no toolbar named Views, so no view buttons.
  test('opens the grid on the default view, with one first page in its filter and its sort', async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('opened')}`, ['5', '7'])
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    plane.sent.length = 0
    await chooseForm(user, engine.formId)
    await lists('Records', engine.formId, NEWEST, 'Rows 1–' + String((await serverLists(engine.formId, NEWEST)).length) + '. Filtered by Notes.')
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage(NEWEST)])
    expect(viewButtons('Records')).toEqual(['All records', NEWEST.name, LARGE.name])
    expect(shownView('Records')).toBe(NEWEST.name)
    await listsApplied('Records', [`Notes contains “${VIEWED}”`])
    expect(sortOf('Records', 'Id')).toBe('descending')
    expect(await floor('the default view opened')).toEqual(CLEAN('the default view opened'))

    await tabFromSearch(user, 'Records')
    expect(focusedName()).toBe(NEWEST.name)
    await user.tab()
    expect(focusedName()).toBe('Columns')
    await user.tab()
    expect(focusedName()).toBe('As text')
  })

  // The row is one Tab stop, on the button pressed, wherever it stands in
  // the row: Tab from Search lands on it and the next Tab leaves the row
  // for Columns; the arrows move the keyboard along the row, and Tab from
  // where they left it leaves the row too, never stopping on another of its
  // buttons; Shift+Tab from Columns comes back to the button pressed, not
  // to the one the keyboard was last on. A button per Tab stop would put
  // "All records" and every view between Search and Columns; a stop kept
  // on the button pressed while the keyboard is elsewhere in the row would
  // stop Tab from "All records" on the view pressed after it; and a stop
  // left where the keyboard last was would bring Shift+Tab back to "All
  // records". Against the select and Show view it fails at once: Tab from
  // Search reaches View, and no button is named for the view.
  test('is one Tab stop, on the pressed button', async () => {
    const user = await workspace(engine.formId)
    await waitFor(() => expect(shownView('Records')).toBe(NEWEST.name), ARRIVES)
    await tabFromSearch(user, 'Records')
    expect(focusedName()).toBe(NEWEST.name)
    await user.tab()
    expect(focusedName()).toBe('Columns')
    await user.tab({ shift: true })
    expect(focusedName()).toBe(NEWEST.name)

    await user.keyboard('{Home}')
    expect(focusedName()).toBe('All records')
    await user.tab()
    expect(focusedName()).toBe('Columns')
    await user.tab({ shift: true })
    expect(focusedName()).toBe(NEWEST.name)
    expect(shownView('Records')).toBe(NEWEST.name)
    expect(await floor('the views reached by Tab')).toEqual(CLEAN('the views reached by Tab'))
  })

  // The Left and Right arrows, Home and End move the keyboard along the row,
  // wrapping at its ends, and send nothing: the filter, the sort and the
  // button pressed stay the view the grid lists, however far a person steps.
  // A press -- Space here -- then asks one first page, for the view pressed;
  // a click on the button already pressed asks nothing, as Show view on the
  // choice the grid listed did; and the next press's one page is the next
  // request asked. A view applied on the key that reaches it, as a tablist's
  // automatic activation would, sends a page per arrow and replaces the
  // filter on the way; a press that does not ask whether its view is already
  // listed sends a second first page for it. Against the select and Show
  // view it fails at once: Tab from Search reaches View, and the arrows move
  // nothing jsdom's select answers.
  test('sends nothing while the arrows move along the views, one first page for a press, and nothing for the pressed one', async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('arrows')}`, ['200'])
    const user = await workspace(engine.formId)
    await lists('Records', engine.formId, NEWEST, `Rows 1–${String((await serverLists(engine.formId, NEWEST)).length)}. Filtered by Notes.`)
    plane.sent.length = 0

    await tabFromSearch(user, 'Records')
    expect(focusedName()).toBe(NEWEST.name)
    await user.keyboard('{ArrowRight}')
    expect(focusedName()).toBe(LARGE.name)
    await user.keyboard('{ArrowRight}')
    expect(focusedName()).toBe('All records')
    await user.keyboard('{ArrowLeft}')
    expect(focusedName()).toBe(LARGE.name)
    await user.keyboard('{Home}')
    expect(focusedName()).toBe('All records')
    await user.keyboard('{End}')
    expect(focusedName()).toBe(LARGE.name)
    expect(shownView('Records')).toBe(NEWEST.name)
    await listsApplied('Records', [`Notes contains “${VIEWED}”`])
    expect(sortOf('Records', 'Id')).toBe('descending')
    expect(await floor('the arrows along the views')).toEqual(CLEAN('the arrows along the views'))
    expect(asked(plane.sent, engine.formId)).toEqual([])

    await user.keyboard(' ')
    await lists('Records', engine.formId, LARGE, `Rows 1–${String((await serverLists(engine.formId, LARGE)).length)}. Filtered by Notes and Amount.`)
    expect(shownView('Records')).toBe(LARGE.name)
    expect(focusedName()).toBe(LARGE.name)
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage(LARGE)])
    // Again, on the view the grid now lists; then another, whose one page is the next request asked.
    await pickView(user, 'Records', LARGE.name)
    await pickView(user, 'Records', NEWEST.name)
    await lists('Records', engine.formId, NEWEST, `Rows 1–${String((await serverLists(engine.formId, NEWEST)).length)}. Filtered by Notes.`)
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage(LARGE), firstPage(NEWEST)])
  })

  // Pressing a view asks for exactly one first page, carrying both its
  // filter and its sort -- not a page under the old sort and then another
  // -- lists what the server lists for it, says its conditions in the
  // panel and its order on the headers, keeps the keyboard on its button,
  // pressed now, and writes nothing of it into the address (0104's rule for
  // a filter) (watched failing with the datasource asking for whatever block
  // AG Grid asks for: two first pages for one pick, one asked before the
  // headers showed the view's sort -- whether it sent the view's sort or AG
  // Grid's). Here by Enter, as a person reaches it from Search; against the
  // select and Show view it fails at once: Tab from Search reaches View.
  test('picks a view: one first page with its filter and its sort, said by the chips and shown on the headers', async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('picked')}`, ['150', '20', '300'])
    const user = await workspace(engine.formId)
    await lists('Records', engine.formId, NEWEST, `Rows 1–${String((await serverLists(engine.formId, NEWEST)).length)}. Filtered by Notes.`)
    const before = window.location.href
    plane.sent.length = 0

    await tabFromSearch(user, 'Records')
    await user.keyboard('{ArrowRight}')
    expect(focusedName()).toBe(LARGE.name)
    await user.keyboard('{Enter}')
    const large = await serverLists(engine.formId, LARGE)
    await lists('Records', engine.formId, LARGE, `Rows 1–${String(large.length)}. Filtered by Notes and Amount.`)
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage(LARGE)])
    expect(shownView('Records')).toBe(LARGE.name)
    await listsApplied('Records', [`Notes contains “${VIEWED}”`, 'Amount is at least 100'])
    expect([sortOf('Records', 'Amount'), sortOf('Records', 'Id')]).toEqual(['descending', 'ascending'])
    expect(focusedName()).toBe(LARGE.name)
    expect(window.location.href).toBe(before)
    expect(await floor('a view picked')).toEqual(CLEAN('a view picked'))
  })

  // The button pressed is derived from the filter and the sort, never
  // kept: a condition of the person's own presses "Your own filter and
  // sort", drawn only while it is so, and arrows off it and back, and a
  // press on it, keep the person's conditions and ask nothing; the view's
  // own condition applied again presses the view again; and a header
  // sorted by the person is their own too, asked for once, and two quick
  // presses on a header keep the second (watched failing, when the views
  // were a select, with its choice never following the section: "Marked
  // and large" shown over a filter on Amount between 1 and 50; with the
  // choice applied on its change: the step onto "Marked, newest first"
  // replaced the person's conditions, and no "Your own filter and sort" was
  // left to step back to; with the grid's header
  // sort never told to the section: the grid never asked for the page it
  // showed sorted, its cells left empty; and with every sort the section
  // holds put back on the headers, the one a press told it too: two quick
  // presses on Order date ended ascending).
  test('says "Your own filter and sort" for anything but a view, and the view again once it is one', async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('own')}`, ['40', '400'])
    const user = await workspace(engine.formId)
    await pickView(user, 'Records', LARGE.name)
    await waitFor(() => expect(shownView('Records')).toBe(LARGE.name), ARRIVES)
    expect(viewButtons('Records')).not.toContain(OWN)

    await applyCondition(user, 'Records', { field: 'Amount', condition: 'is between', from: '1', to: '50' })
    const narrowed: ListFilterTerm[] = [LARGE.filter[0] as ListFilterTerm, { field: 'amount', op: 'range', from: '1', to: '50' }]
    await lists(
      'Records',
      engine.formId,
      { filter: narrowed, sort: LARGE.sort },
      `Rows 1–${String((await serverLists(engine.formId, { filter: narrowed, sort: LARGE.sort })).length)}. Filtered by Notes and Amount.`,
    )
    expect(shownView('Records')).toBe(OWN)
    expect(viewButtons('Records')).toEqual(['All records', NEWEST.name, LARGE.name, OWN])
    expect(await floor('a filter of your own')).toEqual(CLEAN('a filter of your own'))

    // Off it and back by the arrows, and Enter on it: the conditions stay, and nothing is asked.
    plane.sent.length = 0
    await tabFromSearch(user, 'Records')
    expect(focusedName()).toBe(OWN)
    await user.keyboard('{ArrowLeft}{ArrowRight}{Enter}')
    expect(focusedName()).toBe(OWN)
    await listsApplied('Records', [`Notes contains “${VIEWED}”`, 'Amount is between 1 and 50'])
    expect(shownView('Records')).toBe(OWN)

    await applyCondition(user, 'Records', { field: 'Amount', condition: 'is between', from: '100', to: '' })
    await waitFor(() => expect(shownView('Records')).toBe(LARGE.name), ARRIVES)
    expect(viewButtons('Records')).not.toContain(OWN)
    await lists('Records', engine.formId, LARGE, `Rows 1–${String((await serverLists(engine.formId, LARGE)).length)}. Filtered by Notes and Amount.`)
    // One request since the steps: the condition's, for the view's list.
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage(LARGE)])

    // The Id header, sorted by the keyboard: from the view's second order, ascending, to descending alone.
    plane.sent.length = 0
    const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
    within(grid).getByRole('columnheader', { name: /^Id/ }).focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(sortOf('Records', 'Id')).toBe('descending'), ARRIVES)
    const byId: ListSortTerm[] = [{ field: 'id', direction: 'desc' }]
    await lists(
      'Records',
      engine.formId,
      { filter: LARGE.filter, sort: byId },
      `Rows 1–${String((await serverLists(engine.formId, { filter: LARGE.filter, sort: byId })).length)}. Filtered by Notes and Amount.`,
    )
    expect(sortOf('Records', 'Amount')).toBeNull()
    expect(shownView('Records')).toBe(OWN)
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage({ filter: LARGE.filter, sort: byId })])
    expect(await floor('a sort of your own')).toEqual(CLEAN('a sort of your own'))

    // Two presses at once on another header, as a person who wants it
    // descending gives them: AG Grid tells the section of the first only
    // after the second is on the header, and the second is the one kept.
    within(grid)
      .getByRole('columnheader', { name: /^Order date/ })
      .focus()
    await user.keyboard('{Enter}{Enter}')
    const byDate: ListSortTerm[] = [{ field: 'order_date', direction: 'desc' }]
    await lists(
      'Records',
      engine.formId,
      { filter: LARGE.filter, sort: byDate },
      `Rows 1–${String((await serverLists(engine.formId, { filter: LARGE.filter, sort: byDate })).length)}. Filtered by Notes and Amount.`,
    )
    expect([sortOf('Records', 'Order date'), sortOf('Records', 'Id')]).toEqual(['descending', null])
    expect(asked(plane.sent, engine.formId).at(-1)).toEqual(firstPage({ filter: LARGE.filter, sort: byDate }))
  })

  // The button pressed follows the filter at once: a condition applied over
  // a view the keyboard pressed moves the press to "Your own filter and
  // sort" with nothing waited for, and Tab from Search lands there, on the
  // button pressed and not on the view the keyboard was last on in the row.
  // A row that kept the view pressed until the list answered would say the
  // view over conditions that are no longer its; a Tab stop left on the
  // last button pressed would land on the view. Against the select and
  // Show view it fails at once: Tab from Search reaches View.
  test('moves the pressed button to "Your own filter and sort" the moment a condition is applied, and Tab lands there', async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('moved')}`, ['30', '300'])
    const user = await workspace(engine.formId)
    await waitFor(() => expect(shownView('Records')).toBe(NEWEST.name), ARRIVES)
    await tabFromSearch(user, 'Records')
    await user.keyboard('{ArrowRight}{Enter}')
    await lists('Records', engine.formId, LARGE, `Rows 1–${String((await serverLists(engine.formId, LARGE)).length)}. Filtered by Notes and Amount.`)
    expect(focusedName()).toBe(LARGE.name)

    await applyCondition(user, 'Records', { field: 'Amount', condition: 'is between', from: '1', to: '50' })
    expect(shownView('Records')).toBe(OWN)
    expect(viewButtons('Records')).toEqual(['All records', NEWEST.name, LARGE.name, OWN])
    await tabFromSearch(user, 'Records')
    expect(focusedName()).toBe(OWN)
    expect(await floor('a condition applied over a view')).toEqual(CLEAN('a condition applied over a view'))
  })

  // A filter of the person's own kept as their view (0126): named and saved
  // by Save as view in one request of exactly the view's keys, said on the
  // views' line, and pressed in the row as theirs, "Your view" and its
  // name, the keyboard on it; kept by the server and not by this browser,
  // so the form opened again offers it, and a press lists by it; removed,
  // it is offered no more, and the keyboard is on "Your own filter and
  // sort", pressed now. Every state is held to axe and to a name on every
  // control. Against the select and Show view it fails at the save: no
  // button is named Save as view.
  test('a filter of the person’s own is kept as their view, offered when the form opens again, and removed', async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('kept')}`, ['3', '30'])
    const user = mount(plane.fetch, { save: keeping().save })
    await signIn(user, TOKENS.keeper)
    await chooseForm(user, engine.formId)
    await waitFor(() => expect(shownView('Records')).toBe(NEWEST.name), ARRIVES)
    await applyCondition(user, 'Records', { field: 'Amount', condition: 'is between', from: '1', to: '9' })
    await waitFor(() => expect(shownView('Records')).toBe(OWN), ARRIVES)
    const records = gridSection('Records')
    expect(await floor('a filter of your own, to keep')).toEqual(CLEAN('a filter of your own, to keep'))

    plane.sent.length = 0
    await user.type(within(records).getByRole('textbox', { name: 'Name of your view' }), 'Small, mine')
    await user.click(within(records).getByRole('button', { name: 'Save as view' }))
    await within(records).findByText('Saved your view “Small, mine”.', {}, ARRIVES)
    const kept: ListView = {
      name: 'Small, mine',
      filter: [NEWEST.filter[0] as ListFilterTerm, { field: 'amount', op: 'range', from: '1', to: '9' }],
      sort: NEWEST.sort,
    }
    expect(plane.sent.filter((sent) => sent.path.endsWith('/views/save')).map((sent) => JSON.parse(sent.body ?? '{}') as unknown)).toEqual([kept])
    expect(shownView('Records')).toBe(yours('Small, mine'))
    // The keyboard moves to the view's button in an effect after the render
    // that says the view was saved (after-render.ts), so it is waited for:
    // read at once, a slow runner found it still on the page (CI, main,
    // after #161).
    await waitFor(() => expect(focusedName()).toBe(yours('Small, mine')), ARRIVES)
    const stored = Array.from({ length: localStorage.length }, (_, at) => localStorage.getItem(localStorage.key(at) ?? '') ?? '')
    expect(stored.join(' ')).not.toContain('Small, mine')
    expect(await floor('a view of your own, saved')).toEqual(CLEAN('a view of your own, saved'))

    // Opened again in a browser that kept nothing -- another device -- the
    // server offers it as theirs, after the form's views, and a press lists
    // by it. This browser kept the view's sort alone, as a filter of the
    // person's own (0106), which would open the grid on that sort.
    cleanup()
    localStorage.clear()
    const again = mount(plane.fetch, { save: keeping().save })
    await signIn(again, TOKENS.keeper)
    await chooseForm(again, engine.formId)
    await waitFor(() => expect(viewButtons('Records')).toEqual(['All records', NEWEST.name, LARGE.name, yours('Small, mine')]), ARRIVES)
    await pickView(again, 'Records', yours('Small, mine'))
    await waitFor(() => expect(shownView('Records')).toBe(yours('Small, mine')), ARRIVES)

    await again.click(within(gridSection('Records')).getByRole('button', { name: 'Remove your view' }))
    await within(gridSection('Records')).findByText('Removed your view “Small, mine”.', {}, ARRIVES)
    expect(viewButtons('Records')).toEqual(['All records', NEWEST.name, LARGE.name, OWN])
    await waitFor(() => expect(focusedName()).toBe(OWN), ARRIVES)
    const opened = await createDataClient({ token: () => TOKENS.keeper, fetch: plane.fetch }).form(engine.formId)
    expect(opened.ok && opened.value.list?.own).toEqual([])
    expect(await floor('a view of your own, removed')).toEqual(CLEAN('a view of your own, removed'))
  })

  // "All records" sets both the filter and the sort to nothing, in one
  // first page: no condition listed, no header sorted, the line no longer
  // filtered (watched failing with "All records" clearing the filter
  // alone: "sort": [{ "field": "id", "direction": "desc" }] in its request).
  test('"All records" clears both the filter and the sort', async () => {
    const user = await workspace(engine.formId)
    await waitFor(() => expect(shownView('Records')).toBe(NEWEST.name), ARRIVES)
    plane.sent.length = 0
    await pickView(user, 'Records', 'All records')
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/^Rows 1–\d+(; more follow| of [\d,]+)?\.$/), ARRIVES)
    expect(asked(plane.sent, engine.formId)).toEqual([firstPage({ filter: [], sort: [] })])
    expect(applied('Records')).toEqual([])
    expect(sortOf('Records', 'Id')).toBeNull()
    expect(shownView('Records')).toBe('All records')
    expect(viewButtons('Records')).not.toContain(OWN)
    expect(await floor('all records')).toEqual(CLEAN('all records'))
  })

  // A default on a field this person may not read is not offered, nor is
  // its view: the grid opens on every record, asked for once with neither a
  // filter nor a sort, "All records" pressed and the other view offered
  // alone -- never the default's view without its condition on
  // Amount, which would be every order under its name (watched failing with
  // the server offering every published view, its fit unasked: the grid
  // opened on the default, and the server refused its condition, "amount
  // is not a field you may filter …").
  test('opens on "All records" when the default names a field this person may not read', async () => {
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    plane.sent.length = 0
    await chooseForm(user, engine.withheld)
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/^Rows 1–\d+(; more follow| of [\d,]+)?\.$/), ARRIVES)
    expect(asked(plane.sent, engine.withheld)).toEqual([firstPage({ filter: [], sort: [] })])
    expect(viewButtons('Records')).toEqual(['All records', NEWEST.name])
    expect(shownView('Records')).toBe('All records')
    expect(applied('Records')).toEqual([])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(await floor('a default withheld')).toEqual(CLEAN('a default withheld'))
  })

  // Download CSV makes the file of the view the grid lists: the request
  // carries the view's filter and its sort, and the file is the server's
  // for them, byte for byte (watched failing with the file sorted as the
  // grid opened: "sort": [{ "field": "id", "direction": "desc" }]).
  test("makes a file of the view's records, in its sort", async () => {
    await freshOrders(engine, `${VIEWED} ${stamp('filed')}`, ['250', '120'])
    const kept = keeping()
    const user = await workspace(engine.formId, kept.save)
    await pickView(user, 'Records', LARGE.name)
    await lists('Records', engine.formId, LARGE, `Rows 1–${String((await serverLists(engine.formId, LARGE)).length)}. Filtered by Notes and Amount.`)
    plane.sent.length = 0
    await user.click(exportButton('Records'))
    await waitFor(() => expect(exportLine('Records').textContent).toBe(`Made ${engine.formId}.csv; your browser saves it.`), ARRIVES)
    // The language the header is in is the page's (0242): jsdom's browser asks for American English.
    const query: RecordExportQuery = { search: '', sort: LARGE.sort, parent: null, filter: LARGE.filter, language: 'en-US' }
    expect(
      plane.sent
        .filter((request) => request.path === `/v1/forms/${engine.formId}/records/export`)
        .map((request) => JSON.parse(request.body ?? '{}') as unknown),
    ).toEqual([query])
    const file = await plane.clerk.exportRecords(engine.formId, query)
    if (!file.ok) throw new Error(file.message)
    const [saved] = kept.saved
    if (saved === undefined) throw new Error('nothing was saved')
    expect(new Uint8Array(await saved.file.arrayBuffer())).toEqual(new Uint8Array(await file.value.file.arrayBuffer()))
  })

  // A child section offers its own form's views, as the server offers them
  // for it: it opens on its default under its parent, in one first page,
  // and a view picked there asks one first page under the same parent,
  // while the Records grid keeps its own view (watched failing with the
  // section's grid given no views: no views in the Delivery section; and
  // with the section opening on nothing: all four deliveries listed).
  test("a child section offers its form's views, under its parent", async () => {
    const [order] = await freshOrders(engine, `${VIEWED} ${stamp('delivered')}`, ['1'])
    const record = `k1:${String(order)}`
    const words = stamp('carrier')
    for (const shipped of ['2026-10-07T08:00:00Z', null, '2026-10-09T08:00:00Z', null]) {
      const made = await plane.clerk.create(engine.deliveries, {
        order: record,
        carrier: `${words} ${String(shipped === null ? 'Rail' : 'Post')}`,
        ...(shipped === null ? {} : { shipped_at: shipped }),
      })
      if (!made.ok) throw new Error(`the delivery was not created: ${made.message}`)
    }
    const user = await workspace(engine.formId)
    plane.sent.length = 0
    await load(user, record)
    // No record was open: the first Delivery tab is the loaded order's, whose grid asks its first page once shown (0142).
    await showChild(user, 'Delivery')
    await waitFor(() => expect(within(gridSection('Delivery')).queryByRole('grid', { name: 'Delivery' })).not.toBeNull(), ARRIVES)
    await answeredOnce('Delivery')
    const parent = { field: 'order', record }
    await lists('Delivery', engine.deliveries, { ...SHIPPED, parent }, 'Delivery rows 1–2. Filtered by Shipped at.')
    expect(asked(plane.sent, engine.deliveries)).toEqual([firstPage(SHIPPED, parent)])
    expect(viewButtons('Delivery')).toEqual(['All records', SHIPPED.name, UNSHIPPED.name])
    expect(shownView('Delivery')).toBe(SHIPPED.name)
    expect(sortOf('Delivery', 'Shipped at')).toBe('descending')

    plane.sent.length = 0
    await pickView(user, 'Delivery', UNSHIPPED.name)
    await lists('Delivery', engine.deliveries, { ...UNSHIPPED, parent }, 'Delivery rows 1–2. Filtered by Shipped at.')
    expect(asked(plane.sent, engine.deliveries)).toEqual([firstPage(UNSHIPPED, parent)])
    expect(asked(plane.sent, engine.formId)).toEqual([])
    expect(sortOf('Delivery', 'Carrier')).toBe('ascending')
    expect(shownView('Records')).toBe(NEWEST.name)
    expect(await floor('a child section’s view picked')).toEqual(CLEAN('a child section’s view picked'))
  })

  // A view of the person's own saved in one grid of a form is offered at
  // once in the form's other grids (0128): the employee form's Records
  // panel, and the Employee section under an employee -- the form as its
  // own child, drawn from a definition read when the form was opened,
  // before the save. Removed there, the Records panel offers it no more.
  // The employee form offers no views, so the row is drawn for the
  // person's own alone.
  test('a view saved in one grid of a form is offered at once in its other grids, and removed there', async () => {
    const user = mount(plane.fetch, { save: keeping().save })
    await signIn(user, TOKENS.keeper)
    await chooseForm(user, engine.employees)
    await applyCondition(user, 'Records', { field: 'Id', condition: 'is between', from: '1', to: '3' })
    const records = gridSection('Records')
    await user.type(await within(records).findByRole('textbox', { name: 'Name of your view' }, ARRIVES), 'First three')
    await user.click(within(records).getByRole('button', { name: 'Save as view' }))
    await within(records).findByText('Saved your view “First three”.', {}, ARRIVES)
    expect(viewButtons('Records')).toEqual(['All records', yours('First three')])

    await waitFor(() => expect(firstCells('Records')).toContain('1'), ARRIVES)
    const row = within(within(records).getByRole('grid', { name: 'Records' }))
      .getAllByRole('row')
      .find((candidate) => within(candidate).queryAllByRole('gridcell')[0]?.textContent === '1') as HTMLElement
    await user.click(within(row).getAllByRole('gridcell')[0] as HTMLElement)
    await showChild(user, 'Employee')
    await waitFor(() => expect(viewButtons('Employee')).toEqual(['All records', yours('First three')]), ARRIVES)

    await pickView(user, 'Employee', yours('First three'))
    await waitFor(() => expect(shownView('Employee')).toBe(yours('First three')), ARRIVES)
    await user.click(within(gridSection('Employee')).getByRole('button', { name: 'Remove your view' }))
    await within(gridSection('Employee')).findByText('Removed your view “First three”.', {}, ARRIVES)
    expect(viewButtons('Records')).not.toContain(yours('First three'))
    expect(await floor('a view of your own across grids')).toEqual(CLEAN('a view of your own across grids'))
  })
})

describe('a form whose list offers no views', () => {
  // No views offered and none kept, no row: the order line form is
  // published without any, and its section shows Filter and no views
  // (watched failing, when the views were a select, with it drawn whatever
  // the list offers: a View offering "All records" alone). A row drawn
  // whatever the list offers would be a toolbar of "All records" alone, or
  // of nothing.
  test('has no row of views', async () => {
    const [engine] = ENGINES
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, engine.lines)
    expect((await definitionOf(engine.lines)).list?.views).toEqual([])
    expect(within(gridSection('Records')).getByRole('button', { name: 'As text' })).toBeTruthy()
    expect(within(gridSection('Records')).queryByRole('toolbar', { name: 'Views' })).toBeNull()
    expect(viewButtons('Records')).toEqual([])
  })
})
