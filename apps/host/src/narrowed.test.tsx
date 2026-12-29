import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { computeAccessibleDescription, computeAccessibleName } from 'dom-accessibility-api'
import { recordKey } from '@formancy/data-client'
import { focusedName } from './test-accessible.js'
import { chooseForm, chooseRenderer, gridSection, loaded, load, mount, newRecord, pane, RENDERERS, said, searchRecords, signIn, stamp } from './test-host.js'
import type { RendererName, User } from './test-host.js'
import { ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * A lookup narrowed by another field of its record (0191), through the
 * page, against the real server on both engines: the parity schema's
 * visit, whose Town is narrowed by its Region, served in spec 7 with the
 * town's list told the region (0193). Each renderer's typeahead hands the
 * source the region the form holds, which the client sends with a search,
 * so Town offers the towns of that region; a person's change of the
 * Region clears the Town in the same write (formancy.ai 0253), in either
 * renderer's form; a visit opened, and saved, keeps the pair it holds; a
 * visit moved to another region is saved with its town cleared; a
 * town moved to another region between the pick and the save is refused
 * on Town; and the Records grid's Town cell searches with the region its
 * row holds. What a save sends of a cleared Town, how a save's answer is
 * set back and how a together row's two forms stay one draft are
 * narrowed-writes.test.ts's, which needs no server.
 *
 * This file needs Docker, and no case of it has been watched failing:
 * each says what it would fail on without what 0193 adds.
 *
 * Found by role and accessible name. The reads the accessibility tree
 * cannot answer, said where they are made: a grid cell by the `col-id`
 * AG Grid writes on it and its row by the Id cell's text (`cellOf`), and
 * the bodies of the requests the page sent.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ narrowed: true })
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
const NOT_AN_OPTION = 'This is not one of the options this form offers.'
/** A town of tenant 1's per case that moves one, so cases on one database never meet. */
const TOWNS: Readonly<Record<string, number>> = { pg: 9311, ms: 9321 }
const keyOf = (token: string): string => token.slice(token.indexOf(':') + 1)

/** The white paper in a pane: the form landmark, named for the visit form and the renderer. */
const visitPaper = (renderer: RendererName): HTMLElement => within(pane(renderer)).getByRole('form', { name: `Visit, ${renderer}` })

/** A lookup's typeahead in a paper, by its field's name. */
const box = (renderer: RendererName, name: string): HTMLInputElement => within(visitPaper(renderer)).getByRole<HTMLInputElement>('combobox', { name })

/** Wait until a paper's lookup shows `value`: Angular redraws on its own schedule. */
async function holds(renderer: RendererName, name: string, value: string): Promise<void> {
  await waitFor(() => expect({ renderer, name, value: box(renderer, name).value }).toEqual({ renderer, name, value }), ARRIVES)
}

/** Type `search` into a paper's lookup and choose the option called `label`. */
async function choose(user: User, renderer: RendererName, name: string, search: string, label: string): Promise<void> {
  const at = box(renderer, name)
  await user.clear(at)
  await user.type(at, search)
  await user.click(await within(visitPaper(renderer)).findByRole('option', { name: label }, ARRIVES))
  await holds(renderer, name, label)
}

/** The page signed in as the clerk, `formId` chosen under Both renderers, New record pressed, and both papers drawn. */
async function openVisit(formId: string): Promise<User> {
  const user = mount(plane.fetch)
  await signIn(user, TOKENS.clerk)
  await chooseForm(user, formId)
  await chooseRenderer(user)
  await newRecord(user)
  await waitFor(() => {
    for (const renderer of RENDERERS) expect(within(visitPaper(renderer)).queryByRole('combobox', { name: 'Town' })).not.toBeNull()
  }, ARRIVES)
  return user
}

/** The source the visit form's `key` is searched in, as the clerk beside the page reads the form. */
async function sourceOf(formId: string, key: string): Promise<string> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  return definition.value.form.model.fields.find((field) => field.key === key)?.optionsSource ?? ''
}

/** The token of the option `search` finds first in `key`'s list, told `answers`, as the clerk beside the page asks it. */
async function optionOf(formId: string, key: string, search: string, answers: Record<string, unknown> = {}): Promise<string> {
  const found = await plane.clerk.query(formId, await sourceOf(formId, key), { operation: 'create', search, answers })
  const token = found.ok ? found.value.rows[0]?.token : undefined
  if (token === undefined) throw new Error(`no ${key} ${search}`)
  return token
}

/** A visit of tenant 1's to Northport in the north, made beside the page and noted `note`: its token, and its pair's. */
async function northVisit(formId: string, note: string): Promise<{ record: string; region: string; town: string }> {
  const region = await optionOf(formId, 'region', 'North')
  const town = await optionOf(formId, 'town', 'Northport', { region })
  const created = await plane.clerk.create(formId, { region, town, note })
  if (!created.ok || created.value.record === null) throw new Error('the visit was not created')
  return { record: created.value.record, region, town }
}

/** The labels a paper's Town offers once `search` is typed into it, by accessible name. */
function townOptions(renderer: RendererName): string[] {
  return within(visitPaper(renderer))
    .queryAllByRole('option')
    .map((option) => computeAccessibleName(option))
}

/** The Records grid's cell of `colId` in `token`'s row: by the `col-id` and the Id cell's text, said above. */
function cellOf(token: string, colId: string): HTMLElement {
  const records = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
  const row = within(records)
    .getAllByRole('row')
    .find((each) =>
      within(each)
        .queryAllByRole('gridcell')
        .some((cell) => cell.getAttribute('col-id') === 'id' && cell.textContent === keyOf(token)),
    )
  const cell =
    row === undefined
      ? undefined
      : within(row)
          .queryAllByRole('gridcell')
          .find((each) => each.getAttribute('col-id') === colId)
  if (cell === undefined) throw new Error(`no ${colId} cell in the row of ${token}`)
  return cell
}

/** Every Town search the page sent for `formId` since request `from`: what it searched and the answers it was told. */
function townSearches(formId: string, source: string, from: number): Array<{ search: unknown; answers: unknown }> {
  return plane.sent
    .slice(from)
    .filter((sent) => sent.path === `/v1/forms/${formId}/lookups/${encodeURIComponent(source)}/query`)
    .map((sent) => {
      const body = JSON.parse(sent.body ?? '{}') as { search?: unknown; answers?: unknown }
      return { search: body.search, answers: body.answers }
    })
}

describe.each(ENGINES)('a town narrowed by its region on $engine', (engine: Engine) => {
  const { connection, visit } = engine

  // A visit to Northport in the north, opened, shows the pair it holds in
  // both panes, and still does once a save of its note is answered: the
  // record is the engine's initial value, and the save's answer is set back
  // in one write, neither of which clears a choice. An engine that cleared
  // the town whenever an answer its list reads was written, a record opened
  // or a save answered included, would show this visit no town.
  test('a visit opened, and saved, keeps the region and the town it holds', async () => {
    const note = stamp('kept')
    const { record, region, town } = await northVisit(visit, note)
    const user = await openVisit(visit)
    await load(user, record)
    await loaded(record, 'Visit')
    for (const renderer of RENDERERS) {
      await holds(renderer, 'Region', 'North')
      await holds(renderer, 'Town', 'Northport')
    }
    const noted = within(visitPaper('React')).getByRole('textbox', { name: 'Note' })
    await user.clear(noted)
    await user.type(noted, `${note} again`)
    await user.click(within(visitPaper('React')).getByRole('button', { name: 'Save' }))
    await said('React', /^Saved\.$/)
    for (const renderer of RENDERERS) await holds(renderer, 'Town', 'Northport')
    const stored = await plane.clerk.read(visit, record)
    expect(stored.ok && { region: stored.value.answers['region'], town: stored.value.answers['town'] }).toEqual({ region, town })
  })

  // The Town's list is told the Region, so it offers the region's towns;
  // a person's change of the Region clears the Town in that same write,
  // and the Town then offers the new region's towns alone -- in each
  // renderer's form, a draft of its own (0029), so each renderer is shown
  // handing its source the answers. Served in spec 5, as before 0193, the
  // Town was told nothing, the server answered a search of it an empty
  // page whatever the form held, and the Town kept the north's town.
  test.each(RENDERERS)(
    'offers the towns of the region chosen in %s, and a change of the region clears the town and offers the new region’s',
    async (renderer) => {
      const user = await openVisit(visit)
      await choose(user, renderer, 'Region', 'Nor', 'North')
      await choose(user, renderer, 'Town', 'North', 'Northport')
      await choose(user, renderer, 'Region', 'Sou', 'South')
      await holds(renderer, 'Town', '')
      const town = box(renderer, 'Town')
      await user.clear(town)
      await user.type(town, 'o')
      await waitFor(() => expect(townOptions(renderer)).toEqual(['Southby']), ARRIVES)
    },
  )

  // A visit to Northport moved to the south, its Town left as the change
  // cleared it, is saved with no town: the update says the Town is
  // cleared (data-client's writing.ts), and the server stores NULL. Sent as the form
  // holds it, with no town at all, the update would keep Northport, which
  // the server checks under the south and refuses on a Town the person
  // sees empty (0191).
  test('a visit moved to another region and saved with its town cleared holds no town', async () => {
    const note = stamp('moved')
    const { record } = await northVisit(visit, note)
    const user = await openVisit(visit)
    await load(user, record)
    await loaded(record, 'Visit')
    await holds('React', 'Town', 'Northport')
    await choose(user, 'React', 'Region', 'Sou', 'South')
    await holds('React', 'Town', '')
    await user.click(within(visitPaper('React')).getByRole('button', { name: 'Save' }))
    await said('React', /^Saved\.$/)
    const stored = await plane.clerk.read(visit, record)
    expect(stored.ok && stored.value.answers['town']).toBe(null)
  })

  // A town offered in the north and chosen there, moved to the south by
  // another application before the save, is no pick for a visit in the
  // north: the save is refused on Town, in the words any selection that
  // is not an option gets, as a customer made inactive meanwhile is
  // (picks.test.tsx). A save checked against the region the search was
  // told, or not checked at all, would store a town of the south on a
  // visit in the north; served in spec 5, the Town offered nothing to pick.
  test('refuses a town moved to another region between the pick and the save, on Town', async () => {
    const id = TOWNS[connection] ?? 0
    const name = `Nordhafen ${String(id)}`
    await plane.db.insertTown(connection, id, name, 'N')
    const user = await openVisit(visit)
    await choose(user, 'React', 'Region', 'Nor', 'North')
    await choose(user, 'React', 'Town', 'Nordhafen', name)
    await plane.db.moveTown(connection, id, 'S')
    await user.click(within(visitPaper('React')).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(computeAccessibleDescription(box('React', 'Town'))).toBe(NOT_AN_OPTION), ARRIVES)
    await said('React', /^Not saved\. A selection is not one of the options\.$/)
  })

  // F2 on the Town cell of a visit in the north opens the grid's own
  // combobox (lookup-editor.tsx), whose search is told the region the
  // row holds, as the form's typeahead is: it offers the north's towns
  // and sends the region with every search. Without it the cell sent no
  // answers, and the server answered an empty page.
  test('the Records grid’s Town cell offers the towns of the region its row holds', async () => {
    const note = stamp('gridded')
    const { record } = await northVisit(visit, note)
    // The region as the row holds it: the record read back, as the page reads it.
    const read = await plane.clerk.read(visit, record)
    const region = read.ok ? read.value.answers['region'] : undefined
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, visit)
    await chooseRenderer(user, 'React')
    await searchRecords(user, note, [keyOf(record)])
    await user.click(cellOf(record, 'id'))
    await screen.findByRole('heading', { level: 3, name: `Visit ${recordKey(record)}` }, ARRIVES)
    await within(visitPaper('React')).findByRole('combobox', { name: 'Town' }, ARRIVES)
    const from = plane.sent.length
    cellOf(record, 'town').focus()
    await user.keyboard('{F2}')
    const name = `Town, Visit ${recordKey(record)}`
    await waitFor(() => expect(focusedName()).toBe(name), ARRIVES)
    await user.keyboard('{Control>}a{/Control}{Backspace}o')
    const offered = (): string[] => {
      const list = within(gridSection('Records')).queryByRole('listbox', { name: 'Town suggestions' })
      return list === null
        ? []
        : within(list)
            .getAllByRole('option')
            .map((option) => computeAccessibleName(option))
    }
    await waitFor(() => expect(offered()).toEqual(['Northfield', 'Northport']), ARRIVES)
    const searches = townSearches(visit, await sourceOf(visit, 'town'), from)
    expect(searches.length).toBeGreaterThan(0)
    expect(searches.every((each) => JSON.stringify(each.answers) === JSON.stringify({ region }))).toBe(true)
  })
})
