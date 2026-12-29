import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleName, getRole, isInaccessible } from 'dom-accessibility-api'
import { recordKey } from '@formancy/data-client'
import type { DemoSession } from './demo.js'
import { PATIENCE } from './guard.js'
import { Host } from './host.js'
import type { Language } from './language.js'
import type { Page } from './page.js'
import type { SaveFile } from './save-file.js'
import type { Plane } from './test-plane.js'
import { TOKENS } from './test-plane.js'

/**
 * How the suites drive the host page: as a person would, by role and
 * accessible name (formancy.ai 0034), against the real server behind
 * `plane.fetch`. Both panes are reached the same way, through the region
 * their heading names, so a helper here cannot favour one renderer -- with
 * the renderer switch on Both, which is how the suites hold 0029's promise
 * that both renderers behave the same (0047).
 */

export type User = ReturnType<typeof userEvent.setup>

export const RENDERERS = ['React', 'Angular'] as const
export type RendererName = (typeof RENDERERS)[number]

/** How long Angular may take to arrive after a mount: it bootstraps asynchronously, a whole application per pane. */
const ARRIVES_WITHIN = { timeout: 15_000 }

/** The document the page is served as, applied to jsdom's, so the audit checks the language and title index.html carries. */
export function servedDocument(): void {
  const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8')
  const served = new DOMParser().parseFromString(html, 'text/html')
  document.documentElement.lang = served.documentElement.lang
  document.title = served.title
}

/** A file the page handed over to be saved: what Download CSV gives the browser (0080). */
export interface Saved {
  file: Blob
  name: string
}

/**
 * The page, mounted where index.html mounts it, in a `#root`, as the studio's
 * suite does and for its reason. With `page`, as main.tsx mounts the live
 * demo's build (0070): its routes under `base`, and its people to sign in as.
 *
 * And `save`, what the page does with a file it made: jsdom has no
 * `URL.createObjectURL`, so the browser's own download is the browser
 * gate's, and here every file is handed to `save` instead -- by default
 * kept nowhere, for a suite that does not look at it.
 */
export function mount(
  fetch: typeof globalThis.fetch,
  page: { base?: string; session?: DemoSession; save?: SaveFile; page?: Page; start?: readonly string[]; languages?: readonly Language[] } = {},
): User {
  servedDocument()
  const root = document.createElement('div')
  root.id = 'root'
  const { save = () => {}, ...rest } = page
  render(<Host fetch={fetch} {...rest} save={save} />, { container: document.body.appendChild(root) })
  return userEvent.setup()
}

/** A `save` for `mount` that keeps every file the page saves, in order. */
export function keeping(): { save: SaveFile; saved: Saved[] } {
  const saved: Saved[] = []
  return { saved, save: (file, name) => void saved.push({ file, name }) }
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Type a token into the sign-in form and sign in. Nothing is waited for. */
export async function signIn(user: User, token: string): Promise<void> {
  await user.type(screen.getByLabelText('Host token'), token)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

/** Sign in to the live demo as the person called `name`, once the page has listed them. Nothing else is waited for. */
export async function signInAs(user: User, name: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: `Sign in as ${name}` }, ARRIVES_WITHIN))
}

/** A form's link under Forms: named by its title, then its id. */
export async function formLink(formId: string): Promise<HTMLElement> {
  const nav = await screen.findByRole('navigation', { name: 'Forms' }, ARRIVES_WITHIN)
  return within(nav).getByRole('link', { name: new RegExp(` ${escaped(formId)}$`) })
}

/** Choose a form under Forms, and wait until its Records grid has answered. */
export async function chooseForm(user: User, formId: string): Promise<void> {
  await user.click(await formLink(formId))
  await screen.findByRole('heading', { level: 2, name: new RegExp(` ${escaped(formId)}$`) }, ARRIVES_WITHIN)
  await answeredOnce('Records')
}

/**
 * The status line of the grid `heading` names: the first status in its
 * section with no name of its own. Download CSV's line comes before it, in
 * the section's head, and is named by its button (0080).
 */
export function gridStatus(heading: string): HTMLElement | undefined {
  return within(gridSection(heading)).getAllByRole('status', { name: '' })[0]
}

/** What the line under the Records grid says was saved last, its button with it (0217): "Saved Order 63. Undo". */
export function lastSave(): string {
  return screen.getByRole('status', { name: 'Last save' }).textContent ?? ''
}

/** Download CSV's line in the section `heading` names: the status its button names. */
export function exportLine(heading: string): HTMLElement {
  return within(gridSection(heading)).getByRole('status', { name: 'Download CSV' })
}

/** Download CSV in the section `heading` names. */
export function exportButton(heading: string): HTMLElement {
  return within(gridSection(heading)).getByRole('button', { name: 'Download CSV' })
}

/** Wait until the status line of the grid named `heading` says something other than that it is loading. */
export async function answeredOnce(heading: string): Promise<string> {
  let said = ''
  await waitFor(() => {
    const status = gridStatus(heading)
    said = status?.textContent ?? ''
    expect(said === '' || /^Loading/.test(said), `the ${heading} grid still says "${said}"`).toBe(false)
  }, ARRIVES_WITHIN)
  return said
}

/** The section a grid's heading names: the Records panel, or a child section in the tab shown. */
export function gridSection(heading: string): HTMLElement {
  return screen.getByRole('region', { name: heading })
}

/**
 * The tab beside the record shown named `name` pressed, as a person
 * presses it, where it is not the one selected, and its section once it
 * is drawn: a child form's section is drawn the first time its tab is
 * shown (0142). The record's own tab is named as its heading is.
 */
export async function showTab(user: User, name: string): Promise<HTMLElement> {
  const tab = await screen.findByRole('tab', { name }, ARRIVES_WITHIN)
  if (tab.getAttribute('aria-selected') !== 'true') await user.click(tab)
  return screen.findByRole('tabpanel', { name }, ARRIVES_WITHIN)
}

/** A child form's tab beside the record shown pressed, and its section, which `heading` names as it names the tab. */
export async function showChild(user: User, heading: string): Promise<HTMLElement> {
  await showTab(user, heading)
  return screen.findByRole('region', { name: heading }, ARRIVES_WITHIN)
}

/**
 * The demo's controls shown, where they are not: the renderer switch and
 * opening by token are behind For the demo, at the end of the record's
 * header (0146) or, on the everyday page, of Display (0239), which is then
 * left open: a press or the keyboard anywhere else puts it away.
 */
export async function openDemo(user: User): Promise<void> {
  if (screen.queryByRole('button', { name: 'For the demo' }) === null) await user.click(screen.getByRole('button', { name: 'Display' }))
  const disclosure = screen.getByRole('button', { name: 'For the demo' })
  if (disclosure.getAttribute('aria-expanded') !== 'true') await user.click(disclosure)
}

/** The renderer switch set to `choice`: Both, so every helper below finds both panes. */
export async function chooseRenderer(user: User, choice: 'React' | 'Angular' | 'Both' = 'Both'): Promise<void> {
  await openDemo(user)
  const radio = screen.getByRole('radio', { name: choice })
  if (!(radio as HTMLInputElement).checked) await user.click(radio)
}

/**
 * The page, signed in as `token`, with `formId` chosen under Forms, both
 * renderers on, and New record pressed: the form open in both panes for a
 * new record, once both renderers have drawn it.
 */
export async function openForm(plane: Plane, formId: string, token: string = TOKENS.clerk): Promise<User> {
  return openWith(plane.fetch, formId, token)
}

/** `openForm`, with the page given `fetch`: one that holds or loses writes. */
export async function openWith(fetch: typeof globalThis.fetch, formId: string, token: string = TOKENS.clerk): Promise<User> {
  const user = mount(fetch)
  await signIn(user, token)
  await chooseForm(user, formId)
  await chooseRenderer(user)
  await newRecord(user)
  await rendered()
  return user
}

/** One renderer's half of the page: the region its heading names. */
export function pane(renderer: RendererName): HTMLElement {
  return screen.getByRole('region', { name: renderer })
}

/** The white paper in a pane: the form landmark, named for the document and the renderer. */
export function paper(renderer: RendererName): HTMLElement {
  return within(pane(renderer)).getByRole('form', { name: `Order, ${renderer}` })
}

/** Wait until both renderers have drawn the form: the customer chooser, by role and name, in each paper. */
export async function rendered(): Promise<void> {
  await waitFor(() => {
    for (const renderer of RENDERERS)
      expect(within(paper(renderer)).queryByRole('combobox', { name: 'Customer' }), `${renderer} never drew the form`).not.toBeNull()
  }, ARRIVES_WITHIN)
}

/**
 * The control in a paper with exactly this accessible name. By label rather
 * than role, because the date input has none in ARIA ("no corresponding role"
 * in HTML-AAM); the name is the only handle the tree offers on it.
 */
export function control(renderer: RendererName, name: string): HTMLInputElement {
  return within(paper(renderer)).getByLabelText<HTMLInputElement>(name, { exact: true })
}

/** Wait until a control shows `value`: Angular redraws on its own schedule. */
export async function shows(renderer: RendererName, name: string, value: string): Promise<void> {
  await waitFor(() => expect({ renderer, name, value: control(renderer, name).value }).toEqual({ renderer, name, value }), ARRIVES_WITHIN)
}

/** Clear a text control and type `value`, or choose it in a select -- a column whose values a check lists (0152) -- as a person does. */
export async function answer(user: User, renderer: RendererName, name: string, value: string): Promise<void> {
  const element = control(renderer, name)
  if (element instanceof HTMLSelectElement) {
    await user.selectOptions(element, value)
    return
  }
  await user.clear(element)
  await user.type(element, value)
}

/** Search the customer typeahead for `search` and choose the option called `label`. */
export async function chooseCustomer(user: User, renderer: RendererName, search: string, label: string): Promise<void> {
  const box = within(paper(renderer)).getByRole('combobox', { name: 'Customer' })
  await user.clear(box)
  await user.type(box, search)
  const option = await within(paper(renderer)).findByRole('option', { name: label }, ARRIVES_WITHIN)
  await user.click(option)
  await shows(renderer, 'Customer', label)
}

/** Press Save in a pane's paper. */
export async function save(user: User, renderer: RendererName): Promise<void> {
  await user.click(within(paper(renderer)).getByRole('button', { name: 'Save' }))
}

/** What every status line in a pane says: the pane's own and the typeahead's. */
export function statuses(renderer: RendererName): string[] {
  return within(pane(renderer))
    .queryAllByRole('status')
    .map((status) => status.textContent ?? '')
}

/** Wait until a pane's status says something matching `said`, and return it. */
export async function said(renderer: RendererName, pattern: RegExp): Promise<string> {
  let found = ''
  await waitFor(() => {
    found = statuses(renderer).find((text) => pattern.test(text)) ?? ''
    expect({ renderer, statuses: found === '' ? statuses(renderer) : 'found' }).toEqual({ renderer, statuses: 'found' })
  }, ARRIVES_WITHIN)
  return found
}

/** The token of a record the page names by `key` (0218): what a test sends, loads or reads beside the page. For the fixtures' keys, which hold nothing a token escapes. */
export const tokenOf = (key: string): string => `k1:${key.replaceAll(', ', ',')}`

/** The token of the record `renderer`'s pane says it created. */
export async function createdBy(renderer: RendererName): Promise<string> {
  return tokenOf((await said(renderer, /^Created record [^.]+\.$/)).slice('Created record '.length, -1))
}

/** The notice a refused save opens in a pane, named by the pane and the notice's heading; null when there is none. */
export function notice(renderer: RendererName): HTMLElement | null {
  return within(pane(renderer)).queryByRole('region', { name: `${renderer} Not saved` })
}

/** The notice a save whose outcome is unknown opens in a pane (0031); null when there is none. */
export function unknownNotice(renderer: RendererName): HTMLElement | null {
  return within(pane(renderer)).queryByRole('region', { name: `${renderer} It may have been saved` })
}

/** Load a record into both panes by its token. Nothing is waited for: the caller says what it expects to see. */
export async function load(user: User, record: string): Promise<void> {
  await openDemo(user)
  const box = screen.getByRole('textbox', { name: 'Record token' })
  await user.clear(box)
  await user.type(box, record)
  await user.click(screen.getByRole('button', { name: 'Load' }))
}

/**
 * Wait until the detail says `record` was loaded. A pane already showing the
 * record -- one that followed a create in the other pane (0047) -- is no sign
 * that the Load has answered, and what is typed before it does is asked
 * about when it does.
 */
export async function loaded(record: string, title = 'Order'): Promise<void> {
  await waitFor(
    () =>
      expect(within(screen.getByRole('region', { name: `${title} ${recordKey(record)}` })).getAllByRole('status')[0]?.textContent).toMatch(
        new RegExp(`^Loaded record ${escaped(recordKey(record))} into `),
      ),
    ARRIVES_WITHIN,
  )
}

/**
 * Words only the records one test makes carry, written into their notes, so
 * the test finds them as a person finds what they made: by searching for
 * it. A page holds `LIST_PAGE_SIZE` rows in key order, and every file adds
 * its orders to the one database the run shares, in an order nothing fixes
 * -- so a new row looked for on the first page unsearched is there or not by
 * how many orders other files made first (PR #57's CI: the first page held
 * fifty older orders). Letters among the digits, so no integer column's
 * digits contain them, and nothing a LIKE pattern reads.
 */
export function stamp(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/**
 * The data rows of a grid's page: the rows with cells, less the rows pinned
 * under the page (0180) -- the new record's, and those created there --
 * which are of no page. Those are a DOM read: the accessibility tree names
 * a row by its cells' text alone, and AG Grid marks a pinned row by its
 * `row-index`, `b-` and its place under the page (`pinnedRows`).
 */
export function dataRows(grid: HTMLElement): HTMLElement[] {
  return within(grid)
    .getAllByRole('row')
    .filter((row) => within(row).queryAllByRole('gridcell').length > 0 && !isPinned(row))
}

/** Whether `row` is pinned under its grid's page (0180): a DOM read, said above. */
const isPinned = (row: HTMLElement): boolean => (row.getAttribute('row-index') ?? '').startsWith('b-')

/** The rows pinned under a grid's page (0180), in their order: a DOM read, as `dataRows` says. */
export function pinnedRows(grid: HTMLElement): HTMLElement[] {
  return within(grid)
    .getAllByRole('row')
    .filter((row) => isPinned(row))
    .sort((a, b) => Number((a.getAttribute('row-index') ?? '').slice(2)) - Number((b.getAttribute('row-index') ?? '').slice(2)))
}

/** The cell at `index` of a grid's first data row: what a test clicks or focuses to reach a record. */
export function dataCell(grid: HTMLElement, index = 0): HTMLElement {
  const [first] = dataRows(grid)
  const cell = first === undefined ? undefined : within(first).getAllByRole('gridcell')[index]
  if (cell === undefined) throw new Error('the grid has no data row')
  return cell
}

/** The first field's cell of every data row in the Records grid: a record's key, as the grid shows it -- past a row's box, where the form offers an action over a selection (0166). */
export function recordKeys(): string[] {
  const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
  return dataRows(grid).map(
    (row) =>
      within(row)
        .getAllByRole('gridcell')
        .find((cell) => within(cell).queryByRole('checkbox') === null)?.textContent ?? '',
  )
}

/** The Records panel's Search. */
export function searchBox(): HTMLInputElement {
  return within(screen.getByRole('search', { name: 'Search records' })).getByRole<HTMLInputElement>('textbox', { name: 'Search' })
}

/**
 * Put `words` into Search after what it holds, and press Enter, which
 * applies them at once (0199). Pasted, so they are one edit: typed a key at
 * a time, a slow machine could pause between two keys as a person does, and
 * the page would search for half the words first. Nothing is waited for.
 */
export async function searchFor(user: User, words: string): Promise<void> {
  await user.click(searchBox())
  await user.paste(words)
  await user.keyboard('{Enter}')
}

/**
 * Search the Records grid for `words`, put into Search and applied, and
 * wait until it lists exactly the records `keys` names, in order, and no
 * longer says it is busy: the page the search asked for, and not the one it
 * replaces, whose rows stay on screen while the search is asked for (0146)
 * and may already be those records -- on PostgreSQL in CI run 42203470148,
 * the removable form's one row -- which a test could otherwise click as
 * they went.
 */
export async function searchRecords(user: User, words: string, keys: readonly string[]): Promise<void> {
  await user.clear(searchBox())
  await searchFor(user, words)
  const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
  await waitFor(() => expect({ words, keys: recordKeys(), busy: grid.getAttribute('aria-busy') }).toEqual({ words, keys, busy: null }), ARRIVES_WITHIN)
}

/** Press New record in the Records panel: both panes empty for a new record. Nothing is waited for. */
export async function newRecord(user: User): Promise<void> {
  await user.click(within(gridSection('Records')).getByRole('button', { name: 'New record' }))
}

/**
 * `press`, made while a save is out and made again a second later (0223):
 * held at first, with nothing asked, then asked about -- the notice.
 */
export async function insist(press: () => Promise<void>): Promise<HTMLElement> {
  await press()
  expect(unsavedNotice()).toBeNull()
  await new Promise((resolve) => setTimeout(resolve, PATIENCE))
  await press()
  await waitFor(() => expect(unsavedNotice()).not.toBeNull(), { timeout: 15_000 })
  return unsavedNotice() as HTMLElement
}

/** The unsaved-changes notice, or null when the page is not asking. */
export function unsavedNotice(): HTMLElement | null {
  return screen.queryByRole('region', { name: 'Unsaved changes' })
}

/** The roles ARIA gives a control a person answers with, as the examples page lists them. */
const ANSWERING_ROLES = ['textbox', 'searchbox', 'combobox', 'listbox', 'spinbutton', 'slider', 'checkbox', 'switch', 'radio'] as const

/**
 * Every control in `container` a person answers with, by role -- and, for the
 * inputs ARIA gives no role, the date among them, by the names the caller
 * expects. The examples page's `answerable`, for its reason.
 */
export function answerable(container: HTMLElement, names: readonly string[]): HTMLElement[] {
  const scope = within(container)
  const byRole = ANSWERING_ROLES.flatMap((role) => scope.queryAllByRole(role))
  const byName = names.flatMap((name) => scope.queryAllByLabelText(name, { exact: true })).filter((element) => getRole(element) === null)
  return [...new Set([...byRole, ...byName])].filter((element) => !isInaccessible(element))
}

/**
 * The row of views of the grid `heading` names (0105, 0196): the toolbar
 * named Views in its section, or null where the grid offers none.
 */
function viewRow(heading: string): HTMLElement | null {
  return within(gridSection(heading)).queryByRole('toolbar', { name: 'Views' })
}

/** The names of the grid's view buttons, in the row's order; none where it offers no views. A view of the person's own is named "Your view" and its name. */
export function viewButtons(heading: string): string[] {
  const row = viewRow(heading)
  return row === null
    ? []
    : within(row)
        .getAllByRole('button')
        .map((button) => computeAccessibleName(button))
}

/** The name of the one view button pressed: what the grid lists. */
export function shownView(heading: string): string {
  const row = viewRow(heading)
  if (row === null) throw new Error(`the ${heading} grid offers no views`)
  return computeAccessibleName(within(row).getByRole('button', { pressed: true }))
}

/** Press the grid's view button named `name`, as a person clicks it. Nothing is waited for. */
export async function pickView(user: User, heading: string, name: string): Promise<void> {
  const row = viewRow(heading)
  if (row === null) throw new Error(`the ${heading} grid offers no views`)
  await user.click(within(row).getByRole('button', { name }))
}
