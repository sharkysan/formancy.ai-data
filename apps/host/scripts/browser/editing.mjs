// The open record edited in its row of the Records grid (0179), in the
// browser, on the order form: a cell of the open row in edit, its row saved
// from the keyboard and its row not saved -- each measured by the gate's
// `measured` on the way, and axe, colour contrast and target size among
// it, run inside two of them over what the measure after would no longer
// see: the editor while it is open, and the row's Not saved mark while it
// is drawn, its contrast decided as the measure decides a grid's text --
// and what only a real browser shows:
// F2 putting the keyboard in an editor of the page's own, named for its
// field and record, inside the grid's well; Shift+Tab and Tab moving it
// among the row's editable cells, past the one the record's form edits;
// Escape giving the cell's edit up with the keyboard back on the cell;
// Enter saving the row with the keyboard still on its cell, the line
// saying so and the database holding it; and a save stale because the
// order was changed beside the page, the row's first cell saying Not
// saved, the line saying its changes are kept, the keyboard still on the
// cell -- the record's notice opened without taking it. The gate's measure
// takes the keyboard off the page, which ends an edit as any focus leaving
// the grid does, the engine keeping what was typed: so the editor is
// audited while it is open, and each state puts the keyboard back on its
// cell first. Then a lookup edited in its cell (0181): F2 on the open
// row's Customer putting the keyboard in a combobox of the page's own,
// named for its field and record, inside the well; ArrowDown opening its
// list with the keyboard still in the box, the active option drawn where
// a person sees it -- inside the window, nothing over it, no ancestor
// clipping it, the page scrolling nothing sideways -- at every width, and
// so every option of a list long enough to hang over the record's panel; axe
// over the page while it is open, and the contrast of the list's own text
// decided over the popup alone, what it covers being the measure's after
// the state, with the list closed; Enter taking another customer than
// the one the cell holds -- one of the pass's own, searched for by its
// name -- into the box, and Escape giving the cell up, the keyboard back
// on the cell and the cell showing the customer it held, not the one Enter
// took. Then the new record
// as a row pinned under the page (0180):
// New record drawing it, its first cell saying so; ArrowDown from the
// page's last row reaching it in the same column, the line saying what it
// is -- AG Grid's live region says nothing of a pinned row -- and drawn
// below that row inside the well, ArrowUp going back; Tab from it leaving
// the grid in one stop and Shift+Tab coming back onto it, the open
// record's row; F2 on it putting the keyboard in an editor named for the
// new record, and on its Customer a combobox whose open list is drawn
// where a person sees it, as the open row's is; and axe and the contrast
// of its text decided while it is drawn. It ends with the order opened again, no row pinned, back on the
// orders' Records, where the filter's states begin.
//
// PostgreSQL only, as the gate is. What the engines answer -- invalid,
// declined, refused, lost, a save out holding the next row -- is the jsdom
// suites', on both (grid-editing.test.tsx), and AG Grid's editing without
// a server, cell-editors.test.tsx's. The browsers disagree on nothing this
// module checks as it was written; a difference found is named in
// scripts/browsers.mjs's FACTS and held by one check in every browser
// (0058).

import { recordKey } from '@formancy/data-client'
import { audit, decide, describeFocus, focusedOn, searchFor, until, WITHIN } from './measure.mjs'
import { FORM } from './plane.mjs'
import { carryOn } from './workspace.mjs'

const formLink = (page) => page.getByRole('navigation', { name: 'Forms' }).getByRole('link', { name: `Order ${FORM}`, exact: true })
const records = (page) => page.getByRole('region', { name: 'Records', exact: true })
const grid = (page) => page.getByRole('grid', { name: 'Records', exact: true })
/** The Records grid's line: the first status with no name. */
const status = (page) => records(page).getByRole('status', { name: /^$/ }).first()
/** The line under it that says what was saved last (0217). */
const lastSave = (page) => page.getByRole('status', { name: 'Last save', exact: true })

/** The cell of `colId` in the row of `record`: by the `col-id` AG Grid writes on it and the row's Id, since the tree names a cell by its value alone. */
const cellOf = (page, record, colId) =>
  grid(page)
    .getByRole('row')
    .filter({ has: page.getByRole('gridcell', { name: new RegExp(`^${record.slice('k1:'.length)}(Saving…|Not saved|May have been saved)?$`) }) })
    .first()
    .locator(`[role="gridcell"][col-id="${colId}"]`)

/** What the new record's row says in its first cell, and what the line says when the person's keyboard comes to it (grid-edit.ts's NEW_MARK and NEW_ROW_SAID). */
const NEW_MARK = 'New record'
const NEW_ROW_SAID = 'New record, under the page. F2 edits it; Tab past its last cell creates it and opens the next, and Enter creates it.'

/** The cell of `colId` in the row pinned under the page (0180): by the `row-index` AG Grid writes on a pinned row, `b-` and its place, and the cell's `col-id` -- the tree names a row by its cells' text alone. */
const pinnedCell = (page, colId) => grid(page).locator(`[role="row"][row-index="b-0"] [role="gridcell"][col-id="${colId}"]`)

/** Whether the pinned row's first cell says `text`. */
async function pinnedSays(page, text) {
  const said = (await pinnedCell(page, 'id').textContent()) ?? ''
  return said === text ? null : `its first cell says "${said}"`
}

/** Whether the keyboard is on the pinned row's cell of `colId`. */
async function keyOnPinned(page, colId) {
  const cell = pinnedCell(page, colId)
  await until(async () => (await focusedOn(page, cell)) === null, 'not on the row under the page').catch(() => null)
  return focusedOn(page, cell)
}

/**
 * Whether the pinned row is drawn inside the well and below the page's row
 * of `record`, not over it: a geometry read, which the tree has none of.
 */
async function pinnedInView(page, record) {
  const well = await grid(page).boundingBox()
  const pinned = await pinnedCell(page, 'group').boundingBox()
  const row = await cellOf(page, record, 'group').boundingBox()
  if (well === null || pinned === null || row === null) return 'a box was not drawn'
  if (pinned.y < row.y + row.height - 1)
    return `the row under the page starts at ${String(pinned.y)}, inside the page's row ending at ${String(row.y + row.height)}`
  return pinned.y + pinned.height <= well.y + well.height + 1
    ? null
    : `it ends at ${String(pinned.y + pinned.height)}, past the well's ${String(well.y + well.height)}`
}

/** Whether the keyboard has left the Records grid. */
async function outsideGrid(page) {
  const inside = await grid(page).evaluate((element) => element.contains(document.activeElement))
  return inside ? `the focus is still in the grid, on ${await describeFocus(page)}` : null
}

/** Whether the keyboard is in the editor named `name`, inside the grid's well. */
const inEditor = (page, name) =>
  page.evaluate(
    (wanted) =>
      document.activeElement instanceof HTMLElement &&
      document.activeElement.getAttribute('aria-label') === wanted &&
      document.activeElement.closest('.grid-bench') !== null,
    name,
  )

/**
 * Whether the combobox named `name` has its list open with its active
 * option drawn where a person sees it: the list inside the window, the
 * page scrolling nothing sideways, and the element at the option's middle
 * the option -- nothing over it, no ancestor clipping it. A geometry read,
 * which the tree has none of.
 */
const optionShown = (page, name) =>
  page.evaluate((wanted) => {
    const box = [...document.querySelectorAll('[role="combobox"]')].find((each) => each.getAttribute('aria-label') === wanted)
    if (box === undefined) return 'no combobox'
    const id = box.getAttribute('aria-activedescendant')
    const option = id === null ? null : document.getElementById(id)
    if (option === null) return 'no option is active'
    const list = option.closest('[role="listbox"]').getBoundingClientRect()
    const edge = document.documentElement.clientWidth
    if (list.left < -0.5 || list.right > edge + 0.5) return `the list runs ${String(list.left)}..${String(list.right)}, past the window's 0..${String(edge)}`
    if (list.top < -0.5 || list.bottom > window.innerHeight + 0.5)
      return `the list runs ${String(list.top)}..${String(list.bottom)}, past the window's 0..${String(window.innerHeight)}`
    if (document.documentElement.scrollWidth > edge) return `the page scrolls ${String(document.documentElement.scrollWidth - edge)}px sideways`
    const at = option.getBoundingClientRect()
    const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
    return hit !== null && option.contains(hit)
      ? null
      : `the option's middle shows ${hit === null ? 'nothing' : `${hit.tagName.toLowerCase()}.${String(hit.className).slice(0, 40)}`}`
  }, name)

/**
 * Whether every option the open list of the combobox named `name` shows is
 * drawn where a person sees it, and there are at least `least` of them: the
 * element at each one's middle is the option, for each whose middle the
 * list's own scrolling shows. The active one alone, near the cell, says
 * nothing of the rest: at a narrow width the list hangs out of the Records
 * panel over the record's, which was drawn over all but its first two.
 */
const optionsShown = (page, name, least) =>
  page.evaluate(
    ([wanted, atLeast]) => {
      const box = [...document.querySelectorAll('[role="combobox"]')].find((each) => each.getAttribute('aria-label') === wanted)
      const list = document.getElementById(box?.getAttribute('aria-controls') ?? '')
      if (list === null) return 'no list'
      const seen = list.getBoundingClientRect()
      const shown = [...list.children].map((option) => {
        const at = option.getBoundingClientRect()
        return { option, x: at.left + at.width / 2, y: at.top + at.height / 2 }
      })
      const inView = shown.filter(({ y }) => y > seen.top && y < seen.bottom)
      if (inView.length < atLeast) return `the list shows ${String(inView.length)} of its ${String(shown.length)} options, and this asks for ${String(atLeast)}`
      const under = inView.flatMap(({ option, x, y }) => {
        const hit = document.elementFromPoint(x, y)
        if (hit !== null && option.contains(hit)) return []
        return [`"${option.textContent}" is under ${hit === null ? 'nothing' : `${hit.tagName.toLowerCase()}.${String(hit.className).slice(0, 40)}`}`]
      })
      return under.length === 0 ? null : under.join('; ')
    },
    [name, least],
  )

/** How many customers the longer list holds: more than hang inside the Records panel at a narrow width, and no more than the list shows unscrolled. */
const CUSTOMERS_LISTED = 5

/** The states, in order; `run` holds this width's pass. */
export function editingJourney(plane, gate, run) {
  const { check } = gate
  const at = { record: '', notes: `edited in its row at width ${String(run.customer)}` }
  const editor = (label, noun) => `${label}, ${noun ?? `Order ${recordKey(at.record)}`}`
  const keyIn = async (page, label, problem, noun) => {
    await until(() => inEditor(page, editor(label, noun)), problem).catch(() => null)
    return (await inEditor(page, editor(label, noun))) ? null : `${problem}: the focus is on ${await describeFocus(page)}`
  }
  /** ArrowDown in the combobox named `name` until its list is open on an active option: one pressed before the first search answered opens the list on none, as the form's typeahead does, and the next moves to its first. */
  const listOpen = async (page, name) => {
    const active = () =>
      page.evaluate(
        (wanted) =>
          [...document.querySelectorAll('[role="combobox"]')].some(
            (each) => each.getAttribute('aria-label') === wanted && each.getAttribute('aria-activedescendant') !== null,
          ),
        name,
      )
    await until(async () => {
      if (await active()) return true
      await page.keyboard.press('ArrowDown')
      return false
    }, 'the list never opened on an option').catch(() => null)
  }
  /** The text of the option the combobox named `name` makes active, and whether it is the list's last; null where none is. A DOM read, as `optionShown`'s. */
  const activeOf = (page, name) =>
    page.evaluate((wanted) => {
      const box = [...document.querySelectorAll('[role="combobox"]')].find((each) => each.getAttribute('aria-label') === wanted)
      const id = box?.getAttribute('aria-activedescendant')
      const option = id === null || id === undefined ? null : document.getElementById(id)
      return option === null ? null : { text: option.textContent, last: option.nextElementSibling === null }
    }, name)
  /** ArrowDown, or ArrowUp from the list's last, in the open list of the combobox named `name` until an option other than `held` is active, once its page has come: that option's text, or null where none came. */
  const otherOption = async (page, name, held) => {
    await until(async () => {
      const now = await activeOf(page, name)
      if (now !== null && now.text !== held) return true
      await page.keyboard.press(now?.last === true ? 'ArrowUp' : 'ArrowDown')
      return false
    }, 'no other option came').catch(() => null)
    const now = await activeOf(page, name)
    return now === null || now.text === held ? null : now.text
  }
  /** F2 on the open row's Group cell, the keyboard there first: the gate's measure took it off the page. */
  const editGroup = async (page) => {
    await cellOf(page, at.record, 'group').focus()
    await page.keyboard.press('F2')
    await until(() => inEditor(page, editor('Group')), 'no editor on Group')
  }
  return [
    [
      'A cell of the open row in edit',
      async (page) => {
        at.record = await plane.order(0, at.notes)
        await carryOn(page, formLink(page))
        await searchFor(page, at.notes)
        await until(async () => (await status(page).textContent()) === 'Rows 1–1.', 'the search never listed the order')
        await cellOf(page, at.record, 'id').click()
        await page.getByRole('heading', { level: 3, name: `Order ${recordKey(at.record)}`, exact: true }).waitFor(WITHIN)
        await cellOf(page, at.record, 'group').focus()
        await page.keyboard.press('F2')
        check('F2 on the open row’s cell puts the keyboard in its editor, named for its field and record', await keyIn(page, 'Group', 'no editor'))
        await page.keyboard.press('Shift+Tab')
        check('Shift+Tab in it goes to the row’s editable cell before, past the one the form edits', await keyIn(page, 'Amount', 'not on Amount'))
        await page.keyboard.press('Tab')
        check('and Tab back to the one after', await keyIn(page, 'Group', 'not back on Group'))
        await page.keyboard.type('Gate')
        // Audited while it is open, colour contrast and target size among it: the measure after this state closes it.
        const open = await audit(page)
        gate.axe(open.axe)
        check('a cell in edit, its editor open: axe finds nothing at WCAG 2.2 AA', open.violations.length === 0 ? null : open.violations.join('; '))
      },
    ],
    [
      'The open row saved from its cell',
      async (page) => {
        // What was typed is the engine's still: the editor opens on it, and Enter saves the row.
        await editGroup(page)
        const typed = await page.evaluate(() => (document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null))
        check('the edit the measure ended kept what was typed', typed?.endsWith('Gate') === true ? null : `the editor holds ${JSON.stringify(typed)}`)
        await page.keyboard.press('Enter')
        // Under the list, with its Undo, which the grid's own line does not repeat (0217).
        await until(
          async () => (await lastSave(page).textContent()) === `Saved Order ${recordKey(at.record)} (Group). Undo`,
          'the line of the last save never said the row was saved',
        )
        check('Enter saves the row and leaves the keyboard on its cell', await focusedOn(page, cellOf(page, at.record, 'group')))
        const group = await plane.groupOf(at.record)
        check('and the database holds what the cell typed', group?.endsWith('Gate') === true ? null : `the group is ${JSON.stringify(group)}`)
        const saved = await cellOf(page, at.record, 'group').textContent()
        await page.keyboard.press('F2')
        await until(() => inEditor(page, editor('Group')), 'no editor')
        await page.keyboard.type('X')
        await page.keyboard.press('Escape')
        check('Escape gives the cell’s edit up, the keyboard back on the cell', await focusedOn(page, cellOf(page, at.record, 'group')))
        const shown = await cellOf(page, at.record, 'group').textContent()
        check('and the cell shows what it held before the edit', shown === saved ? null : `it shows "${String(shown)}", not "${String(saved)}"`)
      },
    ],
    [
      'The open row not saved',
      async (page) => {
        await plane.change(at.record, `${at.notes}, changed beside the page`)
        await editGroup(page)
        await page.keyboard.type(' again')
        await page.keyboard.press('Enter')
        const first = cellOf(page, at.record, 'id')
        await until(async () => ((await first.textContent()) ?? '').endsWith('Not saved'), 'the row never said it was not saved')
        const said = (await status(page).textContent()) ?? ''
        check(
          'a stale save: the line says its changes are kept',
          said.endsWith('Load the saved record in its notice discards them.') ? null : `it says "${said}"`,
        )
        check('and the keyboard stays on the cell, the record’s notice taking none of it', await focusedOn(page, cellOf(page, at.record, 'group')))
        // Audited while the row says Not saved: the measure after this state comes once Load the saved record has taken the mark away.
        const marked = await audit(page)
        gate.axe(marked.axe)
        check('a row not saved, its mark drawn: axe finds nothing at WCAG 2.2 AA', marked.violations.length === 0 ? null : marked.violations.join('; '))
        const decided = await decide(page, marked.undecided)
        const short = [
          ...decided.left.slice(0, 4).map((each) => `undecided: ${each}`),
          ...decided.failing.map((entry) => `${entry.name} ${String(entry.ratio)}:1`),
          ...decided.controlsFailing.slice(0, 4),
        ]
        check('and the contrast of every text decided, the grids’ on the pixels at 4.5:1 or more', short.length === 0 ? null : short.join('; '))
        // The draft discarded, as the notice offers: the next states begin from the orders' Records with nothing unsaved.
        const notice = page.getByRole('region', { name: /^(React|Angular) Not saved$/ }).first()
        await notice.getByRole('button', { name: 'Load the saved record', exact: true }).click()
        await notice.waitFor({ state: 'detached', ...WITHIN })
      },
    ],
    [
      'A lookup edited in its cell',
      async (page) => {
        const cell = cellOf(page, at.record, 'customer')
        const held = await cell.textContent()
        await cell.focus()
        await page.keyboard.press('F2')
        check('F2 on the open row’s lookup puts the keyboard in a combobox, named for its field and record', await keyIn(page, 'Customer', 'no combobox'))
        await listOpen(page, editor('Customer'))
        check('ArrowDown opens its list, the keyboard still in the box', await keyIn(page, 'Customer', 'the keyboard left the box'))
        check('and the active option is drawn where a person sees it, nothing over it and nothing past the window', await optionShown(page, editor('Customer')))
        // Audited while it is open, colour contrast and target size among it: the measure after this state closes it.
        const open = await audit(page)
        gate.axe(open.axe)
        check('a lookup’s list open in its cell: axe finds nothing at WCAG 2.2 AA', open.violations.length === 0 ? null : open.violations.join('; '))
        // Its list's own text, decided over the popup alone: what the list covers -- the grid's header, the rows by it -- is the
        // measure's after this state, with the list closed.
        const own = await audit(page, await page.getByRole('dialog', { name: editor('Customer') }).elementHandle())
        const decided = await decide(page, own.undecided)
        const faint = [
          ...decided.left.slice(0, 4).map((each) => `undecided: ${each}`),
          ...decided.failing.map((entry) => `${entry.name} ${String(entry.ratio)}:1`),
        ]
        check(
          'and the contrast of its list’s text measured and decided, on the pixels at 4.5:1 or more',
          !own.measured.includes('color-contrast') ? 'its contrast was measured over nothing' : faint.length === 0 ? null : faint.join('; '),
        )
        // The same list, longer than the panel: customers numbered past every pass's own, searched for by their name and gone again
        // at once. The search's answer may still be on its way.
        const listed = Array.from({ length: CUSTOMERS_LISTED }, (_, index) => run.customer * 10 + index)
        for (const no of listed) await plane.insertCustomer(no, `Gelistete Kundin ${String(no)}`)
        await page.keyboard.press('ControlOrMeta+A')
        await page.keyboard.type('Gelistete Kundin')
        const everyOption = () => optionsShown(page, editor('Customer'), CUSTOMERS_LISTED)
        await until(async () => (await everyOption()) === null, 'an option was not shown').catch(() => null)
        check('a longer list, which hangs past the Records panel’s edge: every option it shows is drawn where a person sees it', await everyOption())
        for (const no of listed) await plane.deleteCustomer(no)
        // The list opened on the customer the cell holds, the plane's tenant's one: another, of the pass's own -- numbered after
        // the record's and Drill down's, and gone again at the state's end, so that every pass audits the list above alike -- is
        // searched for by its name and moved to, so that what Enter takes changes the box.
        const no = run.customer + 1000
        const other = `Andere Kundin ${String(no)}`
        await plane.insertCustomer(no, other)
        await page.keyboard.press('ControlOrMeta+A')
        await page.keyboard.type(other)
        const chosen = await otherOption(page, editor('Customer'), held)
        await page.keyboard.press('Enter')
        const value = await page.evaluate(() => (document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null))
        check(
          'Enter takes another customer into the box, the keyboard still there',
          chosen === null
            ? `no customer but "${String(held)}" was offered`
            : value === chosen
              ? null
              : `it holds ${JSON.stringify(value)}, not ${JSON.stringify(chosen)}`,
        )
        await page.keyboard.press('Escape')
        check('Escape gives the cell up, the keyboard back on the cell', await focusedOn(page, cell))
        await until(async () => (await cell.textContent()) === held, 'the cell never showed the customer it held').catch(() => null)
        const shown = await cell.textContent()
        check('and the cell shows the customer it held, not the one Enter took', shown === held ? null : `it shows "${String(shown)}", not "${String(held)}"`)
        // Where the check above failed, the order may hold it, and it stays.
        await plane.deleteCustomer(no).catch(() => null)
      },
    ],
    [
      'The new record as a row under the page',
      async (page) => {
        // New record: the detail holds a new record, and the grid draws it pinned under the page (0180).
        await records(page).getByRole('button', { name: 'New record', exact: true }).click()
        await page.getByRole('heading', { level: 3, name: 'New record', exact: true }).waitFor(WITHIN)
        await pinnedCell(page, 'group').waitFor(WITHIN)
        check('New record draws its row under the page, its first cell saying so', await pinnedSays(page, NEW_MARK))
        // The arrows, as AG Grid moves them: from the page's last row down to the pinned row and back, the line saying what the row is.
        await cellOf(page, at.record, 'group').focus()
        await page.keyboard.press('ArrowDown')
        check('ArrowDown from the page’s last row reaches the row under the page, in the same column', await keyOnPinned(page, 'group'))
        await until(async () => (await status(page).textContent()) === NEW_ROW_SAID, 'the line never said what the row is').catch(() => null)
        const said = (await status(page).textContent()) ?? ''
        check('and the line says what the row is and what its keys do', said === NEW_ROW_SAID ? null : `it says "${said}"`)
        check('the row under the page is drawn below the page’s last row, inside the well', await pinnedInView(page, at.record))
        await page.keyboard.press('ArrowUp')
        check('ArrowUp from it goes back to the page’s last row', await focusedOn(page, cellOf(page, at.record, 'group')))
        // Tab, with the grid one Tab stop: from the pinned row out of the grid, and Shift+Tab back onto it, the open record's row.
        await pinnedCell(page, 'group').focus()
        await page.keyboard.press('Tab')
        check('Tab from the row under the page leaves the grid in one stop', await outsideGrid(page))
        await page.keyboard.press('Shift+Tab')
        check('and Shift+Tab comes back onto it, the open record’s row', await keyOnPinned(page, 'id'))
        // F2 on it: an editor of the page's own inside the well, named for its field and the new record.
        await pinnedCell(page, 'group').focus()
        await page.keyboard.press('F2')
        check(
          'F2 on the row under the page puts the keyboard in its editor, named for its field and the new record',
          await keyIn(page, 'Group', 'no editor', 'new record'),
        )
        await page.keyboard.press('Escape')
        // Its lookup's combobox: the row sits at the well's foot, so its list hangs where there is room, above or below.
        await pinnedCell(page, 'customer').focus()
        await page.keyboard.press('F2')
        check('F2 on the new row’s lookup puts the keyboard in its combobox', await keyIn(page, 'Customer', 'no combobox', 'new record'))
        await listOpen(page, editor('Customer', 'new record'))
        check('and its open list’s active option is drawn where a person sees it', await optionShown(page, editor('Customer', 'new record')))
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        check('Escape twice gives the new row’s cell up, the keyboard back on it', await keyOnPinned(page, 'customer'))
        // Audited with the row drawn, before the next states, which begin from the orders' Records with a saved record open.
        const drawn = await audit(page)
        gate.axe(drawn.axe)
        check('the row under the page drawn: axe finds nothing at WCAG 2.2 AA', drawn.violations.length === 0 ? null : drawn.violations.join('; '))
        const contrast = await decide(page, drawn.undecided)
        const faint = [
          ...contrast.left.slice(0, 4).map((each) => `undecided: ${each}`),
          ...contrast.failing.map((entry) => `${entry.name} ${String(entry.ratio)}:1`),
        ]
        check('and the contrast of its text decided, on the pixels at 4.5:1 or more', faint.length === 0 ? null : faint.join('; '))
        await cellOf(page, at.record, 'id').click()
        await page.getByRole('heading', { level: 3, name: `Order ${recordKey(at.record)}`, exact: true }).waitFor(WITHIN)
        await pinnedCell(page, 'group').waitFor({ state: 'detached', ...WITHIN })
      },
    ],
  ]
}
