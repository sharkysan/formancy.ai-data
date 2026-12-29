// The everyday page (0210) in the browser: the orders drawn as it, from the
// classic page's own choice, with every tool in one bar -- then Display
// open, a record beside the list, and the classic page again for the states
// after. Each is measured by the gate's `measured` on the way, at every
// width: no sideways scroll, nothing past either edge, contrast and target
// size. And what only a real browser shows: on a window wide enough for the
// sidebar the page itself does not scroll, the bar lies over the list and
// the record both, and the first record begins within `HEAD` pixels of the
// window's top, which is what the page is for; from main the keyboard is in
// the list within `STOPS` presses of Tab; and the page changed by a person
// puts the keyboard on the choice in the frame that is drawn.
//
// Reads the accessibility tree cannot answer, made where they are: where a
// row, the bar and the record's lane stand, and how far the window scrolls,
// from their boxes; the lane and the bar by the page's own classes, since a
// lane has no role.
//
// What jsdom holds instead (src/everyday.test.tsx, src/display.test.tsx):
// that the page changes under a record half typed and asks the server for
// nothing, a name on every control, and Display's keyboard.

import { dataRows, focusedOn, until, WITHIN } from './measure.mjs'
import { FORM, SAVED_ORDER } from './plane.mjs'
import { carryOn, demo, toForm } from './workspace.mjs'

/** How far down the first record begins at compact, in CSS pixels: 90 measured in Chromium on 2026-12-24, the bar and a header whose label wraps. */
const HEAD = 100
/** And on a phone, where the forms' row and a bar of two rows stand over it (0238): 185 measured at 360 to 640 wide on 2026-12-27 and 212 at 320, where the views wrap; it was 299. */
const PHONE_HEAD = 260
const PHONE = 640
/** What may stand over the row of a record's tabs, and between it and the paper (0239), in CSS pixels: 21 and 8 measured in Chromium at 1440 wide on 2026-12-27, where 193 stood over the paper before. */
const OVER_TABS = 32
const UNDER_TABS = 16
/** From main to the list, in presses of Tab: the views, Search, As text, Display and New, and room for one more. */
const STOPS = 7
/** Wider than the tier that puts the forms above the page (narrow.css, 80rem). */
const SIDEBAR = 1280

const display = (page) => page.getByRole('button', { name: 'Display', exact: true })
const panel = (page) => page.getByRole('dialog', { name: 'Display', exact: true })
const grid = (page) => page.getByRole('grid', { name: 'Records', exact: true })
const choice = (page) => page.getByRole('button', { name: 'Everyday page', exact: true })

/** The link to a form under Forms, by the id it carries. */
const formLink = (page, id) => page.getByRole('navigation', { name: 'Forms' }).locator(`a[data-form="${id}"]`).first()
/** Where the open form's title is written, and that one is: its first words' own box, whatever holds them. */
const titleAt = (page) =>
  page.locator('#form-heading').evaluate((heading) => {
    const range = document.createRange()
    range.selectNodeContents(document.createTreeWalker(heading, NodeFilter.SHOW_TEXT).nextNode() ?? heading)
    const { left, top } = range.getBoundingClientRect()
    return { left: Math.round(left), top: Math.round(top) }
  })

/** How much narrower the list is than the bar over it, in CSS pixels. */
const lists = (page) =>
  grid(page).evaluate(() => {
    const [bar, list] = ['.bar', '.master > .list'].map((part) => document.querySelector(part)?.getBoundingClientRect())
    return { short: Math.round((bar?.width ?? 0) - (list?.width ?? 0)) }
  })

/** Where the page's parts stand: DOM reads, said above. */
const drawn = (page) =>
  grid(page).evaluate((element) => {
    window.scrollTo(0, 0)
    const box = (part) => part?.getBoundingClientRect()
    const row = [...element.querySelectorAll('[role="row"]')].find((each) => each.querySelector('[role="gridcell"]') !== null)
    const [bar, lanes, detail] = ['.bar', '.lanes', '.detail'].map((part) => box(document.querySelector(part)))
    return {
      row: Math.round(box(row)?.top ?? -1),
      scrolls: document.documentElement.scrollHeight - window.innerHeight,
      short: Math.round((lanes?.width ?? 0) - (bar?.width ?? 0)),
      under: Math.round((detail?.top ?? 0) - (bar?.bottom ?? 0)),
    }
  })

export function everydayJourney({ check }) {
  /** Whether the demo's controls were shown before the everyday page was, as the states after find them. */
  let shown = false
  return [
    [
      'The everyday page (Records)',
      async (page) => {
        const wide = page.viewportSize().width > SIDEBAR
        await choice(page).click()
        await display(page).waitFor(WITHIN)
        check('the everyday page chosen: the keyboard is on Display, where the choice is now', await focusedOn(page, display(page)))
        let at
        // The well is fitted a moment after the frame is drawn.
        await until(async () => (at = await drawn(page)).row > 0 && (!wide || at.row <= HEAD), 'never').catch(() => undefined)
        check(
          `the everyday page: the first record begins within ${String(HEAD)} pixels of the window’s top`,
          !wide || at.row <= HEAD ? null : `it begins at ${String(at.row)}`,
        )
        check(
          `the everyday page: on a phone it begins within ${String(PHONE_HEAD)}`,
          page.viewportSize().width > PHONE || at.row <= PHONE_HEAD ? null : `it begins at ${String(at.row)}`,
        )
        check('the everyday page: beside the sidebar the window does not scroll', !wide || at.scrolls <= 0 ? null : `it scrolls ${String(at.scrolls)} pixels`)
        check(
          'the everyday page: its bar lies over all there is, and the list is as wide',
          !wide || (Math.abs(at.short) <= 1 && Math.abs((await lists(page)).short) <= 1)
            ? null
            : `it is ${String(at.short)} pixels short, the list ${String((await lists(page)).short)}`,
        )
        await page.locator('#host-main').focus()
        let stops = 0
        while (stops <= STOPS && !(await grid(page).evaluate((element) => element.contains(document.activeElement)))) {
          await page.keyboard.press('Tab')
          stops += 1
        }
        check(`the everyday page: from main, Tab reaches the list within ${String(STOPS)} presses`, stops <= STOPS ? null : 'it did not')
      },
    ],
    [
      'Display on the everyday page',
      async (page) => {
        await display(page).focus()
        await page.keyboard.press('Enter')
        await panel(page).waitFor(WITHIN)
        await panel(page).getByRole('button', { name: 'Columns', exact: true }).click()
        // One renderer from here to the classic page again, as a person has it: with Both, which the gate walks with, each paper has its
        // renderer's name over it (0239).
        shown = (await panel(page).getByRole('button', { name: 'For the demo', exact: true }).getAttribute('aria-expanded')) === 'true'
        await demo(page, true)
        await panel(page).getByRole('radio', { name: 'React', exact: true }).check()
        const inside = await panel(page).evaluate((element) => {
          const box = element.getBoundingClientRect()
          return { left: box.left, over: box.right - document.documentElement.clientWidth, below: box.bottom - window.innerHeight }
        })
        check(
          'Display, its columns and the demo’s controls open, is inside the window',
          inside.left >= 0 && inside.over <= 0 && inside.below <= 0 ? null : JSON.stringify(inside),
        )
      },
    ],
    [
      'A record on the everyday page',
      async (page) => {
        await page.keyboard.press('Escape')
        // The state's measuring took the focus away, as a press on a button does in Safari.
        check('Escape with the keyboard nowhere closes Display: it is back on its button', await focusedOn(page, display(page)))
        // Every name asked for held back: what the list calls a customer, the form over its row has without asking (0232).
        let letGo = () => {}
        const held = new Promise((resolve) => (letGo = resolve))
        const names = `**/v1/forms/${FORM}/lookups/*/resolve`
        await page.route(names, async (route) => {
          await held
          await route.continue()
        })
        try {
          await grid(page).getByRole('gridcell').first().click()
          const form = page.getByRole('region', { name: 'React', exact: true }).getByRole('form')
          await form.waitFor(WITHIN)
          const beside = await drawn(page)
          check(
            'the everyday page: its bar lies over the list and the record both',
            page.viewportSize().width <= SIDEBAR || (Math.abs(beside.short) <= 1 && Math.abs(beside.under) <= 1)
              ? null
              : `it is ${String(beside.short)} pixels short, the record ${String(beside.under)} below it`,
          )
          const row = await form.evaluate((element) => {
            const [lane, tabs] = ['#detail', '#detail > .tab-row'].map((part) => document.querySelector(part)?.getBoundingClientRect())
            return lane === undefined || tabs === undefined
              ? null
              : { over: Math.round(tabs.top - lane.top), under: Math.round(element.getBoundingClientRect().top - tabs.bottom) }
          })
          check(
            'the everyday page: a record begins with the row of its tabs, and its form right under it',
            row !== null && row.over <= OVER_TABS && row.under <= UNDER_TABS ? null : `over and under the row stand ${JSON.stringify(row)} pixels`,
          )
          const customer = form.getByRole('combobox', { name: /^Customer/ })
          // Named in the frame after the one it is drawn in: the renderer asks its source once it is there.
          await until(async () => /^(?!k1:|\d+, \d+$)./.test(await customer.inputValue()), 'never').catch(() => undefined)
          const said = await customer.inputValue()
          check(
            'a record opened from the list has its customer’s name with no name asked for',
            /^(k1:|\d+, \d+$|$)/.test(said) ? `it says ${JSON.stringify(said)}` : null,
          )
        } finally {
          letGo()
          await page.unroute(names, { behavior: 'wait' })
        }
      },
    ],
    [
      'A record closed again (everyday)',
      async (page) => {
        const wide = page.viewportSize().width > SIDEBAR
        // The record opened is the first row's.
        const row = dataRows(grid(page), page).first()
        const top = () => row.evaluate((element) => Math.round(element.getBoundingClientRect().top))
        const beside = await lists(page)
        const at = await top()
        await page.getByRole('button', { name: 'Close record', exact: true }).click()
        const inRow = () => row.evaluate((element) => element.contains(document.activeElement))
        check(
          'a record closed: the keyboard is on its row',
          await until(inRow, 'never').then(
            () => null,
            () => 'it is not',
          ),
        )
        const alone = await lists(page)
        const now = await top()
        check(
          'a record closed: the list has both lanes again, and had one beside it',
          !wide || (alone.short <= 1 && beside.short > 100) ? null : `${JSON.stringify(beside)}, then ${JSON.stringify(alone)}`,
        )
        check('a record closed: its row has not moved', !wide || Math.abs(now - at) <= 1 ? null : `it was at ${String(at)} and is at ${String(now)}`)
        const left = await page
          .locator('#detail')
          .evaluate((element) => [...element.querySelectorAll('button, a, input')].filter((each) => each.checkVisibility()).length)
        check('a record closed: nothing out of sight takes the keyboard', left === 0 ? null : `${String(left)} controls in its lane do`)
      },
    ],
    [
      'A form on its way, and come (everyday)',
      async (page) => {
        if (page.viewportSize().width <= SIDEBAR) return
        // The form's definition held back, as the first asking of a server that has slept takes a second and more (0231).
        let letGo = () => {}
        const held = new Promise((resolve) => (letGo = resolve))
        // By its path: the page asks for it in its language, which is the address's query (0242).
        const definition = (url) => url.pathname === `/v1/forms/${SAVED_ORDER}`
        await page.route(definition, async (route) => {
          await held
          await route.continue()
        })
        let waiting
        try {
          await carryOn(page, formLink(page, SAVED_ORDER))
          await page
            .getByRole('status')
            .filter({ hasText: /^Opening Order…$/ })
            .waitFor(WITHIN)
          waiting = await titleAt(page)
        } finally {
          letGo()
          await page.unroute(definition, { behavior: 'wait' })
        }
        await grid(page).getByRole('gridcell').first().waitFor(WITHIN)
        const come = await titleAt(page)
        const moved = Math.max(Math.abs(come.left - waiting.left), Math.abs(come.top - waiting.top))
        check(
          'a form on its way has its title where the form’s own is then',
          moved <= 1 ? null : `it moved from ${JSON.stringify(waiting)} to ${JSON.stringify(come)}`,
        )
        await toForm(page, formLink(page, FORM))
      },
    ],
    [
      'The classic page again (Records)',
      async (page) => {
        await display(page).click()
        await panel(page).getByRole('radio', { name: 'Classic', exact: true }).click()
        await page.getByRole('heading', { level: 3, name: 'Records', exact: true }).waitFor(WITHIN)
        check('the classic page chosen: the keyboard is on Everyday page, the way back', await focusedOn(page, choice(page)))
        await demo(page, true)
        await page.getByRole('radio', { name: 'Both', exact: true }).check()
        await demo(page, shown)
      },
    ],
  ]
}
