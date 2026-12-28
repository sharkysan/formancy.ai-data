// The keyboard's way in, signed out: the first Tab reaches the skip link, on
// screen while it has the focus, the next the choice of a language, main's
// first control (0241), and the one after it the host token, which is the
// whole screen's purpose.
import { audit, describeFocus, focusedOn } from './measure.mjs'

/** Walks from the address bar to the host token, once the screen is there: "load" fires before React has rendered it. */
export async function arrives(page, check) {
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
  const language = page.getByRole('combobox', { name: 'Language', exact: true })
  check('and the next Tab reaches the choice of a language, main’s first control', await focusedOn(page, language))
  await page.keyboard.press('Tab')
  check('and the one after it the host token', await focusedOn(page, token))
}
