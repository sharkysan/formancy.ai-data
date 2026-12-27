// The workspace's states in the browser (0047): signed in, a form's records in
// each layout -- Stacked first, where a wide window arrives, its line
// stacked.mjs's (0145) -- a row open and then its lines in their tab, a line open, the unsaved-changes
// notice, a refused list and an order line opened alone, whose Order is a
// plain select (0066) -- each measured by the gate's `measured` on the
// way -- and what only a real browser shows about the grids: one Tab stop
// each, Home showing a row's first cell whole and End reaching the last
// column, the focused cell's teal border and the
// open row's bar against the row, the columns fitted again when the
// separator is let go, and no host rule reaching into a grid.

import { recordKey } from '@formancy/data-client'
import { FORM, LINES, TOKENS } from './plane.mjs'
import { contrast, dataRows, describeFocus, focusedOn, paintedWhere, parseColor, searchFor, settled, until, WITHIN } from './measure.mjs'
import { ringPainted, stackedState, tabbedOnto } from './stacked.mjs'
import { rulesReaching } from './styles.mjs'

const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const grid = (page, name) => page.getByRole('grid', { name, exact: true })
/** The grid's line: the region's first status with no name -- Download CSV's, before it, is named by its button (0080). */
const status = (region) => region.getByRole('status', { name: /^$/ }).first()
/** The order line form's paper in a renderer's pane. */
const linePaper = (page, name) => page.getByRole('region', { name, exact: true }).getByRole('form', { name: `Order line, ${name}` })

/** Wait until the grid in `region` has answered with rows. */
async function answered(region, pattern) {
  await until(async () => pattern.test((await status(region).textContent()) ?? ''), `the grid never said ${String(pattern)}`)
}

/**
 * Press `button`, and Discard and continue if the page asks first. The guard
 * sets the notice in the click handler, and how soon a browser acknowledges
 * a synthetic click relative to React's commit is measured in none of them:
 * so the notice is read only after two animation frames past the click,
 * by when the click's render has been painted, rather than at once.
 */
export async function carryOn(page, button) {
  await button.click()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const notice = page.getByRole('region', { name: 'Unsaved changes', exact: true })
  if (await notice.isVisible().catch(() => false)) await notice.getByRole('button', { name: 'Discard and continue' }).click()
}

/**
 * `link` of the forms' navigation followed as `carryOn` presses it, and the
 * page on its form with its list answered. The link is the current one from
 * the render that takes the form before it off the page, whose controls have
 * the same names. And where the window is narrow the record stands under the
 * list, whose rows move it as they arrive, from under a pointer on its way:
 * in two of CI's WebKit runs of 2026-12-25, at 360 pixels and at 320, a
 * record asked for right after the link was never opened, with nothing
 * unanswered, the second time after the link was waited for. That it was the
 * rows is read from the two and was not seen.
 */
export async function toForm(page, link) {
  const form = String(await link.getAttribute('data-form'))
  await carryOn(page, link)
  // By its attributes and not its role: on a phone the everyday page folds the list away as the form opens.
  const current = page.locator(`a[data-form="${form}"][aria-current="page"]`)
  await until(async () => (await current.count()) > 0, `the page never went to the form ${form}`)
  // By what the grid says of itself, once its line says anything at all: which words, may be the record's by then.
  await until(
    async () => (await status(records(page)).textContent()) !== '' && (await grid(page, 'Records').getAttribute('aria-busy')) !== 'true',
    `the list of the form ${form} never came`,
  )
}

/**
 * The demo's controls shown, or put away, where they are not already: the
 * renderer switch and opening by token are behind For the demo, at the end
 * of the record's header (0146).
 */
export async function demo(page, shown) {
  const disclosure = page.getByRole('button', { name: 'For the demo', exact: true })
  if ((await disclosure.getAttribute('aria-expanded')) !== String(shown)) await disclosure.click()
}

/** The row of `name`'s grid whose first cell says `first`. */
const row = (page, name, first) =>
  grid(page, name)
    .getByRole('row')
    .filter({ has: page.getByRole('gridcell', { name: first, exact: true }) })
    .first()

/**
 * The focused cell's 1px border against what the browser painted inside the
 * cell, which is the row's background with its hover or selection: 3:1 or
 * more (WCAG 1.4.11). Read from the computed border colour and the pixels:
 * AG Grid draws the border on the cell's `::before` from 37 on (0201).
 */
async function focusRing(page) {
  const at = await paintedWhere(page, () =>
    page.evaluate(() => {
      const cell = document.activeElement
      if (cell?.getAttribute('role') !== 'gridcell') return null
      const style = getComputedStyle(cell, '::before')
      const box = cell.getBoundingClientRect()
      return { border: style.borderTopColor, width: style.borderTopWidth, points: [{ x: box.right - 4, y: box.top + 4 }] }
    }),
  )
  if (at === null) return { problem: `the focus is on ${await describeFocus(page)}, not a cell` }
  const border = parseColor(at.border)
  if (border === null || at.width === '0px') return { problem: `the focused cell has no border the gate reads: ${at.width} ${at.border}` }
  const [inside] = at.colours
  return { ratio: contrast(border.rgb, inside) }
}

/**
 * The open row's bar -- the rect in the first cell's SVG, at its centre --
 * against the tint around it, as painted, where the window shows them: a
 * point the window cuts off is black in a screenshot, so a bar out of view
 * is said, not read. Until 2026-10-16 it was read: in five of CI's WebKit
 * runs the Records grid had stayed 40 px to the side after Home (in
 * 'Records, side by side'), the bar's points lay left of the window, and
 * black against black read 1:1.
 */
async function bar(page) {
  const at = await paintedWhere(page, () =>
    page.evaluate(() => {
      const open = [...document.querySelectorAll('[role="row"][aria-selected="true"]')].find((candidate) => candidate.closest('.grid-bench') !== null)
      const cell = open?.querySelector('[role="gridcell"]')
      const rect = cell?.querySelector('svg rect')
      if (cell === undefined || cell === null || rect === null || rect === undefined) return null
      const mark = rect.getBoundingClientRect()
      const box = cell.getBoundingClientRect()
      const points = [
        { x: mark.left + mark.width / 2, y: mark.top + mark.height / 2 },
        { x: box.left + 4, y: box.top + 4 },
      ]
      // What the window shows there: the bar at the first point, its cell at the second.
      const [onBar, onCell] = points.map(({ x, y }) => document.elementFromPoint(x, y))
      const named = (hit) => (hit === null ? 'nothing, outside the window' : `${hit.tagName.toLowerCase()} "${(hit.textContent ?? '').trim().slice(0, 30)}"`)
      return {
        points,
        hidden: onBar === rect && cell.contains(onCell) ? null : `the window shows ${named(onBar)} where it is drawn, ${named(onCell)} beside it`,
      }
    }),
  )
  if (at === null) return { problem: 'no open row with its bar is drawn' }
  if (at.hidden !== null) return { problem: `the open row's bar is out of view: ${at.hidden}` }
  const [mark, tint] = at.colours
  return { ratio: contrast(mark, tint) }
}

/** The states, in order; `run` holds this width's record and its token. */
export function workspaceJourney(plane, { check }, run) {
  return [
    [
      'Signed in, no form',
      async (page) => {
        await page.getByLabel('Host token').fill(TOKENS.clerk)
        await page.getByRole('button', { name: 'Sign in' }).click()
        // The workspace moves the keyboard in an effect after it is drawn, so
        // a check at the first sight of it can be early: once in WebKit, in
        // the 0.2.0 release run.
        const forms = page.getByRole('heading', { level: 2, name: 'Choose a form', exact: true })
        await forms.waitFor(WITHIN)
        check(
          'signed in: the keyboard is on Choose a form',
          await until(async () => (await focusedOn(page, forms)) === null, 'never').then(
            () => null,
            async () => focusedOn(page, forms),
          ),
        )
      },
    ],
    stackedState({ check }),
    [
      'Records, side by side',
      async (page) => {
        // A phone arrives in Separate views (UX-SPEC D14), every other window
        // in Stacked (0145); the journey goes on side by side, which a narrow
        // window draws stacked.
        await page.getByRole('radio', { name: 'Side by side', exact: true }).check()
        // Shift and an arrow on a header is AG Grid's way to move a column. It
        // moves by where the header is drawn, which jsdom does not lay out, so
        // only here does a movable column show (0047): the columns stay the
        // form's order.
        const headers = async () => (await grid(page, 'Records').getByRole('columnheader').allTextContents()).map((text) => text.trim())
        const order = await headers()
        // The first data row's cell, then up to its header.
        await dataRows(grid(page, 'Records'), page).first().getByRole('gridcell').nth(1).focus()
        await page.keyboard.press('ArrowUp')
        const onHeader = await page.evaluate(() => document.activeElement?.getAttribute('role') === 'columnheader')
        await page.keyboard.press('Shift+ArrowRight')
        const moved = await headers()
        check(
          'Shift and an arrow on a header moves no column',
          !onHeader
            ? `the keyboard is on ${await describeFocus(page)}, not a header`
            : moved.join('|') === order.join('|')
              ? null
              : `${order.join(', ')} became ${moved.join(', ')}`,
        )
        // AG Grid scrolls the header into view even when it does not move it:
        // Home on the row below scrolls the grid back to its first column,
        // where the open row's bar is measured later. A rendering update
        // before Home and after it: in WebKit the page hears of a scroll a
        // focus made only at the next one (0058's reportsFocusScroll), and AG
        // Grid keeps its scrollbar in step with its grid by what it hears.
        // Pressed at once, Home's scroll back was undone by the echo of the
        // header's, and the grid stayed 40 px to the side, its first column
        // cut, in 3 of 130 WebKit runs of the state on 2026-10-16 and in none
        // of Chromium's or Firefox's; a person's keys are frames apart.
        // Down from the header to the first row.
        await page.keyboard.press('ArrowDown')
        await settled(page)
        await page.keyboard.press('Home')
        await settled(page)
        const first = await page.evaluate(() => {
          const cell = document.activeElement?.closest('[role="gridcell"]')
          const well = cell?.closest('.grid-bench')
          if (cell === null || cell === undefined || well === null || well === undefined) return { problem: 'the focus left the grid' }
          const box = cell.getBoundingClientRect()
          const edge = well.getBoundingClientRect()
          return { first: cell.getAttribute('aria-colindex') === '1', cut: Math.round(Math.max(edge.left - box.left, box.right - edge.right, 0)) }
        })
        check(
          'Home on a row: the keyboard is on its first cell, shown whole',
          first.problem ??
            (first.first && first.cut === 0 ? null : `on the first cell: ${String(first.first)}; ${String(first.cut)} px of it outside the grid's well`),
        )
        // Where the separator is drawn, a pointer moves it, within its limits, and the share is kept for the viewer.
        const split = page.getByRole('separator', { name: 'Records' })
        if (await split.isVisible()) {
          const before = Number(await split.getAttribute('aria-valuenow'))
          const box = await split.boundingBox()
          await page.mouse.move(box.x + box.width / 2, box.y + 40)
          await page.mouse.down()
          await page.mouse.move(box.x + box.width / 2 - 120, box.y + 40, { steps: 6 })
          await page.mouse.up()
          const after = Number(await split.getAttribute('aria-valuenow'))
          const kept = await page.evaluate(() => window.localStorage.getItem('formancy-data-host.split'))
          const min = Number(await split.getAttribute('aria-valuemin'))
          check(
            'dragging the separator moves it, within its limits, and keeps it',
            after < before && after >= min && kept === String(after)
              ? null
              : `from ${String(before)} to ${String(after)}, at least ${String(min)}, kept ${String(kept)}`,
          )
          await split.focus()
          await page.keyboard.press('End')
          await page.keyboard.press('Home')
          await page.keyboard.press('ArrowRight')
          // Its focus ring over the record's glass, which the document draws after it, the keyboard brought onto it by Tab (0145).
          await tabbedOnto(page)
          const ring = await ringPainted(page, split)
          check(
            "Side by side: the split's focus ring is drawn over the record's glass",
            ring.problem ?? (ring.ratio <= 1.1 ? null : `painted ${String(ring.ratio)}:1 against the ring's colour`),
          )

          // Letting go of the separator fits the grids' columns again, to the
          // rows shown then (the person's decision of 2026-10-10). Sized to the
          // first page, a column a search filled with a longer value is cut
          // until the separator is let go, and whole after: the run's order is
          // given a group wider than its column, beside the page, found by a
          // search, then put back. A layout measure, so the browser's.
          const wide = `refit ${String(run.customer)} northern loading bay`
          await plane.setGroup(run.record, wide)
          await searchFor(page, wide)
          await answered(records(page), /^Rows 1–1\.$/)
          const cell = grid(page, 'Records').getByRole('gridcell', { name: wide, exact: true })
          const cut = () => cell.evaluate((element) => element.scrollWidth > element.clientWidth)
          const cutBefore = await cut()
          await split.focus()
          await page.keyboard.press('ArrowLeft')
          await page.keyboard.press('ArrowRight')
          const cutAfter = await until(async () => !(await cut()), 'the cell stayed cut').then(
            () => false,
            () => true,
          )
          check(
            'letting go of the separator fits the columns to the rows shown',
            cutBefore && !cutAfter ? null : `the searched row's group was ${cutBefore ? '' : 'not '}cut before and ${cutAfter ? '' : 'not '}after`,
          )
          await plane.setGroup(run.record, null)
          await searchFor(page, '')
          await until(async () => /^Rows 1–(?!1\.)/.test((await status(records(page)).textContent()) ?? ''), 'the cleared search never listed every record')
        }
      },
    ],
    [
      'A row open, side by side',
      async (page) => {
        const opened = row(page, 'Records', run.record.slice(3))
        await opened.getByRole('gridcell').first().focus()
        await page.keyboard.press('Enter')
        await page.getByRole('heading', { level: 3, name: `Order ${recordKey(run.record)}` }).waitFor(WITHIN)
        check(
          'Enter on a row: the keyboard is on the record',
          await focusedOn(page, page.getByRole('heading', { level: 3, name: `Order ${recordKey(run.record)}` })),
        )
        // The demo's controls (0146): closed where a person arrives, the
        // renderer switch behind them not shown; Enter changes them, the
        // keyboard staying on the disclosure -- read as a change from what
        // the arrival drew, so this check holds the key and the focus alone.
        const disclosure = page.getByRole('button', { name: 'For the demo', exact: true })
        const arrived = await disclosure.getAttribute('aria-expanded')
        check(
          "the demo's controls: one closed disclosure on arrival, the renderer switch not shown",
          arrived === 'false' && !(await page.getByRole('radio', { name: 'Both', exact: true }).isVisible()) ? null : `aria-expanded is ${String(arrived)}`,
        )
        await disclosure.focus()
        await page.keyboard.press('Enter')
        // Two frames, by when anything the press set off has moved the keyboard.
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const changed = (await disclosure.getAttribute('aria-expanded')) !== arrived
        check(
          "the demo's controls: Enter changes them, the keyboard staying on the disclosure",
          changed ? await focusedOn(page, disclosure) : 'Enter left them as they were',
        )
        // Both renderers from here on: the gate walks with Both, so 0029's promise is measured in each.
        await demo(page, true)
        await page.getByRole('radio', { name: 'Both', exact: true }).check()
        for (const name of ['React', 'Angular'])
          await page.getByRole('region', { name, exact: true }).getByRole('combobox', { name: 'Customer' }).waitFor(WITHIN)
      },
    ],
    [
      // Its lines are a tab beside it (0142), listed once the tab is shown:
      // a state of its own, so the record's papers are measured above and
      // the lines here, axe reading only the panel shown.
      'Its lines, side by side',
      async (page) => {
        const opened = row(page, 'Records', run.record.slice(3))
        await page.getByRole('tab', { name: 'Order line', exact: true }).click()
        await answered(page.getByRole('region', { name: 'Order line', exact: true }), /^Order line rows 1–2\./)

        // One Tab stop: from the last control before the grid -- a list on one page has no pages to turn (0237) -- into it, on
        // the open row, then out to the separator. Before its well: AG Grid keeps Tab stops of its own around the grid in there,
        // and the keyboard put on one has come into the grid.
        await page.getByRole('grid', { name: 'Records', exact: true }).evaluate((grid) => {
          const well = grid.closest('.grid-bench')
          const controls = [...document.querySelectorAll('a[href], button, input, select, summary, [tabindex="0"]')]
          const before = controls.filter(
            (each) =>
              !well.contains(each) &&
              (each.compareDocumentPosition(well) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
              each.tabIndex >= 0 &&
              each.checkVisibility(),
          )
          before.at(-1)?.focus()
        })
        await page.keyboard.press('Tab')
        const into = await page.evaluate(() => document.activeElement?.getAttribute('role'))
        check(
          'Tab into the grid lands on the open row',
          into === 'gridcell' && (await opened.evaluate((element) => element.contains(document.activeElement)))
            ? null
            : `the focus is on ${await describeFocus(page)}`,
        )
        const onOpen = await focusRing(page)
        check('the focused cell on the open row: its teal border at 3:1 or more', onOpen.problem ?? (onOpen.ratio >= 3 ? null : `${String(onOpen.ratio)}:1`))
        const mark = await bar(page)
        check("the open row's bar against its tint at 3:1 or more", mark.problem ?? (mark.ratio >= 3 ? null : `${String(mark.ratio)}:1`))
        await page.keyboard.press('ArrowDown')
        const plain = await focusRing(page)
        check('the focused cell on another row: its teal border at 3:1 or more', plain.problem ?? (plain.ratio >= 3 ? null : `${String(plain.ratio)}:1`))
        // End: the last row's last cell, in view inside the grid's own scroller
        // -- the row's Delete, whose button the cell hands the keyboard to
        // (0053), so the cell is the one that holds the focus.
        await page.keyboard.press('End')
        const last = await page.evaluate(() => {
          const cell = document.activeElement?.closest('[role="gridcell"]')
          const scroller = cell?.closest('[role="grid"]')
          if (cell === null || cell === undefined || scroller === null || scroller === undefined) return { problem: 'the focus left the grid' }
          const row = cell.closest('[role="row"]')
          const cells = [...(row?.querySelectorAll('[role="gridcell"]') ?? [])]
          const box = cell.getBoundingClientRect()
          const well = cell.closest('.grid-bench').getBoundingClientRect()
          return { last: cells.at(-1) === cell, visible: box.right <= well.right + 0.5 && box.left >= well.left - 0.5 }
        })
        check(
          'End reaches the last column, in view',
          last.problem ?? (last.last && last.visible ? null : `last column: ${String(last.last)}, in view: ${String(last.visible)}`),
        )
        await page.keyboard.press('Tab')
        // The next stop after the grid's well in the page's order: the separator where it is drawn, the detail's first control where it is not.
        const out = await page.evaluate(() => {
          const well = document.activeElement?.closest('.grid-bench')
          if (well !== null && well !== undefined) return 'the focus is still in the grid'
          const tabbable = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter(
            (element) => element.tabIndex >= 0 && !element.disabled && element.getClientRects().length > 0 && element.closest('.grid-bench') === null,
          )
          const records = document.querySelector('[role="grid"]').closest('.grid-bench')
          const next = tabbable.find((element) => records.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
          return next === document.activeElement ? null : 'the focus skipped the next control after the grid'
        })
        check('Tab leaves the grid in one stop', out === null ? null : `${out}: it is on ${await describeFocus(page)}`)
        for (const which of ['Records', 'Order line']) {
          const found = await rulesReaching(grid(page, which).locator('xpath=ancestor::*[contains(concat(" ", @class, " "), " grid-bench ")][1]'))
          check(`the ${which} grid: no rule of host.css selects anything in it`, found.reached.length === 0 ? null : found.reached.slice(0, 6).join('; '))
          check(`which matched host.css against the whole ${which} grid`, found.rules > 0 && found.tags.includes('div') ? null : `${String(found.rules)} rules`)
        }
      },
    ],
    [
      'A line open',
      async (page) => {
        const lines = page.getByRole('region', { name: 'Order line', exact: true })
        // The first data row's cell.
        await dataRows(lines.getByRole('grid', { name: 'Order line' }), page)
          .first()
          .getByRole('gridcell')
          .first()
          .click()
        for (const name of ['React', 'Angular'])
          await page
            .getByRole('region', { name: `Order line ${recordKey(`${run.record},1`)} ${name}`, exact: true })
            .getByLabel(/^Quantity/)
            .waitFor(WITHIN)
      },
    ],
    [
      'Unsaved changes',
      async (page) => {
        await page
          .getByRole('region', { name: `Order line ${recordKey(`${run.record},1`)} React`, exact: true })
          .getByLabel(/^Quantity/)
          .fill('7')
        await records(page).getByRole('button', { name: 'New record' }).click()
        const notice = page.getByRole('region', { name: 'Unsaved changes', exact: true })
        await notice.waitFor(WITHIN)
        check('the unsaved notice takes the keyboard', await focusedOn(page, notice))
      },
    ],
    [
      'Stacked, the record kept',
      async (page) => {
        const notice = page.getByRole('region', { name: 'Unsaved changes', exact: true })
        await notice.getByRole('button', { name: 'Keep editing' }).click()
        check('Keep editing gives the keyboard back to New record', await focusedOn(page, records(page).getByRole('button', { name: 'New record' })))
        await page.getByRole('radio', { name: 'Stacked', exact: true }).check()
      },
    ],
    [
      'Separate views, the record',
      async (page) => {
        await page.getByRole('radio', { name: 'Separate views', exact: true }).check()
        check('a layout change leaves the keyboard on its radio', await focusedOn(page, page.getByRole('radio', { name: 'Separate views', exact: true })))
        await row(page, 'Records', run.record.slice(3)).getByRole('gridcell').first().focus()
        await page.keyboard.press('Enter')
        await page.getByRole('button', { name: 'Back to the records' }).waitFor(WITHIN)
      },
    ],
    [
      'Separate views, the records',
      async (page) => {
        await page.getByRole('button', { name: 'Back to the records' }).click()
        await until(
          async () => (await row(page, 'Records', run.record.slice(3)).evaluate((element) => element.contains(document.activeElement))) === true,
          'Back to the records did not put the keyboard on the row',
        )
      },
    ],
    [
      'A refused list',
      async (page) => {
        // The next list answered by the real server with its database out of reach.
        let refusing = true
        await page.route('**/v1/forms/*/records/list', async (route) => {
          if (refusing) plane.refuseNext()
          refusing = false
          await route.continue()
        })
        await page.getByRole('radio', { name: 'Side by side', exact: true }).check()
        await searchFor(page, 'placed')
        await answered(records(page), /^The database cannot be reached/)
        await page.unroute('**/v1/forms/*/records/list')
        const words = (await records(page).textContent()) ?? ''
        check(
          "a refused list says none of AG Grid's own words",
          /Row data is loading|ERR|No Rows To Show|Loading\.\.\./.test(words) ? `the panel says: ${words.slice(0, 120)}` : null,
        )
        await records(page).getByRole('button', { name: 'Ask again' }).waitFor(WITHIN)
      },
    ],
    [
      'Asked again',
      async (page) => {
        await records(page).getByRole('button', { name: 'Ask again' }).click()
        await answered(records(page), /^Rows 1–/)
        await carryOn(page, records(page).getByRole('button', { name: 'New record' }))
        await page.getByRole('heading', { level: 3, name: 'New record' }).waitFor(WITHIN)
      },
    ],
    [
      'An order line alone (React)',
      async (page) => {
        // The order line's lookup shows its order's date alone, which no search
        // matches, so the generator draws it as a plain select of its first
        // page (0066): the one enabled sourced select the gate measures on
        // paper, since 'A line open' draws the child line's Order disabled.
        // Opened alone from Forms, a new line, and the keyboard into the React
        // paper: its first control is Order, a native select, which ArrowDown
        // moves from nothing to the first order, a token. Only React's is
        // pressed: Angular's is the same native element, and axe measures both
        // here.
        await toForm(page, page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order line ${LINES}`, exact: true }))
        await answered(records(page), /^Rows 1–/)
        await carryOn(page, records(page).getByRole('button', { name: 'New record' }))
        await page.getByRole('heading', { level: 3, name: 'New record' }).waitFor(WITHIN)
        const sheet = linePaper(page, 'React')
        const order = sheet.getByRole('combobox', { name: /^Order\*?$/ })
        for (const name of ['React', 'Angular'])
          await linePaper(page, name)
            .getByRole('combobox', { name: /^Order\*?$/ })
            .waitFor(WITHIN)
        for (let step = 0; step < 12 && !(await sheet.evaluate((form) => form.contains(document.activeElement))); step += 1) await page.keyboard.press('Tab')
        check('an order line alone: Tab into the React paper lands on its Order', await focusedOn(page, order))
        const element = await order.evaluate((control) => control.tagName.toLowerCase())
        check('an order line alone: its Order is a native select', element === 'select' ? null : `it is ${element}`)
        // Its one search answered: the empty option and at least one order.
        if (element === 'select') await until(async () => (await order.getByRole('option').count()) > 1, 'the order line’s Order never listed an order')
        const before = await order.inputValue()
        await page.keyboard.press('ArrowDown')
        await until(async () => /^k1:/.test(await order.inputValue()), 'ArrowDown chose no order').catch(() => null)
        const after = await order.inputValue()
        check(
          'an order line alone: ArrowDown on the closed select chooses its first order',
          before === '' && /^k1:/.test(after) ? null : `its value went from "${before}" to "${after}"`,
        )
      },
    ],
    [
      'An order line alone, created (React)',
      async (page) => {
        // The line saved under the order ArrowDown chose, numbered by the pass
        // (9000 and up; the lines `plane.order` writes are 1 and 2), and then
        // the order form's new record again, as 'Asked again' left the page:
        // where the record's journey starts (journey.mjs, 'Open').
        const sheet = linePaper(page, 'React')
        await sheet.getByLabel(/^Line no/).fill(String(run.customer))
        await sheet.getByLabel(/^Quantity/).fill('1')
        await sheet.getByLabel(/^Unit price/).fill('1.00')
        // From the keyboard, as the journey's saves are, for its reason (journey.mjs, pressSave).
        await sheet.getByRole('button', { name: 'Save' }).focus()
        await page.keyboard.press('Enter')
        await page
          .getByRole('region', { name: 'React', exact: true })
          .getByRole('status')
          .filter({ hasText: /^Created record / })
          .waitFor(WITHIN)
        await toForm(page, page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${FORM}`, exact: true }))
        await answered(records(page), /^Rows 1–/)
        await carryOn(page, records(page).getByRole('button', { name: 'New record' }))
        await page.getByRole('heading', { level: 3, name: 'New record' }).waitFor(WITHIN)
      },
    ],
  ]
}
