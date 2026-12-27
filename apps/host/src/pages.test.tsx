import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { Pager } from './pager.js'
import type { Status } from './pager.js'
import { audit } from './test-accessible.js'
import type { Total } from './use-list-total.js'

/*
 * The pages of a list under its line (0237): which are offered, what a
 * number typed goes to, and what stays where it is. What a turn asks the
 * server and what AG Grid then shows is workspace.test.tsx's, against the
 * real one; how it looks is the browser gate's.
 */
afterEach(() => cleanup())

const SAID: Status = { kind: 'answer', text: ['Rows 1–50 of 420.'], help: null, clear: false, retry: false, said: null }

function drawn({
  page = 0,
  going = null,
  hasMore = true,
  total = { count: 420, more: false },
  waits = false,
  status = SAID,
}: { page?: number; going?: number | null; hasMore?: boolean; total?: Total | null; waits?: boolean; status?: Status } = {}) {
  const onPage = vi.fn<(page: number) => void>()
  const pager = (over: { page?: number; going?: number | null; total?: Total } = {}) => (
    <main>
      <Pager
        status={status}
        page={over.page ?? page}
        going={over.going === undefined ? going : over.going}
        hasMore={hasMore}
        total={over.total ?? total}
        waits={waits}
        asking={false}
        retryRef={{ current: null }}
        onClear={undefined}
        onRetry={() => {}}
        onPage={onPage}
      />
    </main>
  )
  const { rerender } = render(pager())
  return { onPage, again: (over: { page?: number; going?: number | null; total?: Total }) => rerender(pager(over)) }
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name })
const field = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name: 'Page' })
/** The four ways to turn that lead somewhere. */
const offered = (): string[] =>
  ['First page', 'Previous page', 'Next page', 'Last page'].filter((name) => button(name).getAttribute('aria-disabled') === 'false')

describe('the pages of a list', () => {
  // Four faint controls under a list of twelve rows are four things to read
  // for nothing.
  test('are not drawn for a list that fits on one page', () => {
    drawn({ hasMore: false, total: { count: 12, more: false } })
    expect(screen.queryByRole('group', { name: 'Pages' })).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Rows 1–50 of 420.')
  })

  // Each way that leads nowhere stays in its place and in the Tab order, so
  // that a second press lands on the same button and the keyboard is not
  // dropped at an end (0029).
  test('offer the ways that lead somewhere, each to its page', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn()
    expect(offered()).toEqual(['Next page', 'Last page'])
    await user.click(button('First page'))
    await user.click(button('Previous page'))
    expect(onPage).not.toHaveBeenCalled()
    again({ page: 3 })
    expect(offered()).toEqual(['First page', 'Previous page', 'Next page', 'Last page'])
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) await user.click(button(name))
    expect(onPage.mock.calls).toEqual([[0], [2], [4], [8]])
  })

  // The number alone says neither what it is of nor how far the list goes.
  test('are named, and read with how many there are', async () => {
    document.documentElement.lang = 'en'
    document.title = 'Order'
    drawn({ page: 3 })
    expect(field().value).toBe('4')
    expect(computeAccessibleDescription(field())).toBe('of 9')
    expect(await audit()).toEqual([])
  })

  // The number is the way to the middle of a list. Past the last is the
  // last, since a person who types 99 wants the end; what is no page puts
  // back the page shown rather than leaving a number that is not where they
  // are.
  test('are turned to by a number and Enter', async () => {
    const user = userEvent.setup()
    const { onPage } = drawn({ page: 3 })
    await user.click(field())
    await user.keyboard('7{Enter} 2 {Enter}99{Enter}')
    expect(onPage.mock.calls).toEqual([[6], [1], [8]])
    for (const none of ['0', 'x', '-1', '1.5', '4']) {
      await user.keyboard(`${none}{Enter}`)
      expect({ none, shows: field().value }).toEqual({ none, shows: '4' })
    }
    expect(onPage).toHaveBeenCalledTimes(3)
  })

  // 4, Enter, 7, Enter: the keyboard is still on the number, and typed
  // beside the 4 the 7 went to page 47, which is the last. The page's own
  // number is chosen whole as it is put there, so the next takes its place
  // (watched failing with it chosen only as the keyboard came to it).
  test('are turned to one after another without clearing the number', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn()
    await user.click(field())
    await user.keyboard('4{Enter}')
    again({ going: 3 })
    expect(field().value).toBe('4')
    again({ page: 3, going: null })
    await user.keyboard('7{Enter}')
    expect(onPage.mock.calls).toEqual([[3], [6]])
  })

  // The number pad of a phone has no Enter, and a spreadsheet takes a cell
  // as it is left: so does this. Escape is the way to leave it be.
  test('are turned to as the number is left, and not after Escape', async () => {
    const user = userEvent.setup()
    const { onPage } = drawn({ page: 3 })
    await user.click(field())
    await user.keyboard('8{Escape}')
    expect(field().value).toBe('4')
    await user.tab()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Next page')
    expect(onPage).not.toHaveBeenCalled()
    await user.tab({ shift: true })
    await user.keyboard('8')
    await user.tab()
    expect(onPage.mock.calls).toEqual([[7]])
  })

  // A page that comes while the next number is being typed is not a reason
  // to take the digits away (watched failing with what was typed dropped on
  // every page that came).
  test('leave what is being typed alone while a page comes', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn({ going: 3 })
    await user.click(field())
    await user.keyboard('1')
    again({ page: 3, going: null })
    expect(field().value).toBe('1')
    await user.keyboard('2{Enter}')
    // Twelve of nine pages: the last.
    expect(onPage.mock.calls).toEqual([[8]])
  })

  // Three quick presses of Next are three pages: the page on its way is
  // where the next one goes on from, up to the last.
  test('go on from the page on its way', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn()
    for (const going of [1, 2, 3]) {
      await user.click(button('Next page'))
      again({ going })
    }
    expect(onPage.mock.calls).toEqual([[1], [2], [3]])
    expect(field().value).toBe('4')
    again({ going: 8 })
    expect(offered()).toEqual(['First page', 'Previous page'])
  })

  // Not counted yet, or refused: the list is walked, as it was before there
  // was a count. A number typed for a page nobody knows to be there would
  // show an empty one. The field stands there all the same, read only, so
  // that nothing moves as the count comes and the keyboard is not dropped
  // where it goes.
  test('are walked while nobody knows how many there are, and say so', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn({ page: 1, total: null })
    expect({ value: field().value, readOnly: field().readOnly }).toEqual({ value: '2', readOnly: true })
    expect(offered()).toEqual(['First page', 'Previous page', 'Next page'])
    expect(computeAccessibleDescription(button('Last page'))).toBe('How many pages there are is not known.')
    await user.click(field())
    await user.keyboard('5{Enter}')
    expect(onPage).not.toHaveBeenCalled()
    // One on its way, nobody knows whether another follows it.
    again({ going: 2 })
    expect(offered()).toEqual(['First page', 'Previous page'])
    again({ page: 2, going: null, total: { count: 420, more: false } })
    expect({ readOnly: field().readOnly, on: document.activeElement === field() }).toEqual({ readOnly: false, on: true })
    await user.keyboard('5{Enter}')
    expect(onPage.mock.calls).toEqual([[4]])
  })

  // More rows than are counted: no last page to go to, which the button and
  // the number say, a number up to the last page of those counted, and the
  // walk past them goes on.
  test('of a list longer than was counted have no last, and a number reaches the last counted', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn({ page: 3, total: { count: 10_000, more: true } })
    expect(screen.getByText('of 200+')).toBeTruthy()
    expect(offered()).toEqual(['First page', 'Previous page', 'Next page'])
    for (const each of [button('Last page'), field()])
      expect(computeAccessibleDescription(each)).toMatch(
        /This list is longer than 10,000 rows: a number goes as far as page 200, and Next page on from there\.$/,
      )
    await user.click(field())
    await user.keyboard('5000{Enter}')
    expect(onPage.mock.calls).toEqual([[199]])
    again({ page: 230 })
    expect(field().value).toBe('231')
    expect(offered()).toContain('Next page')
  })

  // A new list refused stands over the rows of the last one (0146): its
  // pages lead nowhere until it is listed, and say why.
  test('wait while a refused list stands, and say why', async () => {
    const user = userEvent.setup()
    const { onPage } = drawn({
      page: 3,
      waits: true,
      status: { ...SAID, kind: 'refused', text: ['No.'], help: 'The rows shown are the list before this one.' },
    })
    expect(offered()).toEqual([])
    for (const name of ['Next page', 'Last page'])
      expect(computeAccessibleDescription(button(name)), name).toBe('No. The rows shown are the list before this one.')
    expect(field().readOnly).toBe(true)
    await user.click(button('Next page'))
    await user.type(field(), '{Enter}')
    expect(onPage).not.toHaveBeenCalled()
  })
})
