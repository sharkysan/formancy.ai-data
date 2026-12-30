// The live demo's page in Chromium (0070): the host page's demo build under
// /data/demo/ with the `_headers` its deploy writes, the session and the
// runtime plane answered by the demo's own Worker in front of a visitor's
// own container of the demo's image -- the origin scripts/live-demo-gate.mjs
// stands up. What a visitor does, by role and accessible name: the first
// Tab on the skip link, the next on the choice of a language and the one
// after on the first person, Enter signing in,
// the menu, the orders paged and searched, an order opened with its lines
// and deliveries, a change to it saved, a new order whose customer is found
// with the typeahead, a line added to it, and the new order deleted -- a
// line goes with its order, since the order line form offers no delete of
// its own, as the generator decides (0070). Throughout: the page asks no other origin for
// anything, reports no policy violation and logs no error. axe finds nothing
// on the sign-in, where it also measured contrast and target size and left
// no contrast undecided, and finds no violation with an order open, where
// the host page's own gate decides what axe cannot behind AG Grid's layers.
// The sign-in does not scroll sideways at 320 pixels. And the reason for
// the policy's one allowance: the same page under the examples page's
// policy reports AG Grid's style elements refused. And, as another visitor
// in a Swiss German browser, that the page, the people the Worker names and
// the forms the image published are in German, and in English once they
// choose it (0244); everything else is read in English.
//
// Every element is found by its role and accessible name -- the open
// record by its region, which its heading names -- and only which element
// holds the keyboard is read from the document, as its active element,
// which the accessibility tree Playwright queries does not say.
//
// Chromium only, here and in CI's live-demo job: the three-browser gate is
// the host page's own (browser-test.mjs), which this build shares every
// component with but the sign-in. Here, where the app declares Playwright.

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { ACCESSIBILITY_TAGS } from '@formancy/conformance'
import { contentSecurityPolicy, POLICY } from '../../../../scripts/demo-headers.mjs'
import { answerTo, foreignProblem, guardRequests } from '../../../../scripts/browser-gate.mjs'
import { LIVE_POLICY } from '../../../../scripts/live-demo-headers.mjs'
import { dataRows, searchFor } from './measure.mjs'

/** A visitor's first start is the container's own start, then the menu: 4.8-11.6 s were measured on 2026-10-16 and 2026-10-17 at basic's share. */
const STARTED = { timeout: 60_000 }
const WITHIN = { timeout: 20_000 }

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/**
 * axe over the document, through Playwright's evaluate: the page's policy
 * refuses an inline script, as it should, and what Playwright evaluates is
 * not held to it -- apps/examples/scripts/browser-test.mjs says what was
 * measured of that, and why the preload stays off.
 */
async function audit(page) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(`${AXE}\n;undefined`)
  return page.evaluate(
    async (tags) => {
      const results = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, preload: false })
      const nodes = (list, id) => list.find((rule) => rule.id === id)?.nodes ?? []
      return {
        violations: results.violations.map((rule) => `${rule.id} (${String(rule.nodes.length)}): ${rule.nodes[0]?.html.slice(0, 90) ?? ''}`),
        measured: ['color-contrast', 'target-size'].filter((id) => nodes(results.passes, id).length > 0),
        undecided: nodes(results.incomplete, 'color-contrast').map((node) => node.html.slice(0, 60)),
      }
    },
    [...ACCESSIBILITY_TAGS],
  )
}

/** Records every policy violation the page reports, from before its first script. */
function hearViolations() {
  window.formancyViolations = []
  document.addEventListener('securitypolicyviolation', (event) =>
    window.formancyViolations.push(`${event.effectiveDirective} refused ${event.blockedURI || 'inline'}`),
  )
}

const violationsOf = (page) => page.evaluate(() => window.formancyViolations.splice(0))
const focusedName = (page) =>
  page.evaluate(() => `${document.activeElement?.tagName.toLowerCase() ?? 'nothing'} "${(document.activeElement?.textContent ?? '').trim().slice(0, 40)}"`)
const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const grid = (scope, name) => scope.getByRole('grid', { name, exact: true })
/** The open record's region, named by its heading: `Order 1`, `New record`, or a pattern for a key not known yet. */
const detail = (page, name) => page.getByRole('region', { name, exact: typeof name === 'string' })
const paper = (scope, form) => scope.getByRole('form', { name: `${form}, React`, exact: true })
/** A tab beside the open record (0142): the record's own, named as its heading, or a child form's, named as its section. */
const tab = (scope, name) => scope.getByRole('tab', { name, exact: true })

/** Waits until the status of `region` matches `pattern`. */
async function says(region, pattern) {
  // The grid's line: the first status with no name -- Download CSV's, before it, is named by its button (0080).
  const status = region.getByRole('status', { name: /^$/ }).first()
  await status.filter({ hasText: pattern }).waitFor(WITHIN)
}

/** Signs in as Clara from the sign-in, by the keyboard, and waits for the menu. */
async function signInAsClara(page) {
  await page.getByRole('button', { name: 'Sign in as Clara' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('navigation', { name: 'Forms' }).waitFor(STARTED)
}

/**
 * On the orders, where the page opens, shows every one, waiting for each list's first page.
 * They open on those to ship (0212) until the visitor shows another view,
 * which their browser keeps (0106): on a later visit, `again`, they open on
 * every record, as the visit before left them. `onThoseToShip` is done
 * while those to ship are shown.
 */
async function openOrders(page, { again = false, onThoseToShip = async () => {} } = {}) {
  // Where Clara arrives (0234). By its attributes and not its role: in a window this narrow the forms are folded away once one is open.
  await page
    .locator('a[data-form="order"][aria-current="page"]')
    .first()
    .waitFor({ state: 'attached', ...WITHIN })
  const views = records(page).getByRole('toolbar', { name: 'Views', exact: true })
  const every = views.getByRole('button', { name: 'All records', exact: true })
  if (!again) {
    await says(records(page), /^Rows 1–\d+\. Filtered by Status\.$/)
    await views.getByRole('button', { name: 'To ship', exact: true, pressed: true }).waitFor(WITHIN)
    await onThoseToShip()
    await every.click()
  }
  await says(records(page), /^Rows 1–50 of \d+\.$/)
  await views.getByRole('button', { name: 'All records', exact: true, pressed: true }).waitFor(WITHIN)
}

/** The order that has waited longest, opened: the next step of its status asks before it is taken (0213), and is kept as it is. Null, or what it said. */
async function asksBeforeShipping(page) {
  await grid(records(page), 'Records').getByRole('gridcell').first().click()
  const order = paper(detail(page, /^Order \d+$/), 'Order')
  await order.getByRole('button', { name: 'Mark as shipped', exact: true }).click()
  const question = order.getByRole('region', { name: /Mark as shipped\?$/ })
  await question.getByRole('button', { name: 'Keep it', exact: true }).click(WITHIN)
  await question.waitFor({ state: 'detached', ...WITHIN })
  const status = await order.getByRole('combobox', { name: 'Status' }).inputValue()
  return status === 'placed' ? null : `kept, its status says ${status}`
}

/**
 * The page as a visitor of Switzerland's first meets it (0244): theirs is a
 * browser of its own, with a server of its own, so nothing the pass before
 * kept decides what they read. `address` is the demo's.
 */
async function germanPass({ browser, address, check, timed }) {
  // Wide enough that the forms stand beside the page: narrower, they are folded away once one is open.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-CH' })
  const page = await context.newPage()
  await page.goto(address)
  const clara = page.getByRole('button', { name: 'Als Clara anmelden', exact: true })
  await clara.waitFor(WITHIN)
  const person = await page
    .getByRole('listitem')
    .filter({ has: clara })
    .getByText(/^Auftragsbearbeitung bei Mandant 1: /)
    .count()
  const lang = () => page.evaluate(() => document.documentElement.lang)
  check(
    'in a Swiss German browser the sign-in is in German, and says so, the people’s sentences with it',
    (await lang()) === 'de' && person === 1 ? null : `its lang is ${await lang()}, and ${String(person)} sentence says what Clara may do`,
  )
  await timed('Browser: a press on Als Clara anmelden, to the menu of forms', async () => {
    await clara.click()
    await page.getByRole('navigation', { name: 'Formulare', exact: true }).waitFor(STARTED)
  })
  // Each found or the pass ends, naming what it waited for.
  await page.getByRole('navigation', { name: 'Formulare', exact: true }).getByRole('link', { name: 'Auftrag', exact: true }).first().waitFor(WITHIN)
  await page.getByRole('grid', { name: 'Datensätze', exact: true }).getByRole('columnheader', { name: 'Auftragsdatum' }).first().waitFor(WITHIN)
  check('the menu has Auftrag, and its list is headed Auftragsdatum', null)
  await page.getByRole('combobox', { name: 'Sprache / Language', exact: true }).selectOption('en')
  await page.getByRole('navigation', { name: 'Forms', exact: true }).getByRole('link', { name: 'Order', exact: true }).first().waitFor(WITHIN)
  await grid(records(page), 'Records').getByRole('columnheader', { name: 'Order date' }).first().waitFor(WITHIN)
  check('English chosen, the page and its forms are in English', (await lang()) === 'en' ? null : `its lang is ${await lang()}`)
  await context.close()
}

/**
 * The pass: `origin` is the gate's, `prefix` the demo's path. Each check's
 * verdict goes to `check(name, problem)`, null when it held; `timed(name,
 * work)` keeps how long a step took.
 */
export async function demoPass({ origin, prefix, check, timed }) {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  const errors = []
  try {
    // The page speaks the browser's language (0241), and this pass reads English.
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' })
    const page = await context.newPage()
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(error.message))
    // What answered with an error, by path and the answer's own words: a
    // console line says only the status.
    page.on('response', async (response) => {
      if (response.status() < 400) return
      const body = await response.text().catch(() => '')
      errors.push(`${response.request().method()} ${new URL(response.url()).pathname} answered ${String(response.status())} ${body.slice(0, 200)}`)
    })
    await page.addInitScript(hearViolations)
    const guard = await guardRequests(page, { origins: [origin] })
    const address = `${origin}${prefix}/`

    const response = await page.goto(address)
    check(
      'the page is sent with the live policy',
      response?.headers()['content-security-policy'] === contentSecurityPolicy(LIVE_POLICY)
        ? null
        : `it said ${String(response?.headers()['content-security-policy'])}`,
    )
    await page.getByRole('button', { name: 'Sign in as Clara' }).waitFor(WITHIN)

    // The keyboard path a visitor starts on, and the sign-in as everyone reads it.
    await page.keyboard.press('Tab')
    const skip = await focusedName(page)
    await page.keyboard.press('Tab')
    const language = await focusedName(page)
    await page.keyboard.press('Tab')
    const next = await focusedName(page)
    check(
      'the first Tab is on the skip link, the next on the language and the one after on the first person',
      skip === 'a "Skip to the workspace"' && language === 'select "EnglishDeutsch"' && next === 'button "Sign in as Clara"'
        ? null
        : `${skip}, then ${language}, then ${next}`,
    )
    const signIn = await audit(page)
    check(
      'axe finds nothing on the sign-in, and measured contrast and target size there',
      signIn.violations.length === 0 && signIn.measured.length === 2 && signIn.undecided.length === 0 ? null : JSON.stringify(signIn),
    )
    // Two of the five were below the fold in a card as narrow as a form with one box (0248).
    await page.setViewportSize({ width: 1280, height: 800 })
    const below = await page
      .getByRole('list', { name: 'People' })
      .getByRole('button')
      .evaluateAll((buttons) => buttons.filter((button) => button.getBoundingClientRect().bottom > window.innerHeight).map((button) => button.textContent))
    check('everyone a visitor may be is in sight on a laptop', below.length === 0 ? null : `below the window: ${below.join(', ')}`)
    await page.setViewportSize({ width: 320, height: 800 })
    const sideways = await page.evaluate(() => document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth)
    check('the sign-in does not scroll sideways at 320 pixels', sideways <= 0 ? null : `it scrolls ${String(sideways)} px`)
    await page.setViewportSize({ width: 1280, height: 900 })

    // Enter on the first person starts the visitor's own server.
    await timed('Browser: Enter on Sign in as Clara, to the menu of forms', () => signInAsClara(page))
    // Clara's work and not a list of forms to choose it from (0234), the keyboard on its title, which is there before the form is.
    check(
      'signed in, the keyboard is on Order, the form Clara opens the page for',
      /^h2 "Order/.test(await focusedName(page)) ? null : `it is on ${await focusedName(page)}`,
    )

    // Under 80rem the forms are a band over the page. The room their foot keeps for the demo's own lines beside a wide page
    // was left there too: 184 pixels of nothing between Sign out and the page, on every phone (0231).
    await page.setViewportSize({ width: 1024, height: 768 })
    const between = await page.evaluate(() => {
      const [out, main] = ['.forms-foot', '#host-main'].map((part) => document.querySelector(part)?.getBoundingClientRect())
      return Math.round((main?.top ?? Number.NaN) - (out?.bottom ?? Number.NaN))
    })
    check('in a narrow window nothing stands empty between the forms and the page', between <= 32 ? null : `${String(between)} pixels do`)
    await page.setViewportSize({ width: 1280, height: 900 })

    // The orders to ship, the first of them asked about; then every order, paged and searched.
    await openOrders(page, {
      onThoseToShip: async () => check('an order to ship offers Mark as shipped, which asks first', await asksBeforeShipping(page)),
    })
    await records(page).getByRole('button', { name: 'Next page' }).click()
    await says(records(page), /^Rows 51–100 of \d+\.$/)
    // Any page is a number and Enter away, and the last a press (0237): both past what the grid has been shown.
    const pages = records(page).getByRole('group', { name: 'Pages' })
    await pages.getByRole('textbox', { name: 'Page' }).fill('5')
    await page.keyboard.press('Enter')
    await says(records(page), /^Rows 201–250 of \d+\.$/)
    await pages.getByRole('button', { name: 'Last page' }).click()
    await says(records(page), /^Rows (\d+)–(\d+) of \2\.$/)
    await searchFor(page, 'dock')
    await says(records(page), /^Rows 1–\d+\.$/)
    // Data rows alone: the header's row is not an order.
    const found = await dataRows(grid(records(page), 'Records'), page).count()
    check('a search narrows the orders to one page', found >= 1 && found <= 50 ? null : `the grid has ${String(found)} rows`)
    await searchFor(page, '')
    await says(records(page), /^Rows 1–50 of \d+\.$/)

    // An order, its lines and deliveries in the linked grids, and a change saved.
    await grid(records(page), 'Records').getByRole('gridcell', { name: '1', exact: true }).first().click()
    const first = detail(page, 'Order 1')
    await first.getByRole('heading', { level: 3, name: 'Order 1' }).waitFor(WITHIN)
    // Its lines and deliveries are tabs beside it, each section drawn once its
    // tab is shown (0142): axe reads only the panel shown, so each tab is read,
    // the order's own form first.
    await paper(first, 'Order').getByRole('textbox', { name: 'Notes' }).waitFor(WITHIN)
    const open = await audit(page)
    check('axe finds no violation with an order open', open.violations.length === 0 ? null : open.violations.join('; '))
    await tab(first, 'Order line').click()
    const lines = first.getByRole('region', { name: 'Order line', exact: true })
    await says(lines, /^Order line rows 1–\d+\.$/)
    const lineRows = await dataRows(grid(lines, 'Order line'), page).count()
    check('an order opens with its lines in the linked grid', lineRows > 0 ? null : 'its lines grid has no row')
    const onLines = await audit(page)
    check("axe finds no violation on an open order's lines", onLines.violations.length === 0 ? null : onLines.violations.join('; '))
    await tab(first, 'Delivery').click()
    await says(first.getByRole('region', { name: 'Delivery', exact: true }), /^Delivery rows 1–\d+\.$/)
    const onDeliveries = await audit(page)
    check("axe finds no violation on an open order's deliveries", onDeliveries.violations.length === 0 ? null : onDeliveries.violations.join('; '))
    await tab(first, 'Order 1').click()
    const note = `Changed in the browser at ${new Date().toISOString()}`
    await paper(first, 'Order').getByRole('textbox', { name: 'Notes' }).fill(note)
    await paper(first, 'Order').getByRole('button', { name: 'Save' }).click()
    // The form's line, not the grid, says the save stored: the open row
    // draws the form's draft (0179), so it shows the note before Save is
    // pressed, and New record pressed while the save is out is asked about.
    await first
      .getByRole('status')
      .filter({ hasText: /^Saved\.$/ })
      .waitFor(WITHIN)
    await grid(records(page), 'Records').getByRole('gridcell', { name: note }).waitFor(WITHIN)
    check('a change to the order is saved, and the records grid shows it', null)

    // A new order: its customer found with the typeahead, a line added, and
    // the order deleted with its line.
    await records(page).getByRole('button', { name: 'New record' }).click()
    const fresh = detail(page, 'New record')
    await fresh.getByRole('heading', { level: 3, name: 'New record' }).waitFor(WITHIN)
    const customer = paper(fresh, 'Order').getByRole('combobox', { name: 'Customer*' })
    await customer.click()
    await customer.pressSequentially('Kunz', { delay: 60 })
    // The typeahead's own list, by its name: the order's Status is a select of
    // the values its check lists (0152), whose options are options too.
    const suggestions = paper(fresh, 'Order').getByRole('listbox', { name: 'Customer suggestions' })
    const option = suggestions.getByRole('option').filter({ hasText: 'Kunz' }).first()
    await option.waitFor(WITHIN)
    const offered = await suggestions.getByRole('option').allTextContents()
    check(
      'the customer typeahead offers what the visitor typed',
      offered.length > 0 && offered.every((text) => text.includes('Kunz')) ? null : `it offered ${JSON.stringify(offered.slice(0, 4))}`,
    )
    await option.click()
    await paper(fresh, 'Order').getByRole('textbox', { name: 'Order date*' }).fill('2026-10-17')
    await paper(fresh, 'Order').getByRole('combobox', { name: 'Status' }).selectOption('placed')
    await paper(fresh, 'Order').getByRole('textbox', { name: 'Amount*' }).fill('13')
    await paper(fresh, 'Order').getByRole('button', { name: 'Save' }).click()
    const made = detail(page, /^Order \d+$/)
    const created = made.getByRole('heading', { level: 3, name: /^Order \d+$/ })
    await created.waitFor(WITHIN)
    const key = ((await created.textContent()) ?? '').replace(/^Order\s*/, '').trim()
    check('the new order is created', /^\d+$/.test(key) && key !== '1' ? null : `the detail says ${key}`)
    // Created, it is another record, which opens on its own tab.
    await tab(made, 'Order line').click()
    const madeLines = made.getByRole('region', { name: 'Order line', exact: true })
    await madeLines.getByRole('button', { name: 'New Order line' }).click()
    const linePaper = madeLines.getByRole('form', { name: 'New Order line, React', exact: true })
    await linePaper.waitFor(WITHIN)
    await linePaper.getByRole('textbox', { name: 'Line no*' }).fill('1')
    await linePaper.getByRole('textbox', { name: 'Quantity*' }).fill('4')
    await linePaper.getByRole('textbox', { name: 'Unit price*' }).fill('3.25')
    await linePaper.getByRole('button', { name: 'Save' }).click()
    await says(madeLines, /^Order line rows 1–1\.$/)
    check('a line is added to the new order, in its linked grid', null)
    await made.getByRole('button', { name: 'Delete record' }).click()
    await page.getByRole('button', { name: 'Delete it' }).click()
    await grid(records(page), 'Records')
      .getByRole('button', { name: `Delete Order ${key}` })
      .waitFor({ state: 'detached', ...WITHIN })
    // That its line went with it is the API journey's to show, which reads
    // the line after the delete (scripts/live-demo-gate/journey.mjs): a
    // visitor's page has no way to ask for a line it no longer lists.
    check('the new order is deleted, by Delete record and Delete it, and leaves the records', null)

    check('the page asked no other origin for anything', foreignProblem(guard.foreign()))
    check('the page reported no policy violation', (await violationsOf(page)).join('; ') || null)
    check('the page logged no error', errors.splice(0).join('; ') || null)

    // The one allowance, watched being needed: the page under the examples
    // page's policy, signed in again on the same server, its grid drawn.
    await page.route(address, async (route) => {
      const original = await answerTo(route)
      await route.fulfill({ response: original, headers: { ...original.headers(), 'content-security-policy': contentSecurityPolicy(POLICY) } })
    })
    await page.goto(address)
    await signInAsClara(page)
    await openOrders(page, { again: true })
    const refused = await violationsOf(page)
    check(
      "under the examples page's policy, AG Grid's style elements are refused",
      refused.some((violation) => violation.startsWith('style-src-elem refused inline')) ? null : `the page reported ${JSON.stringify(refused)}`,
    )
    errors.splice(0)

    await germanPass({ browser, address, check, timed })
  } finally {
    await browser.close()
  }
}
