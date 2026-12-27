// The pages of a list in the browser (0237), on the orders' Records: three
// pages of orders of this pass's own, found by their notes. What jsdom
// cannot see is here: that the page's number is chosen whole as it is put in
// its field, so the next one typed takes its place -- typed beside it, 2
// after a 3 is page 32, which is the last -- that it is as tall as the ways
// to turn beside it where a finger presses them, and that nothing under the
// list moves as a page comes. The gate's `measured` then measures each state:
// colour contrast, target size, and nothing past either edge at 320 pixels,
// where the pages are on one row.
//
// PostgreSQL only, as the gate is. Which page a turn asks for and shows is
// src/workspace.test.tsx's, on both engines.
//
// Read off the page: boxes, which the tree does not give.

import { describeFocus, searchFor, until } from './measure.mjs'
import { FORM } from './plane.mjs'
import { toForm } from './workspace.mjs'

const formLink = (page) => page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${FORM}`, exact: true })
const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const line = (page) => records(page).getByRole('status', { name: /^$/ }).first()
const pages = (page) => records(page).getByRole('group', { name: 'Pages', exact: true })
const number = (page) => pages(page).getByRole('textbox', { name: 'Page', exact: true })
const says = (page, words) => until(async () => (await line(page).textContent()) === words, `the grid's line never said "${words}"`)

/** More than two pages of fifty. */
const ORDERS = 103

/** The states, in order; `run` holds this width's pass. */
export function pagingJourney(plane, { check }, run) {
  const notes = `paged at width ${String(run.customer)}`
  return [
    [
      'A list of three pages',
      async (page) => {
        await plane.insertOrders(ORDERS, notes)
        await toForm(page, formLink(page))
        await searchFor(page, notes)
        await says(page, `Rows 1–50 of ${String(ORDERS)}.`)
        const boxes = await pages(page).evaluate((group) =>
          [...group.querySelectorAll('button, input')].map((each) => {
            const { top, height } = each.getBoundingClientRect()
            return { top: Math.round(top), height: Math.round(height) }
          }),
        )
        const [way] = boxes
        const row = boxes.every((box) => Math.abs(box.top + box.height / 2 - (way.top + way.height / 2)) <= 2)
        check('the ways to turn and the number stand on one row', row ? null : JSON.stringify(boxes))
        const short = boxes.filter((box) => box.height < 24)
        check('and each is tall enough to press', short.length === 0 ? null : JSON.stringify(boxes))
      },
    ],
    [
      'Its last page, by its number',
      async (page) => {
        const before = await pages(page).boundingBox()
        await number(page).focus()
        await page.keyboard.type('3')
        await page.keyboard.press('Enter')
        await says(page, `Rows 101–${String(ORDERS)} of ${String(ORDERS)}.`)
        const on = await number(page).evaluate(
          (field) => field === document.activeElement && field.selectionStart === 0 && field.selectionEnd === field.value.length,
        )
        check('the keyboard is still on the number, which is chosen whole', on ? null : `the focus is on ${await describeFocus(page)}`)
        await page.keyboard.type('2')
        await page.keyboard.press('Enter')
        await says(page, `Rows 51–100 of ${String(ORDERS)}.`)
        check('and the next number typed takes its place', (await number(page).inputValue()) === '2' ? null : await number(page).inputValue())
        const after = await pages(page).boundingBox()
        check('the pages stand where they stood', Math.abs(after.x - before.x) <= 1 ? null : `from ${String(before.x)} to ${String(after.x)}`)
        await pages(page).getByRole('button', { name: 'Last page', exact: true }).click()
        await says(page, `Rows 101–${String(ORDERS)} of ${String(ORDERS)}.`)
      },
    ],
    [
      'Every record again',
      async (page) => {
        // Gone, so that the order each width opens from the whole list is on its first page.
        await plane.deleteOrders(notes)
        await searchFor(page, '')
        await until(async () => /^Rows 1–/.test((await line(page).textContent()) ?? ''), 'the cleared search never listed the records')
      },
    ],
  ]
}
