import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactElement } from 'react'
import type { LineField, ListFilterTerm, ListSortTerm, LookupRow, PublishedForm } from '@formancy/data-client'
import type { ColumnChoice } from './columns.js'
import type { GridColumn, ListClient } from './grid-datasource.js'
import type { PanelField } from './filter-terms.js'
import { HeaderFilterContext } from './header-filter.js'
import { RecordGrid } from './record-grid.js'
import { audit, focusedName, unnamed } from './test-accessible.js'

/*
 * The funnel in a column's header, and the panel it opens (0205), on the
 * page's own record grid over rows from memory, without a server: which
 * headers have one, that it opens and closes the panel and never sorts,
 * that Alt+Down on the header does the same, where the keyboard is after,
 * and that what the panel applies is the section's filter. What a panel
 * draws and does is filter-panel.test.tsx's, and what the server lists for
 * a filter the page's against it (filter.test.tsx).
 *
 * Found by role and accessible name. One read the accessibility tree cannot
 * answer: the sort AG Grid shows, by `aria-sort`, which no name says.
 */

afterEach(() => {
  cleanup()
  document.title = ''
})

const column = (key: string, label: string): GridColumn => ({ key, label, sortable: true, source: key === 'customer' ? 'customers' : null })
const COLUMNS = [column('notes', 'Notes'), column('amount', 'Amount'), column('status', 'Status'), column('customer', 'Customer'), column('secret', 'Secret')]
const offer = (field: string, label: string, input: PanelField['input'], operators: PanelField['operators'], over: Partial<PanelField> = {}): PanelField => ({
  field,
  label,
  offered: true,
  operators,
  input,
  days: null,
  ...over,
})
const OFFERS: PanelField[] = [
  offer('notes', 'Notes', 'text', ['equals', 'contains', 'null', 'not-null']),
  offer('amount', 'Amount', 'decimal', ['equals', 'range']),
  offer('status', 'Status', 'text', ['equals'], { choices: [{ value: 'on_hold', label: 'On hold' }] }),
  offer('customer', 'Customer', 'lookup', ['equals'], { records: [] }),
]
/** What the line may name: the offers, each with its values. Secret is one the filter does not offer. */
const FIELDS: LineField[] = OFFERS.map(({ field, label, operators, input, choices, records }) => ({
  field,
  label,
  operators,
  input,
  ...(choices === undefined ? {} : { values: choices }),
  ...(records === undefined ? {} : { values: records }),
}))
const FORM = { form: { model: { fields: [] } }, list: null, operations: ['read'] } as unknown as PublishedForm
const GRACE: LookupRow = { token: 'k1:2', label: 'Grace Trading' }

/** What the section heard: each filter, each sort, each record picked. */
interface Heard {
  filters: ListFilterTerm[][]
  sorts: ListSortTerm[][]
  records: LookupRow[]
}

/** Two rows from memory, whatever is asked. */
const client: ListClient = {
  list: async () => ({
    ok: true,
    value: {
      rows: [
        { record: 'k1:1', version: '1', answers: { notes: 'rush', amount: '12.50', status: 'on_hold', customer: null, secret: 'x' } },
        { record: 'k1:2', version: '1', answers: { notes: 'later', amount: '3.00', status: 'on_hold', customer: null, secret: 'y' } },
      ],
      hasMore: false,
      next: null,
    },
  }),
  resolve: async () => ({ ok: true, value: [] }),
} as unknown as ListClient

const NO_SORT: ListSortTerm[] = []
const NO_WIDTHS: [] = []

function Section({ heard, start = [], title = 'Records' }: { heard: Heard; start?: ListFilterTerm[]; title?: string }): ReactElement {
  const [filter, setFilter] = useState(start)
  const [choices, setChoices] = useState<ColumnChoice[]>(COLUMNS.map(({ key }) => ({ field: key, shown: true })))
  const onFilter = (next: ListFilterTerm[]): void => {
    heard.filters.push(next)
    setFilter(next)
  }
  const id = title.toLowerCase()
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <button type="button" onClick={() => setChoices((last) => last.map((each) => (each.field === 'amount' ? { ...each, shown: !each.shown } : each)))}>
        Amount shown or hidden
      </button>
      <HeaderFilterContext.Provider
        value={{
          fields: FIELDS,
          offers: OFFERS,
          filter,
          onFilter,
          refused: () => {},
          records: async (_, text) => (GRACE.label.toLowerCase().includes(text) ? [GRACE] : []),
          heard: (_, rows) => heard.records.push(...rows),
        }}
      >
        <RecordGrid
          client={client}
          formId="orders"
          definition={FORM}
          columns={COLUMNS}
          choices={choices}
          widths={NO_WIDTHS}
          labelledBy={id}
          parent={null}
          search=""
          filter={filter}
          sort={NO_SORT}
          openToken={null}
          canCreate={false}
          bench="master-bench"
          onOpen={() => {}}
          onSort={(sort) => heard.sorts.push(sort)}
          onWidths={() => {}}
        />
      </HeaderFilterContext.Provider>
    </section>
  )
}

async function mount(start?: ListFilterTerm[]): Promise<Heard> {
  document.title = 'Records'
  document.documentElement.lang = 'en'
  const heard: Heard = { filters: [], sorts: [], records: [] }
  render(
    <main>
      <h1>Orders</h1>
      <Section heard={heard} {...(start === undefined ? {} : { start })} />
    </main>,
  )
  await screen.findByRole('gridcell', { name: 'rush' })
  await funnel('Notes')
  return heard
}

const header = (name: string): HTMLElement => screen.getByRole('columnheader', { name })
const funnel = (name: string): Promise<HTMLElement> => screen.findByRole('button', { name: new RegExp(`^Filter ${name}(, filtered)?$`) })
const panel = (name: string): HTMLElement | null => screen.queryByRole('dialog', { name: `Filter ${name}` })
/** Long enough for AG Grid to tell a sort, which it does a moment after the press. */
const moment = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 100))

describe('a header’s funnel', () => {
  // On each column the filter offers and no other: Secret's would offer a
  // condition the server refuses (0123). And a header is still named for
  // its column alone: with the funnel's name in it, "Amount Filter Amount"
  // would be read before every cell.
  test('is in each header the filter offers, whose name is its column’s', async () => {
    await mount()
    const names = screen.getAllByRole('columnheader').map((each) => [each.getAttribute('aria-label'), within(each).queryAllByRole('button').length])
    expect(names).toEqual([
      ['Notes', 1],
      ['Amount', 1],
      ['Status', 1],
      ['Customer', 1],
      [null, 0],
    ])
    expect(header('Secret')).toBeTruthy()
    expect(header('Amount').getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowDown')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // By a finger too. AG Grid sorts a header from its touch events, before
  // any click, and prevents the click after them: on a phone every press of
  // a funnel sorted its column, and none opened its panel (seen on the live
  // demo on 2026-12-25). jsdom makes no click of a touch, so the case makes
  // it where the browser would: unless the touch was prevented.
  test('opens its panel under a finger, and sorts nothing', async () => {
    const heard = await mount()
    const at = { identifier: 1, clientX: 10, clientY: 10, pageX: 10, pageY: 10 }
    const tap = (on: HTMLElement): void => {
      const touch = { ...at, target: on } as unknown as Touch
      fireEvent.touchStart(on, { touches: [touch], targetTouches: [touch], changedTouches: [touch] })
      if (fireEvent.touchEnd(on, { touches: [], targetTouches: [], changedTouches: [touch] })) fireEvent.click(on)
    }
    tap(await funnel('Notes'))
    await waitFor(() => expect(panel('Notes')).not.toBeNull())
    await moment()
    expect(heard.sorts).toEqual([])
    // The header around it still sorts under a finger, so the case would hear one.
    tap(within(header('Amount')).getByText('Amount'))
    await waitFor(() => expect(heard.sorts).toHaveLength(1))
  })

  // A press opens the panel and does not sort; the same press closes it.
  // AG Grid sorts from a click anywhere in the header, so a funnel that let
  // it through would ask for the list again in another order.
  test('opens its panel and closes it, and never sorts', async () => {
    const user = userEvent.setup()
    const heard = await mount()
    await user.click(await funnel('Amount'))
    expect(panel('Amount')).not.toBeNull()
    expect((await funnel('Amount')).getAttribute('aria-expanded')).toBe('true')
    expect(focusedName()).toBe('From')
    await user.click(await funnel('Amount'))
    expect(panel('Amount')).toBeNull()
    expect((await funnel('Amount')).getAttribute('aria-expanded')).toBe('false')
    await moment()
    expect(heard.sorts).toEqual([])
    await user.click(within(header('Amount')).getByText('Amount'))
    await waitFor(() => expect(heard.sorts).toEqual([[{ field: 'amount', direction: 'asc' }]]))
    expect(panel('Amount')).toBeNull()
  })

  // One panel at a time: another column's funnel moves it there.
  test('of another column takes the panel over', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await funnel('Amount'))
    await user.click(await funnel('Status'))
    expect(panel('Amount')).toBeNull()
    expect(panel('Status')).not.toBeNull()
  })
})

describe('by keyboard', () => {
  // The header is the grid's one stop, so Alt+Down there opens the panel;
  // Escape and Done give the keyboard back to the header it came from. Lost
  // to the page, it would start at the top again.
  test('Alt+Down on the header opens the panel, which gives the keyboard back', async () => {
    const user = userEvent.setup()
    const heard = await mount()
    header('Amount').focus()
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    expect(focusedName()).toBe('From')
    await user.keyboard('{Escape}')
    expect(panel('Amount')).toBeNull()
    expect(document.activeElement).toBe(header('Amount'))
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await user.keyboard('10{Enter}')
    expect(panel('Amount')).toBeNull()
    expect(document.activeElement).toBe(header('Amount'))
    expect(heard.filters).toEqual([[{ field: 'amount', op: 'range', from: '10', to: null }]])
    await moment()
    expect(heard.sorts).toEqual([])
  })

  // On a header with no funnel the key is AG Grid's, which goes down to the rows with it.
  test('Alt+Down opens nothing on a header with no funnel', async () => {
    await mount()
    header('Secret').focus()
    await userEvent.setup().keyboard('{Alt>}{ArrowDown}{/Alt}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('what a panel applies', () => {
  // In place of its column's condition, the others as they were; the
  // funnel then says that its column is filtered, for the ear as its fill
  // does for the eye.
  test('is the section’s filter, one condition a column', async () => {
    const user = userEvent.setup()
    const heard = await mount([
      { field: 'notes', op: 'contains', text: 'rush' },
      { field: 'amount', op: 'range', from: '1', to: null },
    ])
    expect((await funnel('Notes')).getAttribute('aria-label')).toBe('Filter Notes, filtered')
    expect((await funnel('Status')).getAttribute('aria-label')).toBe('Filter Status')
    await user.click(await funnel('Notes'))
    await user.clear(screen.getByRole('textbox', { name: 'Contains' }))
    await user.keyboard('later{Enter}')
    expect(heard.filters.at(-1)).toEqual([
      { field: 'notes', op: 'contains', text: 'later' },
      { field: 'amount', op: 'range', from: '1', to: null },
    ])
    await user.click(await funnel('Amount'))
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(heard.filters.at(-1)).toEqual([{ field: 'notes', op: 'contains', text: 'later' }])
    await waitFor(async () => expect((await funnel('Amount')).getAttribute('aria-label')).toBe('Filter Amount'))
  })

  // A record picked is heard of before the filter that holds it, so its
  // chip says it by its label and not by its token.
  test('tells the page of a lookup’s record it picked', async () => {
    const user = userEvent.setup()
    const heard = await mount()
    await user.click(await funnel('Customer'))
    await user.keyboard('grace')
    await screen.findByRole('option', { name: 'Grace Trading' })
    await user.keyboard('{ArrowDown}{Enter}{Enter}')
    expect(heard.records).toEqual([GRACE])
    expect(heard.filters).toEqual([[{ field: 'customer', op: 'equals', value: 'k1:2' }]])
  })

  // Said in the chips' words, with the bound the panel cannot show.
  test('says a condition no control shows in the chips’ words', async () => {
    await mount([{ field: 'amount', op: 'range', from: '1000', to: null, exclusive: 'from' }])
    await userEvent.setup().click(await funnel('Amount'))
    expect(within(panel('Amount') as HTMLElement).getByText(/^Amount is over 1,000\. Done keeps it/)).toBeTruthy()
  })
})

describe('a panel open', () => {
  // Its column hidden, a panel would hang over another one; and shown again,
  // the column must not open it by itself.
  test('is gone with its column, and stays gone when the column is back', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await funnel('Amount'))
    // Pressed without a pointer, which would close it as a press outside.
    fireEvent.click(screen.getByRole('button', { name: 'Amount shown or hidden' }))
    await waitFor(() => expect(panel('Amount')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Amount shown or hidden' }))
    await funnel('Amount')
    expect(panel('Amount')).toBeNull()
  })

  // Two grids on a page, a record's and its rows': a press on the other's
  // funnel is a press outside this one, whose panel closes.
  test('closes for another grid’s', async () => {
    const heard: Heard = { filters: [], sorts: [], records: [] }
    render(
      <main>
        <h1>Orders</h1>
        <Section heard={heard} />
        <Section heard={heard} title="Lines" />
      </main>,
    )
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Filter Amount' })).toHaveLength(2))
    const user = userEvent.setup()
    const [first, second] = screen.getAllByRole('button', { name: 'Filter Amount' })
    await user.click(first as HTMLElement)
    await user.click(second as HTMLElement)
    expect(screen.getAllByRole('dialog', { name: 'Filter Amount' })).toHaveLength(1)
    expect([first, second].map((each) => each?.getAttribute('aria-expanded'))).toEqual(['false', 'true'])
  })
})
