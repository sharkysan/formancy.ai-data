// A saved order taken back in the browser (0217), on the orders' Records: a
// double press on Save, whose line arrives under the list and, where the
// order is drawn under it, moves nothing under the pointer; Undo reached by
// one Tab from the list; a press the browser counts as the second of a
// double press on it, which takes nothing back; and Undo from the keyboard,
// the order's group in the database as it was and the keyboard on the line --
// each state measured by the gate's `measured` on the way, colour contrast
// and target size among it.
//
// PostgreSQL only, as the gate is. What the engines store of an Undo is
// src/take-back-page.test.tsx's, on both; what each answer does to the page
// is src/last-save.test.ts's and src/last-save-line.test.tsx's.
//
// Read off the page, since the tree has nothing to say of it: where Save
// stands, from its box.

import { describeFocus, focusedOn, searchFor, until, WITHIN } from './measure.mjs'
import { FORM } from './plane.mjs'
import { carryOn } from './workspace.mjs'

const formLink = (page) => page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${FORM}`, exact: true })
const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const grid = (page) => page.getByRole('grid', { name: 'Records', exact: true })
/** The Id cell of the order `record`: the number its token ends with. */
const cell = (page, record) =>
  grid(page)
    .getByRole('gridcell', { name: record.slice('k1:'.length), exact: true })
    .first()
const gridLine = (page) => records(page).getByRole('status', { name: /^$/ }).first()
const line = (page) => records(page).getByRole('status', { name: 'Last save', exact: true })
const undo = (page) => line(page).getByRole('button', { name: 'Undo', exact: true })
const paper = (page) => page.getByRole('region', { name: 'React', exact: true }).getByRole('form', { name: 'Order, React', exact: true })

/** The states, in order; `run` holds this width's pass. */
export function takingBackJourney(plane, { check }, run) {
  const at = { record: '', notes: `taken back at width ${String(run.customer)}` }
  const says = (page, words) => until(async () => (await line(page).textContent()) === words, `the line under the list never said "${words}"`)
  return [
    [
      'A save said under the list',
      async (page) => {
        at.record = await plane.order(0, at.notes)
        await plane.setGroup(at.record, 'Before')
        await carryOn(page, formLink(page))
        await searchFor(page, at.notes)
        await until(async () => (await gridLine(page).textContent()) === 'Rows 1–1.', 'the search never listed the order')
        await cell(page, at.record).click()
        await page.getByRole('heading', { level: 3, name: `Order ${at.record}`, exact: true }).waitFor(WITHIN)
        const group = paper(page).getByLabel(/^Group\b/)
        await until(async () => (await group.inputValue()) === 'Before', 'the order never opened in its form')
        await group.fill('After')
        const save = paper(page).getByRole('button', { name: 'Save', exact: true })
        await save.scrollIntoViewIfNeeded()
        const before = await save.boundingBox()
        await save.dblclick()
        await says(page, `Saved Order ${at.record}. Undo`)
        // Once both presses are answered: the pane's own line is back to one row.
        await page
          .getByRole('region', { name: 'React', exact: true })
          .getByRole('status')
          .filter({ hasText: /^Saved\.$/ })
          .waitFor(WITHIN)
        const after = await save.boundingBox()
        const moved = before === null || after === null ? null : Math.round(after.y - before.y)
        check('the line arriving under the list moves Save nowhere under the pointer', moved === 0 ? null : `it moved ${String(moved)} pixels`)
        const stored = await plane.groupOf(at.record)
        check('a double press on Save saves the order, and takes nothing back', stored === 'After' ? null : `the group is ${JSON.stringify(stored)}`)
      },
    ],
    [
      'A save taken back',
      async (page) => {
        await cell(page, at.record).focus()
        await page.keyboard.press('Tab')
        check('Tab from the list reaches Undo', await focusedOn(page, undo(page)))
        await undo(page).scrollIntoViewIfNeeded()
        const box = await undo(page).boundingBox()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down({ clickCount: 2 })
        await page.mouse.up({ clickCount: 2 })
        const stored = await plane.groupOf(at.record)
        check(
          'the second press of a double press on it takes nothing back',
          stored === 'After' && (await undo(page).count()) === 1 ? null : `the group is ${JSON.stringify(stored)}`,
        )
        await undo(page).focus()
        await page.keyboard.press('Enter')
        await says(page, 'Taken back.')
        check('Undo puts the order back in the database', (await plane.groupOf(at.record)) === 'Before' ? null : 'it did not')
        const onLine = await records(page)
          .getByRole('group', { name: 'Last save', exact: true })
          .evaluate((element) => element === document.activeElement)
        check('and leaves the keyboard on the line', onLine ? null : `the focus is on ${await describeFocus(page)}`)
        await until(
          async () =>
            (await paper(page)
              .getByLabel(/^Group\b/)
              .inputValue()) === 'Before',
          'the form never showed what the order holds',
        )
      },
    ],
  ]
}
