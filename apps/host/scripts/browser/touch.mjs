// The orders under a finger (0216), one pass of its own at a phone's width
// in a page that has touch, since every other pass presses with a mouse:
// a column's funnel pressed, which opens its filter and sorts nothing --
// AG Grid sorts a header from its touch events and prevents the click after
// them -- and a row pressed, which shows its record where a phone opens the
// page, in Separate views, with the keyboard on the record's heading and the
// records a press away. And Space on a row, which leaves the list where it
// is: the browser scrolls it by a page unless the key is prevented while it
// is pressed, which jsdom, laying nothing out, cannot show.
//
// Reads the accessibility tree cannot answer, made where they are: how far
// the list has scrolled, off the element that scrolls it.

import { focusedOn, until, WITHIN } from './measure.mjs'
import { FORM } from './plane.mjs'
import { chooseOrders, signedIn } from './stacked.mjs'

export const FINGER = { label: 'under a finger, 390x844', width: 390, height: 844, hasTouch: true }

const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const grid = (page) => page.getByRole('grid', { name: 'Records', exact: true })
const record = (page) => page.getByRole('heading', { level: 3, name: /^Order k1:/ })
const firstCell = (page) => grid(page).getByRole('gridcell').first()

/** How far the list has scrolled, and how far it can, off the nearest element around `cell` that scrolls up and down. */
const scrolled = (cell) =>
  cell.evaluate((element) => {
    let around = element.parentElement
    while (around !== null && !(around.scrollHeight > around.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(around).overflowY)))
      around = around.parentElement
    return around === null ? null : { at: around.scrollTop, room: around.scrollHeight - around.clientHeight }
  })

/** The states of the pass under a finger; `check` is the gate's. */
export function touchJourney({ check }) {
  return [
    [`${FINGER.label}: signed in`, signedIn],
    [
      `${FINGER.label}: a column's filter`,
      async (page) => {
        await chooseOrders(page, check)
        await grid(page).getByRole('button', { name: 'Filter Status', exact: true }).tap()
        const panel = page.getByRole('dialog', { name: 'Filter Status' })
        const opened = await panel.waitFor(WITHIN).then(
          () => null,
          () => 'no filter opened',
        )
        const sorted = await page.getByRole('columnheader', { name: 'Status', exact: true }).getAttribute('aria-sort')
        check('a funnel under a finger opens its filter, and sorts nothing', opened ?? (sorted === 'none' ? null : `the column is sorted ${String(sorted)}`))
      },
    ],
    [
      `${FINGER.label}: a record`,
      async (page) => {
        await page.keyboard.press('Escape')
        const cell = firstCell(page)
        await cell.focus()
        const before = await scrolled(cell)
        await page.keyboard.press('Space')
        await until(
          async () => (await cell.locator('xpath=ancestor::*[@role="row"]').getAttribute('aria-selected')) === 'true',
          'Space never opened the record',
        )
        const after = await scrolled(cell)
        check(
          'Space on a row opens it and leaves the list where it is',
          before === null || before.room < 40
            ? 'the list had no room to scroll, so nothing was shown'
            : after?.at === before.at
              ? null
              : JSON.stringify({ before, after }),
        )
        await cell.tap()
        const shown = await record(page)
          .waitFor(WITHIN)
          .then(
            () => null,
            () => 'the record was never shown',
          )
        check('a row under a finger shows its record, the keyboard on its heading', shown ?? (await focusedOn(page, record(page))))
      },
    ],
    [
      `${FINGER.label}: back at the records`,
      async (page) => {
        await page.getByRole('button', { name: 'Back to the records', exact: true }).tap()
        await records(page).waitFor(WITHIN)
        check('and the records are a press away', (await grid(page).isVisible()) ? null : `the grid of Order ${FORM} is not shown`)
      },
    ],
  ]
}
