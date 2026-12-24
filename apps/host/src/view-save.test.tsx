import { useState } from 'react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleName } from 'dom-accessibility-api'
import type { ListFilterTerm, ListSortTerm, ListView } from '@formancy/data-client'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { ViewPicker } from './view-picker.js'

/*
 * A person's own views in a grid's row of views (0126, 0196), without a
 * server: Save as view while the filter and the sort are their own, the
 * row then pressing it as theirs, "Your view" and its name, Remove your
 * view while it is shown, and what each answer says and where it leaves
 * the keyboard. What the server keeps, refuses and offers back is the
 * routes' suites' (runtime-lists.test.ts) and the page's against it
 * (view-picker.test.tsx). Found by role and accessible name: the row is a
 * toolbar named Views, each view a button, the one shown pressed.
 */

// A page around the picker, as the host's is, so axe reads the picker and not a bare document.
beforeEach(() => {
  document.title = 'Records'
  document.documentElement.lang = 'en'
})
afterEach(cleanup)

const PLACED: ListView = { name: 'Placed', filter: [{ field: 'status', op: 'equals', value: 'placed' }], sort: [] }
const NOTED: ListFilterTerm[] = [{ field: 'notes', op: 'contains', text: 'rush' }]

/** What the picker was asked to send: each save's name and each remove's. */
let asked: string[] = []

/**
 * A grid's picker as a section holds it: its filter and sort, and the
 * person's own views, which a save or a remove answered with. `answer` is
 * what the server says to each: null for agreed, a sentence for refused, or
 * a promise that has not settled yet.
 */
function Section({
  views = [],
  own: kept = [],
  filter: start = NOTED,
  answer = () => Promise.resolve(null),
  named,
}: {
  views?: ListView[]
  own?: ListView[]
  filter?: ListFilterTerm[]
  answer?: () => Promise<string | null>
  named?: string
}): ReactElement {
  const [filter, setFilter] = useState(start)
  const [sort, setSort] = useState<ListSortTerm[]>([])
  const [own, setOwn] = useState(kept)
  return (
    <main>
      <ViewPicker
        idBase="records"
        {...(named === undefined ? {} : { named })}
        views={views}
        own={own}
        filter={filter}
        sort={sort}
        onPick={(picked, sorted) => {
          setFilter(picked)
          setSort(sorted)
        }}
        onSave={async (name) => {
          asked.push(`save ${name}`)
          const refused = await answer()
          if (refused === null) setOwn((views) => [...views, { name, filter, sort }])
          return refused
        }}
        onRemove={async (name) => {
          asked.push(`remove ${name}`)
          const refused = await answer()
          if (refused === null) setOwn((views) => views.filter((view) => view.name !== name))
          return refused
        }}
      />
    </main>
  )
}

const line = (): string => screen.getByRole('status', { name: 'Your views' }).textContent ?? ''
/** The row of views: the toolbar named Views. */
const row = (): HTMLElement => screen.getByRole('toolbar', { name: 'Views' })
/** The names of the row's buttons, in its order. */
const buttons = (): string[] =>
  within(row())
    .getAllByRole('button')
    .map((button) => computeAccessibleName(button))
/** The name of the one button pressed: the view shown. */
const shown = (): string => computeAccessibleName(within(row()).getByRole('button', { pressed: true }))

describe('a person’s own views in the row of views (0126)', () => {
  // A filter of their own is kept under the name they give it: the line
  // says so, the row presses it as theirs, after the form's views, and the
  // keyboard is on its button -- the name box and its button are gone,
  // since the filter is a view now. Watched failing, when the views were a
  // select, with the person's own views left out of what it matches: it
  // still said "Your own filter and sort", and offered Save again. A
  // keyboard left where it pressed would be on the page itself, Save as
  // view gone; against the select and Show view the case fails at its
  // first read, no toolbar named Views.
  test('saves a filter of their own under its name, and the row then presses it', async () => {
    asked = []
    const user = userEvent.setup()
    render(<Section views={[PLACED]} />)
    expect(shown()).toBe('Your own filter and sort')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    await user.type(screen.getByRole('textbox', { name: 'Name of your view' }), ' Rush orders ')
    await user.click(screen.getByRole('button', { name: 'Save as view' }))
    await waitFor(() => expect(line()).toBe('Saved your view “Rush orders”.'))
    expect(asked).toEqual(['save Rush orders'])
    expect(shown()).toBe('Your view Rush orders')
    expect(buttons()).toEqual(['All records', 'Placed', 'Your view Rush orders'])
    await waitFor(() => expect(focusedName()).toBe('Your view Rush orders'))
    expect(screen.queryByRole('textbox', { name: 'Name of your view' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove your view' })).toBeTruthy()
    expect(await audit()).toEqual([])
  })

  // A view needs no name typed: the box offers the conditions in words, as
  // the chips say them, and Save keeps the view under them while the box is
  // empty; a name typed replaces them rather than being appended to them.
  // Watched failing with the box holding them as its value: the name typed
  // was "Notes contains “rush”Mine".
  test('offers the conditions in words as the name, and saves under them', async () => {
    asked = []
    const user = userEvent.setup()
    render(<Section named="Notes contains “rush”" />)
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of your view' })
    expect([box.value, box.placeholder]).toEqual(['', 'Notes contains “rush”'])
    expect(await audit()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Save as view' }))
    await waitFor(() => expect(line()).toBe('Saved your view “Notes contains “rush””.'))
    expect(asked).toEqual(['save Notes contains “rush”'])
  })

  // A refusal is the server's sentence on the picker's line, the name as
  // typed, and the keyboard where it pressed, to correct it there. Watched
  // failing with the box emptied on every answer: the name was gone.
  test('says a refusal, keeping the name and the keyboard where they were', async () => {
    asked = []
    const user = userEvent.setup()
    render(<Section answer={() => Promise.resolve('It asks what the view “Placed” asks: pick that one.')} />)
    await user.type(screen.getByRole('textbox', { name: 'Name of your view' }), 'Mine')
    await user.click(screen.getByRole('button', { name: 'Save as view' }))
    await waitFor(() => expect(line()).toBe('It asks what the view “Placed” asks: pick that one.'))
    expect(screen.getByRole('textbox', { name: 'Name of your view' })).toHaveProperty('value', 'Mine')
    expect(focusedName()).toBe('Save as view')
    expect(screen.getByRole('status', { name: 'Your views' }).dataset['kind']).toBe('refused')
  })

  // What the server kept, and what it took off again, is said in the room's
  // teal for a moment (0146): the line's words in an element of their own,
  // drawn anew for each answer; a refusal is the line's warm colour and no
  // more. A DOM read: the teal's element has no role or name of its own
  // (server-did.test.tsx). Watched failing with the answer said as before:
  // no element held the words.
  test('says what the server kept and removed in its teal, and a refusal not', async () => {
    asked = []
    const user = userEvent.setup()
    let refusal: string | null = null
    render(<Section answer={() => Promise.resolve(refusal)} />)
    const teal = (): Element | null => screen.getByRole('status', { name: 'Your views' }).querySelector('.server-did')
    await user.type(screen.getByRole('textbox', { name: 'Name of your view' }), 'Mine')
    await user.click(screen.getByRole('button', { name: 'Save as view' }))
    await waitFor(() => expect(line()).toBe('Saved your view “Mine”.'))
    const saved = teal()
    expect(saved?.textContent).toBe('Saved your view “Mine”.')
    await user.click(screen.getByRole('button', { name: 'Remove your view' }))
    await waitFor(() => expect(line()).toBe('Removed your view “Mine”.'))
    expect(teal()?.textContent).toBe('Removed your view “Mine”.')
    expect(teal()).not.toBe(saved)
    refusal = 'The configuration store cannot be reached.'
    await user.type(screen.getByRole('textbox', { name: 'Name of your view' }), 'Again')
    await user.click(screen.getByRole('button', { name: 'Save as view' }))
    await waitFor(() => expect(line()).toBe('The configuration store cannot be reached.'))
    expect(teal()).toBeNull()
  })

  // While a save is on its way a second press sends nothing, and says it
  // is busy; the answer is heard once it comes. Watched failing with no
  // guard: two saves were sent.
  test('sends one save however often it is pressed while the first is on its way', async () => {
    asked = []
    const user = userEvent.setup()
    let settle: (refused: string | null) => void = () => {}
    render(<Section answer={() => new Promise((resolve) => (settle = resolve))} />)
    await user.type(screen.getByRole('textbox', { name: 'Name of your view' }), 'Mine')
    const save = screen.getByRole('button', { name: 'Save as view' })
    await user.click(save)
    await user.click(save)
    expect(save.getAttribute('aria-disabled')).toBe('true')
    expect(asked).toEqual(['save Mine'])
    settle(null)
    await waitFor(() => expect(line()).toBe('Saved your view “Mine”.'))
  })

  // Shown, a view of theirs can be let go: the line says so, the filter is
  // still shown and is theirs again, so Save comes back -- and with no view
  // left to pick, the row goes with it and the keyboard goes to the name
  // box. Watched failing, when the views were a select, with the keyboard
  // sent to it alone: it was left on the page itself.
  test('removes a view of theirs, and the filter it showed can be saved again', async () => {
    asked = []
    const user = userEvent.setup()
    render(<Section own={[{ name: 'Rush', filter: NOTED, sort: [] }]} />)
    expect(shown()).toBe('Your view Rush')
    await user.click(screen.getByRole('button', { name: 'Remove your view' }))
    await waitFor(() => expect(line()).toBe('Removed your view “Rush”.'))
    expect(asked).toEqual(['remove Rush'])
    expect(screen.queryByRole('toolbar', { name: 'Views' })).toBeNull()
    await waitFor(() => expect(focusedName()).toBe('Name of your view'))
    expect(await audit()).toEqual([])
  })

  // Where the form offers views the row stays once a view of theirs is let
  // go, and presses "Your own filter and sort", drawn again last, since the
  // filter is theirs again; the keyboard goes to that button, found once
  // the row is drawn -- the button that had it, Remove your view, is gone,
  // and so is the view's. A keyboard sent to the name box would skip the
  // row it now stands after; one sent to the button pressed before the
  // answer was drawn would find the removed view's, or nothing. Against the
  // select and Show view the case fails at its first read: no toolbar named
  // Views.
  test('removes a view of theirs where the form offers views, the keyboard then on "Your own filter and sort"', async () => {
    asked = []
    const user = userEvent.setup()
    render(<Section views={[PLACED]} own={[{ name: 'Rush', filter: NOTED, sort: [] }]} />)
    expect(shown()).toBe('Your view Rush')
    await user.click(screen.getByRole('button', { name: 'Remove your view' }))
    await waitFor(() => expect(line()).toBe('Removed your view “Rush”.'))
    expect(asked).toEqual(['remove Rush'])
    expect(buttons()).toEqual(['All records', 'Placed', 'Your own filter and sort'])
    expect(shown()).toBe('Your own filter and sort')
    await waitFor(() => expect(focusedName()).toBe('Your own filter and sort'))
    expect(screen.getByRole('textbox', { name: 'Name of your view' })).toBeTruthy()
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // "Saved your view" is about the view shown then. Left standing over the
  // next one it reads as that one's, and on the everyday page it holds a row
  // over the list for as long as the page is open (0210).
  test('takes back what it said of a view once another is shown', async () => {
    const user = userEvent.setup()
    render(<Section views={[PLACED]} />)
    await user.type(screen.getByRole('textbox', { name: 'Name of your view' }), 'Mine')
    await user.click(screen.getByRole('button', { name: 'Save as view' }))
    await waitFor(() => expect(line()).toBe('Saved your view “Mine”.'))
    await user.click(screen.getByRole('button', { name: 'Placed' }))
    await waitFor(() => expect(line()).toBe(''))
  })

  // A view of theirs is pressed as an administrator's is: a press sends its
  // filter and its sort together. Watched failing, when the views were a
  // select, with "Your views" read as the form's views by place: the
  // form's first was shown instead. Against the select and Show view the
  // case fails at its first read: no toolbar named Views.
  test('picks a view of theirs as it picks the form’s', async () => {
    const user = userEvent.setup()
    const mine: ListView = { name: 'Rush', filter: NOTED, sort: [{ field: 'notes', direction: 'asc' }] }
    render(<Section views={[PLACED]} own={[mine]} filter={[]} />)
    expect(shown()).toBe('All records')
    expect(buttons()).toEqual(['All records', 'Placed', 'Your view Rush'])
    expect(screen.queryByRole('textbox', { name: 'Name of your view' })).toBeNull()
    await user.click(within(row()).getByRole('button', { name: 'Your view Rush' }))
    expect(shown()).toBe('Your view Rush')
    expect(screen.getByRole('button', { name: 'Remove your view' })).toBeTruthy()
  })

  // No view offered, none of theirs, and every record listed: nothing is
  // drawn, as before a person could keep views (0105).
  test('draws nothing where there is nothing to pick or keep', () => {
    render(<Section filter={[]} />)
    expect(screen.getByRole('main').innerHTML).toBe('')
  })
})
