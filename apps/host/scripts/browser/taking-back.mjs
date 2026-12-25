// A saved order taken back in the browser (0217), on the orders' Records: a
// press on Save, whose line is in the window when it has arrived -- off it,
// or hidden with the list, nobody who has just saved learns that there is an
// Undo -- and moves Save nowhere but clear of itself; a double press on it,
// which takes nothing back (measured apart: the second press has the form's
// own line say that it sent nothing, over Save, in two or three rows of a
// narrow window, and Firefox and Chromium scroll for its coming and not for
// its going, 18 to 60 pixels on 2026-12-25); Undo reached by one Tab, from Save where the line is at the window's foot and
// from the list where it is under it; a press the browser counts as the
// second of a double press on it, which takes nothing back; Undo from the
// keyboard, the order's group in the database as it was and the keyboard on
// the line; and Ctrl+Z on Save, which the browser would keep for the text
// last typed -- each state measured by the gate's `measured` on the way,
// colour contrast and target size among it.
//
// PostgreSQL only, as the gate is. What the engines store of an Undo is
// src/take-back-page.test.tsx's, on both; what each answer does to the page
// is src/last-save.test.ts's and src/last-save-line.test.tsx's.
//
// Read off the page, since the tree has nothing to say of it: where Save
// and the line stand, from their boxes.

import { recordKey } from '@formancy/data-client'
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
const line = (page) => page.getByRole('status', { name: 'Last save', exact: true })
/** The line with its button and its edges, which has a role only while it says something. */
const frame = (page) => page.getByRole('group', { name: 'Last save', exact: true })
const undo = (page) => line(page).getByRole('button', { name: 'Undo', exact: true })
const paper = (page) => page.getByRole('region', { name: 'React', exact: true }).getByRole('form', { name: 'Order, React', exact: true })

/** The states, in order; `run` holds this width's pass. */
export function takingBackJourney(plane, { check }, run) {
  const at = { record: '', notes: `taken back at width ${String(run.customer)}` }
  const says = (page, words) => until(async () => (await line(page).textContent()) === words, `the line of the last save never said "${words}"`)
  const back = () => `Taken back: Order ${recordKey(at.record)} (Group).`
  return [
    [
      'A save said in the window',
      async (page) => {
        at.record = await plane.order(0, at.notes)
        await plane.setGroup(at.record, 'Before')
        await carryOn(page, formLink(page))
        await searchFor(page, at.notes)
        await until(async () => (await gridLine(page).textContent()) === 'Rows 1–1.', 'the search never listed the order')
        await cell(page, at.record).click()
        await page.getByRole('heading', { level: 3, name: `Order ${recordKey(at.record)}`, exact: true }).waitFor(WITHIN)
        const group = paper(page).getByLabel(/^Group\b/)
        await until(async () => (await group.inputValue()) === 'Before', 'the order never opened in its form')
        await group.fill('Once')
        const save = paper(page).getByRole('button', { name: 'Save', exact: true })
        await save.scrollIntoViewIfNeeded()
        const before = await save.boundingBox()
        await save.click()
        await says(page, `Saved Order ${recordKey(at.record)} (Group). Undo`)
        await page
          .getByRole('region', { name: 'React', exact: true })
          .getByRole('status')
          .filter({ hasText: /^Saved\.$/ })
          .waitFor(WITHIN)
        const [after, said, window] = [await save.boundingBox(), await frame(page).boundingBox(), page.viewportSize()]
        const over = said.y < 0 || said.y + said.height > window.height + 1
        check(
          'the line that says so is in the window',
          over ? `it stands from ${String(Math.round(said.y))} to ${String(Math.round(said.y + said.height))}` : null,
        )
        // Clear of the line, where it would have come to lie over Save.
        const clears = before.y + before.height > said.y && after.y + after.height <= said.y + 1
        const moved = Math.round(after.y - before.y)
        check('and moves Save nowhere, but clear of itself', moved === 0 || clears ? null : `it moved ${String(moved)} pixels`)
        await group.fill('Twice')
        await save.dblclick()
        await until(async () => (await plane.groupOf(at.record)) === 'Twice', 'a double press on Save never stored the order')
        // Both presses answered, whatever the second one was: Undo waits for neither.
        await until(async () => (await undo(page).count()) === 1 && (await undo(page).getAttribute('aria-disabled')) === null, 'Undo never came to rest')
        const stored = await plane.groupOf(at.record)
        check('a double press on Save saves the order, and takes nothing back', stored === 'Twice' ? null : `the group is ${JSON.stringify(stored)}`)
      },
    ],
    [
      'A save taken back',
      async (page) => {
        const underList = (await records(page).getByRole('status', { name: 'Last save', exact: true }).count()) > 0
        // With both renderers shown, the second one's Save is the record's last control.
        const saves = page.getByRole('form', { name: /^Order, (React|Angular)$/ }).getByRole('button', { name: 'Save', exact: true })
        await (underList ? cell(page, at.record) : saves.last()).focus()
        await page.keyboard.press('Tab')
        check('one Tab reaches Undo, from the last Save or from the list', await focusedOn(page, undo(page)))
        await undo(page).scrollIntoViewIfNeeded()
        const box = await undo(page).boundingBox()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down({ clickCount: 2 })
        await page.mouse.up({ clickCount: 2 })
        const stored = await plane.groupOf(at.record)
        check(
          'the second press of a double press on it takes nothing back',
          stored === 'Twice' && (await undo(page).count()) === 1 ? null : `the group is ${JSON.stringify(stored)}`,
        )
        await undo(page).focus()
        await page.keyboard.press('Enter')
        await says(page, back())
        check('Undo puts the order back in the database', (await plane.groupOf(at.record)) === 'Once' ? null : 'it did not')
        const onLine = await frame(page).evaluate((element) => element === document.activeElement)
        check('and leaves the keyboard on the line', onLine ? null : `the focus is on ${await describeFocus(page)}`)
        await until(
          async () =>
            (await paper(page)
              .getByLabel(/^Group\b/)
              .inputValue()) === 'Once',
          'the form never showed what the order holds',
        )
      },
    ],
    [
      'A save taken back by Ctrl+Z',
      async (page) => {
        await paper(page)
          .getByLabel(/^Group\b/)
          .fill('Again')
        const save = paper(page).getByRole('button', { name: 'Save', exact: true })
        await save.click()
        await says(page, `Saved Order ${recordKey(at.record)} (Group). Undo`)
        await save.focus()
        await page.keyboard.press('Control+z')
        await says(page, back())
        const stored = await plane.groupOf(at.record)
        check('Ctrl+Z on Save puts the order back in the database', stored === 'Once' ? null : `the group is ${JSON.stringify(stored)}`)
        check('and leaves the keyboard on Save', await focusedOn(page, save))
      },
    ],
  ]
}
