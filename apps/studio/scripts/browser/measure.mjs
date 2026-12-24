// What the studio gate measures in the browser, as numbers and computed
// results: sideways overflow, axe, where the keyboard is, and what the
// page's policy refused.

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { ACCESSIBILITY_TAGS } from '@formancy/conformance'
import { policyRefused } from '../../../../scripts/browser-gate.mjs'
import { decideGradients } from '../../../../scripts/gradient-contrast.mjs'

/**
 * Sideways scroll, and every element with a box that is past either edge --
 * except what is inside a browse's grid (`.rows`, 0099), which scrolls
 * sideways in its own region, as the host gate excuses a grid's well. The
 * region itself must be inside the window, so one that runs past the edge
 * still fails.
 */
export function measureWidth(page) {
  return page.evaluate(() => {
    const edge = document.documentElement.clientWidth
    const past = []
    for (const element of document.body.querySelectorAll('*')) {
      if (element.closest('.rows') !== null && !element.classList.contains('rows')) continue
      const box = element.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      if (box.right <= edge + 0.5 && box.left >= -0.5) continue
      past.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 24)} at ${Math.round(box.left)}..${Math.round(box.right)}`)
    }
    return { overflow: document.documentElement.scrollWidth - edge, past: [...new Set(past)].slice(0, 6) }
  })
}

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/**
 * axe at WCAG 2.2 AA with nothing switched off, and a guard on the guard: the
 * two measurements must have run over something, and every text's contrast
 * must have been decided. What axe leaves undecided is kept, as axe
 * answered, in `window.formancyGateUndecided`, for
 * scripts/gradient-contrast.mjs to decide a control behind its drawn arrow
 * by (0178).
 */
export async function audit(page, target) {
  // Through Playwright's evaluate, not a script element: the page's policy
  // refuses an inline script, as it should (0083), and what Playwright
  // evaluates is not held to it, as 0069 measured.
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(`${AXE}\n;undefined`)
  const subject = target ?? (await page.evaluateHandle(() => document))
  return subject.evaluate(
    async (context, tags) => {
      const results = await window.axe.run(context, { runOnly: { type: 'tag', values: tags }, elementRef: true })
      const nodes = (list, id) => list.find((rule) => rule.id === id)?.nodes ?? []
      const undecided = nodes(results.incomplete, 'color-contrast')
      window.formancyGateUndecided = undecided.map((node) => node.element)
      return {
        axe: window.axe.version,
        violations: results.violations.map((rule) => `${rule.id} (${String(rule.nodes.length)}): ${rule.nodes[0]?.html.slice(0, 90) ?? ''}`),
        measured: ['color-contrast', 'target-size'].filter((id) => nodes(results.passes, id).length > 0),
        // Each with axe's own reason, as the host's gate says it, so a failure names why and not only what.
        undecided: undecided.map((node, at) => ({
          html: node.html.slice(0, 60),
          target: node.target[0],
          at,
          reason: node.any.map((check) => check.message).join(' '),
          keys: node.any.map((check) => check.data?.messageKey ?? null),
        })),
      }
    },
    [...ACCESSIBILITY_TAGS],
  )
}

/**
 * The texts axe left undecided inside a browse's grid (`.rows`, 0099),
 * which its region scrolls sideways: each scrolled into view in its region
 * from its start, as a person scrolling to it reads it, and measured alone by axe's own
 * contrast rule, then the region and the window put back. Below AA is
 * `failing`; still undecided, or not inside a grid, is `left`, which the
 * gate fails as before.
 */
async function decideInRows(page, undecided) {
  return page.evaluate(async (nodes) => {
    const left = []
    const failing = []
    for (const { html, target, reason } of nodes) {
      const element = typeof target === 'string' ? document.querySelector(target) : null
      const region = element?.closest('.rows') ?? null
      if (element === null || region === null) {
        left.push(reason === '' ? html : `${html} (axe: ${reason})`)
        continue
      }
      const before = { region: region.scrollLeft, x: window.scrollX, y: window.scrollY }
      // Its start into view, where its text begins: a caption as wide as the table fits no narrower region whole.
      element.scrollIntoView({ block: 'nearest', inline: 'start' })
      const results = await window.axe.run(element, { runOnly: { type: 'rule', values: ['color-contrast'] } })
      region.scrollLeft = before.region
      window.scrollTo(before.x, before.y)
      if (results.violations.length > 0) failing.push(html)
      else if (results.passes.length === 0) left.push(`${html} (still undecided once scrolled into view)`)
    }
    return { left, failing }
  }, undecided)
}

/** What has the keyboard's focus, said so that a failure names it. */
export function describeFocus(page) {
  return page.evaluate(() => {
    const element = document.activeElement
    if (element === null || element === document.body) return 'the page itself'
    return `${element.tagName.toLowerCase()}${element.id === '' ? '' : `#${element.id}`} "${(element.textContent ?? '').trim().slice(0, 40)}"`
  })
}

/**
 * Enter on `pressed`, as a keyboard user presses it; then, once `settled`
 * says the studio has answered, whether `expected` has the focus.
 *
 * In a browser because what happens to the focus of an element React moves
 * or unmounts is the browser's to say, and jsdom has an answer of its own.
 *
 * The studio moves the focus in an effect that runs after the render that
 * `settled` waits for has been painted (`src/focus.ts`), so the focus is
 * waited for as the steps' headings are, up to 15 seconds, and only then
 * read. Read at once, WebKit was once seen between the two on 2026-10-28:
 * the Browse step's rows said, and the keyboard not yet on the button that
 * then opened its filter's form, which the filter line has since replaced.
 */
export async function focusAfterEnter(page, pressed, settled, expected) {
  await pressed.focus()
  await page.keyboard.press('Enter')
  await settled()
  const element = await expected.elementHandle()
  await page.waitForFunction((target) => target === document.activeElement, element, { timeout: 15_000 }).catch(() => undefined)
  return (await expected.evaluate((target) => target === document.activeElement)) ? null : `the focus is on ${await describeFocus(page)}`
}

/** A state measured: no sideways scroll, nothing past either edge, and axe -- contrast and target size included -- over the whole page. */
export async function measured(gate, page, state) {
  const { check } = gate
  const width = await measureWidth(page)
  check(`${state}: no sideways scroll`, width.overflow > 0 ? `${String(width.overflow)}px of horizontal overflow` : null)
  check(`${state}: nothing past either edge`, width.past.length === 0 ? null : width.past.join('; '))
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
  const result = await audit(page)
  gate.axe(result.axe)
  check(`${state}: axe finds nothing at WCAG 2.2 AA`, result.violations.length === 0 ? null : result.violations.join('; '))
  check(`${state}: contrast and target size measured, over something`, result.measured.length === 2 ? null : `only ${result.measured.join(', ') || 'nothing'}`)
  // A control behind its drawn arrow first (0178), then what is left inside a browse's grid.
  const gradients = await decideGradients(page, result.undecided)
  const { left, failing } = await decideInRows(page, gradients.rest)
  const undecided = [
    ...gradients.left.slice(0, 4).map((html) => `undecided: ${html}`),
    ...left.slice(0, 4).map((html) => `undecided: ${html}`),
    ...failing.slice(0, 4).map((html) => `below AA once scrolled into view: ${html}`),
  ]
  check(`${state}: the contrast of every text decided`, undecided.length === 0 ? null : undecided.join('; '))
  check(
    `${state}: every control’s text behind its drawn arrow at the contrast axe asks`,
    gradients.failing.length === 0 ? null : gradients.failing.slice(0, 4).join('; '),
  )
  // Everything the page did to reach this state, under the policy it was
  // sent with (0083): what the browser refused, and what the console said
  // of the policy.
  check(`${state}: the browser refused nothing under the page’s policy`, await policyRefused(page))
}
