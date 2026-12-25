// The host gate's passes at a window of their own, one time each, beside
// those at every width: a window too short for Stacked's line to move
// (0145, stacked.mjs), and a phone under a finger (0216, touch.mjs). Each
// state is measured as every state of the others is.

import { afterEveryPass, guardRequests, hearPolicy } from '../../../../scripts/browser-gate.mjs'
import { walkStates } from '../../../../scripts/browser-walk.mjs'
import { DIST } from './serve.mjs'
import { SHORT, shortJourney } from './stacked.mjs'
import { FINGER, touchJourney } from './touch.mjs'

/** The passes: the window, whether the page has touch, and the states to walk. */
export const ownPasses = (gate) => [
  { ...SHORT, journey: shortJourney(gate) },
  { ...FINGER, journey: touchJourney(gate) },
]

/** One of them walked in `browser` at the hop's `port`, each state handed to `measured`, the gate's. */
export async function walk(browser, { label, width, height, hasTouch = false, journey }, { gate, port, measured }) {
  gate.pass({ label, width })
  const page = await browser.newPage({ viewport: { width, height }, hasTouch })
  const guard = await guardRequests(page, { origins: [`http://127.0.0.1:${String(port)}`], refuseFonts: false })
  await hearPolicy(page)
  try {
    await page.goto(`http://127.0.0.1:${String(port)}/`, { waitUntil: 'load' })
    console.log(`\n${label} -- ${String(width)}x${String(height)}`)
    await walkStates(page, journey, measured)
    await afterEveryPass(gate, page, { dist: DIST, refused: false, guard })
  } finally {
    await page.close()
  }
}
