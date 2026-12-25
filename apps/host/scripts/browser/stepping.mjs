// A record's next step beside its state in the browser (0213), on the
// action order the plane publishes, whose status its clerk moves from open
// to closed: the button under Status in each renderer's paper, with no rule
// of host.css selecting anything there; a double press on it, which asks
// and takes nothing, and a press the browser counts as the second of a
// double press landing on the answer, as it does where the browser scrolled
// the question into view under the pointer, which takes nothing either; the
// question taking the keyboard, Keep it the next Tab, Escape giving the
// keyboard back to the button; and the step taken from the keyboard with a
// note typed, both in the database after one save and the keyboard on
// Status -- each state measured by the gate's `measured` on the way, colour
// contrast and target size among it.
//
// PostgreSQL only, as the gate is. What the engines answer is
// src/next-step.test.tsx's, on both; what a stale, a refused and a held
// step do to the page is src/step-region.test.tsx's.

import { open } from './acting.mjs'
import { landsOn } from './deleting.mjs'
import { focusedOn, until, WITHIN } from './measure.mjs'
import { ACTION_ORDER, FORM, STATE_WORDS } from './plane.mjs'
import { rulesReaching } from './styles.mjs'
import { carryOn } from './workspace.mjs'

const formLink = (page, id) => page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${id}`, exact: true })
const paper = (page, name) => page.getByRole('region', { name, exact: true }).getByRole('form', { name: `Order, ${name}`, exact: true })
const status = (page, name) => paper(page, name).getByRole('combobox', { name: /^Status\b/ })
const button = (page, name, words) => paper(page, name).getByRole('button', { name: words, exact: true })
const question = (page, name, words) => paper(page, name).getByRole('region', { name: `${name} ${words}?`, exact: true })

const closed = STATE_WORDS.closed.toLowerCase()
const MARK = `Mark as ${closed}`
const SAVE_AND_MARK = `Save and mark as ${closed}`

/** The states, in order; `run` holds this width's pass. */
export function stepJourney(plane, { check }, run) {
  const at = { record: '', note: `stepped at width ${String(run.customer)}` }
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
        const answer = button(page, 'React', `Mark it as ${closed}`)
        await answer.scrollIntoViewIfNeeded()
        const box = await answer.boundingBox()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down({ clickCount: 2 })
        await page.mouse.up({ clickCount: 2 })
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
        check('and the keyboard is on the state it moved', await landsOn(page, status(page, 'Angular')))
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
