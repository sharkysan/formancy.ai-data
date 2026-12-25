// A record's next step beside its state in the browser (0213, 0220), on the
// action order the plane publishes, whose status its clerk moves from open
// to closed, for good, and from open to held and back, or on to dropped, for
// good too.
//
// The step to closed asks: the button under Status in each renderer's paper,
// with no rule of host.css selecting anything there; a double press on it,
// which asks and takes nothing, and a press the browser counts as the second
// of a double press landing on the answer, as it does where the browser
// scrolled the question into view under the pointer, which takes nothing
// either; the question taking the keyboard, Keep it the next Tab, Escape
// giving the keyboard back to the button; and the step taken from the
// keyboard with a note typed, both in the database after one save and the
// keyboard on what is said where the button was.
//
// The step to held does not: a double press on it takes it, once, and asks
// nothing; the keyboard is on what is said where it was; and a press counted
// as the second of a double press, on the step back that stands there then,
// takes nothing. From the sentence Ctrl+Z takes the step back, in the
// database too, and the keyboard is on the step, offered again.
//
// The form follows its order: held by its select and Save, in the Angular
// paper, whose renderer chooses each field's control once, it offers what a
// held order may do, on the paper it had: the keyboard on the very Save it
// pressed, and the paper never shorter meanwhile, as one drawn anew would be,
// with the page under it scrolled away. Dropped from there without being
// opened again, the order offers nothing.
//
// Each state is measured by the gate's `measured` on the way, colour
// contrast and target size among it.
//
// PostgreSQL only, as the gate is. What the engines answer is
// src/next-step.test.tsx's, on both; what a stale, a refused and a held
// step do to the page is src/step-region.test.tsx's.

import { open } from './acting.mjs'
import { landsOn } from './deleting.mjs'
import { describeFocus, focusedOn, until, WITHIN } from './measure.mjs'
import { ACTION_ORDER, FORM, STATE_WORDS } from './plane.mjs'
import { rulesReaching } from './styles.mjs'
import { carryOn } from './workspace.mjs'

const formLink = (page, id) => page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${id}`, exact: true })
const paper = (page, name) => page.getByRole('region', { name, exact: true }).getByRole('form', { name: `Order, ${name}`, exact: true })
const status = (page, name) => paper(page, name).getByRole('combobox', { name: /^Status\b/ })
/** The states Status offers, but the empty one a choice starts with. */
const states = async (page, name) =>
  (
    await status(page, name)
      .locator('option')
      .evaluateAll((options) => options.map(({ value }) => value))
  ).filter((value) => value !== '')
const sameStates = (found, wanted) => found.join() === wanted.join()
const button = (page, name, words) => paper(page, name).getByRole('button', { name: words, exact: true })
const question = (page, name, words) => paper(page, name).getByRole('region', { name: `${name} ${words}?`, exact: true })
/** What is said where a step was, once the record is stored in the state it moved to. */
const said = (page, name, state) => paper(page, name).getByText(`Marked as ${STATE_WORDS[state].toLowerCase()}.`, { exact: true })
/** A press at the middle of `target` that the browser counts as the second of a double press. */
async function pressSecond(page, target) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down({ clickCount: 2 })
  await page.mouse.up({ clickCount: 2 })
}

const closed = STATE_WORDS.closed.toLowerCase()
const MARK = `Mark as ${closed}`
const SAVE_AND_MARK = `Save and mark as ${closed}`
const HOLD = `Mark as ${STATE_WORDS.held.toLowerCase()}`
const REOPEN = `Mark as ${STATE_WORDS.open.toLowerCase()}`
const DROP = `Mark as ${STATE_WORDS.dropped.toLowerCase()}`

/** The states, in order; `run` holds this width's pass. */
export function stepJourney(plane, { check }, run) {
  const at = { record: '', returning: '', note: `stepped at width ${String(run.customer)}` }
  /** What is wrong with the order still being open, as the database's owner reads it, or null. */
  const stillOpen = async () => {
    const stored = await plane.actionOrderOf(at.record)
    return stored.status === 'open' ? null : JSON.stringify(stored)
  }
  return [
    [
      'A record’s next step',
      async (page) => {
        at.record = await plane.actionOrder()
        await carryOn(page, formLink(page, ACTION_ORDER))
        await open(page, at.record)
        for (const name of ['React', 'Angular']) {
          await button(page, name, MARK).waitFor(WITHIN)
          const found = await rulesReaching(paper(page, name))
          check(
            `the ${name} paper with a step on it: no rule of host.css selects anything on it`,
            found.reached.length === 0 ? null : found.reached.slice(0, 6).join('; '),
          )
        }
      },
    ],
    [
      'A step’s question',
      async (page) => {
        await button(page, 'React', MARK).dblclick()
        const asked = question(page, 'React', MARK)
        await asked.waitFor(WITHIN)
        check('a double press on a step: the keyboard is on its question', await landsOn(page, asked))
        await pressSecond(page, button(page, 'React', `Mark it as ${closed}`))
        check(
          'the second press of a double press on its answer takes nothing',
          (await asked.count()) === 1 && (await asked.getByText('Saving…', { exact: true }).count()) === 0 ? await stillOpen() : 'the step was taken',
        )
        await asked.focus()
        await page.keyboard.press('Tab')
        check('from the question the next Tab reaches Keep it, never the answer', await focusedOn(page, button(page, 'React', 'Keep it')))
        await page.keyboard.press('Escape')
        check('Escape in the question gives the keyboard back to the step', await landsOn(page, button(page, 'React', MARK)))
        check('and nothing was sent: the order is still open in the database', await stillOpen())
        // Asked again, for the state to be measured with its question.
        await page.keyboard.press('Enter')
        await asked.waitFor(WITHIN)
      },
    ],
    [
      'A step, taken',
      async (page) => {
        await button(page, 'React', 'Keep it').click()
        await paper(page, 'Angular')
          .getByLabel(/^Note\b/)
          .fill(at.note)
        await button(page, 'Angular', SAVE_AND_MARK).waitFor(WITHIN)
        await button(page, 'Angular', SAVE_AND_MARK).focus()
        await page.keyboard.press('Enter')
        const asked = question(page, 'Angular', SAVE_AND_MARK)
        await asked.waitFor(WITHIN)
        check('a step with typed work: the keyboard is on its question', await landsOn(page, asked))
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Enter')
        await until(async () => (await stillOpen()) !== null, 'the step never closed the order')
        const stored = await plane.actionOrderOf(at.record)
        check('one save stored the state and the note typed', stored.status === 'closed' && stored.note === at.note ? null : JSON.stringify(stored))
        await asked.waitFor({ state: 'detached', ...WITHIN })
        check('and the keyboard is on what is said where the step was', await landsOn(page, said(page, 'Angular', 'closed')))
      },
    ],
    [
      'A step with a way back, taken',
      async (page) => {
        at.returning = await plane.actionOrder()
        await open(page, at.returning)
        await button(page, 'React', HOLD).waitFor(WITHIN)
        await button(page, 'React', HOLD).dblclick()
        const done = said(page, 'React', 'held')
        await done.waitFor(WITHIN)
        check('a double press on a step with a way back takes it: the keyboard is on what is said where it was', await landsOn(page, done))
        const found = await rulesReaching(paper(page, 'React'))
        check(
          'the paper with what is said on it: no rule of host.css selects anything on it',
          found.reached.length === 0 ? null : found.reached.slice(0, 6).join('; '),
        )
        await pressSecond(page, button(page, 'React', REOPEN))
        // Taken, the button would be unavailable while its save is out, and gone after it.
        const back = await button(page, 'React', REOPEN).evaluateAll((buttons) => buttons.map((each) => each.getAttribute('aria-disabled')))
        const stored = await plane.actionOrderOf(at.returning)
        check(
          'and the second press of a double press takes nothing, on the step back that stands there then',
          stored.status === 'held' && back.length === 1 && back[0] === null ? null : JSON.stringify({ stored, back }),
        )
      },
    ],
    [
      'A step, taken back',
      async (page) => {
        // The gate's measure took the keyboard off the page: given back to the sentence first.
        await said(page, 'React', 'held').focus()
        await page.keyboard.press('Control+z')
        await until(async () => (await plane.actionOrderOf(at.returning)).status === 'open', 'Ctrl+Z never took the step back')
        check('Ctrl+Z takes the step back: the keyboard is on the step, offered again', await landsOn(page, button(page, 'React', HOLD)))
        check('and nothing is said of it any more', (await said(page, 'React', 'held').count()) === 0 ? null : 'it still says that the order is held')
      },
    ],
    [
      'An order held by Save, whose form follows it',
      async (page) => {
        // Opened again: under Both the Angular form is still at the version the React one's step moved on from.
        // Its paper is the old one for a moment more, offering the same states: what was chosen in it would go with it.
        const save = paper(page, 'Angular').getByRole('button', { name: 'Save', exact: true })
        const old = await save.elementHandle()
        await open(page, at.returning)
        await until(async () => !(await old.evaluate((element) => element.isConnected)), 'the Angular form was never drawn for the order opened again')
        await until(
          async () => sameStates(await states(page, 'Angular'), ['open', 'closed', 'held']),
          'the Angular Status never offered an open order’s states',
        )
        await status(page, 'Angular').selectOption('held')
        await save.focus()
        const pressed = await save.elementHandle()
        await paper(page, 'Angular').evaluate((sheet) => {
          window.heights = [sheet.offsetHeight]
          new ResizeObserver(() => window.heights.push(sheet.offsetHeight)).observe(sheet)
        })
        await page.keyboard.press('Enter')
        await until(async () => (await plane.actionOrderOf(at.returning)).status === 'held', 'Save never held the order')
        await button(page, 'Angular', DROP).waitFor(WITHIN)
        check(
          'an order held by Save: its form offers what a held order may do, opened by nobody again',
          sameStates(await states(page, 'Angular'), ['held', 'open', 'dropped']) && (await button(page, 'Angular', REOPEN).count()) === 1
            ? null
            : `Status offers ${JSON.stringify(await states(page, 'Angular'))}`,
        )
        const kept = await pressed.evaluate((element) => element === document.activeElement)
        check('the keyboard is on the very Save it pressed', kept ? null : `the focus is on ${await describeFocus(page)}`)
        const heights = await page.evaluate(() => window.heights)
        check('and the paper was never shorter meanwhile', Math.min(...heights) >= heights[0] ? null : `its heights were ${heights.join(', ')}`)
      },
    ],
    [
      'An order dropped from there',
      async (page) => {
        await button(page, 'Angular', DROP).click()
        await question(page, 'Angular', DROP).waitFor(WITHIN)
        await button(page, 'Angular', `Mark it as ${STATE_WORDS.dropped.toLowerCase()}`).click()
        await until(async () => (await plane.actionOrderOf(at.returning)).status === 'dropped', 'the step never dropped the order')
        check('a second step, the order not opened again: the keyboard is on what is said of it', await landsOn(page, said(page, 'Angular', 'dropped')))
        const left = await states(page, 'Angular')
        check(
          'and a state with nowhere to go offers itself alone, unavailable',
          sameStates(left, ['dropped']) && (await status(page, 'Angular').isDisabled()) ? null : `Status offers ${JSON.stringify(left)}`,
        )
      },
    ],
    [
      'Back to the orders, after a step',
      async (page) => {
        // The orders the journeys after this one use.
        await carryOn(page, formLink(page, FORM))
        await page.getByRole('region', { name: 'Records', exact: true }).getByRole('grid', { name: 'Records', exact: true }).waitFor(WITHIN)
      },
    ],
  ]
}
