import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { userEvent } from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactElement } from 'react'
import type { FilterDays, LineField, ListFilterTerm, LookupRow } from '@formancy/data-client'
import { FilterPanel } from './filter-panel.js'
import { speak } from './language.js'
import { audit, focusedName, unnamed } from './test-accessible.js'

/*
 * A column's filter panel (0205), without a grid or a server: what it
 * draws for each kind of column, what Done, Enter, Clear and Escape do, and
 * where the keyboard is. Which conditions its controls can say, and what is
 * read of what is typed, is filter-draft.test.ts's; the button that opens it
 * and the header it gives the keyboard back to, header-filter.test.tsx's.
 *
 * Found by role and accessible name, and what describes a control by its
 * description.
 */

afterEach(() => {
  cleanup()
  document.title = ''
  speak('en')
})

const field = (over: Partial<LineField> & Pick<LineField, 'field' | 'label' | 'input' | 'operators'>): LineField => over
const NOTES = field({ field: 'notes', label: 'Notes', input: 'text', operators: ['equals', 'contains', 'null', 'not-null'] })
const AMOUNT = field({ field: 'amount', label: 'Amount', input: 'decimal', operators: ['equals', 'range'] })
const MADE = field({ field: 'created_at', label: 'Created at', input: 'date', operators: ['range', 'null', 'not-null'] })
const GUID = field({ field: 'ref', label: 'Ref', input: 'uuid', operators: ['equals'] })
const RUSH = field({ field: 'rush', label: 'Rush', input: 'boolean', operators: ['equals', 'null', 'not-null'] })
const STATUS = field({
  field: 'status',
  label: 'Status',
  input: 'text',
  operators: ['equals', 'any-of', 'contains', 'null', 'not-null'],
  values: [
    { value: 'on_hold', label: 'On hold' },
    { value: 'placed', label: 'Placed' },
  ],
})
const PRIORITY = field({
  field: 'priority',
  label: 'Priority',
  input: 'text',
  operators: ['equals', 'any-of'],
  values: ['lowest', 'low', 'normal', 'high', 'highest'].map((value) => ({ value, label: value })),
})
const PHOTO = field({ field: 'photo', label: 'Photo', input: null, operators: ['null', 'not-null'] })
const CUSTOMER = field({
  field: 'customer',
  label: 'Customer',
  input: 'lookup',
  operators: ['equals', 'any-of', 'null', 'not-null'],
  values: [{ value: 'k1:1', label: 'Muster AG' }],
})
const RECORDS: LookupRow[] = [
  { token: 'k1:1', label: 'Muster AG' },
  { token: 'k1:2', label: 'Grace Trading' },
  { token: 'k1:3', label: 'Graceland GmbH' },
]
const find = async (text: string): Promise<readonly LookupRow[] | string> => RECORDS.filter((row) => row.label.toLowerCase().includes(text.toLowerCase()))

/** What the page heard: each condition applied, the records picked for it, and how the panel was closed. */
interface Heard {
  applied: (ListFilterTerm | null)[]
  picked: LookupRow[]
  closed: string[]
}

function Page({
  given,
  heard,
  start,
  said = null,
  days = null,
  search = find,
}: {
  given: LineField
  heard: Heard
  start?: ListFilterTerm | undefined
  said?: string | null
  days?: FilterDays | null
  search?: (text: string, signal: AbortSignal) => Promise<readonly LookupRow[] | string>
}): ReactElement {
  const [term, setTerm] = useState(start)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <main>
      <h1 ref={setAnchor}>Records</h1>
      <button type="button" onClick={() => setTerm({ field: given.field, op: 'not-null' })}>
        Elsewhere
      </button>
      {anchor === null ? null : (
        <FilterPanel
          field={given}
          days={days}
          term={term}
          said={said}
          anchor={anchor}
          records={search}
          onApply={(next, picked) => {
            heard.applied.push(next)
            heard.picked.push(...picked)
          }}
          onClose={(how) => heard.closed.push(how)}
        />
      )}
    </main>
  )
}

function open(given: LineField, over: Partial<Parameters<typeof Page>[0]> = {}): Heard {
  document.title = 'Records'
  document.documentElement.lang = 'en'
  const heard: Heard = { applied: [], picked: [], closed: [] }
  render(<Page given={given} heard={heard} {...over} />)
  return heard
}

const panel = (label: string): HTMLElement => screen.getByRole('dialog', { name: `Filter ${label}` })
const box = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name })
const press = (name: string): HTMLElement => screen.getByRole('button', { name })
const tick = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('checkbox', { name })

describe('a panel', () => {
  // The keyboard goes into the panel as it opens, on its first control, or
  // the next key would still be the header's, which sorts on Enter.
  test('opens with the keyboard on its first control', () => {
    open(NOTES)
    expect(within(panel('Notes')).getByRole('textbox', { name: 'Contains' })).toBe(document.activeElement)
    cleanup()
    open(STATUS, { start: { field: 'status', op: 'equals', value: 'placed' } })
    expect(focusedName()).toBe('Placed')
  })

  // Enter and Done apply what the panel holds, once, and close it with the
  // keyboard back on the header.
  test('applies on Enter and on Done, once, and closes', async () => {
    const user = userEvent.setup()
    const typed = open(NOTES)
    await user.type(box('Contains'), 'rush')
    expect(typed.applied).toEqual([])
    await user.keyboard('{Enter}')
    expect(typed).toEqual({ applied: [{ field: 'notes', op: 'contains', text: 'rush' }], picked: [], closed: ['back'] })
    cleanup()
    const pressed = open(AMOUNT)
    await user.type(box('From'), '1000')
    await user.type(box('To'), '2000')
    await user.click(press('Done'))
    expect(pressed).toEqual({ applied: [{ field: 'amount', op: 'range', from: '1000', to: '2000' }], picked: [], closed: ['back'] })
  })

  // Done on a panel nothing was changed in sends no list request: the same
  // condition applied again would ask the first page again and lose the
  // page the person is on.
  test('applies nothing where nothing was changed', async () => {
    const heard = open(NOTES, { start: { field: 'notes', op: 'contains', text: 'rush' } })
    expect(box('Contains').value).toBe('rush')
    await userEvent.setup().click(press('Done'))
    expect(heard).toEqual({ applied: [], picked: [], closed: ['back'] })
  })

  // Clear takes this column's condition away, and is offered only where
  // there is one: pressed on a column with none, it would do nothing.
  test('clears the column’s condition, where it has one', async () => {
    const heard = open(NOTES, { start: { field: 'notes', op: 'contains', text: 'rush' } })
    await userEvent.setup().click(press('Clear'))
    expect(heard).toEqual({ applied: [null], picked: [], closed: ['back'] })
    cleanup()
    open(NOTES)
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  })

  // Escape, Close and a press outside change nothing, whatever was typed: a
  // box that applied as it was left filtered a grid nobody asked to (0132).
  // A press outside leaves the keyboard where it pressed.
  test('changes nothing on Escape, on Close and on a press outside it', async () => {
    const user = userEvent.setup()
    const escaped = open(NOTES)
    await user.type(box('Contains'), 'rush{Escape}')
    expect(escaped).toEqual({ applied: [], picked: [], closed: ['back'] })
    cleanup()
    const closed = open(NOTES)
    await user.type(box('Contains'), 'rush')
    await user.click(press('Close'))
    expect(closed).toEqual({ applied: [], picked: [], closed: ['back'] })
    cleanup()
    const left = open(NOTES)
    await user.type(box('Contains'), 'rush')
    await user.click(screen.getByRole('heading', { name: 'Records' }))
    expect(left).toEqual({ applied: [], picked: [], closed: ['left'] })
  })

  // Tab goes round inside the panel: past its last button the page goes on
  // behind it, where the keyboard would be on controls the panel covers.
  test('keeps Tab inside it, both ways', async () => {
    const user = userEvent.setup()
    open(AMOUNT)
    expect(focusedName()).toBe('From')
    await user.tab()
    await user.tab()
    expect(focusedName()).toBe('Done')
    await user.tab()
    expect(focusedName()).toBe('Close')
    await user.tab({ shift: true })
    expect(focusedName()).toBe('Done')
  })

  // While an input method composes a word, Enter and Escape are its: half a
  // word applied, or the panel gone under it, is not what the key asked.
  test('leaves Enter and Escape to an input method while it composes', async () => {
    const heard = open(NOTES)
    await userEvent.setup().type(box('Contains'), 'ur')
    fireEvent.keyDown(box('Contains'), { key: 'Escape', isComposing: true, keyCode: 229 })
    fireEvent.keyDown(box('Contains'), { key: 'Enter', isComposing: true, keyCode: 229 })
    expect(heard).toEqual({ applied: [], picked: [], closed: [] })
    expect(box('Contains').value).toBe('ur')
  })

  // A German reader types 1000,50 (0243). Told how to write it, they would
  // type every amount twice; told so in English, not even that.
  test('takes a decimal comma, and says in the page’s language what it cannot take', async () => {
    speak('de', [])
    const user = userEvent.setup()
    const heard = open(AMOUNT)
    await user.type(box('Von'), '1000,50{Enter}')
    expect(heard.applied).toEqual([{ field: 'amount', op: 'range', from: '1000.50', to: null }])
    cleanup()
    const refused = open(AMOUNT)
    await user.type(box('Von'), '1,234{Enter}')
    expect(refused.applied).toEqual([])
    expect(computeAccessibleDescription(box('Von'))).toContain('Schreiben Sie Zahlen mit Punkt und ohne Trennzeichen, zum Beispiel 1.234.')
  })

  // What the line refuses is said in the panel, on the box it is about,
  // which has the keyboard; what was typed is kept and nothing is applied.
  // Said on the grid's line instead, it would be under the panel.
  test('says a refusal on its box, keeping what was typed', async () => {
    const user = userEvent.setup()
    const heard = open(AMOUNT)
    await user.type(box('From'), '10')
    await user.type(box('To'), "1'000,50{Enter}")
    expect(heard).toEqual({ applied: [], picked: [], closed: [] })
    expect(focusedName()).toBe('To')
    expect(box('To').getAttribute('aria-invalid')).toBe('true')
    expect(computeAccessibleDescription(box('To'))).toContain('Write numbers with a point and no separators: 1000.50.')
    expect(box('From').getAttribute('aria-invalid')).toBeNull()
    expect(box('To').value).toBe("1'000,50")
    // An edit takes the refusal away: it is of what was typed before.
    await user.clear(box('To'))
    expect(box('To').getAttribute('aria-invalid')).toBeNull()
    // Done pressed with the pointer: the keyboard goes to the box refused, wherever it was.
    await user.clear(box('From'))
    await user.type(box('From'), "1'234")
    await user.click(press('Done'))
    expect(focusedName()).toBe('From')
  })

  // A filter changed elsewhere while the panel is open -- a chip removed, a
  // view pressed -- is what an untouched panel shows; one a person has
  // typed in keeps the typing.
  test('follows a filter changed elsewhere until it is typed in', async () => {
    open(NOTES, { start: { field: 'notes', op: 'contains', text: 'rush' } })
    fireEvent.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Not empty' }).checked).toBe(true)
    expect(box('Contains').value).toBe('')
    cleanup()
    open(NOTES)
    await userEvent.setup().type(box('Contains'), 'mine')
    fireEvent.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(box('Contains').value).toBe('mine')
  })

  // A condition no control says -- over 1000, set by the line or a view --
  // is said in the chips' words and kept by a Done; a person's own takes
  // its place. Shown as empty boxes, the panel would say the column had no
  // condition.
  test('says a condition its controls cannot, and keeps it', async () => {
    const user = userEvent.setup()
    const start = { field: 'amount', op: 'range', from: '1000', to: null, exclusive: 'from' } as const
    const kept = open(AMOUNT, { start, said: 'Amount is over 1000' })
    expect(computeAccessibleDescription(panel('Amount'))).toBe('Amount is over 1000. Done keeps it; what you set here takes its place.')
    await user.click(press('Done'))
    expect(kept).toEqual({ applied: [], picked: [], closed: ['back'] })
    cleanup()
    const own = open(AMOUNT, { start, said: 'Amount is over 1000' })
    await user.type(box('To'), '5{Enter}')
    expect(own.applied).toEqual([{ field: 'amount', op: 'range', from: null, to: '5' }])
  })
})

describe('what a panel offers', () => {
  // Each kind of column by its values: typed, chosen, or whether there is
  // one, which is offered only where the column holds NULLs.
  test('is the column’s own', () => {
    const controls = (): string[] =>
      (['textbox', 'checkbox', 'radio'] as const).flatMap((role) =>
        within(screen.getByRole('dialog'))
          .queryAllByRole<HTMLInputElement>(role)
          .map((element) => element.labels?.[0]?.textContent ?? ''),
      )
    const offered = (given: LineField): string[] => {
      open(given)
      const found = controls()
      cleanup()
      return found
    }
    expect(offered(NOTES)).toEqual(['Contains', 'Any', 'Empty', 'Not empty'])
    expect(offered(AMOUNT)).toEqual(['From', 'To'])
    expect(offered(GUID)).toEqual(['Is'])
    expect(offered(RUSH)).toEqual(['Any', 'yes', 'no', 'Empty', 'Not empty'])
    expect(offered(STATUS)).toEqual(['On hold', 'Placed', 'Any', 'Empty', 'Not empty'])
    expect(offered(PRIORITY)).toEqual(['lowest', 'low', 'normal', 'high', 'highest'])
    expect(offered(PHOTO)).toEqual(['Any', 'Empty', 'Not empty'])
  })

  // A time is filtered by whole days, on a clock the column's type says: a
  // day read on another would leave out the rows of its first or last hours.
  test('is whole days for a time, and says on whose clock', async () => {
    const heard = open(MADE, { days: 'utc' })
    const from = screen.getByLabelText<HTMLInputElement>('From')
    expect(from.type).toBe('date')
    expect(computeAccessibleDescription(from)).toBe('Whole days in UTC.')
    fireEvent.change(from, { target: { value: '2026-10-01' } })
    await userEvent.setup().click(press('Done'))
    expect(heard.applied).toEqual([{ field: 'created_at', op: 'range', from: '2026-10-01', to: null }])
  })

  // Ticks are a condition only once they are applied: one value, or one of
  // several (0206), and with none left ticked, none at all.
  test('is the values ticked of a column with choices', async () => {
    const user = userEvent.setup()
    const heard = open(STATUS)
    expect(focusedName()).toBe('On hold')
    await user.click(tick('Placed'))
    await user.click(tick('On hold'))
    expect(heard.applied).toEqual([])
    await user.click(press('Done'))
    expect(heard.applied).toEqual([{ field: 'status', op: 'any-of', values: ['on_hold', 'placed'] }])
    cleanup()
    const less = open(STATUS, { start: { field: 'status', op: 'any-of', values: ['placed', 'on_hold'] } })
    expect([tick('On hold').checked, tick('Placed').checked]).toEqual([true, true])
    await user.click(tick('Placed'))
    await user.click(press('Done'))
    expect(less.applied).toEqual([{ field: 'status', op: 'equals', value: 'on_hold' }])
    cleanup()
    const none = open(STATUS, { start: { field: 'status', op: 'equals', value: 'placed' } })
    await user.click(tick('Placed'))
    await user.click(press('Done'))
    expect(none.applied).toEqual([null])
  })

  // The same values in the order they were typed in the line are the same
  // condition: a Done that changed nothing asks the server for nothing.
  test('applies nothing where the same values are ticked', async () => {
    const heard = open(STATUS, { start: { field: 'status', op: 'any-of', values: ['placed', 'on_hold'] } })
    await userEvent.setup().click(press('Done'))
    expect(heard).toEqual({ applied: [], picked: [], closed: ['back'] })
  })

  // A value and whether there is one are one condition or the other: ticks
  // left under Empty would say both.
  test('puts out the ticks for Empty, and Empty for a tick', async () => {
    const user = userEvent.setup()
    open(STATUS)
    await user.click(tick('Placed'))
    await user.click(screen.getByRole('radio', { name: 'Empty' }))
    expect(tick('Placed').checked).toBe(false)
    await user.click(tick('Placed'))
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Any' }).checked).toBe(true)
  })

  // "All but one" is a press and an untick where a column has many values;
  // a short list is ticked as fast.
  test('selects all of many values, and none', async () => {
    const user = userEvent.setup()
    const heard = open(PRIORITY)
    await user.click(press('Select all'))
    await user.click(tick('lowest'))
    await user.click(press('Done'))
    expect(heard.applied).toEqual([{ field: 'priority', op: 'any-of', values: ['low', 'normal', 'high', 'highest'] }])
    cleanup()
    open(PRIORITY)
    await user.click(press('Select all'))
    await user.click(press('Select none'))
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').some((box) => box.checked)).toBe(false)
    expect(focusedName()).toBe('Select all')
    cleanup()
    open(STATUS)
    expect(screen.queryByRole('button', { name: 'Select all' })).toBeNull()
  })

  // A yes or no has two values, and both are any: one is chosen (0206).
  test('is one of a yes or no, or any', async () => {
    const user = userEvent.setup()
    const any = open(RUSH, { start: { field: 'rush', op: 'null' } })
    expect(focusedName()).toBe('Empty')
    await user.click(screen.getByRole('radio', { name: 'Any' }))
    await user.click(press('Done'))
    expect(any.applied).toEqual([null])
  })
})

describe('a lookup’s panel', () => {
  const search = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('combobox', { name: 'Find a record' })
  const options = (): (string | null)[] =>
    within(screen.getByRole('listbox', { name: 'Records of Customer' }))
      .getAllByRole('option')
      .map((option) => option.textContent)

  // Found by what the person reads, a label, and applied by its token; the
  // page hears of the record, so the chip says it by its label too. Enter
  // on an option takes the record, which stands ticked under the box, and
  // the next Enter applies it.
  test('searches as typed, takes the record the arrows reach, and applies it', async () => {
    const user = userEvent.setup()
    const heard = open(CUSTOMER)
    await user.type(search(), 'gra')
    await waitFor(() => expect(options()).toEqual(['Grace Trading', 'Graceland GmbH']))
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(heard).toEqual({ applied: [], picked: [], closed: [] })
    expect(search().value).toBe('')
    expect(tick('Graceland GmbH').checked).toBe(true)
    expect(search().getAttribute('aria-expanded')).toBe('false')
    expect(focusedName()).toBe('Find a record')
    await user.keyboard('{Enter}')
    expect(heard).toEqual({
      applied: [{ field: 'customer', op: 'equals', value: 'k1:3' }],
      picked: [{ token: 'k1:3', label: 'Graceland GmbH' }],
      closed: ['back'],
    })
  })

  // One of several records (0206): each taken joins those ticked, and one
  // unticked stays to be ticked again until the panel closes. The page
  // hears of the picked records the condition names, and of no other.
  test('takes several records, and leaves one out again', async () => {
    const user = userEvent.setup()
    const heard = open(CUSTOMER, { start: { field: 'customer', op: 'equals', value: 'k1:1' } })
    for (const name of ['Grace Trading', 'Graceland GmbH']) {
      await user.type(search(), 'gra')
      await user.click(await screen.findByRole('option', { name }))
    }
    expect(['Muster AG', 'Grace Trading', 'Graceland GmbH'].map((name) => tick(name).checked)).toEqual([true, true, true])
    await user.click(tick('Grace Trading'))
    expect(tick('Grace Trading').checked).toBe(false)
    await user.click(press('Done'))
    expect(heard).toEqual({
      applied: [{ field: 'customer', op: 'any-of', values: ['k1:1', 'k1:3'] }],
      picked: [{ token: 'k1:3', label: 'Graceland GmbH' }],
      closed: ['back'],
    })
  })

  // A view may name a record the page has no label for: not read yet, or not
  // one this person may see. It stands ticked by its key (0218), and what is
  // applied is its token still.
  test('ticks a record with no label by its key', async () => {
    const user = userEvent.setup()
    const heard = open(CUSTOMER, { start: { field: 'customer', op: 'any-of', values: ['k1:1', 'k1:1,77'] } })
    expect(tick('1, 77').checked).toBe(true)
    await user.click(tick('Muster AG'))
    await user.click(press('Done'))
    expect(heard.applied).toEqual([{ field: 'customer', op: 'equals', value: 'k1:1,77' }])
  })

  // Offered again, a record ticked already would be taken for one more.
  test('offers no record that is ticked', async () => {
    open(CUSTOMER, { start: { field: 'customer', op: 'equals', value: 'k1:2' } })
    await userEvent.setup().type(search(), 'gra')
    await waitFor(() => expect(options()).toEqual(['Graceland GmbH']))
  })

  // A server from before 0206 takes one record: the one taken is it.
  test('takes one record in place of another where the lookup offers no more', async () => {
    const user = userEvent.setup()
    const heard = open({ ...CUSTOMER, operators: ['equals'] }, { start: { field: 'customer', op: 'equals', value: 'k1:1' } })
    await user.type(search(), 'gra')
    await user.click(await screen.findByRole('option', { name: 'Grace Trading' }))
    expect(tick('Muster AG').checked).toBe(false)
    await user.click(press('Done'))
    expect(heard.applied).toEqual([{ field: 'customer', op: 'equals', value: 'k1:2' }])
  })

  // The record the column is filtered by is shown by its label, and Escape
  // closes the list before the panel, as a combobox's does.
  test('shows its record, and Escape closes the list first', async () => {
    const user = userEvent.setup()
    const heard = open(CUSTOMER, { start: { field: 'customer', op: 'equals', value: 'k1:1' } })
    expect(tick('Muster AG').checked).toBe(true)
    await user.type(search(), 'gra')
    await waitFor(() => expect(options()).toHaveLength(2))
    await user.keyboard('{Escape}')
    expect(heard.closed).toEqual([])
    await user.keyboard('{Escape}')
    expect(heard).toEqual({ applied: [], picked: [], closed: ['back'] })
  })

  // A label no record found has is refused in the panel, and a search the
  // server refuses is said there, with nothing to pick.
  test('says a name it cannot find, and a search the server refuses', async () => {
    const user = userEvent.setup()
    const heard = open(CUSTOMER)
    await user.type(search(), 'Nobody{Enter}')
    expect(heard.applied).toEqual([])
    expect(computeAccessibleDescription(search())).toContain('called Nobody')
    cleanup()
    open(CUSTOMER, { search: async () => 'The lookup is not answering.' })
    await user.type(search(), 'gra')
    await waitFor(() => expect(computeAccessibleDescription(search())).toContain('The lookup is not answering.'))
  })

  // Each keystroke abandons the search before it, whose rejection is heard
  // here: unheard, each would be an unhandled rejection on the page.
  test('abandons the search before each keystroke', async () => {
    const abandoned = vi.fn()
    const slow = (text: string, signal: AbortSignal): Promise<readonly LookupRow[]> =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          abandoned(text)
          reject(new DOMException('The search was abandoned.', 'AbortError'))
        })
        setTimeout(() => resolve(RECORDS.filter((row) => row.label.toLowerCase().includes(text))), 20)
      })
    open(CUSTOMER, { search: slow })
    await userEvent.setup({ delay: null }).type(search(), 'gra')
    await waitFor(() => expect(options()).toEqual(['Grace Trading', 'Graceland GmbH']))
    expect(abandoned.mock.calls.map(([text]) => String(text))).toEqual(['g', 'gr'])
  })

  // Two records of one label are told apart by their keys, as the list shows
  // them (0218): two lines that read the same are a guess.
  test('tells apart two records of one label', async () => {
    open(CUSTOMER, {
      search: async () => [
        { token: 'k1:2', label: 'Grace Trading' },
        { token: 'k1:4', label: 'Grace Trading' },
      ],
    })
    await userEvent.setup().type(search(), 'gra')
    await waitFor(() => expect(options()).toEqual(['Grace Trading2', 'Grace Trading4']))
  })
})

// Every kind of panel, empty, refused and with its list open, passes axe at
// WCAG 2.2 AA with every control named.
describe('the accessibility floor', () => {
  test.each([NOTES, AMOUNT, MADE, GUID, RUSH, STATUS, PRIORITY, PHOTO, CUSTOMER].map((given) => [given.label, given] as const))(
    'holds for %s',
    async (_, given) => {
      open(given, { days: given === MADE ? 'wall' : null })
      expect(await audit()).toEqual([])
      expect(unnamed()).toEqual([])
    },
  )

  test('holds with a refusal said and with a list open', async () => {
    const user = userEvent.setup()
    open(AMOUNT, { start: { field: 'amount', op: 'equals', value: '5' }, said: 'Amount is 5' })
    await user.type(box('To'), "1'234{Enter}")
    expect(box('To').getAttribute('aria-invalid')).toBe('true')
    expect(await audit()).toEqual([])
    cleanup()
    open(CUSTOMER, { start: { field: 'customer', op: 'any-of', values: ['k1:1', 'k1:77'] } })
    await user.type(screen.getByRole('combobox', { name: 'Find a record' }), 'gra')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2))
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })
})
