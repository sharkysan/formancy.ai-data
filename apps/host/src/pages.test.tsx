import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  hasMore = true,
  total = { count: 420, more: false },
  waits = false,
  status = SAID,
}: { page?: number; hasMore?: boolean; total?: Total | null; waits?: boolean; status?: Status } = {}) {
  const onPage = vi.fn<(page: number) => void>()
  const pager = (over: { page?: number; status?: Status } = {}) => (
    <main>
      <Pager
        status={over.status ?? status}
        page={over.page ?? page}
        hasMore={hasMore}
        total={total}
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
  return { onPage, again: (over: { page?: number; status?: Status }) => rerender(pager(over)) }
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
    expect(document.getElementById(field().getAttribute('aria-describedby') ?? '')?.textContent).toBe('of 9')
    expect(await audit()).toEqual([])
  })

  // The number is the way to the middle of a list. Enter goes; past the
  // last is the last, since a person who types 99 wants the end; what is no
  // page puts back the page shown rather than leaving a number that is not
  // where they are.
  test('are turned to by a number and Enter', async () => {
    const user = userEvent.setup()
    const { onPage } = drawn({ page: 3 })
    const typed = async (text: string): Promise<string> => {
      await user.clear(field())
      await user.type(field(), `${text}{Enter}`)
      return field().value
    }
    expect(await typed('7')).toBe('7')
    expect(await typed(' 2 ')).toBe('2')
    expect(await typed('99')).toBe('9')
    expect(onPage.mock.calls).toEqual([[6], [1], [8]])
    for (const none of ['0', 'x', '-1', '1.5', '4']) expect({ none, shows: await typed(none) }).toEqual({ none, shows: '4' })
    expect(onPage).toHaveBeenCalledTimes(3)
  })

  // A number typed and not sent is no place: Escape and leaving put back
  // the page shown.
  test('show where the person is again after Escape, and when the number is left', async () => {
    const user = userEvent.setup()
    const { onPage } = drawn({ page: 3 })
    await user.click(field())
    await user.keyboard('8{Escape}')
    expect(field().value).toBe('4')
    await user.keyboard('8')
    await user.tab()
    expect({ shows: field().value, on: document.activeElement?.getAttribute('aria-label') }).toEqual({ shows: '4', on: 'Next page' })
    expect(onPage).not.toHaveBeenCalled()
  })

  // Between Enter and the page, the number is the one asked for; once it
  // has come, or was refused, the page's own.
  test('keep the number typed until its page has come', async () => {
    const user = userEvent.setup()
    const { again } = drawn({ page: 3 })
    await user.clear(field())
    await user.type(field(), '7{Enter}')
    again({ page: 3, status: { ...SAID, kind: 'loading', text: ['Loading rows 301–350.'] } })
    expect(field().value).toBe('7')
    again({ page: 3, status: { ...SAID, kind: 'refused', text: ['The database cannot be reached.'] } })
    expect(field().value).toBe('4')
  })

  // Not counted yet, or refused: the list is walked, as it was before there
  // was a count. A number typed for a page nobody knows to be there would
  // show an empty one.
  test('are walked while nobody knows how many there are', () => {
    drawn({ page: 1, total: null })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('group', { name: 'Pages' }).textContent).toBe('Page 2')
    expect(offered()).toEqual(['First page', 'Previous page', 'Next page'])
  })

  // More rows than are counted: no last page to go to, a number up to the
  // last page of those counted, and the walk past them goes on.
  test('of a list longer than was counted have no last, and a number reaches the last counted', async () => {
    const user = userEvent.setup()
    const { onPage, again } = drawn({ page: 3, total: { count: 10_000, more: true } })
    expect(screen.getByText('of 200+')).toBeTruthy()
    expect(offered()).toEqual(['First page', 'Previous page', 'Next page'])
    await user.clear(field())
    await user.type(field(), '5000{Enter}')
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
    const why = (element: HTMLElement): string =>
      (element.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ')
    expect(why(button('Next page'))).toBe('No. The rows shown are the list before this one.')
    expect(field().readOnly).toBe(true)
    await user.click(button('Next page'))
    await user.type(field(), '{Enter}')
    expect(onPage).not.toHaveBeenCalled()
  })
})
