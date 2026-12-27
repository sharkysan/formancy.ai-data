// A form's list views in the browser (0105, 0196), on the workspace the
// filter's states left: every record, no condition. The order form offers
// two views and opens on neither (plane.mjs). Its views are a row of
// buttons, a toolbar named Views, one Tab stop between Search and Filter,
// on the button pressed, Columns after it (0106); the Left and Right
// arrows, Home and End move the keyboard along the row and send nothing and
// change nothing; Enter on a view then asks for exactly one first page,
// with the view's filter and its sort in the request's body and nothing of
// it in the address, the keyboard staying on its button and the headers
// showing its two sorted columns; a header the person sorts by presses
// "Your own filter and sort", in one request, Tab from Search lands there,
// and arrows off it and back, and Enter on it, keep that sort and send
// nothing; that sort kept as the person's own view and removed again
// (0126), each said on the views' line, the keyboard on the button pressed
// after each, and the row wrapping at 320 pixels with nothing past either
// edge; and "All records", clicked, asks one first page with neither. Each
// state is measured by the gate's `measured` on the way: the buttons'
// colours and target sizes, the sorted headers' text decided on the pixels,
// and no sideways scroll, down to 320 px.
//
// The keys are pressed as a person presses them: the row's arrows are the
// page's own, not a browser's control.

import { FORM, ORDER_VIEWS } from './plane.mjs'
import { focusedOn, until } from './measure.mjs'

const LISTS = `/v1/forms/${FORM}/records/list`
const OWN = 'Your own filter and sort'
const [PLACED, NOTED] = ORDER_VIEWS
const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
/** The grid's own line: the section's first status with no name. */
const lineOf = async (page) => (await records(page).getByRole('status', { name: /^$/ }).first().textContent()) ?? ''
const toolbar = (page) => records(page).getByRole('toolbar', { name: 'Views', exact: true })
/** The row's button named `name`. */
const view = (page, name) => toolbar(page).getByRole('button', { name, exact: true })
/** A header's sort, as its aria-sort says it; null for a column that is not sorted. A sorted header's name holds its sort's number too, so it is found by how it starts. */
const sortOf = async (page, label) => {
  const sort = await page
    .getByRole('grid', { name: 'Records', exact: true })
    .getByRole('columnheader', { name: new RegExp(`^${label}`) })
    .getAttribute('aria-sort')
  return sort === 'none' ? null : sort
}

/** Null when `got` is `want`, otherwise both. */
const same = (got, want) => (JSON.stringify(got) === JSON.stringify(want) ? null : `it is ${JSON.stringify(got)}, not ${JSON.stringify(want)}`)

/** The row's buttons by name, in its order, and the one pressed. */
async function choices(page) {
  return {
    offered: await toolbar(page).getByRole('button').allTextContents(),
    shown: await toolbar(page).getByRole('button', { pressed: true }).textContent(),
  }
}

const isList = (request) => request.method() === 'POST' && new URL(request.url()).pathname === LISTS

/**
 * The bodies of the list requests the page sends while `act` runs, until
 * one has been answered and the grid's line matches `line`, and two frames
 * more, by when a second request would have been sent.
 */
async function listsWhile(page, act, line) {
  const bodies = []
  let answers = 0
  const heard = (request) => {
    if (isList(request)) bodies.push(JSON.parse(request.postData() ?? '{}'))
  }
  const answered = (response) => {
    if (isList(response.request())) answers += 1
  }
  page.on('request', heard)
  page.on('response', answered)
  try {
    await act()
    await until(async () => answers > 0 && line.test(await lineOf(page)), `the grid never answered with a line like ${String(line)}`)
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  } finally {
    page.off('request', heard)
    page.off('response', answered)
  }
  return bodies.map(({ filter, sort, after }) => ({ filter, sort, after }))
}

/**
 * How many list requests the page sends while `act` runs and a quarter of
 * a second after, two frames included. With a choice applied on its
 * change, as the picker first did, put back, the requests it sent were
 * heard within that: in Chromium at 320 pixels on this machine, on
 * 2026-10-28, the one run made, not a measured bound.
 */
async function listsSentWhile(page, act) {
  let count = 0
  const heard = (request) => {
    if (isList(request)) count += 1
  }
  page.on('request', heard)
  try {
    await act()
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.waitForTimeout(250)
  } finally {
    page.off('request', heard)
  }
  return count
}

/** Press each of `keys` in turn on what has the keyboard. */
async function press(page, keys) {
  for (const key of keys) await page.keyboard.press(key)
}

/**
 * Where the row drew its buttons: how many lines they take, and which pass
 * either edge of the window. A button starts a line when its top is at or
 * under the bottom of the line before, so buttons of two heights side by
 * side are one line.
 */
async function rowDrawn(page) {
  const boxes = (await Promise.all((await toolbar(page).getByRole('button').all()).map((button) => button.boundingBox()))).filter((box) => box !== null)
  const edge = await page.evaluate(() => document.documentElement.clientWidth)
  let lines = 0
  let bottom = -Infinity
  for (const box of [...boxes].sort((a, b) => a.y - b.y)) {
    if (box.y >= bottom - 1) {
      lines += 1
      bottom = box.y + box.height
    } else bottom = Math.max(bottom, box.y + box.height)
  }
  const past = boxes.filter((box) => box.x < 0 || box.x + box.width > edge).length
  return { lines, past }
}

/** The states, in order. */
export function viewJourney(_plane, { check }) {
  return [
    [
      'Views offered (Records)',
      async (page) => {
        // From Search, as the filter's states left it: the next Tab is the view pressed, then Columns, then the filter's As text.
        await records(page).getByRole('textbox', { name: 'Search', exact: true }).focus()
        await page.keyboard.press('Tab')
        check('Tab from Search reaches the view pressed', await focusedOn(page, view(page, 'All records')))
        await page.keyboard.press('Tab')
        check('the next Tab Columns', await focusedOn(page, records(page).getByRole('button', { name: 'Columns', exact: true })))
        await page.keyboard.press('Tab')
        check('and the next Tab the filter’s As text', await focusedOn(page, records(page).getByRole('button', { name: 'As text', exact: true })))
        check(
          'views offered: every view, and the grid on every record',
          same(await choices(page), { offered: ['All records', PLACED.name, NOTED.name], shown: 'All records' }),
        )
      },
    ],
    [
      'The arrows along the views (Records)',
      async (page) => {
        const before = await lineOf(page)
        const sent = await listsSentWhile(page, async () => {
          await view(page, 'All records').focus()
          await press(page, ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End'])
        })
        check('the arrows along the views: nothing is sent', sent === 0 ? null : `${String(sent)} list requests were sent`)
        check('the arrows along the views: the grid lists what it listed', same(await lineOf(page), before))
        check('the arrows along the views: no header sorted', same([await sortOf(page, 'Amount'), await sortOf(page, 'Id')], [null, null]))
        check('the arrows along the views: the keyboard on the last view', await focusedOn(page, view(page, NOTED.name)))
        check('the arrows along the views: every record still the one pressed', same((await choices(page)).shown, 'All records'))
      },
    ],
    [
      'A view shown (Records)',
      async (page) => {
        const before = page.url()
        // The keyboard back on the view the arrows reached, which measuring the state before took off it, and Enter.
        const sent = await listsWhile(
          page,
          async () => {
            await view(page, NOTED.name).focus()
            await page.keyboard.press('Enter')
          },
          /^Rows 1–\d+(; more follow| of [\d,]+)?\. Filtered by Notes\.$/,
        )
        check('a view shown: one first page, with its filter and its sort', same(sent, [{ filter: NOTED.filter, sort: NOTED.sort, after: null }]))
        check('a view shown: the headers show its two columns', same([await sortOf(page, 'Amount'), await sortOf(page, 'Id')], ['descending', 'ascending']))
        check('a view shown: its button is the one pressed', same((await choices(page)).shown, NOTED.name))
        check('a view shown: the keyboard stays on its button', await focusedOn(page, view(page, NOTED.name)))
        check('a view shown: nothing of it is in the address', page.url() === before ? null : `the address became ${page.url()}`)
      },
    ],
    [
      'A sort of your own (Records)',
      async (page) => {
        const header = page.getByRole('grid', { name: 'Records', exact: true }).getByRole('columnheader', { name: /^Order date/ })
        const sent = await listsWhile(
          page,
          async () => {
            await header.focus()
            await page.keyboard.press('Enter')
          },
          /^Rows 1–\d+(; more follow| of [\d,]+)?\. Filtered by Notes\.$/,
        )
        check(
          'a sort of your own: one first page, in the view’s filter and the header’s sort',
          same(sent, [{ filter: NOTED.filter, sort: [{ field: 'order_date', direction: 'asc' }], after: null }]),
        )
        check('a sort of your own: the Order date header says it sorts ascending', same(await sortOf(page, 'Order date'), 'ascending'))
        check('a sort of your own: the views say so', same(await choices(page), { offered: ['All records', PLACED.name, NOTED.name, OWN], shown: OWN }))
        check('a sort of your own: the view’s columns no longer sorted', same([await sortOf(page, 'Amount'), await sortOf(page, 'Id')], [null, null]))
        // The row's Tab stop is the button pressed now, not the view the keyboard pressed.
        await records(page).getByRole('textbox', { name: 'Search', exact: true }).focus()
        await page.keyboard.press('Tab')
        check('a sort of your own: Tab from Search reaches it', await focusedOn(page, view(page, OWN)))
        // Off it by the arrows and back, then Enter on it: nothing sent, the sort kept.
        const stepped = await listsSentWhile(page, () => press(page, ['ArrowLeft', 'ArrowRight', 'Enter']))
        check('a sort of your own: arrows off it and back, and Enter on it, send nothing', stepped === 0 ? null : `${String(stepped)} list requests were sent`)
        check('a sort of your own: and keeps it', same([await sortOf(page, 'Order date'), (await choices(page)).shown], ['ascending', OWN]))
      },
    ],
    [
      'A view of your own saved (Records)',
      async (page) => {
        // The sort of their own kept as their view (0126), by the keyboard: named, then Enter on Save as view.
        await records(page).getByRole('textbox', { name: 'Name of your view', exact: true }).fill('By date')
        await records(page).getByRole('button', { name: 'Save as view', exact: true }).focus()
        await page.keyboard.press('Enter')
        const said = records(page).getByRole('status', { name: 'Your views', exact: true })
        await until(async () => (await said.textContent()) === 'Saved your view “By date”.', 'the views never said the view was saved')
        // Each button's text, "Your view" included, which is heard and not seen: what its name says.
        check(
          'a view of your own saved: the views press it as yours',
          same(await choices(page), { offered: ['All records', PLACED.name, NOTED.name, 'Your view By date'], shown: 'Your view By date' }),
        )
        check('a view of your own saved: the keyboard is on its button', await focusedOn(page, view(page, 'Your view By date')))
        // Four buttons, one the person's: more than a phone's line holds (0196).
        if (page.viewportSize()?.width === 320) {
          const drawn = await rowDrawn(page)
          check(
            'the views wrap at 320 pixels, nothing past either edge',
            drawn.lines > 1 && drawn.past === 0 ? null : `${String(drawn.lines)} lines, ${String(drawn.past)} buttons past an edge`,
          )
        }
      },
    ],
    [
      'A view of your own removed (Records)',
      async (page) => {
        await records(page).getByRole('button', { name: 'Remove your view', exact: true }).focus()
        await page.keyboard.press('Enter')
        const said = records(page).getByRole('status', { name: 'Your views', exact: true })
        await until(async () => (await said.textContent()) === 'Removed your view “By date”.', 'the views never said the view was removed')
        check(
          'a view of your own removed: the sort is yours again',
          same(await choices(page), { offered: ['All records', PLACED.name, NOTED.name, OWN], shown: OWN }),
        )
        check('a view of your own removed: the keyboard is on “Your own filter and sort”', await focusedOn(page, view(page, OWN)))
      },
    ],
    [
      'All records again (Records)',
      async (page) => {
        const sent = await listsWhile(page, () => view(page, 'All records').click(), /^Rows 1–\d+(; more follow| of [\d,]+)?\.$/)
        check('all records: one first page, with neither a filter nor a sort', same(sent, [{ filter: [], sort: [], after: null }]))
        check('all records: no header sorted', same(await sortOf(page, 'Order date'), null))
        check(
          'all records: its button pressed, and no filter of your own offered',
          same(await choices(page), { offered: ['All records', PLACED.name, NOTED.name], shown: 'All records' }),
        )
      },
    ],
  ]
}
