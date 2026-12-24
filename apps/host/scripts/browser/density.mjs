// How close together the page is drawn (0209), in the browser: every state
// before these is measured at compact, the page's own with a mouse, so here
// the orders' Records are drawn dense and comfortable, each measured by the
// gate's `measured` at every width -- nothing past either edge, axe's target
// size over every control -- and then compact again for the states after.
// At each: the rows are as tall as the density says, nothing pressed in a
// row passes its cell's edge, the last row's controls are the ones under the
// pointer with the page scrolled to its end -- AG Grid lays its scrollbar
// over that row where the browser draws scrollbars over what scrolls -- and on a window wide enough for the sidebar
// the Records panel sticks where it is drawn, since the sums that say where
// are the density's (styles/density.css).
//
// Reads the accessibility tree cannot answer, made where they are: a row's
// box and its controls', which no role or name carries; what is under a
// point of the last row's, from the document; the panel's `top`,
// from its computed style; and what the browser kept, from `localStorage`
// under the key the page writes (src/prefs.ts).
//
// What jsdom holds instead (src/density.test.tsx): the default by the
// pointer, the choice kept through a new page, and that a density chosen
// asks the server for nothing.

import { until, WITHIN } from './measure.mjs'

/** Each density's row in CSS pixels, said again: density.ts's `GRID_HEIGHTS`, which the gate cannot import from TypeScript. */
const ROWS = { comfortable: 40, compact: 32, dense: 26 }
/** The key the page keeps the density under: src/prefs.ts's, said again for the same reason. */
const KEPT = 'formancy-data-host.density'
/** Wider than the tier that puts the forms above the page (narrow.css, 80rem): there how many rows they wrap to is the menu's. */
const SIDEBAR = 1280

const choice = (page) => page.getByRole('combobox', { name: 'Density', exact: true })
const grid = (page) => page.getByRole('grid', { name: 'Records', exact: true })

/** The heights of the grid's rows of records, and what in them passes its cell's upper or lower edge: DOM reads, said above. */
const rowsOf = (page) =>
  grid(page).evaluate((element) => {
    const rows = [...element.querySelectorAll('[role="row"]')].filter((row) => row.querySelector('[role="gridcell"]') !== null)
    const past = [...element.querySelectorAll('[role="gridcell"] :is(button, input)')].filter((control) => {
      const box = control.getBoundingClientRect()
      const cell = control.closest('[role="gridcell"]').getBoundingClientRect()
      return box.top < cell.top - 0.5 || box.bottom > cell.bottom + 0.5
    })
    return {
      heights: [...new Set(rows.map((row) => Math.round(row.getBoundingClientRect().height)))],
      past: past.map((control) => control.getAttribute('aria-label') ?? control.tagName),
    }
  })

/** The controls of the last row that something else covers, in their middle or at their lower edge, scrolled to the page's end: DOM reads, said above. */
const covered = (page) =>
  grid(page).evaluate(async (element) => {
    const last = [...element.querySelectorAll('[role="row"]')].filter((row) => row.querySelector('[role="gridcell"]') !== null).at(-1)
    const problems = []
    for (const control of last?.querySelectorAll('[role="gridcell"] :is(button, input)') ?? []) {
      for (let around = control.parentElement; around !== null && around !== document.body; around = around.parentElement)
        if (element.contains(around)) around.scrollTop = around.scrollHeight
      control.scrollIntoView({ block: 'nearest', inline: 'center' })
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const box = control.getBoundingClientRect()
      for (const y of [box.top + box.height / 2, box.bottom - 2]) {
        const hit = document.elementFromPoint(box.left + box.width / 2, y)
        if (hit === null || !control.contains(hit))
          problems.push(`${control.getAttribute('aria-label') ?? control.tagName} is under ${hit === null ? 'nothing' : hit.tagName}`)
      }
    }
    return problems
  })

/** How far the Records panel is drawn from where it sticks, in Side by side: a DOM read, said above. */
const offStick = (page) =>
  page.getByRole('region', { name: 'Records', exact: true }).evaluate((panel) => {
    window.scrollTo(0, 0)
    return Math.round(panel.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(panel).top))
  })

export function densityJourney({ check }) {
  const drawnAt = (density) => async (page) => {
    await choice(page).waitFor(WITHIN)
    await choice(page).selectOption(density)
    let last
    await until(async () => (last = await rowsOf(page)).heights.join() === String(ROWS[density]), 'never').catch(() => undefined)
    check(
      `${density}: every row of records is ${String(ROWS[density])} pixels tall`,
      last.heights.join() === String(ROWS[density]) ? null : `they are ${last.heights.join(', ') || 'none'}`,
    )
    check(
      `${density}: nothing pressed in a row passes its cell’s edge`,
      last.past.length === 0 ? null : `${String(last.past.length)} do, ${last.past[0]} first`,
    )
    const under = await covered(page)
    check(`${density}: the last row’s controls are under nothing with the page scrolled to its end`, under.length === 0 ? null : under[0])
    const off = page.viewportSize().width > SIDEBAR ? await offStick(page) : 0
    check(`${density}: the Records panel sticks where it is drawn`, off === 0 ? null : `it is drawn ${String(off)} pixels below it`)
    const kept = await page.evaluate((key) => localStorage.getItem(key), KEPT)
    check(`${density}: the browser keeps the choice`, kept === density ? null : `it kept ${JSON.stringify(kept)}`)
  }
  return [
    ['The orders drawn dense (Records)', drawnAt('dense')],
    ['The orders drawn comfortable (Records)', drawnAt('comfortable')],
    ['The orders drawn compact again (Records)', drawnAt('compact')],
  ]
}
