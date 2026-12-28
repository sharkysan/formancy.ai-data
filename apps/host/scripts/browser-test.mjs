// What jsdom cannot see on the host page, measured in the browser it is given.
//
// The studio's gate (apps/studio/scripts/browser-test.mjs), applied to the
// host page as CLAUDE.md asks of every UI here. The suites in src/ run in
// jsdom, which applies no CSS, resolves no media queries and performs no
// layout, so these claims could only be checked by hand:
//
//   - nothing scrolls sideways and nothing is past either edge, in every
//     state a person reaches, down to a 320px phone -- except what is inside
//     a grid's well, whose own scroller shows columns past it, while the
//     well itself stays inside the window (0047);
//   - the keyboard path: the first Tab reaches the skip link, on screen, and
//     the next the host token; signed in, the keyboard is on Forms, and on a
//     form's heading once one is chosen; Enter on a row puts it on the
//     record, Tab into a grid lands on the open row and the next Tab leaves
//     the grid in one stop, End reaches the last column in view; the unsaved
//     notice takes the keyboard and Keep editing gives it back; a layout
//     change leaves it on its radio, and Back to the records puts it on the
//     open row; Enter on the skip link puts it on main and changes neither
//     the address nor the history, and the next Tab reaches main's first
//     control; after a stale save it is on the notice, after a refused
//     selection in the error summary, after a save whose answer was lost on
//     the "It may have been saved" notice (0031), after "Enter it again
//     anyway" on "Allow saving it again", and after a save that worked still
//     on Save; and in an order line opened alone, Tab into the React paper
//     lands on its Order, a native select, which ArrowDown moves from
//     nothing to its first order (0066);
//   - a customer list that goes on (0085): signed in again as tenant 3's clerk, whose customers are
//     one lookup page and ten more, Tab reaches each renderer's Customer and Down opens one page
//     with the renderer's sentence that there are more under it, the keyboard still on the box, and
//     the paper passes axe -- colour contrast and target size among it -- while the list is open
//     and saying so, with nothing past either edge at any width;
//   - the grids' colours, which axe cannot decide behind AG Grid's painted
//     layers: a header's and a cell's text against what the browser painted
//     there, the focused cell's teal border at 3:1 on the open row and on
//     another, and the open row's bar against its tint (UX-SPEC F1);
//   - a create whose answer the network lost after the server stored it,
//     measured at the socket through a TCP hop between the browser and the
//     server: it went out on the connection 0058's FACTS.postConnection says
//     of this browser -- Chromium and Firefox on an idle kept-alive one where
//     one stood idle, WebKit on a new one -- and was sent again on its own,
//     below the page, as often as FACTS.resendsLostPost says for that
//     connection -- Chromium and Firefox on a connection they reused, WebKit
//     never -- and one order is stored, the server answering a second
//     sending with the first one's answer (0031); the page then says what
//     was created, or, where nothing was sent again, that it may have been
//     saved, with the keyboard on that; and the run fails unless one of its
//     passes reached the row of the connection the browser takes when it
//     can choose, which for Chromium and Firefox is the resend;
//   - the browser names itself and its platform to AG Grid as
//     FACTS.claimsSafari and claimsMacOs say, which decide the code paths
//     the grids take: Playwright's Linux WebKit names itself Safari on a
//     Mac, and its platform Linux;
//   - after a focus scrolls the window or a scroller, the page says the new
//     scroll in the task that focused, as FACTS.reportsFocusScroll says of
//     this browser: Chromium and Firefox do, WebKit only at its next
//     rendering update, which the workspace waits for between the keys
//     that scroll the Records grid, so that Home leaves it at its first
//     column, which is checked;
//   - a delete (0053): a row's Delete reached by the arrow keys as a real
//     button named for its record, from which Tab leaves the grid in one
//     stop; the confirmation under the grid that asked, or under the
//     record's header, taking the keyboard, Keep it the next Tab, Escape
//     giving the keyboard back; its frame against the glass at 3:1 or
//     more, and its two answers one under the other on a phone; "Not
//     deleted", a record the delete could not find, "It may have been
//     deleted" before and after its check, and the keyboard on the Records
//     heading once the record is gone, the grid saying so;
//   - Download CSV (0080), the Records' and an order's lines': while the
//     file is made the button is aria-disabled, the keyboard on it, and a
//     press sends nothing; then the browser saves <form id>.csv, every byte
//     the server's, no anchor left behind; a refusal is on the button's line;
//   - a grid's filter (0104, 0205): a funnel in a column's header, or
//     Alt+Down on it in every browser, opens the column's panel with the
//     keyboard in it, sorting nothing, inside the window at every width with
//     nothing drawn over it; Enter applies its condition, the keyboard back
//     on the header and the funnel saying it is filtered; the grid then says
//     so too and the condition is a chip, whose request carries it in the
//     body and its words in no URL; what a panel cannot read is said in it,
//     on the box it is about, and Escape gives it up; `/` shows the filter
//     line and goes to it; a value the server refuses is its sentence on
//     the grid's line, the value still in the filter line and no Ask again;
//     Clear filter puts the keyboard on its Undo; the line completes the
//     field begun in a listbox over the grid and applies what it reads with
//     Enter, in the body and in no URL, and a chip removed gives the keyboard
//     to its Undo; a day is set in the browser's own date control; a
//     lookup's panel offers the records its search finds inside it and
//     applies the one picked by its token, said by its label (0135); and =
//     on a cell keeps its value, the keyboard back on a cell after (0133);
//   - a form's list views (0105, 0196): a row of buttons, one Tab stop
//     between Search and the filter on the button pressed; the Left and Right
//     arrows, Home and End move along it and send nothing; Enter on a view
//     asks for exactly one first page, its filter and its sort in the body
//     and nothing of it in the address, the keyboard staying on its button
//     and the headers showing both its sorted columns; a header sorted by
//     the person presses "Your own filter and sort", in one request, and
//     arrows off it and back keep it; a view of the person's own saved and
//     removed with the keyboard on the button pressed after each, the row
//     wrapping at 320 px with nothing past either edge; and "All records"
//     one first page with neither;
//   - an order's lines saved with it (0155): their tab beside a saved order
//     measured as every state is, at every width; Add from the keyboard
//     putting it in the new line's first field, Done giving it back to the
//     line's row, Go to Save putting it on the order's Save, and Enter there
//     saving the order with its line; no rule of host.css selecting
//     anything on a line's paper in either renderer; and a new order saved
//     with its line whose answer the hop drops after the server stored it,
//     sent again by the browser or not as 0058's table says of a lost POST
//     on the connection it took: one order stored with its one line, and
//     the page saying it was created, or that it may have been saved with
//     the keyboard on that;
//   - an action over the open record (0162): its dialog on its own paper,
//     with no rule of host.css selecting anything on it; its confirmation
//     taking the keyboard, Keep it the next Tab, Escape giving the keyboard
//     back to the action's button, its frame against the glass at 3:1 or
//     more and its two answers one under the other on a phone; Enter on Run
//     it from the keyboard, the keyboard then on what the server did and
//     the order closed in the database; and "Not run" in the deployment's
//     words, said as its own;
//   - a record's next step beside its state (0213): its button in each
//     paper; a double press on it asking and taking nothing; its question
//     taking the keyboard, Keep it the next Tab; the step taken from the
//     keyboard with a note typed, both in the database after one save; and
//     one with a way back (0220) taken once by a double press, and back, the
//     form then offering what the state its order is in does;
//   - an action over the records chosen (0166): on the action order, the
//     Records grid's column of boxes first and the bar above it, measured
//     with a record chosen; a row's box reached by the arrow keys, a real
//     checkbox named for its record, Space on it ticking it and opening
//     nothing, Space on a field's cell still opening the record, and Tab
//     from the box leaving the grid in one stop; and close-all run from the
//     bar through its dialog and its confirmation, Keep it the next Tab and
//     Enter on Run it from the keyboard, the keyboard then on what the
//     server did, the order chosen closed in the database and the other not;
//     Change the chosen… (0176) over two more, one changed beside the page,
//     its fields' region with the next Tab on the first field's box, Note
//     ticked and drawn on paper, Continue's confirmation with Keep them the
//     next Tab, and Enter on Change them from the keyboard, the keyboard
//     then on what the server answered, one order's note changed in the
//     database and the other still chosen;
//     and Delete the chosen… (0174) over two more, one changed beside the
//     page, its confirmation in place with Keep them the next Tab, and Enter
//     on Delete them from the keyboard, the keyboard then on what the server
//     answered, one order deleted in the database and the other still chosen;
//   - the open record edited in its row (0179): F2 on its cell puts the
//     keyboard in an editor of the page's own inside the grid's well, named
//     for its field and record, which axe passes while it is open;
//     Shift+Tab and Tab move it among the row's editable cells, past the
//     one the record's form edits; Enter saves the row with the keyboard
//     on its cell, the last save's line saying so and the database holding it; Escape
//     gives the cell's edit up; and a stale save says Not saved in the
//     row's first cell and on the line that its changes are kept, the
//     keyboard still on the cell, axe passing the page with that mark
//     drawn and its contrast decided;
//   - a save taken back (0217): its line in the window, moving nothing under
//     the pointer on Save, and a double press on Save taking nothing back;
//     Undo one Tab from Save or the list, a second press on it doing nothing;
//     the order as it was in the database, the keyboard on the line; and
//     Ctrl+Z on Save the same;
//   - a lookup edited in its cell (0181): F2 on the open row's Customer,
//     and on the new record's row's, puts the keyboard in a combobox inside
//     the well, ArrowDown opens its list with the keyboard still in the
//     box, and the active option is drawn where a person sees it -- inside
//     the window, nothing over it, the page scrolling nothing sideways --
//     at every width; axe passes the page with the list open and its
//     contrast decided; Enter takes another customer than the one the
//     cell holds into the box, and Escape gives the cell up with the
//     keyboard back on it and the customer it held shown;
//   - a grid's Columns (0106): Enter on Columns opens its panel and keeps
//     the keyboard there, the next Tab on the first column's Show; Space on
//     a Show hides its column and asks the server nothing, and a column
//     shown again is sized to the rows shown then, a value longer than any
//     it held when the page was sized whole; Enter on a move moves its
//     column, the headers following, and keeps the keyboard on the button
//     pressed, at the top too, where it does nothing; the row's Delete stays
//     the last header; and Reset columns puts the form's order back with
//     the keyboard on it;
//   - a column's width (0151): a click and a double click on a header's
//     edge keep nothing; a pointer's drag on it widens its column by as
//     much as it moved, and a reload opens it at that width; a header of
//     several words dragged far stops at a floor where each of its words is
//     drawn whole on one line; Wider in Columns, from the keyboard, makes a
//     column wider than a phone's window, saying how wide, with nothing past
//     either edge at 320 px, and Fit gives it back to its content, saying
//     so, and sizes a column nobody set to a longer value a search listed;
//   - a form's records created from a CSV file (0185): Import CSV pressed
//     from the keyboard puts it on the region's heading, drawn in place
//     under the Records panel's head, and the next Tab on the CSV file
//     input; a file given to that input with setInputFiles, whose headers
//     the server matches to no field, puts it on the mapping step's
//     heading; a field chosen for two columns is said at both selects and
//     Check the lines puts the keyboard on the first; the lines checked put
//     it on the preview's heading, its grid of every line and then of the
//     refused one alone; the records created on the outcome's heading; and
//     Close back on Import CSV -- each state measured as every state is;
//   - the density (0209): the orders' Records drawn dense and comfortable,
//     every other state being compact -- each row as tall as its density
//     says and what is pressed in it whole, and the panel sticking where it
//     is drawn;
//   - the everyday page (0210): its bar over the list and the record, the
//     first record near the window's top, few presses of Tab to the list,
//     and the keyboard on the choice of a page in either frame;
//   - Drill down (0090): a customer, one of its orders and that order's
//     line three levels down, the trail naming each; Tab reaches the
//     trail's buttons in order, Enter on a crumb puts the keyboard on its
//     level's heading, and the browser's own Back goes down again to the
//     level the crumb left; on a phone the trail draws its ends and a
//     button, said collapsed, that draws the rest and leaves the keyboard
//     on the first crumb it drew;
//   - the rows on screen while the next are asked for (0146): a header
//     pressed with its list held keeps the rows the grid showed, its well
//     dimmed with every text in it still at 4.5:1 and the grid busy, and
//     once the list answers the well is
//     no longer dimmed and nothing busy; the line that says so is drawn in
//     the room's teal, which axe finds at 4.5:1 or more, and three fifths
//     through its moment has faded from where it began, and under reduced
//     motion has not; and the demo's controls are one closed disclosure
//     where a person arrives, which Enter changes with the keyboard staying
//     on it;
//   - the separator between the records and the record: a pointer drags it
//     within its limits and the share is kept, and letting it go fits the
//     grids' columns to the rows shown then -- a column a search filled
//     with a longer value is cut before and whole after (0047);
//   - Stacked's line (0145): a window arrives in Stacked with no layout
//     kept, a phone in Separate views; the line is drawn across at every
//     width, 320 pixels among them, Down moves it a step and Home and End
//     to its limits with the keyboard staying on it, the Records panel is
//     as tall as it says of the window's height, and a pointer drags it
//     within its limits and the share is kept; its focus ring, and the
//     split's, is painted over the record's glass beside it, not under it;
//     and in a window 844 by 390 pixels, a phone on its side, too short for
//     the line to move, Stacked draws none and the Records panel is as tall
//     as what it holds, measured as every state is;
//   - under a finger on a phone (0216): a funnel opens its filter and sorts
//     nothing, a row shows its record, and Space leaves the list in place;
//   - the papers are the theme's and the grids their theme's: no rule of
//     host.css selects anything on either form or in either grid;
//   - every `@media` condition is one the gate reads: a `max-width` in rem,
//     from which it takes its widths (0047);
//   - the Open beside a lookup's box (0157): in every state, each one drawn
//     measured and passed by axe's target-size rule, and, while available,
//     its glyph at 3:1 or more against its button, which axe's contrast
//     rule, reading text, does not measure; every width's pass drawing one
//     available and one unavailable, where the short window's pass, which
//     signs in and lists the orders with no record open, draws none and is
//     not tallied; and Tab from an order's Customer landing on it in each
//     renderer, unavailable on a new order and available on a loaded one;
//   - the colours have enough contrast and the targets are big enough -- the
//     two rules jsdom cannot measure -- in every state below, a control's
//     text behind the arrow Blueprint draws decided by
//     scripts/gradient-contrast.mjs once its probe, run before the first
//     pass, has shown that the browser clips a control's text to its content
//     box, and one it measures below AA failed by a check of its own (0178);
//   - every web font the built page declares had loaded by the end of each
//     pass, and in the pass that refuses every font file, none had (0058):
//     a state measured before a late family swapped in is not caught;
//   - the page asked no other origin for anything: every such request is
//     refused, so the answer is the same with no network, and named (0072)
//     -- AG Grid's own loader of Google's fonts among them, which in 37.0.0
//     asks Google for a theme parameter given as `{ googleFont }`, and only
//     for a grid given `loadThemeGoogleFonts`: the page does neither;
//   - the page is sent with the Content-Security-Policy deploy/web/nginx.conf
//     sends it, scripts/web-policies.mjs's, and in every state, and after
//     the last, the browser refused nothing under it -- no event the
//     document heard, no console line about the policy -- and at the end of
//     each pass an inline script put in the page was refused and heard, with
//     nothing heard before it that no check read, so a pass under a policy
//     nobody enforced, or with a listener that hears nothing, fails (0083);
//     and the policy's one allowance, `'unsafe-inline'` in style-src, is
//     needed: once a run, the page under the policy without it has the
//     style elements AG Grid creates refused.
//
// Against the page `vite build` produces, served over HTTP from the same
// origin as the real data server -- createDataServer, in this process, over
// the shared fixture on a real PostgreSQL 17 through the real driver (0029).
// PostgreSQL only: what is measured here is layout, focus and colour, which
// do not depend on the engine; what the engines answer is the jsdom suites'
// and the client suite's, on both. Asserted as numbers and computed results,
// never screenshots -- the colours inside a grid are read from the pixels
// the browser painted, which is a number too.
//
// One module per reason to change, under scripts/browser/, each saying at
// its head what it measures: the plane, the server of the built page, the
// stylesheet's reads, the measurements, and a journey for each subject above.
//
// `pnpm test:browser`, which builds first, runs it once per browser
// scripts/browsers.mjs names through recordedPerBrowser -- Chromium, Firefox
// and WebKit, each in a CI leg of its own; Chromium alone on a machine
// unless FORMANCY_BROWSERS names more -- with every check in every browser,
// and each browser's run starts its own PostgreSQL and server: the report
// credits a server to the gate whose time window it started in. It needs
// Docker, for the database, and each browser, from installCommand() in
// scripts/browsers.mjs once per machine.

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { startTcpHop } from '@formancy/data-fixtures'
import {
  afterEveryPass,
  agGridRowProblem,
  canary,
  canaryProblem,
  environmentOf,
  focusScrollProblem,
  guardRequests,
  hearPolicy,
  policyRefused,
  rowUnmeasured,
} from '../../../scripts/browser-gate.mjs'
import { walkStates } from '../../../scripts/browser-walk.mjs'
import { controlTextClipped } from '../../../scripts/gradient-contrast.mjs'
import { recordedPerBrowser } from '../../../scripts/release-report/gate-results.mjs'
import { actionJourney } from './browser/acting.mjs'
import { allowanceProblem } from './browser/allowance.mjs'
import { besideProblems, besideReadings } from './browser/beside.mjs'
import { choosingJourney } from './browser/choosing.mjs'
import { columnsJourney } from './browser/columns.mjs'
import { deleteJourney } from './browser/deleting.mjs'
import { densityJourney } from './browser/density.mjs'
import { drillJourney } from './browser/drilling.mjs'
import { editingJourney } from './browser/editing.mjs'
import { everydayJourney } from './browser/everyday.mjs'
import { exportJourney } from './browser/exporting.mjs'
import { filterJourney } from './browser/filtering.mjs'
import { recordJourney } from './browser/journey.mjs'
import { linesJourney } from './browser/lines.mjs'
import { audit, decide, describeFocus, focusedOn, focusScroll, measureWidth } from './browser/measure.mjs'
import { moreJourney } from './browser/more.mjs'
import { ownPasses, walk } from './browser/own-passes.mjs'
import { pagingJourney } from './browser/paging.mjs'
import { startPlane } from './browser/plane.mjs'
import { DIST, POLICY, serve } from './browser/serve.mjs'
import { stepJourney } from './browser/stepping.mjs'
import { takingBackJourney } from './browser/taking-back.mjs'
import { togetherJourney } from './browser/together.mjs'
import { widths } from './browser/styles.mjs'
import { viewJourney } from './browser/viewing.mjs'
import { waitingJourney } from './browser/waiting.mjs'
import { widthsJourney } from './browser/widths.mjs'
import { workspaceJourney } from './browser/workspace.mjs'

/**
 * What the gate is doing, for a promise rejected with nobody waiting on it
 * to say. A socket reset has failed WebKit's leg after its last check
 * passed (on 2026-10-31, 2026-11-01 and 2026-11-02, each passing when run
 * again), as `Error: read ECONNRESET` with a stack that names no caller.
 * So the rejection is said with the step that was running, what the error
 * carries beyond its stack, and what the process still had open -- then
 * thrown, failing the run as Node would have. What it named came from
 * requests that outlived the plane's server: one refused once it had
 * closed, and the reset of a connection only such a request could have
 * opened. The teardown at the end of `run` leaves none
 * (scripts/gate-origin.mjs); this stays for whatever comes next.
 */
let stage = 'starting'
process.on('unhandledRejection', (reason) => {
  console.error(`An unhandled rejection while ${stage}: ${inspect(reason, { showHidden: true, depth: 4 })}`)
  console.error(`Still open: ${process.getActiveResourcesInfo().join(', ')}`)
  throw reason
})

/** Playwright, for recordedPerBrowser to launch each browser with: the one import of playwright, here where the app declares it. */
async function load() {
  try {
    return await import('playwright')
  } catch {
    throw new Error('playwright is not installed: run `pnpm install`')
  }
}

/** The gate in one browser, reporting through `gate` (scripts/release-report/gate-results.mjs), which keeps what it found for the release report. */
async function run(gate, browser) {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('no built page at apps/host/dist: run `pnpm build` first')
  // Before the database and the server start: a stylesheet whose widths the
  // gate cannot read stops it.
  const list = widths()

  const { check } = gate
  // The Opens beside a lookup's box a width's pass measured, available and unavailable, which each width's pass starts again.
  let besides = { available: 0, unavailable: 0 }
  const measured = async (page, state) => {
    // A notice or a swapped record fades in (UX-SPEC §8): measured once it
    // has. One cancelled on the way -- a button's colour transition, its
    // button drawn again for the record a create opened -- is over too: its
    // `finished` rejects, which is not the page failing.
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null))))
    const width = await measureWidth(page)
    check(`${state}: no sideways scroll`, width.overflow > 0 ? `${String(width.overflow)}px of horizontal overflow` : null)
    check(`${state}: nothing past either edge`, width.past.length === 0 ? null : width.past.join('; '))
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
    const result = await audit(page)
    gate.axe(result.axe)
    check(`${state}: axe finds nothing at WCAG 2.2 AA`, result.violations.length === 0 ? null : result.violations.join('; '))
    check(
      `${state}: contrast and target size measured, over something`,
      result.measured.length === 2 ? null : `only ${result.measured.join(', ') || 'nothing'}`,
    )
    const decided = await decide(page, result.undecided)
    check(`${state}: the contrast of every text decided`, decided.left.length === 0 ? null : `undecided: ${decided.left.slice(0, 4).join('; ')}`)
    check(
      `${state}: every control’s text behind its drawn arrow at the contrast axe asks`,
      decided.controlsFailing.length === 0 ? null : decided.controlsFailing.slice(0, 4).join('; '),
    )
    check(
      `${state}: the grids' text, decided on the pixels, at 4.5:1 or more`,
      decided.failing.length === 0 ? null : decided.failing.map((entry) => `${entry.name} ${String(entry.ratio)}:1`).join('; '),
    )
    // What axe asked about and no screen shows in this state, said rather than counted: its grid has scrolled it out of view, or covers it.
    if (decided.hidden.length > 0) console.log(`  shown nowhere: ${decided.hidden.join('; ')}`)
    // Each Open beside a lookup's box: reached by axe's target size, and its glyph, which has no text for axe's contrast to read.
    const beside = await besideReadings(page)
    for (const open of beside) besides[open.unavailable ? 'unavailable' : 'available'] += 1
    const { unsized, faint } = besideProblems(beside)
    check(`${state}: axe’s target size measured and passed every Open beside a lookup’s box`, unsized)
    check(`${state}: every available Open beside a lookup’s box draws its glyph at 3:1 or more`, faint)
    // Everything the page did to reach this state, under the policy it was
    // sent with (0083): what the browser refused, and what the console said
    // of the policy.
    check(`${state}: the browser refused nothing under the page’s policy`, await policyRefused(page))
  }

  // What 0178's rule for a control's drawn arrow rests on, in this browser, on a page of its own: before the first pass, since
  // the rule decides no select in a browser until its probe has held there.
  stage = `probing how ${browser.browserType().name()} draws a control’s text`
  check('a select and a text box draw their text inside their content box, as 0178’s rule for a drawn arrow takes it', await controlTextClipped(browser))
  stage = `starting the plane for ${browser.browserType().name()}`
  const started = Date.now()
  const plane = await startPlane()
  const origin = await serve(plane)
  // Between the browser and the page's origin: every byte the browser sends
  // and receives crosses it, so what the browser itself does is counted there.
  const hop = await startTcpHop({ kind: 'http', host: '127.0.0.1', port: origin.port })
  console.log(`PostgreSQL and the server started in ${String(Math.round((Date.now() - started) / 1000))} s`)
  // The connections the run's lost creates took, one per pass: held once the
  // run is over, since each pass holds only the row its create reached.
  const reached = new Set()
  try {
    let pass = 0
    for (const { label, width, refuseFonts = false } of list) {
      pass += 1
      besides = { available: 0, unavailable: 0 }
      gate.pass({ label, width })
      stage = `measuring the pass ${label}`
      const page = await browser.newPage({ viewport: { width, height: 900 } })
      // Every request to another origin refused and named at the end of the
      // pass, and in the refusing pass every font file (0072). The page is
      // the hop's origin: the client speaks to the origin it was served from.
      const guard = await guardRequests(page, { origins: [`http://127.0.0.1:${String(hop.port)}`], refuseFonts })
      // What the page's policy refused, from before its first script,
      // which each measured state reads (0083).
      await hearPolicy(page)
      try {
        const response = await page.goto(`http://127.0.0.1:${String(hop.port)}/`, { waitUntil: 'load' })
        console.log(`\n${label} -- ${String(width)}x900`)
        const sent = response?.headers()['content-security-policy']
        check(
          'the page is sent with the policy nginx.conf sends it',
          sent === POLICY ? null : `it was sent with ${sent === undefined ? 'no policy' : `"${sent}"`}`,
        )
        // AG Grid's own tests, copied with its release into 0058's rows,
        // against what the page's browser says it is: they decide the code
        // paths the grids take.
        const said = await environmentOf(page)
        check('the browser names itself to AG Grid as 0058’s table says', agGridRowProblem(gate.asked, 'claimsSafari', said))
        check('the browser names its platform to AG Grid as 0058’s table says', agGridRowProblem(gate.asked, 'claimsMacOs', said))

        // Signed out: the skip link first, on screen, then the page's
        // language (0241) and the token -- the whole screen's purpose. Once
        // the screen is there: "load" fires before React has rendered it.
        const token = page.getByLabel('Host token')
        await token.waitFor()
        await page.keyboard.press('Tab')
        const skip = page.getByRole('link', { name: 'Skip to the workspace' })
        const shown = await skip.evaluate((link) => {
          const box = link.getBoundingClientRect()
          return { focused: link === document.activeElement, onScreen: box.top >= 0 && box.left >= 0 && box.right <= document.documentElement.clientWidth }
        })
        check('the first Tab reaches the skip link', shown.focused ? null : `the focus is on ${await describeFocus(page)}`)
        check('which is on screen while it has focus', shown.onScreen ? null : 'it stayed off screen')
        const skipAudit = await audit(page, skip)
        check('the skip link, shown: axe finds nothing', skipAudit.violations.length === 0 ? null : skipAudit.violations.join('; '))
        await page.keyboard.press('Tab')
        check(
          'and the next Tab reaches the choice of a language, main’s first control',
          await focusedOn(page, page.getByRole('combobox', { name: 'Language', exact: true })),
        )
        await page.keyboard.press('Tab')
        check('and the one after it the host token', await focusedOn(page, token))
        await measured(page, 'Signed out')

        const run = { record: await plane.order(2), customer: 9000 + pass, reached }
        // The list that goes on last, since it signs in as another clerk.
        const states = [
          ...workspaceJourney(plane, gate, run),
          ...recordJourney(plane, hop, gate, run),
          ...deleteJourney(plane, gate, run),
          ...exportJourney(plane, gate, run),
          ...togetherJourney(plane, hop, gate, run),
          // Back on the orders' Records at its end, which the filter's states begin from.
          ...actionJourney(plane, gate, run),
          // On an action order of its own, and back on the orders' Records at its end too.
          ...stepJourney(plane, gate, run),
          // On the action order's records, and back on the orders' Records at its end too.
          ...choosingJourney(plane, gate, run),
          // On the orders' Records, an order edited in its row, its draft discarded at the end.
          ...editingJourney(plane, gate, run),
          // On the orders' Records too, an order of its own, open with nothing typed at the end.
          ...takingBackJourney(plane, gate, run),
          ...pagingJourney(plane, gate, run),
          ...filterJourney(plane, gate),
          ...viewJourney(plane, gate),
          ...waitingJourney(plane, gate),
          ...columnsJourney(plane, gate, run),
          ...drillJourney(plane, gate, run),
          // After Drill down, which leaves Side by side, and before the list that goes on: its reload signs in again as the clerk.
          ...widthsJourney(plane, gate, run),
          // On the orders' Records, two records created from a CSV file, the region closed at its end.
          ...linesJourney(plane, gate),
          // Every state before these is drawn compact, as those after are.
          ...densityJourney(gate),
          // From the classic page to the everyday one, and back.
          ...everydayJourney(gate),
          ...moreJourney(plane, gate),
        ]
        await walkStates(page, states, measured)
        // Every check of the Opens beside a box passes over none drawn: the pass drew both kinds.
        check(
          'the pass measured an Open beside a lookup’s box, available and unavailable',
          besides.available > 0 && besides.unavailable > 0 ? null : `${String(besides.available)} available, ${String(besides.unavailable)} unavailable`,
        )
        // Whether the page asked another origin for anything, and whether
        // every web font had loaded by the end of the pass, or, where it
        // refuses them, none had.
        await afterEveryPass(gate, page, { dist: DIST, refused: refuseFonts, guard })
        // What the document was refused after the last state measured, which
        // no state's check reads (0083).
        check('after the last state, the browser refused nothing under the page’s policy', await policyRefused(page))
        // Last in the pass, since the console line of its refusal is the
        // gate's own: every check of what the policy refused heard something.
        check('and the policy held: an inline script put in the page was refused, and the page heard the refusal', canaryProblem(await canary(page), POLICY))
      } finally {
        await page.close()
      }
    }
    // A window too short for Stacked's line to move (0145), and a phone under a finger (0216), each a pass of its own.
    for (const own of ownPasses(gate)) {
      stage = `measuring the pass ${own.label}`
      await walk(browser, own, { gate, port: hop.port, measured })
    }
    stage = 'checking what the passes measured, and the policy’s allowance'
    // Every pass held the row its lost create reached; the run, the row the
    // browser takes when it can choose, which for Chromium and Firefox is
    // the resend 0031 rests on.
    check('the run measured 0058’s row for the connection this browser takes when it can choose', rowUnmeasured(gate.asked, reached))
    // 0058's reportsFocusScroll, on a page of its own: after a focus that
    // scrolls the window or a scroller, WebKit goes on saying the scroll
    // from before until its next rendering update -- which is why the
    // workspace waits for one between the keys that scroll its grid.
    check(
      'a focus that scrolls the window or a scroller: the page says where to at once, as 0058’s table says of this browser',
      focusScrollProblem(gate.asked, await focusScroll(browser)),
    )
    // The policy's one allowance, watched being needed in this browser (0083).
    check(
      'without the policy’s allowance, the browser refuses the style elements AG Grid creates',
      await allowanceProblem(browser, `http://127.0.0.1:${String(origin.port)}`),
    )
  } finally {
    // From the browser in, each closed before what it sends to. The browser
    // first, which sends every request: WebKit sent the origin one after
    // the last page had closed (run 43697124883). recordedPerBrowser closes
    // it again, which Playwright takes as done, and says so if it cannot,
    // as this does. Then the hop, then the origin with every connection
    // the browser held, and the plane only once it has answered every
    // request it was handed (scripts/gate-origin.mjs), so that nothing is
    // still being answered when the plane closes its connection registry
    // and stops the database.
    stage = `closing ${browser.browserType().name()}`
    try {
      await browser.close()
    } catch (error) {
      console.log(`  could not close ${browser.browserType().name()} before the plane: ${String(error)}`)
    }
    stage = 'closing the hop'
    await hop.close()
    await origin.close((step) => {
      stage = step
    })
    stage = `past ${browser.browserType().name()}'s run, the next browser starting`
  }

  console.log('')
  // A failed check fails the run in recordedPerBrowser, which says so.
  if (gate.failures().length > 0) return
  console.log(
    `browser checks passed: the host page's workspace, journey, deletes, downloads, an order's lines saved with it, an action, a record's next step, an action over the records chosen, a record edited in its row, a save taken back, filter, views, columns, Drill down, widths, records from a CSV file, the densities and a list that goes on at ${String(new Set(list.map(({ width }) => width)).size)} widths, one of them also with the web fonts refused, and ${ownPasses(
      gate,
    )
      .map(({ label }) => label)
      .join(' and ')}, against the real server on PostgreSQL, in ${String(Math.round((Date.now() - started) / 1000))} s`,
  )
}

await recordedPerBrowser('apps/host', { load, run })
