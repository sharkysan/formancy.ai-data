// A search typed and listed with no Enter (0199), and a grid's filter in
// the browser (0104), on the workspace Download CSV's
// states left open: a condition set in the panel its column's funnel opens
// and applied with Enter, the grid narrowed and its line saying so, the
// request carrying the condition in its body and its words in no URL, and
// the condition a chip; a panel opened by Alt+Down on a header, inside the
// window and over everything, refusing what it cannot read, and Escape
// giving it up with the keyboard back on the header (0205); the filter line
// shown and reached by `/`, a value the server refuses said on the grid's
// line, with what was typed still in the line and no Ask again; Clear filter
// giving the keyboard to its Undo; the line's completion open over the
// grid, a line typed and applied with Enter, and a chip removed; a day set
// in the browser's own date control; a lookup's panel offering the records
// its search finds, and the one picked applied
// by its token and said by its label (0135); and = on a cell. Each state is
// measured by the gate's `measured` on the way: the colours and target
// sizes, the chips wrapping inside their row, the completion inside the
// page, and no sideways scroll, down to 320 px.

import { FORM, TOKENS } from './plane.mjs'
import { dataRows, focusedOn, searchFor, until, WITHIN } from './measure.mjs'

const LISTS = `/v1/forms/${FORM}/records/list`
const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
/** The grid's own line: the section's first status with no name. */
const gridLine = (region) => region.getByRole('status', { name: /^$/ }).first()
const lineOf = async (page) => (await gridLine(records(page)).textContent()) ?? ''
const control = (page, role, name) => records(page).getByRole(role, { name, exact: true })

/** Null when `got` is `want`, otherwise both. */
const same = (got, want) => (JSON.stringify(got) === JSON.stringify(want) ? null : `it is ${JSON.stringify(got)}, not ${JSON.stringify(want)}`)

/** The list request the page sends next, for the gate to read its body and URL. */
const nextList = (page) => page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === LISTS, WITHIN)

/** A column's funnel, whether or not the column is filtered, and the panel it opens. */
const funnel = (page, name) => records(page).getByRole('button', { name: new RegExp(`^Filter ${name}(, filtered)?$`) })
const panel = (page, name) => page.getByRole('dialog', { name: `Filter ${name}`, exact: true })
const header = (page, name) => records(page).getByRole('columnheader', { name, exact: true })

/** Null when the open panel is inside the window, top and bottom, and nothing is drawn over its Done; its sides are the gate's own measure. */
const inWindow = (page, name) =>
  panel(page, name).evaluate((element) => {
    const box = element.getBoundingClientRect()
    if (box.top < 0 || box.bottom > window.innerHeight) return `it is at ${Math.round(box.top)}..${Math.round(box.bottom)} of ${window.innerHeight}`
    const done = [...element.querySelectorAll('button')].at(-1)
    done.scrollIntoView({ block: 'nearest' })
    const at = done.getBoundingClientRect()
    const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
    return hit === done ? null : `its Done shows ${hit === null ? 'nothing' : `${hit.tagName.toLowerCase()}.${String(hit.className)}`}`
  })

/** The states, in order. Each pass makes two orders noted with words of its own, which the filter finds. */
export function filterJourney(plane, { check }) {
  const words = `filtered${Date.now().toString(36)}`
  const contains = { field: 'notes', op: 'contains', text: words.toUpperCase() }
  return [
    [
      'A search typed (Records)',
      async (page) => {
        await plane.order(0, words)
        await plane.order(0, words)
        // Put in as one edit, and no Enter: typed key by key, a slow runner could pause between two as a person does.
        const searched = []
        const heard = (request) => {
          if (request.method() === 'POST' && new URL(request.url()).pathname === LISTS) searched.push(JSON.parse(request.postData() ?? '{}').search)
        }
        page.on('request', heard)
        const box = control(page, 'textbox', 'Search')
        await box.fill(words)
        await until(async () => (await lineOf(page)) === 'Rows 1–2.', 'the grid never listed the two orders the words find')
        page.off('request', heard)
        check('a search typed: listed once the typing stops, by one list and no Enter', same(searched, [words]))
        check('a search typed: the keyboard stays in its box', await focusedOn(page, box))
      },
    ],
    [
      'A filter applied (Records)',
      async (page) => {
        // Every record, so the filter alone narrows them.
        await searchFor(page, '')
        await until(async () => /^Rows 1–(?!2\.)/.test(await lineOf(page)), 'the records were never listed unsearched')
        // In another case than the orders' notes: contains finds them in any case.
        await funnel(page, 'Notes').click()
        const box = panel(page, 'Notes').getByRole('textbox', { name: 'Contains' })
        check('a funnel pressed: the keyboard is on its panel’s first control', await focusedOn(page, box))
        await box.fill(words.toUpperCase())
        const sent = nextList(page)
        await box.press('Enter')
        const request = await sent
        check('a filter applied: the condition is in the list request’s body', same(JSON.parse(request.postData() ?? '{}').filter, [contains]))
        check('a filter applied: its words are in no URL', request.url().toLowerCase().includes(words) ? `the URL is ${request.url()}` : null)
        await until(async () => (await lineOf(page)) === 'Rows 1–2. Filtered by Notes.', 'the grid never said it listed the two orders, filtered')
        check('a filter applied: the panel is gone', (await panel(page, 'Notes').count()) === 0 ? null : 'it is still open')
        check('a filter applied: the keyboard is on its column’s header', await focusedOn(page, header(page, 'Notes')))
        check('a filter applied: its funnel says so', same(await funnel(page, 'Notes').getAttribute('aria-label'), 'Filter Notes, filtered'))
        const listed = await control(page, 'list', 'Filtered by').getByRole('listitem').allTextContents()
        check('a filter applied: it is a chip', same(listed, [`Notes contains “${words.toUpperCase()}”`]))
      },
    ],
    [
      'A filter panel open (Records)',
      async (page) => {
        // From the keyboard: a header is the grid's stop, and Alt+Down there opens its panel, in every browser.
        await header(page, 'Amount').focus()
        const sorted = await header(page, 'Amount').getAttribute('aria-sort')
        await page.keyboard.press('Alt+ArrowDown')
        const from = panel(page, 'Amount').getByRole('textbox', { name: 'From' })
        check('Alt+Down on a header: the keyboard is in its panel', await focusedOn(page, from))
        check('Alt+Down on a header: it sorts nothing', same(await header(page, 'Amount').getAttribute('aria-sort'), sorted))
        check('a panel open: it is inside the window, and nothing is over it', await inWindow(page, 'Amount'))
      },
    ],
    [
      'A filter panel refused (Records)',
      async (page) => {
        const from = panel(page, 'Amount').getByRole('textbox', { name: 'From' })
        await from.fill("1'000,50")
        await from.press('Enter')
        const said = panel(page, 'Amount').getByRole('status')
        await until(async () => (await said.textContent()) === 'Write numbers with a point and no separators: 1000.50.', 'the panel never said why it refused')
        check('a panel refused: the keyboard is on the box it is about', await focusedOn(page, from))
        check('a panel refused: what was typed is kept', same(await from.inputValue(), "1'000,50"))
      },
    ],
    [
      'A filter panel given up (Records)',
      async (page) => {
        await panel(page, 'Amount').getByRole('textbox', { name: 'From' }).focus()
        await page.keyboard.press('Escape')
        check('a panel given up: it is gone', (await panel(page, 'Amount').count()) === 0 ? null : 'it is still open')
        check('a panel given up: the keyboard is on its header', await focusedOn(page, header(page, 'Amount')))
        const listed = await control(page, 'list', 'Filtered by').getByRole('listitem').allTextContents()
        check('a panel given up: the filter is as it was', same(listed, [`Notes contains “${words.toUpperCase()}”`]))
      },
    ],
    [
      'Values ticked in a column’s panel (Records)',
      async (page) => {
        // A column with choices (0206, 0208): Space ticks the first, Tab goes on to the next. Measured open, down to 320 px.
        await header(page, 'Status').focus()
        await page.keyboard.press('Alt+ArrowDown')
        const ticks = panel(page, 'Status').getByRole('checkbox')
        check('a column’s values: the keyboard is on the first', await focusedOn(page, ticks.first()))
        await page.keyboard.press('Space')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Space')
        const ticked = await ticks.evaluateAll((boxes) => boxes.map((box) => box.checked))
        check('a column’s values: the keys tick two', same(ticked.slice(0, 3), [true, true, ...(ticked.length > 2 ? [false] : [])]))
        check('a column’s values: the panel is inside the window, and nothing is over it', await inWindow(page, 'Status'))
      },
    ],
    [
      'Ticked values given up (Records)',
      async (page) => {
        await panel(page, 'Status').getByRole('checkbox').first().focus()
        await page.keyboard.press('Escape')
        check('ticked values given up: the keyboard is on their header', await focusedOn(page, header(page, 'Status')))
        const listed = await control(page, 'list', 'Filtered by').getByRole('listitem').allTextContents()
        check('ticked values given up: the filter is as it was', same(listed, [`Notes contains “${words.toUpperCase()}”`]))
      },
    ],
    [
      'A filter refused (Records)',
      async (page) => {
        const filter = [contains, { field: 'id', op: 'equals', value: '12x' }]
        const reply = await plane.server.inject({
          method: 'POST',
          url: LISTS,
          headers: { authorization: `Bearer ${TOKENS.clerk}`, 'content-type': 'application/json' },
          payload: JSON.stringify({ filter }),
        })
        check('the server refuses 12x for an id as not-filterable', same([reply.statusCode, reply.json().code], [400, 'not-filterable']))
        const sentence = reply.json().message
        // The line is behind As text until it is asked for; `/` shows it and goes there in one press.
        const line = control(page, 'combobox', 'Filter')
        check('the filter line is not shown until it is asked for', (await line.count()) === 0 ? null : 'it is there')
        await header(page, 'Amount').focus()
        await page.keyboard.press('/')
        check('/ shows the filter line and puts the keyboard on it', await focusedOn(page, line))
        await line.fill(`notes contains ${words.toUpperCase()} and id = 12x`)
        await line.press('Enter')
        await until(async () => (await lineOf(page)) === sentence, `the grid never said the server's sentence "${sentence}"`)
        check('a filter refused: what was typed is still in the line', same(await line.inputValue(), `notes contains ${words.toUpperCase()} and id = 12x`))
        check('a filter refused: nothing offers to ask again', (await control(page, 'button', 'Ask again').count()) === 0 ? null : 'Ask again is there')
      },
    ],
    [
      'A filter cleared (Records)',
      async (page) => {
        const clear = control(page, 'button', 'Clear filter')
        await clear.focus()
        await page.keyboard.press('Enter')
        await until(async () => /^Rows 1–\d+(; more follow| of [\d,]+)?\.$/.test(await lineOf(page)), 'the grid never listed the records unfiltered')
        check('a filter cleared: the keyboard is on its Undo', await focusedOn(page, control(page, 'button', 'Undo clearing the filter')))
      },
    ],
    [
      'A filter line completing (Records)',
      async (page) => {
        const line = control(page, 'combobox', 'Filter')
        await line.focus()
        await page.keyboard.type('not')
        const options = control(page, 'listbox', 'What may come next')
        await options.waitFor({ state: 'visible', ...WITHIN })
        check('a line completing: the field begun is offered by its name', same(await options.getByRole('option').allTextContents(), ['notesNotes']))
        check('a line completing: the line says it is expanded', same(await line.getAttribute('aria-expanded'), 'true'))
      },
    ],
    [
      'A filter line applied (Records)',
      async (page) => {
        const line = control(page, 'combobox', 'Filter')
        await page.keyboard.press('Escape')
        await line.fill(`notes contains ${words.toUpperCase()}`)
        const sent = nextList(page)
        await page.keyboard.press('Enter')
        const request = await sent
        check('a line applied: what it reads is in the list request’s body', same(JSON.parse(request.postData() ?? '{}').filter, [contains]))
        check('a line applied: its words are in no URL', request.url().toLowerCase().includes(words) ? `the URL is ${request.url()}` : null)
        await until(async () => (await lineOf(page)) === 'Rows 1–2. Filtered by Notes.', 'the grid never listed the two orders the line asked for')
        check('a line applied: the keyboard stays in the line', await focusedOn(page, line))
      },
    ],
    [
      'A filter line chip removed (Records)',
      async (page) => {
        await control(page, 'button', `Remove Notes contains “${words.toUpperCase()}”`).click()
        await until(
          async () => /^Rows 1–\d+(; more follow| of [\d,]+)?\.$/.test(await lineOf(page)),
          'the grid never listed the records once the chip was removed',
        )
        check(
          'a chip removed: the keyboard is on its Undo',
          await focusedOn(page, control(page, 'button', `Undo removing Notes contains “${words.toUpperCase()}”`)),
        )
        check('a chip removed: the line is empty', same(await control(page, 'combobox', 'Filter').inputValue(), ''))
      },
    ],
    [
      'A day filtered (Records)',
      async (page) => {
        // The browser's own date control, in every browser: the day set is the condition's, as the form writes one.
        await header(page, 'Order date').focus()
        await page.keyboard.press('Alt+ArrowDown')
        const from = panel(page, 'Order date').getByLabel('From')
        check('a day’s panel: the keyboard is on its From', await focusedOn(page, from))
        await from.fill('2000-01-01')
        const sent = nextList(page)
        await panel(page, 'Order date').getByRole('button', { name: 'Done' }).click()
        const request = await sent
        check(
          'a day filtered: it is the condition in the list request’s body',
          same(JSON.parse(request.postData() ?? '{}').filter, [{ field: 'order_date', op: 'range', from: '2000-01-01', to: null }]),
        )
        await until(async () => /Filtered by Order date\./.test(await lineOf(page)), 'the grid never said the list filtered by the day')
        check('a day filtered: the line says it', same(await control(page, 'combobox', 'Filter').inputValue(), 'order_date >= 2000-01-01'))
      },
    ],
    [
      'A lookup’s records offered (Records)',
      async (page) => {
        // From the keyboard: Customer's header, its panel, and part of a name (0135).
        await header(page, 'Customer').focus()
        await page.keyboard.press('Alt+ArrowDown')
        const box = panel(page, 'Customer').getByRole('combobox', { name: 'Find a record' })
        check('a lookup’s panel: the keyboard is in its search', await focusedOn(page, box))
        await page.keyboard.type('Muster')
        // Drawn in the panel, under the box: measured open for sideways scroll and the window's edges, down to 320 px.
        await panel(page, 'Customer').getByRole('listbox', { name: 'Records of Customer' }).getByRole('option', { name: 'Muster AG' }).waitFor(WITHIN)
        check('a lookup’s panel: the keyboard stays in its search while it offers records', await focusedOn(page, box))
        check('a lookup’s panel: it is inside the window with its records, and nothing is over it', await inWindow(page, 'Customer'))
      },
    ],
    [
      'A lookup’s record applied (Records)',
      async (page) => {
        // Back into the box the gate's measure left, its search still found: Down offers it again, Enter takes it, and the next applies it.
        const box = panel(page, 'Customer').getByRole('combobox', { name: 'Find a record' })
        await box.focus()
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        const taken = panel(page, 'Customer').getByRole('checkbox', { name: 'Muster AG' })
        check(
          'a lookup’s record taken: it stands ticked by its label, and the box is empty for the next',
          same([await taken.isChecked(), await box.inputValue()], [true, '']),
        )
        const sent = nextList(page)
        await page.keyboard.press('Enter')
        const request = await sent
        const filter = JSON.parse(request.postData() ?? '{}').filter
        const customer = filter.find((term) => term.field === 'customer')
        check(
          'a lookup’s record applied: its token is the condition in the list request’s body',
          customer?.op === 'equals' && /^k1:/.test(customer.value) ? null : `it sent ${JSON.stringify(filter)}`,
        )
        check(
          'a lookup’s record applied: the line says it by its label',
          same(await control(page, 'combobox', 'Filter').inputValue(), 'order_date >= 2000-01-01 and customer = "Muster AG"'),
        )
        // Measured once the list it asked for has answered: measured while it
        // was on its way, its rows were drawn between axe's audit and the
        // gate's reading of the cells axe left, which were then gone (CI run
        // 43355345952, Chromium at 320 px).
        await until(async () => /Filtered by [^.]*Customer\./.test(await lineOf(page)), 'the grid never said the list filtered by the customer')
      },
    ],
    [
      'A cell’s example applied (Records)',
      async (page) => {
        // From the keyboard: a data row's Amount cell, and = on it.
        const grid = records(page).getByRole('grid', { name: 'Records', exact: true })
        const amount = await grid.getByRole('columnheader', { name: /^Amount/ }).getAttribute('aria-colindex')
        const cell = dataRows(grid, page)
          .first()
          .locator(`[role="gridcell"][aria-colindex="${String(amount)}"]`)
        await cell.focus()
        const value = ((await cell.textContent()) ?? '').trim()
        const sent = nextList(page)
        await page.keyboard.press('=')
        const request = await sent
        const terms = JSON.parse(request.postData() ?? '{}').filter
        check(
          'a cell’s example: = keeps the rows with its value',
          terms.some((term) => term.field === 'amount' && term.op === 'equals') ? null : `the filter is ${JSON.stringify(terms)}`,
        )
        // Measured once the rows the list answered are drawn, every one with
        // the cell's value. The keyboard is on a cell before = and after it,
        // so the check below waits for nothing; measured while the list was
        // on its way, its rows were drawn between axe's audit and the gate's
        // reading of the cells axe left, which were then gone (the release
        // rehearsal's run 45072894046, Chromium), as the lookup's step above
        // once was.
        await request.response()
        await until(async () => {
          const amounts = await dataRows(grid, page)
            .locator(`[role="gridcell"][aria-colindex="${String(amount)}"]`)
            .allTextContents()
          return amounts.length > 0 && amounts.every((text) => text.trim() === value)
        }, `the grid never drew only the rows whose Amount is ${value}`)
        // The keyboard back on a data cell once the grid lists again, to point at the next value.
        const back = await until(
          () => page.evaluate(() => document.activeElement?.getAttribute('role') === 'gridcell'),
          'the keyboard never came back to a cell of the grid after =',
        )
          .then(() => null)
          .catch((error) => error.message)
        check('a cell’s example: the keyboard is back on a cell of the grid', back)
      },
    ],
    [
      'The headers’ filters cleared (Records)',
      async (page) => {
        // Cleared again, and the line put away, as the journeys after this one found the filter.
        await control(page, 'button', 'Clear filter').click()
        await until(
          async () => /^Rows 1–\d+(; more follow| of [\d,]+)?\.$/.test(await lineOf(page)),
          'the grid never listed the records once the filter was cleared',
        )
        check('the filters cleared: no funnel says its column is filtered', same(await funnel(page, 'Amount').getAttribute('aria-label'), 'Filter Amount'))
        const asText = control(page, 'button', 'As text')
        await asText.click()
        check('As text pressed again: the line is put away', (await control(page, 'combobox', 'Filter').count()) === 0 ? null : 'it is still shown')
      },
    ],
  ]
}
