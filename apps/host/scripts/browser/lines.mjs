// A form's records created from a CSV file in the browser (0185), on the
// orders' Records, whose policy here grants the clerk `bulk.create`
// (plane.mjs): Import CSV pressed from the keyboard, the region drawn in
// place under the panel's head; a file of headers the server matches to no
// field chosen at the native file input with Playwright's setInputFiles,
// as a person's chooser gives one; its columns given their fields at their
// selects, a field chosen twice said at both; the lines checked, one
// refused, the preview's grid of every line and then of the refused one;
// the records created; and Close giving the keyboard back to Import CSV.
// At every step the keyboard is on the step's heading, and each state is
// measured by the gate's `measured` on the way: nothing past either edge
// down to 320 px, axe's colour contrast and target size, and the preview
// grid's text decided on the pixels. The file's name and its first header
// are each one long word with no point a line may break at, as a person's
// export often is, so every state is measured with them in its heading,
// its lines and its lists.
//
// A select is chosen with selectOption, as viewing.mjs chooses a view, and
// a file with setInputFiles: each is the browser's own control, whose
// keys and chooser are not the page's. No difference between the browsers
// is known here yet, and none is a row of 0058's FACTS: the run in
// Chromium, Firefox and WebKit decides, and a difference found there
// becomes one.

import { FORM } from './plane.mjs'
import { dataRows, focusedOn, until, WITHIN } from './measure.mjs'
import { carryOn } from './workspace.mjs'

const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const linesButton = (page) => records(page).getByRole('button', { name: 'Import CSV', exact: true })
/** The region once its heading says `name`, and that heading. */
const region = (page, name) => page.getByRole('region', { name, exact: true })
const heading = (page, name) => region(page, name).getByRole('heading', { name, exact: true })
const column = (page, name) => region(page, MAPPING).getByRole('combobox', { name, exact: true })

/** The file's name, and the header of its customers' column: each one word a line cannot break, far wider than a 320 px window. */
const FILE = 'Bestellungen_Export_Dezember_2026_endgueltige_Fassung.csv'
const CUSTOMER = 'Kundenbezeichnung_laut_Stammdatenexport_Altsystem'

const ASKED = 'Create Order records from a CSV file'
const MAPPING = `Give each column of ${FILE} its field`
const PREVIEW = 'Create 2 Order records?'
const CREATED = 'Create 2 Order records'

/** A button of the region pressed from the keyboard: focused, then Enter, as journey.mjs presses Save. */
async function press(page, button) {
  await button.focus()
  await page.keyboard.press('Enter')
}

/** Three orders of tenant 1's customer Muster AG, under headers no field of the form is named by; the second's amount a word, which the server refuses. */
function orders(notes) {
  const lines = [
    `${CUSTOMER};Datum;Betrag;Notiz`,
    `Muster AG;2026-03-01;1.25;${notes}`,
    `Muster AG;2026-03-01;twelve;${notes}`,
    `Muster AG;2026-03-01;2.5;${notes}`,
  ]
  return Buffer.from(`${lines.join('\r\n')}\r\n`, 'utf8')
}

/**
 * The states, in order; each width's pass makes two orders of its own, noted with the moment it chose the file, and deletes
 * them at its end: every pass after it then lists the orders' Records as before 0185. Left in place, twelve orders by the
 * last width put that pass's own order past the first page of fifty, ordered by key, and workspace.mjs's 'A row open, side
 * by side' found no row of it (CI runs 49040882013 to 49048414830, at 1440 px, in Chromium, Firefox and WebKit).
 */
export function linesJourney(plane, { check }) {
  const at = { notes: '' }
  return [
    [
      'Import CSV, its file asked for',
      async (page) => {
        await carryOn(page, page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${FORM}`, exact: true }))
        await page.getByRole('heading', { level: 2, name: `Order ${FORM}` }).waitFor(WITHIN)
        await press(page, linesButton(page))
        await heading(page, ASKED).waitFor(WITHIN)
        check('a file asked for: the keyboard is on the region’s heading', await focusedOn(page, heading(page, ASKED)))
        // The next Tab is the file input, the region's first control.
        await page.keyboard.press('Tab')
        check('a file asked for: the next Tab is on the CSV file input', await focusedOn(page, page.getByLabel('CSV file', { exact: true })))
      },
    ],
    [
      'A file’s columns given their fields, one chosen twice',
      async (page) => {
        at.notes = `lines-gate-${Date.now().toString(36)}`
        await page.getByLabel('CSV file', { exact: true }).setInputFiles({ name: FILE, mimeType: 'text/csv', buffer: orders(at.notes) })
        await heading(page, MAPPING).waitFor(WITHIN)
        check('the columns asked: the keyboard is on the step’s heading', await focusedOn(page, heading(page, MAPPING)))
        await column(page, CUSTOMER).selectOption({ label: 'Customer (label)' })
        await column(page, 'Datum').selectOption({ label: 'Order date' })
        await column(page, 'Betrag').selectOption({ label: 'Order date' })
        await column(page, 'Notiz').selectOption({ label: 'Notes' })
        await until(async () => (await column(page, 'Datum').getAttribute('aria-invalid')) === 'true', 'a field chosen twice was never said at its select')
        // Check the lines sends nothing then, and puts the keyboard on the first of the two.
        await press(page, region(page, MAPPING).getByRole('button', { name: 'Check the lines', exact: true }))
        check('a field chosen twice: Check the lines puts the keyboard on the first select that chose it', await focusedOn(page, column(page, 'Datum')))
      },
    ],
    [
      'The lines checked, one refused',
      async (page) => {
        await column(page, 'Betrag').selectOption({ label: 'Amount' })
        await press(page, region(page, MAPPING).getByRole('button', { name: 'Check the lines', exact: true }))
        await heading(page, PREVIEW).waitFor(WITHIN)
        check('the lines checked: the keyboard is on the preview’s heading', await focusedOn(page, heading(page, PREVIEW)))
        const grid = region(page, PREVIEW).getByRole('grid', { name: `Lines of ${FILE}`, exact: true })
        await until(async () => (await dataRows(grid, page).count()) === 3, 'the preview’s grid never drew its three lines')
      },
    ],
    [
      'The preview’s refused lines',
      async (page) => {
        await region(page, PREVIEW).getByRole('radio', { name: 'Refused lines', exact: true }).check()
        const grid = region(page, PREVIEW).getByRole('grid', { name: `Lines of ${FILE}`, exact: true })
        await until(async () => (await dataRows(grid, page).count()) === 1, 'the preview’s grid never drew the refused line alone')
      },
    ],
    [
      'The records created',
      async (page) => {
        await press(page, region(page, PREVIEW).getByRole('button', { name: 'Create them', exact: true }))
        await region(page, CREATED).getByText('Created 2 of 2 lines.', { exact: true }).waitFor(WITHIN)
        check('the records created: the keyboard is on the outcome’s heading', await focusedOn(page, heading(page, CREATED)))
        // What the page said, as the database holds it: the file's two orders, and not the one it refused.
        const held = await plane.ordersWithNotes(at.notes)
        check('the records created: the database holds the two orders, and not the refused one', held === 2 ? null : `it holds ${String(held)}`)
      },
    ],
    [
      'Closed, the keyboard back on Import CSV',
      async (page) => {
        await press(page, region(page, CREATED).getByRole('button', { name: 'Close', exact: true }))
        await region(page, CREATED).waitFor({ state: 'detached', ...WITHIN })
        check('closed: the keyboard is back on Import CSV', await focusedOn(page, linesButton(page)))
        await plane.deleteOrdersWithNotes(at.notes)
      },
    ],
  ]
}
